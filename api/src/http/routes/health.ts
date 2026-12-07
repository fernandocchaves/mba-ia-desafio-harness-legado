import { Router } from 'express'
import { healthService } from '../../services'

const router = Router()

router.get('/', async (_req, res) => {
  if (await healthService.isDatabaseUp()) {
    res.json({ status: 'ok', db: 'ok' })
  } else {
    res.status(503).json({ error: 'db_unavailable', message: 'Banco de dados não responde' })
  }
})

export default router
