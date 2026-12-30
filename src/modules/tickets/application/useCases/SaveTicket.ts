import { hashDeviceToken } from '../../domain/deviceToken.js';
import { toNewTicket, type ScannedTicket } from '../../domain/ticket.js';
import type { TicketRepository } from '../ports/TicketRepository.js';

export class SaveTicket {
  constructor(private readonly repository: Pick<TicketRepository, 'save'>) {}

  async execute(token: string | undefined, scanned: ScannedTicket, now = new Date()) {
    return this.repository.save(hashDeviceToken(token), toNewTicket(scanned, now));
  }
}
