import type { Role } from '@/modules/accounts/domain/account.js';

/** Por qué se reporta un precio. */
export const REASONS = ['precio', 'producto', 'vencida', 'ofensivo'] as const;
export type Reason = (typeof REASONS)[number];

/**
 * - `hide-price`: ese precio deja de compararse.
 * - `hide-product`: el producto no aparece en búsquedas ni categorías.
 * - `mute-source`: además, nada de quien subió ese precio cuenta, ni lo que suba después.
 * - `dismiss`: el reporte no procede.
 */
export const ACTIONS = ['hide-price', 'hide-product', 'mute-source', 'dismiss'] as const;
export type ActionKind = (typeof ACTIONS)[number];

/** Dejar fuera a una persona pesa más que ocultar un precio: hacerlo y deshacerlo pide ADMIN. */
export const roleFor = (kind: ActionKind): Role => (kind === 'mute-source' ? 'ADMIN' : 'MODERATOR');
