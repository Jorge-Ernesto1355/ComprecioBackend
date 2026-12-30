/** Avisa cuando hay muchos errores seguidos. Un error suelto solo queda en el registro. */
const WINDOW_MS = 5 * 60_000;
const LIMIT = 10;
/** No repite el mismo aviso cada minuto. */
const QUIET_MS = 30 * 60_000;

export function errorAlarm(notify: (count: number) => void, now = Date.now) {
  let recent: number[] = [];
  let quietUntil = 0;
  return () => {
    const at = now();
    recent = [...recent.filter((time) => at - time < WINDOW_MS), at];
    if (recent.length < LIMIT || at < quietUntil) return;
    quietUntil = at + QUIET_MS;
    notify(recent.length);
  };
}

/** Al registro siempre y, si se configuró, a una dirección (Slack, por ejemplo). Sin datos de nadie. */
export function notifier(webhook: string | undefined, send: typeof fetch = fetch) {
  return (count: number) => {
    const text = `Comprecio: ${count} errores del servidor en 5 minutos`;
    console.error(JSON.stringify({ type: 'alert', count }));
    if (!webhook) return;
    send(webhook, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(5000),
    }).catch(() => console.error(JSON.stringify({ type: 'alert-failed' })));
  };
}
