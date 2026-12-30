import { hashDeviceToken } from './deviceToken.js';
import { toNewTicket, type ScannedTicket } from './ticket.js';

const now = new Date('2026-03-10T18:00:00Z');
const scanned = (values: Partial<ScannedTicket>): ScannedTicket => ({
  clientId: 'a',
  store: 'Súper',
  date: null,
  savedAt: now,
  total: null,
  items: [],
  ...values,
});

describe('día del ticket', () => {
  it('usa la fecha impresa sin correrla', () => {
    expect(toNewTicket(scanned({ date: '2026-03-01' }), now).day).toBe('2026-03-01');
  });

  it('sin fecha usa el día de Mazatlán en que se guardó', () => {
    const savedAt = new Date('2026-03-01T03:00:00Z');
    expect(toNewTicket(scanned({ savedAt }), now).day).toBe('2026-02-28');
  });

  it('una fecha un día posterior al guardado cuenta el día en que se guardó', () => {
    expect(toNewTicket(scanned({ date: '2026-03-11' }), now)).toMatchObject({
      day: '2026-03-10',
      purchasedAt: '2026-03-11',
    });
  });

  it('a medianoche en Cancún acepta la fecha de hoy, aunque en Mazatlán sea ayer', () => {
    // 00:30 del 30 en Cancún son las 22:30 del 29 en Mazatlán.
    const savedAt = new Date('2026-12-30T05:30:00Z');
    const day = (date: string) => toNewTicket(scanned({ date, savedAt }), savedAt).day;
    expect(day('2026-12-30')).toBe('2026-12-30');
    expect(day('2026-12-31')).toBe('2026-12-29');
  });

  it('no acepta fechas ni relojes del futuro', () => {
    const ticket = toNewTicket(
      scanned({ date: '2029-01-01', savedAt: new Date('2030-01-01T00:00:00Z') }),
      now,
    );
    expect(ticket).toMatchObject({ day: '2026-03-10', savedAt: now, purchasedAt: '2029-01-01' });
  });
});

describe('token del teléfono', () => {
  it('solo acepta 43 caracteres base64url y entrega su huella', () => {
    expect(hashDeviceToken('a'.repeat(43))).toMatch(/^[0-9a-f]{64}$/);
    for (const bad of [undefined, '', 'a'.repeat(42), `${'a'.repeat(42)}=`]) {
      expect(() => hashDeviceToken(bad)).toThrow(expect.objectContaining({ statusCode: 401 }));
    }
  });
});
