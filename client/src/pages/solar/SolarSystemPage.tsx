import { ArrowRight } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { api } from '../../lib/api'
import type { SolarSystem } from '../../lib/solarSystem'
import { SolarScene } from './SolarScene'
import { SubjectList } from './SubjectList'

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: SolarSystem }

const LEGEND = [
  { label: 'Distância', text: 'quanto mais perto do Sol, mais perto a prova' },
  { label: 'Brilho', text: 'quanto você domina os flashcards da matéria' },
  { label: 'Tamanho', text: 'horas de aula por semana' },
]

// Sistema solar do semestre: cada matéria da rotina de aulas é um planeta
export function SolarSystemPage() {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' })
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    api
      .getSolarSystem()
      .then((data) => setLoad({ status: 'ready', data }))
      .catch((err: Error) => setLoad({ status: 'error', message: err.message }))
  }, [])

  const toggleSelected = (name: string) => setSelected((current) => (current === name ? null : name))

  return (
    // A margem negativa desfaz o espaçamento do layout, para a cena encostar nas bordas
    <div className="-m-6 h-[calc(100%+3rem)] overflow-y-auto xl:grid xl:grid-cols-[minmax(0,1fr)_22rem] xl:overflow-hidden">
      <section className="relative h-[34rem] xl:h-full">
        <header className="pointer-events-none absolute top-6 left-6 z-10">
          <p className="font-mono text-xs uppercase tracking-wider text-white/60">
            <span className="text-brand">•</span> Semestre
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-[-0.02em]">Sistema solar</h1>
        </header>

        {load.status === 'ready' && load.data.subjects.length > 0 && (
          <SolarScene
            subjects={load.data.subjects}
            selected={selected}
            onSelect={toggleSelected}
            className="absolute inset-0"
          />
        )}
        {load.status === 'loading' && <SceneMessage>Carregando...</SceneMessage>}
        {load.status === 'error' && <SceneMessage>{load.message}</SceneMessage>}
        {load.status === 'ready' && load.data.subjects.length === 0 && (
          <SceneMessage>
            <p>As matérias vêm da sua rotina de aulas, que ainda está vazia.</p>
            <Link
              to="/calendario/aulas"
              className="mt-3 inline-flex items-center gap-1.5 font-medium text-brand hover:text-white"
            >
              Cadastrar aulas
              <ArrowRight className="h-4 w-4" />
            </Link>
          </SceneMessage>
        )}
      </section>

      <aside className="space-y-6 border-white/10 p-6 xl:overflow-y-auto xl:border-l">
        {load.status === 'ready' && load.data.subjects.length > 0 && (
          <>
            <SubjectList subjects={load.data.subjects} selected={selected} onSelect={toggleSelected} />
            <UnlinkedNote unlinked={load.data.unlinked} />
          </>
        )}

        <div className="space-y-2 text-xs">
          <h2 className="font-mono uppercase tracking-wider text-white/50">
            <span className="text-brand">•</span> Como ler
          </h2>
          <dl className="space-y-2">
            {LEGEND.map(({ label, text }) => (
              <div key={label}>
                <dt className="inline font-semibold">{label}: </dt>
                <dd className="inline text-white/70">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </aside>
    </div>
  )
}

function SceneMessage({ children }: { children: ReactNode }) {
  return <div className="flex h-full items-center justify-center p-6 text-center text-sm text-white/70">{children}</div>
}

// Conta o que ficou de fora, para a tela não sugerir que uma matéria está sem prova quando o
// problema é só o título do evento não citar o nome dela
function UnlinkedNote({ unlinked }: { unlinked: SolarSystem['unlinked'] }) {
  if (unlinked.exams === 0 && unlinked.flashcards === 0) return null

  return (
    <div className="space-y-2 rounded-xl border border-white/10 p-3 text-xs leading-relaxed text-white/60">
      {unlinked.exams > 0 && (
        <p>
          {unlinked.exams === 1 ? '1 prova futura não cita' : `${unlinked.exams} provas futuras não citam`} o nome de
          nenhuma matéria no título do evento.
        </p>
      )}
      {unlinked.flashcards > 0 && (
        <p>
          {unlinked.flashcards === 1 ? '1 flashcard ficou' : `${unlinked.flashcards} flashcards ficaram`} de fora do
          domínio. Para entrar, o vídeo precisa estar em uma pasta, ou ter um título, com o nome da matéria. Os criados
          à mão ainda não têm matéria.
        </p>
      )}
    </div>
  )
}
