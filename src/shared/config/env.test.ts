import { localDatabaseUrl, parseEnv } from './env.js';

describe('variables de entorno', () => {
  it('en local no necesita nada', () => {
    expect(parseEnv({})).toEqual({
      environment: 'local',
      port: 4000,
      databaseUrl: localDatabaseUrl('comprecio'),
      trustedOrigins: ['http://localhost:3000', 'http://localhost:3005'],
    });
  });

  it('fuera de local exige base y frontend con un mensaje claro', () => {
    expect(() => parseEnv({ COMPRECIO_ENV: 'production' })).toThrow('DATABASE_URL, FRONTEND_URL');
  });
});
