import { hashDeviceToken } from '../../domain/deviceToken.js';
import type { TicketRepository } from '../ports/TicketRepository.js';

export class ListTickets {
  constructor(private readonly repository: Pick<TicketRepository, 'list'>) {}

  async execute(token: string | undefined) {
    return this.repository.list(hashDeviceToken(token));
  }
}
