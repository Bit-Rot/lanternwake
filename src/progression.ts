
import type { Cost, Offer } from './content.ts';

export const baseUpgrades: Offer[] = [
  { id: 'open-dice', name: 'Open Dice Box', description: 'Choose your loadout and equip achievement dice.', cost: { ashes: 2 }, flag: 'dice' },
  { id: 'open-keepsakes', name: 'Open Keepsakes', description: 'Equip keepsakes earned from companions.', cost: { bones: 4 }, flag: 'keepsakes' },
  { id: 'open-broker', name: 'Summon Broker', description: 'Open the Broker’s key shop.', cost: { bones: 8 }, flag: 'broker' },
  { id: 'open-supplies', name: 'Stock Broker Supplies', description: 'Buy gifts, Ashes, Psyche, and reagents.', cost: { bones: 10, fabric: 1 }, flag: 'broker-supplies', requires: 'broker' },
  { id: 'open-trade', name: 'Open Broker Trade', description: 'Exchange fish and materials for Bones or Kudos.', cost: { bones: 12, psyche: 2 }, flag: 'broker-trade', requires: 'broker' },
  { id: 'open-altar', name: 'Awaken Altar', description: 'Buy permanent power upgrades for your runs.', cost: { bones: 12, ashes: 4 }, flag: 'altar' },
  { id: 'open-ledger', name: 'Open Delivery Ledger', description: 'Order resource parcels with Obol Points.', cost: { bones: 10, obol: 1 }, flag: 'ledger' },
  { id: 'open-garden', name: 'Prepare Garden', description: 'Open the first planting plot.', cost: { bones: 8, moly: 1 }, flag: 'garden' },
  { id: 'plot-two', name: 'Prepare Plot 2', description: 'Grow a second crop alongside the first.', cost: { psyche: 4, nightshade: 1 }, flag: 'plot-2', requires: 'garden' },
  { id: 'plot-three', name: 'Prepare Plot 3', description: 'Add a third planting plot.', cost: { psyche: 10, lotus: 3 }, flag: 'plot-3', requires: 'plot-2' },
  { id: 'plot-four', name: 'Prepare Plot 4', description: 'Add the final planting plot.', cost: { psyche: 15, wheat: 2, moon: 1 }, flag: 'plot-4', requires: 'plot-3' },
  { id: 'open-familiar', name: 'Open Familiar Perch', description: 'Meet and train Biscuit.', cost: { bones: 15, lotus: 1 }, flag: 'familiar' },
  { id: 'open-decorator', name: 'Open Decorator', description: 'Spend Kudos on outpost decorations.', cost: { bones: 15, gemstones: 1 }, flag: 'decorator' },
];

export const stationUpgrades = Object.fromEntries(
  baseUpgrades.filter(offer => offer.id.startsWith('open-'))
    .map(offer => [offer.flag!, offer]),
) as Record<string, Offer | undefined>;

export function isStationOpen(flags: readonly string[], station: string): boolean {
  return !stationUpgrades[station] || flags.includes(station);
}

export function gardenSlots(flags: readonly string[]): number {
  if (!flags.includes('garden')) return 0;
  if (!flags.includes('plot-2')) return 1;
  if (!flags.includes('plot-3')) return 2;
  return flags.includes('plot-4') ? 4 : 3;
}

type Power = { name: string; description: string; values: readonly number[]; costs: readonly Cost[]; glyph: string };
export const powers = {
  recovery: { name: 'Afterglow', description: 'Health restored after each battle.', values: [0, 1, 2, 3],
    costs: [{ ashes: 3 }, { ashes: 8, psyche: 4 }, { ashes: 14, moon: 1 }], glyph: '♥' },
  rerolls: { name: 'Second Cast', description: 'Rerolls available each battle. The simulator uses them on blanks.', values: [0, 1, 2],
    costs: [{ psyche: 5, ashes: 3 }, { psyche: 12, moon: 1 }], glyph: '⟳' },
  uncommon: { name: 'Keen Eye', description: 'Extra chance for 4-cell Uncommon finds.', values: [0, 10, 20, 30],
    costs: [{ ashes: 5, psyche: 2 }, { ashes: 10, psyche: 5 }, { ashes: 16, moon: 1 }], glyph: '◇' },
  rare: { name: 'Treasure Sense', description: 'Extra chance for 5–6-cell Rare finds.', values: [0, 2, 4, 6],
    costs: [{ cinder: 1, ashes: 6 }, { moon: 1, psyche: 8 }, { moon: 2, star: 1 }], glyph: '◆' },
  dice: { name: 'Wider Hand', description: 'Dice you can equip for each run.', values: [3, 4, 5],
    costs: [{ ashes: 4, psyche: 2 }, { ashes: 10, cinder: 1 }], glyph: '⚄' },
  relic: { name: 'Curio Draw', description: 'Begin each run with a random starter relic.', values: [0, 1],
    costs: [{ fabric: 2, moon: 2 }], glyph: '✦' },
  imprints: { name: 'Press Memory', description: 'Imprint offers shown after each battle.', values: [1, 2, 3],
    costs: [{ ashes: 5, fabric: 1 }, { ashes: 10, moon: 1 }], glyph: '▤' },
} as const satisfies Record<string, Power>;
export type PowerId = keyof typeof powers;
export const powerIds = Object.keys(powers) as PowerId[];
export type PowerRanks = Partial<Record<PowerId, number>>;

export function powerValue(ranks: PowerRanks, id: PowerId): number {
  return powers[id].values[ranks[id] ?? 0];
}
export function powerLabel(id: PowerId, value: number): string {
  if (id === 'relic') return value ? 'Random relic' : 'None';
  if (id === 'uncommon' || id === 'rare') return '+' + value + '%';
  return String(value);
}

export const starterRelics = [
  { id: 'brass-charm', name: 'Brass Charm', resource: 'bones', amount: 8 },
  { id: 'wick-pin', name: 'Wick Pin', resource: 'ashes', amount: 2 },
  { id: 'shell-eye', name: 'Shell Eye', resource: 'psyche', amount: 2 },
] as const;
export const imprints = ['Hammered Edge', 'Glass Ward', 'Quickstep', 'Second Wind', 'Bramble Seal', 'Moon Mark'];
