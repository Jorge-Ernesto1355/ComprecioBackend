import type { Contributions } from '../../domain/achievements.js';
import type { MonthData, Purchase, StoreOffer } from '../../domain/home.js';

export interface HomeQuery {
  /** Mes que se resume: [start, end). */
  start: string;
  end: string;
  /** Desde cuándo cuentan los promedios. */
  averagesSince: string;
}

export interface HomeRepository {
  month(tokenHash: string, query: HomeQuery): Promise<MonthData>;
  /** Primer día del mes del ticket más viejo y del más reciente antes de `currentStart`. */
  monthBounds(
    tokenHash: string,
    currentStart: string,
    today: string,
  ): Promise<{ firstMonth: string | null; lastMonth: string | null }>;
  /** Compras confiables de los productos que este teléfono más compra, de nueva a vieja. */
  purchases(tokenHash: string, limit: number): Promise<Purchase[]>;
  /** Último precio por tienda desde `since` de lo que este teléfono compró, de barato a caro. */
  offers(tokenHash: string, since: string): Promise<StoreOffer[]>;
  /** Lo que esta persona ha aportado bien, para sus insignias. */
  contributions(tokenHash: string): Promise<Contributions>;
}
