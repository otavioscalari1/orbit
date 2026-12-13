import { ArrowRight } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { daysUntil, relativeDayLabel } from '../../lib/upcoming'
import { formatHours, masteryLabel, type SolarSubject } from '../../lib/solarSystem'

type SubjectListProps = {
  subjects: SolarSubject[]
  selected: string | null
  onSelect: (name: string) => void
}

// Os mesmos dados dos planetas em texto, da prova mais próxima para a mais distante.
// Permite ler tudo sem depender de cor, brilho ou de clicar em algo que está em movimento.
export function SubjectList({ subjects, selected, onSelect }: SubjectListProps) {
  const selectedRef = useRef<HTMLLIElement>(null)

  // Quem clica em um planeta vê a linha dele, mesmo que a lista precise rolar
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  return (
    <ul className="space-y-2">
      {subjects.map((subject) => {
        const isSelected = subject.name === selected
        return (
          <li
            key={subject.name}
            ref={isSelected ? selectedRef : undefined}
            className={
              'rounded-xl border bg-ink-light transition ' + (isSelected ? 'border-brand/60' : 'border-white/10')
            }
          >
            <button
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(subject.name)}
              className="w-full rounded-xl p-3 text-left transition hover:bg-white/5"
            >
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: subject.color }} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{subject.name}</span>
                <span className="shrink-0 font-mono text-[11px] text-white/50">
                  {formatHours(subject.weeklyHours)}/sem
                </span>
              </span>
              <span className="mt-1 block truncate text-xs text-white/70">{examText(subject)}</span>
              <MasteryBar mastery={subject.mastery} />
            </button>

            {isSelected && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 px-3 pb-3 text-xs">
                <ListLink to="/calendario">Calendário</ListLink>
                <ListLink to="/revisao">Revisão</ListLink>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function examText({ nextExam }: SolarSubject): string {
  if (!nextExam) return 'Sem prova marcada'
  return `${relativeDayLabel(Math.max(daysUntil(nextExam.date, new Date()), 0))} · ${nextExam.title}`
}

function MasteryBar({ mastery }: { mastery: SolarSubject['mastery'] }) {
  return (
    <span className="mt-2 flex items-center gap-2">
      <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
        <span className="block h-full rounded-full bg-brand" style={{ width: `${mastery?.percent ?? 0}%` }} />
      </span>
      <span className="shrink-0 font-mono text-[11px] text-white/50">{masteryLabel(mastery)}</span>
    </span>
  )
}

function ListLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 font-medium text-brand hover:text-white">
      {children}
      <ArrowRight className="h-3.5 w-3.5" />
    </Link>
  )
}
