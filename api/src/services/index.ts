// Composição dos serviços com os repositórios Prisma. As rotas (src/http) importam
// daqui e nunca dos repositórios (G4); os testes montam os serviços com fakes.
import { attachmentRepository } from '../repositories/attachment-repository'
import { pingDatabase } from '../repositories/health-repository'
import { replyRepository } from '../repositories/reply-repository'
import { ticketRepository } from '../repositories/ticket-repository'
import { userRepository } from '../repositories/user-repository'
import { AttachmentService } from './attachment-service'
import { AuthService } from './auth-service'
import { HealthService } from './health-service'
import { StatsService } from './stats-service'
import { SuggestionService } from './suggestion-service'
import { TicketService } from './ticket-service'

export const ticketService = new TicketService(ticketRepository, replyRepository)
export const attachmentService = new AttachmentService(attachmentRepository, ticketService)
export const authService = new AuthService(userRepository)
export const suggestionService = new SuggestionService(ticketService, userRepository)
export const statsService = new StatsService((field) => ticketRepository.countBy(field))
export const healthService = new HealthService(pingDatabase)
