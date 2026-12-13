import { Router } from 'express'
import { getCurrentUser } from '../lib/currentUser.ts'
import { startOfDayIn } from '../lib/flashcards.ts'
import { prisma } from '../lib/prisma.ts'
import { buildSolarSystem } from '../lib/solarSystem.ts'
import { dateToTime, toMinutes } from '../lib/time.ts'

export const solarSystemRouter = Router()

// Só leitura: junta aulas, provas futuras e flashcards para desenhar os planetas
solarSystemRouter.get('/', async (_req, res) => {
  const user = await getCurrentUser()
  const now = new Date()
  // A coluna event_date é só data, e o Prisma a representa como meia-noite em UTC
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))

  const [classes, events, flashcards] = await Promise.all([
    prisma.class.findMany({ where: { userId: user.id }, include: { days: true }, orderBy: { createdAt: 'asc' } }),
    prisma.event.findMany({
      where: { userId: user.id, eventDate: { gte: today } },
      select: { title: true, eventDate: true },
      orderBy: { eventDate: 'asc' },
    }),
    prisma.flashcard.findMany({
      where: { userId: user.id },
      select: {
        intervalDays: true,
        dueAt: true,
        lastReviewedAt: true,
        video: { select: { title: true, folder: { select: { name: true } } } },
      },
    }),
  ])

  res.json(
    buildSolarSystem(
      classes.map((item) => ({
        name: item.name,
        color: item.color,
        startMinutes: toMinutes(dateToTime(item.startTime)),
        endMinutes: toMinutes(dateToTime(item.endTime)),
        dayCount: item.days.length,
      })),
      events.map((event) => ({ title: event.title, date: event.eventDate.toISOString().slice(0, 10) })),
      flashcards.map((card) => ({
        intervalDays: card.intervalDays,
        dueAt: card.dueAt,
        lastReviewedAt: card.lastReviewedAt,
        video: card.video && { title: card.video.title, folderName: card.video.folder?.name ?? null },
      })),
      startOfDayIn(0, now),
    ),
  )
})
