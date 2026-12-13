import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { relativeDayLabel } from '../../lib/upcoming'
import {
  formatHours,
  masteryLabel,
  mixColors,
  placePlanets,
  REFERENCE_ORBITS,
  type Planet,
  type SolarSubject,
} from '../../lib/solarSystem'

const INK = '#0b0d10'
const STAR_COUNT = 90
const URGENT_DAYS = 7

// Espaço em volta da órbita mais distante, para os nomes dos planetas caberem
const MARGIN_X = 70
const MARGIN_Y = 62
const MAX_TILT = 0.62 // altura ÷ largura das órbitas: elas são elipses, como se vistas de lado
// Em telas estreitas falta largura e sobra altura: as órbitas ficam quase redondas
const NARROW_WIDTH = 520
const NARROW_MARGIN_X = 36
const NARROW_MAX_TILT = 1

// Estrelas sempre nas mesmas posições: a mesma fórmula de ruído do shader de Saturno
function noise(seed: number): number {
  const value = Math.sin(seed * 12.9898) * 43758.5453
  return value - Math.floor(value)
}
const STARS = Array.from({ length: STAR_COUNT }, (_, index) => ({
  x: noise(index + 1),
  y: noise(index + 200),
  radius: 0.4 + noise(index + 400) * 0.9,
  opacity: 0.12 + noise(index + 600) * 0.45,
}))

type Size = { width: number; height: number }

// Calcula as medidas da cena, em pixels, a partir do tamanho da área disponível
function computeLayout({ width, height }: Size) {
  const smallerSide = Math.min(width, height)
  const sunRadius = Math.min(Math.max(smallerSide * 0.055, 18), 34)
  const planetScale = Math.min(Math.max(smallerSide / 640, 0.65), 1)
  const isNarrow = width < NARROW_WIDTH
  const outerX = Math.max(width / 2 - (isNarrow ? NARROW_MARGIN_X : MARGIN_X), 60)
  const maxTilt = isNarrow ? NARROW_MAX_TILT : MAX_TILT
  const tilt = Math.min(maxTilt, Math.max(height / 2 - MARGIN_Y, 40) / outerX)
  // A órbita mais próxima precisa deixar o planeta passar sem encostar no Sol
  const innerX = Math.min((sunRadius + 26 * planetScale) / tilt, outerX * 0.6)

  return {
    centerX: width / 2,
    centerY: height / 2,
    sunRadius,
    planetScale,
    tilt,
    orbitX: (orbit: number) => innerX + orbit * (outerX - innerX),
  }
}

type SolarSceneProps = {
  subjects: SolarSubject[]
  selected: string | null
  onSelect: (name: string) => void
  className?: string
}

