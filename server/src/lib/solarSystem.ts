// Monta os dados do "Sistema solar do semestre".
// O banco ainda não tem uma tabela de matérias, então a ligação é feita pelo NOME: as aulas com o
// mesmo nome formam uma matéria, e uma prova ou um vídeo pertencem a ela se o texto citar esse nome.
// Quando existir uma tabela de matérias, é só este arquivo que precisa mudar.

const IGNORED_WORDS = new Set(['a', 'o', 'e', 'de', 'da', 'do', 'das', 'dos', 'em', 'na', 'no', 'para'])
// Palavras que fazem um evento do calendário contar como prova ou trabalho
const EXAM_WORDS = new Set([
  'prova',
  'provas',
  'teste',
  'exame',
  'avaliacao',
  'simulado',
  'trabalho',
  'seminario',
  'entrega',
  'apresentacao',
  'quiz',
])
const EXAM_CODE = /^p\d$/ // "P1", "P2"...
// Fica na rotina de aulas, mas não tem prova nem conteúdo para revisar: não vira planeta
const NOT_SUBJECTS = new Set(['estagio'])
const MIN_ABBREVIATION_LENGTH = 3
// A partir deste intervalo entre revisões, o flashcard conta como totalmente dominado
const MASTERED_INTERVAL_DAYS = 21

export type ClassInput = {
  name: string
  color: string
  startMinutes: number
  endMinutes: number
  dayCount: number
}

export type EventInput = {
  title: string
  date: string // "AAAA-MM-DD"
}

export type FlashcardInput = {
  intervalDays: number
  dueAt: Date
  lastReviewedAt: Date | null
  video: { title: string; folderName: string | null } | null
}

type SubjectGroup = {
  name: string
  color: string
  words: string[]
  weeklyMinutes: number
  nextExam: EventInput | null
  masterySum: number
  cardCount: number
}

// "Eng. Software" -> ["eng", "software"], sem acentos e sem maiúsculas
function toWords(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

// Mesma palavra, ou uma é abreviação da outra: "eng" = "engenharia", "nanotec" = "nanotecnologia"
function isSameWord(a: string, b: string): boolean {
  if (a === b) return true
  const [shorter, longer] = a.length < b.length ? [a, b] : [b, a]
  return shorter.length >= MIN_ABBREVIATION_LENGTH && longer.startsWith(shorter)
}

// Junta as aulas com o mesmo nome em uma só matéria e soma as horas da semana
function groupClasses(classes: ClassInput[]): SubjectGroup[] {
  const groups = new Map<string, SubjectGroup>()

  for (const item of classes) {
    const allWords = toWords(item.name)
    const key = allWords.join(' ')
    if (!key || NOT_SUBJECTS.has(key)) continue

    const minutes = (item.endMinutes - item.startMinutes) * item.dayCount
    const group = groups.get(key)
    if (group) {
      group.weeklyMinutes += minutes
      continue
    }

    const words = allWords.filter((word) => !IGNORED_WORDS.has(word))
    groups.set(key, {
      name: item.name,
      color: item.color,
      words: words.length > 0 ? words : allWords,
      weeklyMinutes: minutes,
      nextExam: null,
      masterySum: 0,
      cardCount: 0,
    })
  }

  return [...groups.values()]
}

// A matéria citada no texto: todas as palavras do nome dela precisam aparecer.
// Se mais de uma servir, fica a de nome mais completo.
function findSubject(text: string, subjects: SubjectGroup[]): SubjectGroup | null {
  const textWords = toWords(text)
  let best: SubjectGroup | null = null

  for (const subject of subjects) {
    const isMentioned = subject.words.every((word) => textWords.some((textWord) => isSameWord(word, textWord)))
    if (isMentioned && (!best || subject.words.length > best.words.length)) best = subject
  }

  return best
}

function isExam(title: string): boolean {
  return toWords(title).some((word) => EXAM_WORDS.has(word) || EXAM_CODE.test(word))
}

// De 0 a 1: quanto o flashcard está fixado. Nunca revisado vale 0; atrasado vale metade.
function cardMastery(card: FlashcardInput, startOfToday: Date): number {
  if (card.lastReviewedAt === null) return 0
  const value = Math.min(card.intervalDays, MASTERED_INTERVAL_DAYS) / MASTERED_INTERVAL_DAYS
  return card.dueAt < startOfToday ? value / 2 : value
}

// events: só os de hoje em diante, do mais próximo para o mais distante
export function buildSolarSystem(
  classes: ClassInput[],
  events: EventInput[],
  flashcards: FlashcardInput[],
  startOfToday: Date,
) {
  const subjects = groupClasses(classes)
  let unlinkedExams = 0
  let unlinkedFlashcards = 0

  for (const event of events) {
    if (!isExam(event.title)) continue
    const subject = findSubject(event.title, subjects)
    if (!subject) unlinkedExams += 1
    else subject.nextExam ??= event
  }

  for (const card of flashcards) {
    // O nome da pasta é a pista mais confiável; o título do vídeo só entra se a pasta não ajudar
    const { video } = card
    const subject = video
      ? ((video.folderName && findSubject(video.folderName, subjects)) || findSubject(video.title, subjects))
      : null
    if (!subject) {
      unlinkedFlashcards += 1
      continue
    }
    subject.masterySum += cardMastery(card, startOfToday)
    subject.cardCount += 1
  }

  const sorted = [...subjects].sort((a, b) => {
    // Prova mais próxima primeiro; matérias sem prova vão para o fim, em ordem alfabética
    const dateA = a.nextExam?.date ?? '9999'
    const dateB = b.nextExam?.date ?? '9999'
    return dateA.localeCompare(dateB) || a.name.localeCompare(b.name, 'pt-BR')
  })

  return {
    subjects: sorted.map((subject) => ({
      name: subject.name,
      color: subject.color,
      weeklyHours: subject.weeklyMinutes / 60,
      nextExam: subject.nextExam,
      mastery:
        subject.cardCount > 0
          ? { percent: Math.round((subject.masterySum / subject.cardCount) * 100), cardCount: subject.cardCount }
          : null,
    })),
    unlinked: { exams: unlinkedExams, flashcards: unlinkedFlashcards },
  }
}
