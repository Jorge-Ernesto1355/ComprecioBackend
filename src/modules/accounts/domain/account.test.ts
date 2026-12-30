import { ScryptHasher } from '../infrastructure/ScryptHasher.js';
import { authorize, hashRecoveryCode, newRecoveryCode, type Session } from './account.js';

const now = new Date('2026-12-30T18:00:00Z');
const session = (extra: Partial<Session> = {}): Session => ({
  accountId: 'a',
  username: 'ana',
  role: 'MODERATOR',
  createdAt: now,
  blocked: false,
  signedInAt: now,
  ...extra,
});

describe('permisos', () => {
  it('un rol mayor también puede lo del menor', () => {
    expect(authorize(session({ role: 'ADMIN' }), 'MODERATOR', now).username).toBe('ana');
    expect(authorize(session(), 'MODERATOR', now).username).toBe('ana');
  });

  it.each([
    ['sin cuenta', null, 401],
    ['bloqueada', session({ blocked: true }), 401],
    ['sin permiso', session({ role: 'USER' }), 403],
    ['sesión vencida', session({ signedInAt: new Date('2026-12-30T05:59:00Z') }), 401],
    ['nunca entró', session({ signedInAt: null }), 401],
  ])('%s: no pasa', (_, who, statusCode) =>
    expect(() => authorize(who, 'MODERATOR', now)).toThrow(expect.objectContaining({ statusCode })),
  );
});

describe('código de recuperación', () => {
  it('es distinto cada vez y se acepta en minúsculas o sin guiones', () => {
    const code = newRecoveryCode();
    expect(code).toMatch(/^([A-HJKMNP-Z2-9]{5}-){3}[A-HJKMNP-Z2-9]{5}$/);
    expect(newRecoveryCode()).not.toBe(code);
    expect(hashRecoveryCode(code.toLowerCase().replaceAll('-', ' '))).toBe(hashRecoveryCode(code));
  });
});

describe('contraseñas', () => {
  const hasher = new ScryptHasher();

  it('comprueba la correcta, con cualquier forma de escribir el acento', async () => {
    const hash = await hasher.hash('canción segura');
    expect(hash).not.toContain('segura');
    expect(await hasher.hash('canción segura')).not.toBe(hash);
    expect(await hasher.verify('canción segura'.normalize('NFD'), hash)).toBe(true);
    expect(await hasher.verify('cancion segura', hash)).toBe(false);
    expect(await hasher.verify('canción segura', null)).toBe(false);
  });
});
