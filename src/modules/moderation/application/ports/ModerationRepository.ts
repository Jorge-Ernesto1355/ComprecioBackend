import type { Role } from '@/modules/accounts/domain/account.js';
import type { ReadingCount } from '../../domain/readings.js';
import type { ActionKind, Reason } from '../../domain/moderation.js';

/** Un precio publicado: un producto en una tienda. */
export interface PriceRef {
  productId: string;
  storeKey: string;
  price: number;
}

export interface ReportGroup {
  productId: string;
  product: string;
  /** La clave identifica; el nombre se enseña. */
  storeKey: string;
  store: string;
  price: number;
  reasons: Reason[];
  people: number;
  since: string;
  /** Cuántas personas subieron ese mismo precio ahí: ayuda a decidir, sin decir quiénes. */
  uploads: number;
}

export interface PastAction {
  id: string;
  moderator: string;
  kind: string;
  product: string | null;
  detail: string | null;
  price: number | null;
  createdAt: string;
  undone: boolean;
}

export interface AccountRow {
  username: string;
  role: Role;
  createdAt: string;
  blocked: boolean;
}

export interface LearnedWord {
  storeKey: string;
  read: string;
  name: string;
  people: number;
}

export interface ModerationRepository {
  /** Tickets leídos por tienda, ahora y antes, y cuántos cuadraron solos. */
  readings(now: Date): Promise<ReadingCount[]>;
  words(): Promise<LearnedWord[]>;
  /** Deja de usarse esa corrección; se deshace como cualquier otra acción. */
  dropWord(moderator: string, word: Omit<LearnedWord, 'people'>): Promise<{ id: string }>;
  /** null si ese precio no está publicado. */
  publishedPrice(productId: string, store: string, price: number): Promise<PriceRef | null>;
  report(tokenHash: string, price: PriceRef, reason: Reason): Promise<void>;
  reports(limit: number): Promise<ReportGroup[]>;
  /** Aplica la acción y cierra sus reportes, todo o nada. */
  apply(moderator: string, kind: ActionKind, target: PriceRef): Promise<{ id: string }>;
  actions(limit: number): Promise<PastAction[]>;
  /** false si no existe, no es de esas clases o ya se había deshecho. */
  undo(moderator: string, id: string, kinds: string[]): Promise<boolean>;
  accounts(query: string, limit: number): Promise<AccountRow[]>;
  setRole(moderator: string, username: string, role: Role): Promise<boolean>;
  /** Una cuenta bloqueada no entra y sus precios dejan de contar. */
  setBlocked(moderator: string, username: string, blocked: boolean): Promise<boolean>;
}
