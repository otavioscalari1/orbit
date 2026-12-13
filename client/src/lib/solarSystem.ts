import { daysUntil } from './upcoming'

// Dados vindos de GET /api/solar-system
export type SolarSubject = {
  name: string
  color: string
  weeklyHours: number
  nextExam: { title: string; date: string } | null
  mastery: { percent: number; cardCount: number } | null // null = nenhum flashcard ligado à matéria
}

export type SolarSystem = {
  subjects: SolarSubject[]
  unlinked: { exams: number; flashcards: number }
}

// Um planeta pronto para desenhar. "orbit" vai de 0 (colado no Sol) a 1 (a órbita mais distante).
export type Planet = {
  subject: SolarSubject
  days: number | null // dias até a próxima prova
  orbit: number
  periodSeconds: number
  startAngle: number // em radianos
  radius: number // em pixels, antes de ajustar ao tamanho da tela
}

const FARTHEST_EXAM_DAYS = 60
const FARTHEST_EXAM_ORBIT = 0.88 // a órbita 1 fica reservada para as matérias sem prova
const OUTER_PERIOD_SECONDS = 200
const MIN_PLANET_RADIUS = 8
const MAX_PLANET_RADIUS = 22
const FULL_SIZE_WEEKLY_HOURS = 10

// Dias até a prova -> órbita. A escala é logarítmica: a diferença entre 2 e 7 dias importa muito
// mais que a diferença entre 40 e 45, então os dias próximos ganham mais espaço na tela.
export function orbitForDays(days: number | null): number {
  if (days === null) return 1
  const clamped = Math.min(Math.max(days, 0), FARTHEST_EXAM_DAYS)
  return (FARTHEST_EXAM_ORBIT * Math.log1p(clamped)) / Math.log1p(FARTHEST_EXAM_DAYS)
}

// Órbitas de referência desenhadas no fundo, para a distância poder ser lida como tempo
export const REFERENCE_ORBITS = [
  { label: '1 semana', orbit: orbitForDays(7) },
  { label: '1 mês', orbit: orbitForDays(30) },
  { label: '2 meses ou mais', orbit: orbitForDays(FARTHEST_EXAM_DAYS) },
  { label: 'Sem prova', orbit: orbitForDays(null) },
]

// Como nos planetas de verdade, quem está mais perto do Sol dá a volta mais rápido
function periodForOrbit(orbit: number): number {
  return OUTER_PERIOD_SECONDS * ((orbit + 0.5) / 1.5) ** 1.5
}

// A área do planeta é que cresce com as horas de aula, por isso a raiz quadrada
function radiusForHours(weeklyHours: number): number {
  const share = Math.min(weeklyHours / FULL_SIZE_WEEKLY_HOURS, 1)
  return MIN_PLANET_RADIUS + Math.sqrt(share) * (MAX_PLANET_RADIUS - MIN_PLANET_RADIUS)
}

// Um número fixo a partir do nome: cada órbita começa sempre na mesma posição
function hashToAngle(text: string): number {
  let hash = 0
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return ((hash % 360) * Math.PI) / 180
}

export function placePlanets(subjects: SolarSubject[], now: Date): Planet[] {
  const withOrbit = subjects.map((subject) => {
    const days = subject.nextExam ? Math.max(daysUntil(subject.nextExam.date, now), 0) : null
    return { subject, days, orbit: orbitForDays(days) }
  })

  // Planetas na mesma órbita têm a mesma velocidade: distribuídos por igual, nunca se encostam
  const orbitMates = new Map<number, string[]>()
  for (const { subject, orbit } of withOrbit) {
    orbitMates.set(orbit, [...(orbitMates.get(orbit) ?? []), subject.name])
  }

  return withOrbit.map(({ subject, days, orbit }) => {
    const mates = orbitMates.get(orbit) ?? [subject.name]
    return {
      subject,
      days,
      orbit,
      periodSeconds: periodForOrbit(orbit),
      startAngle: hashToAngle(mates[0]) + (mates.indexOf(subject.name) / mates.length) * 2 * Math.PI,
      radius: radiusForHours(subject.weeklyHours),
    }
  })
}

// "#5ad1ec" + "#0b0d10" -> a cor intermediária. amount = 0 fica na primeira, 1 fica na segunda.
export function mixColors(from: string, to: string, amount: number): string {
  const channel = (hex: string, start: number) => Number.parseInt(hex.slice(start, start + 2), 16)
  const mixed = [1, 3, 5].map((start) => {
    const value = Math.round(channel(from, start) + (channel(to, start) - channel(from, start)) * amount)
    return value.toString(16).padStart(2, '0')
  })
  return `#${mixed.join('')}`
}

// 4 -> "4h", 2.5 -> "2,5h"
export function formatHours(hours: number): string {
  return `${hours.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}h`
}

export function masteryLabel(mastery: SolarSubject['mastery']): string {
  return mastery ? `Domínio ${mastery.percent}%` : 'Sem flashcards'
}
