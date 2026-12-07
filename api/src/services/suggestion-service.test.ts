import { describe, expect, it } from 'vitest'
import { SuggestionService } from './suggestion-service'
import { TicketService } from './ticket-service'
import { suggestReplyFake } from '../integrations/ai-client'
import { UserRepository } from '../repositories/user-repository'

const tickets = {
  getById: async () => ({ id: 't1', title: 'Erro no login', description: 'Não entra', customerId: 'c1' }),
} as unknown as TicketService

function users(name: string | null): UserRepository {
  return {
    findById: async (id) =>
      name ? { id, name, email: 'c@x.dev', passwordHash: 'x', role: 'customer', createdAt: new Date() } : null,
    findByEmail: async () => null,
    create: async () => {
      throw new Error('não usado')
    },
  }
}

describe('SuggestionService', () => {
  it('não atende cliente', async () => {
    const service = new SuggestionService(tickets, users('Maria'))
    await expect(service.suggestReply({ id: 'c1', role: 'customer' }, 't1')).rejects.toMatchObject({ status: 403, code: 'forbidden' })
  })

  it('usa o nome do cliente na sugestão', async () => {
    const service = new SuggestionService(tickets, users('Maria'), async (input) => suggestReplyFake(input))
    expect(await service.suggestReply({ id: 'a1', role: 'agent' }, 't1')).toBe(
      'Olá, Maria! Recebemos o seu chamado "Erro no login" e a nossa equipe já está analisando.',
    )
  })

  it('chama de cliente quando o usuário não existe mais', async () => {
    const service = new SuggestionService(tickets, users(null), async (input) => suggestReplyFake(input))
    expect(await service.suggestReply({ id: 'a1', role: 'agent' }, 't1')).toContain('Olá, cliente!')
  })
})
