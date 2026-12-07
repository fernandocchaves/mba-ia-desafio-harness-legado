import { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../../config/env'
import { HttpError } from '../../domain/errors'
import { CurrentUser, Role } from '../../domain/ticket'

declare module 'express-serve-static-core' {
  interface Request {
    user?: CurrentUser
  }
}

const ROLES: Role[] = ['customer', 'agent', 'admin']

export function signToken(user: { id: string; role: string }) {
  return jwt.sign({ sub: user.id, role: user.role }, env.JWT_SECRET, { expiresIn: '8h' })
}

function decode(token: string): CurrentUser | null {
  const payload = jwt.verify(token, env.JWT_SECRET)
  if (typeof payload === 'string' || typeof payload.sub !== 'string') return null
  const role = ROLES.find((r) => r === payload.role)
  return role ? { id: payload.sub, role } : null
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'unauthorized', message: 'Token ausente' })
  }
  let user: CurrentUser | null
  try {
    user = decode(header.slice(7))
  } catch (_err) {
    user = null
  }
  if (!user) {
    return res.status(401).json({ error: 'unauthorized', message: 'Token inválido' })
  }
  req.user = user
  next()
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.user
    if (!user || !roles.includes(user.role)) {
      return res.status(403).json({ error: 'forbidden', message: 'Sem permissão' })
    }
    next()
  }
}

// Usuário autenticado da requisição; só use depois de requireAuth.
export function currentUser(req: Request): CurrentUser {
  if (!req.user) throw new HttpError(401, 'unauthorized', 'Token ausente')
  return req.user
}