// Sol = hoje. Distância até ele = dias até a prova. Brilho = domínio dos flashcards. Tamanho = horas de aula.
export function SolarScene({ subjects, selected, onSelect, className = '' }: SolarSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size | null>(null)
  const [active, setActive] = useState<string | null>(null) // planeta com o mouse ou o foco do teclado em cima

  const groupsRef = useRef(new Map<string, SVGGElement>())
  const shadesRef = useRef(new Map<string, SVGGElement>())
  const elapsedRef = useRef(0)
  const pausedRef = useRef(false)

  const [today] = useState(() => new Date())
  const planets = useMemo(() => placePlanets(subjects, today), [subjects, today])
  const layout = useMemo(() => (size ? computeLayout(size) : null), [size])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const observer = new ResizeObserver(() => setSize({ width: container.clientWidth, height: container.clientHeight }))
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  // O movimento muda os atributos do SVG direto, sem passar pelo estado do React: redesenhar a
  // tela inteira 60 vezes por segundo seria um desperdício. O useLayoutEffect posiciona os planetas
  // antes da primeira pintura, para eles não aparecerem por um instante no canto da tela.
  useLayoutEffect(() => {
    if (!layout) return

    function placeAll() {
      for (const planet of planets) {
        const group = groupsRef.current.get(planet.subject.name)
        const shade = shadesRef.current.get(planet.subject.name)
        if (!group || !shade) continue

        const angle = planet.startAngle + (elapsedRef.current / planet.periodSeconds) * 2 * Math.PI
        const orbitX = layout!.orbitX(planet.orbit)
        const x = Math.cos(angle) * orbitX
        const y = Math.sin(angle) * orbitX * layout!.tilt
        group.setAttribute('transform', `translate(${layout!.centerX + x} ${layout!.centerY + y})`)
        // O lado iluminado do planeta aponta sempre para o Sol
        shade.setAttribute('transform', `rotate(${(Math.atan2(-y, -x) * 180) / Math.PI})`)
      }
    }

    placeAll()
    // Quem pediu ao sistema para reduzir animações vê os planetas parados
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let frame = 0
    let last = performance.now()
    function tick(now: number) {
      if (!pausedRef.current) {
        elapsedRef.current += (now - last) / 1000
        placeAll()
      }
      last = now
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [planets, layout])

  function activate(name: string) {
    setActive(name)
    pausedRef.current = true // parar enquanto o mouse está em cima deixa o clique fácil
  }

  function deactivate() {
    setActive(null)
    pausedRef.current = false
  }

  const selectedPlanet = planets.find((planet) => planet.subject.name === selected)

  return (
    <div ref={containerRef} className={'overflow-hidden ' + className}>
      {size && layout && (
        <svg
          width={size.width}
          height={size.height}
          role="group"
          aria-label="Sistema solar do semestre: cada planeta é uma matéria"
          className="block"
        >
          {STARS.map((star, index) => (
            <circle
              key={index}
              cx={star.x * size.width}
              cy={star.y * size.height}
              r={star.radius}
              className="fill-white"
              opacity={star.opacity}
            />
          ))}

          {REFERENCE_ORBITS.map(({ label, orbit }) => {
            const orbitX = layout.orbitX(orbit)
            return (
              <g key={label}>
                <ellipse
                  cx={layout.centerX}
                  cy={layout.centerY}
                  rx={orbitX}
                  ry={orbitX * layout.tilt}
                  className="fill-none stroke-white/10"
                />
                <text
                  x={layout.centerX}
                  y={layout.centerY - orbitX * layout.tilt - 5}
                  textAnchor="middle"
                  className="fill-white/40 font-mono text-[10px] uppercase tracking-wider"
                >
                  {label}
                </text>
              </g>
            )
          })}

          {selectedPlanet && (
            <ellipse
              cx={layout.centerX}
              cy={layout.centerY}
              rx={layout.orbitX(selectedPlanet.orbit)}
              ry={layout.orbitX(selectedPlanet.orbit) * layout.tilt}
              className="fill-none stroke-brand/60"
            />
          )}

          <Sun x={layout.centerX} y={layout.centerY} radius={layout.sunRadius} />

          {planets.map((planet) => (
            <PlanetBody
              key={planet.subject.name}
              planet={planet}
              scale={layout.planetScale}
              selected={planet.subject.name === selected}
              active={planet.subject.name === active}
              onActivate={activate}
              onDeactivate={deactivate}
              onSelect={onSelect}
              groupRef={(element) => storeElement(groupsRef.current, planet.subject.name, element)}
              shadeRef={(element) => storeElement(shadesRef.current, planet.subject.name, element)}
            />
          ))}
        </svg>
      )}
    </div>
  )
}

function storeElement(map: Map<string, SVGGElement>, name: string, element: SVGGElement | null) {
  if (element) map.set(name, element)
  else map.delete(name)
}

// O Sol usa as cores do tema: uma estrela azul, no mesmo tom do Saturno da Home
function Sun({ x, y, radius }: { x: number; y: number; radius: number }) {
  const id = useId()

  return (
    <g>
      <defs>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0%" stopColor="#5ad1ec" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#5ad1ec" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-core`}>
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="65%" stopColor="#c5f1fb" />
          <stop offset="100%" stopColor="#5ad1ec" />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={radius * 2.8} fill={`url(#${id}-glow)`} />
      <circle cx={x} cy={y} r={radius} fill={`url(#${id}-core)`} />
      <text
        x={x}
        y={y}
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-ink font-mono text-[10px] font-bold uppercase tracking-wider"
      >
        Hoje
      </text>
    </g>
  )
}

type PlanetBodyProps = {
  planet: Planet
  scale: number
  selected: boolean
  active: boolean
  onActivate: (name: string) => void
  onDeactivate: () => void
  onSelect: (name: string) => void
  groupRef: (element: SVGGElement | null) => void
  shadeRef: (element: SVGGElement | null) => void
}

// O "transform" dos dois grupos não vem daqui: é o laço de animação da SolarScene que define
function PlanetBody({
  planet,
  scale,
  selected,
  active,
  onActivate,
  onDeactivate,
  onSelect,
  groupRef,
  shadeRef,
}: PlanetBodyProps) {
  const id = useId()
  const { subject, days } = planet
  const radius = planet.radius * scale
  const mastery = subject.mastery ? subject.mastery.percent / 100 : 0
  const hasCards = subject.mastery !== null

  // Sem domínio o planeta fica apagado (mais perto do fundo); com domínio total, a cor pura
  const litColor = mixColors(subject.color, INK, 0.62 * (1 - mastery))
  const examLabel = days !== null ? relativeDayLabel(days) : null
  const description = [
    subject.name,
    subject.nextExam ? `${subject.nextExam.title}: ${examLabel}` : 'sem prova marcada',
    masteryLabel(subject.mastery),
    `${formatHours(subject.weeklyHours)} de aula por semana`,
  ].join(', ')

  return (
    <g
      ref={groupRef}
      role="button"
      tabIndex={0}
      aria-label={description}
      aria-pressed={selected}
      className="cursor-pointer outline-none"
      onPointerEnter={() => onActivate(subject.name)}
      onPointerLeave={onDeactivate}
      onFocus={(event) => {
        if (event.currentTarget.matches(':focus-visible')) onActivate(subject.name)
      }}
      onBlur={onDeactivate}
      onClick={() => onSelect(subject.name)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect(subject.name)
        }
      }}
    >
      <defs>
        <radialGradient id={`${id}-glow`}>
          <stop offset="35%" stopColor={subject.color} stopOpacity="0.7" />
          <stop offset="100%" stopColor={subject.color} stopOpacity="0" />
        </radialGradient>
        {/* O ponto mais claro fica à direita; o laço de animação gira o grupo para ele olhar para o Sol */}
        <radialGradient id={`${id}-surface`} cx="72%" cy="50%" r="80%">
          <stop offset="0%" stopColor={mixColors(litColor, '#ffffff', 0.3 * mastery)} />
          <stop offset="50%" stopColor={litColor} />
          <stop offset="100%" stopColor={mixColors(litColor, INK, 0.88)} />
        </radialGradient>
      </defs>

      {/* Área de clique maior que o planeta, porque ele está em movimento */}
      <circle r={Math.max(radius + 10, 24)} fill="transparent" />

      {mastery > 0 && <circle r={radius * 2.1} fill={`url(#${id}-glow)`} opacity={mastery * 0.75} />}

      <g ref={shadeRef}>
        <circle r={radius} fill={`url(#${id}-surface)`} />
      </g>

      {!hasCards && <circle r={radius} className="fill-none stroke-white/35" strokeDasharray="3 3" />}
      {(selected || active) && (
        <circle r={radius + 5} className={'fill-none ' + (selected ? 'stroke-white' : 'stroke-white/50')} strokeWidth={1.5} />
      )}

      <text
        y={radius + 18}
        textAnchor="middle"
        className="fill-white stroke-ink text-xs font-medium [paint-order:stroke]"
        strokeWidth={3}
      >
        {subject.name}
      </text>
      {examLabel && (
        <text
          y={radius + 32}
          textAnchor="middle"
          className={
            'stroke-ink font-mono text-[10px] [paint-order:stroke] ' +
            (days !== null && days <= URGENT_DAYS ? 'fill-brand' : 'fill-white/60')
          }
          strokeWidth={3}
        >
          {examLabel}
        </text>
      )}
      {active && (
        <text
          y={radius + (examLabel ? 46 : 32)}
          textAnchor="middle"
          className="fill-white/70 stroke-ink font-mono text-[10px] [paint-order:stroke]"
          strokeWidth={3}
        >
          {masteryLabel(subject.mastery)} · {formatHours(subject.weeklyHours)}/sem
        </text>
      )}
    </g>
  )
}
