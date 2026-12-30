import type { SearchTerms } from '../../domain/normalize.js';
import type {
  PriceDetail,
  ProductSummary,
  StoreHistory,
  StorePrice,
} from '../../domain/product.js';

export interface ProductRepository {
  /** Los más escaneados por tickets distintos. `since` limita el mejor precio. */
  popular(since: string, limit: number, city?: string): Promise<ProductSummary[]>;
  /** Con todas las palabras; primero los nombres que empiezan igual. */
  search(
    terms: SearchTerms,
    since: string,
    limit: number,
    /** Acepta palabras parecidas, no solo las que contienen lo escrito. */
    typos?: boolean,
    city?: string,
  ): Promise<ProductSummary[]>;
  find(id: string): Promise<{ id: string; name: string; key: string } | null>;
  /** Los que existen y se pueden mostrar. */
  many(ids: string[]): Promise<{ id: string; name: string; key: string }[]>;
  /** Último precio por tienda y ciudad, del más barato al más caro. */
  prices(id: string): Promise<PriceDetail[]>;
  /** Dónde hay precios, la que tiene más tickets primero. */
  cities(): Promise<{ city: string; tickets: number }[]>;
  /** Nombres que varias personas corrigieron igual en esa tienda. */
  corrections(store: string): Promise<{ read: string; name: string }[]>;
  /** Otros con precio comparable que traen 2 o más de `stems`, los que traen más primero. */
  candidates(
    id: string,
    stems: string[],
    limit: number,
  ): Promise<{ id: string; name: string; key: string }[]>;
  /** Por tienda y día; primero la tienda con más precios. */
  history(id: string, since: string, until: string): Promise<StoreHistory[]>;
  hasKey(key: string): Promise<boolean>;
  /** Todos los que se pueden mostrar, los más escaneados primero. */
  listed(): Promise<{ id: string; name: string; key: string }[]>;
  withBestPrice(
    rows: { id: string; name: string; key: string }[],
    since: string,
    city?: string,
  ): Promise<ProductSummary[]>;
  /** Como `prices`, para varios productos a la vez. */
  latest(ids: string[]): Promise<(StorePrice & { productId: string; storeKey: string })[]>;
}
