import type { SearchTerms } from '../../domain/normalize.js';
import type { ProductSummary, StoreHistory, StorePrice } from '../../domain/product.js';

export interface ProductRepository {
  /** Los más escaneados por tickets distintos. `since` limita el mejor precio. */
  popular(since: string, limit: number): Promise<ProductSummary[]>;
  /** Con todas las palabras; primero los nombres que empiezan igual. */
  search(
    terms: SearchTerms,
    since: string,
    limit: number,
    /** Acepta palabras parecidas, no solo las que contienen lo escrito. */
    typos?: boolean,
  ): Promise<ProductSummary[]>;
  find(id: string): Promise<{ id: string; name: string; key: string } | null>;
  /** Último precio por tienda, del más barato al más caro. */
  prices(id: string): Promise<StorePrice[]>;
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
  ): Promise<ProductSummary[]>;
  /** Como `prices`, para varios productos a la vez. */
  latest(ids: string[]): Promise<(Omit<StorePrice, 'offer' | 'promo'> & { productId: string })[]>;
}
