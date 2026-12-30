import type { TicketRepository } from '../ports/TicketRepository.js';

/** Dudas que solo se ven comparando con lo que pagan los demás. No guarda nada. */
export class CheckTicket {
  constructor(private readonly repository: Pick<TicketRepository, 'swaps'>) {}

  async execute(items: Parameters<TicketRepository['swaps']>[0]) {
    return { swaps: await this.repository.swaps(items) };
  }
}
