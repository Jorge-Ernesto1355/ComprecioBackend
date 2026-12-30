import type { Swap } from '../../domain/swaps.js';
import type { NewTicket, StoredTicket } from '../../domain/ticket.js';

export interface TicketRepository {
  /** created es false si ese teléfono ya había subido ese clientId (también a la vez). */
  save(tokenHash: string, ticket: NewTicket): Promise<{ id: string; created: boolean }>;
  /** Solo si es de ese teléfono; false si no había nada que borrar. */
  remove(tokenHash: string, clientId: string): Promise<boolean>;
  /** Los tickets de ese teléfono, del primero guardado al último. */
  list(tokenHash: string): Promise<StoredTicket[]>;
  /** Pares de renglones seguidos que parecen tener el precio cambiado entre sí. */
  swaps(
    items: { name: string; quantity: number; unitPrice: number; total: number }[],
  ): Promise<Swap[]>;
}
