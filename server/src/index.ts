import 'dotenv/config'
import cors from 'cors'
import express, { type ErrorRequestHandler } from 'express'
import { prisma } from './lib/prisma.ts'
import { classesRouter } from './routes/classes.ts'
import { flashcardsRouter } from './routes/flashcards.ts'
import { eventsRouter } from './routes/events.ts'
import { notesRouter } from './routes/notes.ts'
import { resumeRouter } from './routes/resume.ts'
import { solarSystemRouter } from './routes/solarSystem.ts'
import { timeWindowRouter } from './routes/timeWindow.ts'
import { videoFoldersRouter } from './routes/videoFolders.ts'
import { videosRouter } from './routes/videos.ts'

const app = express()
const PORT = Number(process.env.SERVER_PORT ?? 3333)

app.use(cors())
// Limite maior que o padrão (100kb) porque as folhas da Lousa enviam muitos traços
app.use(express.json({ limit: '5mb' }))

// Verifica se o servidor e o banco estão funcionando
app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    res.json({ status: 'ok' })
  } catch {
    res.status(503).json({ status: 'database_unavailable' })
  }
})

app.use('/api/time-window', timeWindowRouter)
app.use('/api/classes', classesRouter)
app.use('/api/events', eventsRouter)
app.use('/api/notes', notesRouter)
app.use('/api/videos', videosRouter)
app.use('/api/video-folders', videoFoldersRouter)
app.use('/api/flashcards', flashcardsRouter)
app.use('/api/resume', resumeRouter)
app.use('/api/solar-system', solarSystemRouter)

// Qualquer erro não tratado nas rotas cai aqui
const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  console.error(error)
  res.status(500).json({ error: 'Erro interno no servidor.' })
}
app.use(errorHandler)

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`)
})
