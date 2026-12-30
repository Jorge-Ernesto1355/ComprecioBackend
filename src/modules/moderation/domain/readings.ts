/** ¿Una cadena cambió su ticket? Se nota porque sus lecturas dejan de cuadrar. */

/** Lo de ahora contra lo de antes. */
export const NOW_DAYS = 14;
export const BEFORE_DAYS = 90;
/** Con menos tickets, un par de fotos malas parecerían un cambio de formato. */
const MIN_TICKETS = 20;
/** Cuántos puntos debe bajar para avisar. */
const DROP = 20;

export interface ReadingCount {
  store: string;
  now: number;
  nowMatched: number;
  before: number;
  beforeMatched: number;
}

const rate = (matched: number, all: number) => (all ? Math.round((matched / all) * 100) : null);

export function readingHealth(counts: ReadingCount[]) {
  return counts
    .map(({ store, now, nowMatched, before, beforeMatched }) => {
      const [current, usual] = [rate(nowMatched, now), rate(beforeMatched, before)];
      const enough = now >= MIN_TICKETS && before >= MIN_TICKETS;
      return {
        store,
        tickets: now,
        current,
        usual,
        dropped: enough && usual! - current! >= DROP,
      };
    })
    .sort((a, b) => Number(b.dropped) - Number(a.dropped) || b.tickets - a.tickets);
}
