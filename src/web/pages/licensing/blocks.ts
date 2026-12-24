// The blocks of the licensing rounds, one row for each terrain, and which of them the filters leave.
import { oncePer } from '../../../shared/once.ts';
import type { RecordOf, Site } from '../../lib/site.ts';

type Block = RecordOf<'blocks'>;

export interface TerrainRow {
  id: string;
  round: string;
  terrain: string;
  /** What the record says of them: "Offered in the 2026 round". */
  status: string;
  blocks: readonly Pick<Block, 'id' | 'name' | 'note'>[];
}

/** Every terrain, the one with the most blocks first. */
export const terrainsOf = oncePer((site: Site): readonly string[] => {
  const counts = new Map<string, number>();
  for (const { terrain } of site.blocks) counts.set(terrain, (counts.get(terrain) ?? 0) + 1);
  return [...counts]
    .sort(([a, most], [b, count]) => count - most || a.localeCompare(b, 'en'))
    .map(([terrain]) => terrain);
});

/** The blocks in rows: the newest round first, then by terrain. */
export function toRows(site: Site, blocks: readonly Block[]): TerrainRow[] {
  const rows = new Map<string, TerrainRow & { blocks: TerrainRow['blocks'][number][] }>();
  for (const { id, name, note, round, terrain, status } of blocks) {
    const key = [round, terrain, status].join(', ');
    const row = rows.get(key) ?? { id: key, round, terrain, status, blocks: [] };
    row.blocks.push({ id, name, ...(note ? { note } : {}) });
    rows.set(key, row);
  }
  const order = terrainsOf(site);
  return [...rows.values()].sort(
    (a, b) =>
      b.round.localeCompare(a.round, 'en') || order.indexOf(a.terrain) - order.indexOf(b.terrain),
  );
}

/** "PPL2A-127" and "2a127" both name PPL 2A127. */
const tight = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** True when a block has these words in its name, or is in a terrain that has them. */
export function hasWords({ name, terrain }: Block, typed: string): boolean {
  const words = tight(typed);
  return [name, terrain].some((text) => tight(text).includes(words));
}
