/** Lo que comparten los datos normales y los sucios. */
import { createHash } from 'node:crypto';

/** El «hoy» del seed. Fijo, para que cada corrida dé exactamente lo mismo. */
export const HOY = '2026-12-30';
export const AHORA = new Date(`${HOY}T17:00:00Z`);

export interface Renglon {
  name: string;
  quantity: number;
  unitPrice: number;
  regularPrice: number | null;
  total: number;
  needsReview: boolean;
}

export interface Envio {
  /** Es el `clientId`: repetirlo desde el mismo teléfono no duplica. */
  id: string;
  /** 1 a 30. */
  usuario: number;
  tienda: string | null;
  /** Días antes de HOY en que se guardó. */
  hace: number;
  /** Fecha impresa, si no es la del día en que se guardó. */
  fecha?: string | null;
  renglones: Renglon[];
}

/** Token ficticio de un teléfono del seed; solo sirve en la base local. */
export const tokenDe = (usuario: number) =>
  createHash('sha256')
    .update(`comprecio-seed:usuario-${String(usuario).padStart(2, '0')}`)
    .digest('base64url');

/** El id de un producto creado por el seed sale de su clave: su ruta no cambia entre corridas. */
export const idDe = (clave: string) =>
  `seed-${createHash('sha256').update(clave).digest('hex').slice(0, 12)}`;

/** Azar con semilla fija (mulberry32). */
export function azar(semilla: number) {
  let estado = semilla;
  const numero = () => {
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    numero,
    entre: (min: number, max: number) => min + numero() * (max - min),
    elige: <T>(lista: T[]) => lista[Math.floor(numero() * lista.length)]!,
  };
}
