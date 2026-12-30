import type { ProductRepository } from '../ports/ProductRepository.js';
import { GetProductPrices } from './GetProductPrices.js';
import { SearchProducts } from './SearchProducts.js';

const repository = (): ProductRepository => ({
  popular: vi.fn(async () => []),
  search: vi.fn(async () => []),
  find: vi.fn(async () => null),
  prices: vi.fn(async () => []),
  candidates: vi.fn(async () => []),
  latest: vi.fn(async () => []),
  history: vi.fn(async () => []),
  hasKey: vi.fn(async () => false),
  categories: vi.fn(async () => []),
  inCategory: vi.fn(async () => []),
  withBestPrice: vi.fn(async () => []),
  many: vi.fn(async () => []),
  cities: vi.fn(async () => []),
  corrections: vi.fn(async () => []),
});

describe('consultas de productos', () => {
  it('busca con las palabras normalizadas y precios de los últimos 60 días', async () => {
    const repo = repository();
    await new SearchProducts(repo).execute('Jamón 1 kg', new Date('2026-03-02T12:00:00Z'));
    expect(repo.search).toHaveBeenCalledWith(
      { words: [['JAMON'], ['1000G']], prefix: 'JAMON 1 KG' },
      '2026-01-01',
      8,
    );
  });

  it('no consulta si solo hay símbolos', async () => {
    const repo = repository();
    expect(await new SearchProducts(repo).execute('__')).toEqual([]);
    expect(repo.search).not.toHaveBeenCalled();
  });

  it('da de cada parecido su mejor precio vigente y descarta lo que no se parece', async () => {
    const repo = repository();
    repo.find = vi.fn(async () => ({ id: 'a', name: 'LECHE LALA 1L', key: '1000ML LALA LECHE' }));
    repo.candidates = vi.fn(async () => [
      { id: 'b', name: 'LALA ENTERA 1L', key: '1000ML ENTERA LALA LECHE' },
      { id: 'c', name: 'LECHE LALA 2L', key: '2000ML LALA LECHE' },
    ]);
    const price = (store: string, value: number, date: string) => ({
      productId: 'b',
      storeKey: store,
      store,
      price: value,
      date,
    });
    repo.latest = vi.fn(async () => [
      price('Vieja', 10, '2025-01-01'),
      price('Ley', 27, '2026-03-01'),
    ]);
    const found = await new GetProductPrices(repo).execute('a', new Date('2026-03-02T12:00:00Z'));
    expect(repo.candidates).toHaveBeenCalledWith('a', ['LALA', 'LECH'], 50);
    expect(found.similar).toEqual([
      { id: 'b', name: 'LALA ENTERA 1L', store: 'Ley', price: 27, date: '2026-03-01' },
    ]);
  });

  it('avisa si el producto no existe', async () => {
    await expect(new GetProductPrices(repository()).execute('x')).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
