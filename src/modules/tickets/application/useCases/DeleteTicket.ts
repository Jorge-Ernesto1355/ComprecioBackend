import { hashDeviceToken } from '../../domain/deviceToken.js';
import type { TicketRepository } from '../ports/TicketRepository.js';

export class DeleteTicket {
  constructor(private readonly repository: Pick<TicketRepository, 'remove'>) {}

  async execute(token: string | undefined, clientId: string) {
    return { deleted: await this.repository.remove(hashDeviceToken(token), clientId) };
  }
}
