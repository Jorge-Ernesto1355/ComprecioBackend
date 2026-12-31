import { createHash } from 'node:crypto';
import type { HomeRepository } from '../ports/HomeRepository.js';
import { GetHome } from './GetHome.js';
import { SaveTicket } from './SaveTicket.js';

const token = 'b'.repeat(43);
const hash = createHash('sha256').update(token).digest('hex');

describe('casos de uso de tickets', () => {
  it('guarda con la huella, no con el token', async () => {
    const save = vi.fn(async () => ({ id: '1', created: true }));
    await new SaveTicket({ save }).execute(token, {
      clientId: 'c',
      store: null,
      date: null,
      savedAt: new Date(),
      total: 1,
      items: [],
    });
    expect(save).toHaveBeenCalledWith(hash, expect.objectContaining({ storeKey: null }));
  });

  it('el inicio pide el mes de Mazatlán, 90 días de promedios y 60 de precios', async () => {
    const repository: HomeRepository = {
      month: vi.fn(async () => ({ spent: 0, tickets: 0, items: [] })),
      monthBounds: vi.fn(async () => ({ firstMonth: null, lastMonth: null })),
      purchases: vi.fn(async () => []),
      offers: vi.fn(async () => []),
      contributions: vi.fn(),
      review: vi.fn(),
      usual: vi.fn(),
    };
    const home = await new GetHome(repository).execute(token, new Date('2026-04-01T03:00:00Z'));
    expect(repository.month).toHaveBeenCalledWith(hash, {
      start: '2026-03-01',
      end: '2026-04-01',
      averagesSince: '2025-12-31',
    });
    expect(repository.offers).toHaveBeenCalledWith(hash, '2026-01-30');
    expect(repository.monthBounds).toHaveBeenCalledWith(hash, '2026-03-01', '2026-03-31');
    expect(home).toEqual({
      month: { start: '2026-03-01', spent: 0, tickets: 0, saved: null, comparedItems: 0 },
      firstMonth: null,
      lastMonth: null,
      mostBought: [],
      cheapestIn: [],
    });
  });

  it('un mes pasado cuenta los promedios desde su día 1 y el futuro se rechaza', async () => {
    const repository: HomeRepository = {
      month: vi.fn(async () => ({ spent: 0, tickets: 0, items: [] })),
      monthBounds: vi.fn(),
      purchases: vi.fn(),
      offers: vi.fn(),
      contributions: vi.fn(),
      review: vi.fn(),
      usual: vi.fn(),
    };
    const home = new GetHome(repository);
    const now = new Date('2026-04-01T03:00:00Z'); // 31 de marzo en Mazatlán
    await home.month(token, '2026-01', now);
    expect(repository.month).toHaveBeenLastCalledWith(hash, {
      start: '2026-01-01',
      end: '2026-02-01',
      averagesSince: '2025-10-03',
    });
    // El mes en curso da lo mismo que en el inicio.
    await home.month(token, '2026-03', now);
    expect(repository.month).toHaveBeenLastCalledWith(hash, {
      start: '2026-03-01',
      end: '2026-04-01',
      averagesSince: '2025-12-31',
    });
    await expect(home.month(token, '2026-04', now)).rejects.toMatchObject({ statusCode: 400 });
  });
});
