import { errorAlarm, notifier } from './alert.js';

describe('alerta de errores', () => {
  it('avisa una vez a los 10 errores en 5 minutos y vuelve a avisar media hora después', () => {
    let at = 0;
    const notify = vi.fn();
    const failed = errorAlarm(notify, () => at);
    for (let i = 0; i < 9; i += 1) failed();
    expect(notify).not.toHaveBeenCalled();
    failed();
    failed();
    expect(notify).toHaveBeenCalledTimes(1);
    at = 31 * 60_000;
    for (let i = 0; i < 10; i += 1) failed();
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it('errores espaciados no son alarma', () => {
    let at = 0;
    const notify = vi.fn();
    const failed = errorAlarm(notify, () => at);
    for (let i = 0; i < 50; i += 1) {
      at += 60_000;
      failed();
    }
    expect(notify).not.toHaveBeenCalled();
  });

  it('un destino caído no tira el servidor, y solo recibe el conteo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const send = vi.fn(async () => Promise.reject(new Error('caído')));
    notifier('https://avisos.test/x', send as unknown as typeof fetch)(12);
    await new Promise((resolve) => setTimeout(resolve));
    const [, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.body).toBe('{"text":"Comprecio: 12 errores del servidor en 5 minutos"}');
  });
});
