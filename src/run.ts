import type { INodeContext } from './types.js';

/**
 * The market of the run this step belongs to, or `null` when the run is global.
 *
 * A node that reads and writes per market asks this before it falls back to a
 * market fixed elsewhere, such as in its credential: one workflow then serves
 * every market it is started for.
 *
 * ```ts
 * const market = nodeSetting || runMarket(ctx) || credentialMarket;
 * ```
 *
 * `null` on an engine that does not say, which is what every node saw before it
 * could ask; a blank code counts as none.
 */
export function runMarket(ctx: Pick<INodeContext, 'run'>): string | null {
  const market = ctx.run?.market;
  if (typeof market !== 'string') return null;
  const code = market.trim();
  return code === '' ? null : code;
}
