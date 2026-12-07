import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

// Idempotente: rodar de novo não duplica nada (usuários por e-mail, chamados por título + cliente).
type UserSeed = { name: string; email: string; password: string; role: 'customer' | 'agent' | 'admin' }

async function upsertUser({ name, email, password, role }: UserSeed) {
  const data = { name, role, passwordHash: await bcrypt.hash(password, 10) }
  return prisma.user.upsert({ where: { email }, update: data, create: { email, ...data } })
}

async function ensureTicket(data: Parameters<typeof prisma.ticket.create>[0]['data'] & { title: string; customerId: string }) {
  const existing = await prisma.ticket.findFirst({ where: { title: data.title, customerId: data.customerId } })
  if (existing) return existing
  return prisma.ticket.create({ data })
}

async function main() {
  const admin = await upsertUser({ name: 'Admin', email: 'admin@balcao.dev', password: 'Admin@123', role: 'admin' })
  const agent = await upsertUser({ name: 'Ana Atendente', email: 'agente@balcao.dev', password: 'Agente@123', role: 'agent' })
  const customer = await upsertUser({
    name: 'Carlos Cliente',
    email: 'cliente@balcao.dev',
    password: 'Cliente@123',
    role: 'customer',
  })

  await ensureTicket({
    title: 'Não consigo emitir a segunda via do boleto',
    description: 'Quando clico em segunda via aparece uma tela em branco. Preciso pagar até sexta.',
    customerId: customer.id,
  })

  await ensureTicket({
    title: 'Erro ao salvar o perfil',
    description: 'Ao alterar o telefone no perfil aparece a mensagem "erro inesperado".',
    status: 'in_progress',
    category: 'technical',
    priority: 'medium',
    triageStatus: 'done',
    customerId: customer.id,
    assigneeId: agent.id,
    replies: {
      create: [{ authorId: agent.id, body: 'Oi, Carlos! Já estamos olhando o problema.' }],
    },
  })

  await ensureTicket({
    title: 'Dúvida sobre troca de senha',
    description: 'Qual o tamanho mínimo de senha que o sistema aceita?',
    status: 'resolved',
    category: 'account',
    priority: 'low',
    triageStatus: 'done',
    customerId: customer.id,
    assigneeId: agent.id,
    replies: {
      create: [
        { authorId: agent.id, body: 'A senha precisa ter pelo menos 8 caracteres.' },
        { authorId: customer.id, body: 'Obrigado!' },
      ],
    },
  })

  console.log(`seed ok: ${admin.email}, ${agent.email}, ${customer.email}`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
