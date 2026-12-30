import { localDatabaseUrl, parseEnv } from './env.js';

describe('datos de prueba en producción', () => {
  const start = (DATABASE_URL: string) => () =>
    parseEnv({
      COMPRECIO_ENV: 'production',
      DATABASE_URL,
      FRONTEND_URL: 'https://comprecio.example',
    });

  it('no arranca con una base local, de pruebas o de las rondas', () => {
    expect(start('postgresql://u@localhost:5440/comprecio')).toThrow('pruebas');
    expect(start('postgresql://u@db.example/comprecio_rondas_test')).toThrow('pruebas');
    expect(start('postgresql://u@db.example/comprecio')).not.toThrow();
  });
});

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
