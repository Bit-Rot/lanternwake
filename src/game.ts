
import {
  broker, crops, decorations, deliveries, dice, familiar, fishId, fishValues, items, keys, kudosTrade, people,
  goals, rituals, zones, type Cost, type Goal, type KeyId, type Offer, type Outcome, type PersonId, type Zone,
} from './content.ts';
import {
  insert, move, stackAt, startingBackpackCapacity, transferAll, validGrid,
  type BackpackCapacity, type Grids, type Place, type Rotation, type Transfer,
} from './inventory.ts';
import { bundleFinds, bundleId, chooseShape, difficulties, findSpec, type Difficulty } from './finds.ts';
import { baseUpgrades, gardenSlots, imprints, isStationOpen, powers, powerLabel, powerValue, starterRelics,
  type PowerId, type PowerRanks } from './progression.ts';

export const saveKey = 'lanternwake-progress-v1';
export const outcomeLabels: Record<Outcome, string> = { bad: 'Bad run', okay: 'Okay run', success: 'Successful run' };
const depth: Record<Outcome, number> = { bad: 1, okay: 2, success: 4 };
const regionPools: readonly (readonly [Zone, Zone])[] = [
  ['verge', 'city'], ['brine', 'reef'], ['meadow', 'heights'], ['crypt', 'summit'],
];
type RegionMix = 0 | 1;
export const keyOffers = broker.filter(offer => keys.some(key => offer.id === 'buy-' + key.id));
export const supplyOffers = broker.filter(offer => !keyOffers.includes(offer));
const offerById = Object.fromEntries([...broker, ...rituals, ...familiar, ...decorations, ...deliveries, ...baseUpgrades].map(offer => [offer.id, offer]));
const stationOffers: [string, Offer[]][] = [
  ['broker', keyOffers], ['broker-supplies', supplyOffers], ['familiar', familiar],
  ['decorator', decorations], ['ledger', deliveries],
];
const offerStations = Object.fromEntries(stationOffers.flatMap(([station, offers]) => offers.map(offer => [offer.id, station])));
const knownFlags = new Set(Object.values(offerById).flatMap(offer => offer.flag ? [offer.flag] : []));
const knownGoals = Object.keys(goals) as Goal[];
const statelessRewards = [
  'Olympian blessing', 'Hermes blessing', 'Centaur Heart', 'Die Reforge', 'Rival Offer', 'Moon Gift',
  'Gold Crowns', 'Path of Stars', 'Pom of Power', 'Soul Tonic',
];

type Plant = { crop: string; ready: number };
type Parcel = { offer: string; ready: number };
const initialStats = { successes: 0, deaths: 0, keysUsed: 0, scrapped: 0, largeScrapped: 0, harvests: 0, deliveries: 0, altarRanks: 0 };
type RelicId = typeof starterRelics[number]['id'];
type Battle = { health: number; healed: number; rerolled: number; imprints: string[] };
type Expedition = {
  outcome: Outcome;
  difficulty: Difficulty;
  stop: number;
  stops: string[][];
  eventKey: KeyId | null;
  dice: { id: string; face: string }[];
  keepsake: string | null;
  temporary: string;
  power?: { recovery: number; rerolls: number; imprints: number; relic: RelicId | null };
  battle?: Battle;
};
export type Game = {
  version: 3;
  seed: number;
  backpackCapacity: BackpackCapacity;
  grids: Grids;
  resources: Record<string, number>;
  clears: Difficulty[];
  trips: number;
  hearts: Record<PersonId, number>;
  equipped: string[];
  keepsake: string | null;
  flags: string[];
  achievements: Goal[];
  powers: PowerRanks;
  stats: typeof initialStats;
  garden: (Plant | null)[];
  parcel: Parcel | null;
  pending: Expedition | null;
};
export type Action =
  | { type: 'move'; from: Place; to: Place; rotation?: Rotation }
  | ({ type: 'transfer-all' } & Transfer)
  | { type: 'save-dice'; ids: readonly string[] }
  | { type: 'offer' | 'fish' | 'kudos' | 'equip-keepsake'; id: string }
  | { type: 'upgrade-power'; id: PowerId }
  | { type: 'gift'; person: PersonId }
  | { type: 'plant'; slot: number; seed: string }
  | { type: 'harvest'; slot: number }
  | { type: 'collect-parcel' }
  | { type: 'depart'; outcome: Outcome; difficulty: Difficulty }
  | { type: 'advance'; discard: boolean }
  | { type: 'scrap'; at?: Place }
  | { type: 'expand-pack' };
export type Result = { state: Game; message: string; ok: boolean };

export function newGame(seed = crypto.getRandomValues(new Uint32Array(1))[0]): Game {
  return {
    version: 3, seed, backpackCapacity: startingBackpackCapacity, grids: { backpack: [], loot: [] },
    resources: { bones: 42, ashes: 5, psyche: 3, nectar: 1, 'nightshade-seed': 1 }, clears: [],
    trips: 0,
    hearts: { vesper: 0, ivo: 0, mara: 0 }, equipped: dice.slice(0, powerValue({}, 'dice')).map(die => die.id),
    keepsake: null, flags: [], achievements: [], powers: {}, stats: { ...initialStats },
    garden: [null, null, null, null], parcel: null, pending: null,
  };
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function validLoadout(ids: readonly string[], achievements: readonly Goal[], capacity: number): boolean {
  return ids.length === capacity && new Set(ids).size === capacity && ids.every(id =>
    dice.some(die => die.id === id && (!('goal' in die) || achievements.includes(die.goal))));
}

type LegacyStack = { id: string; amount: number };
type LegacyTwo = Omit<Game, 'version' | 'powers' | 'stats'> & {
  version: 2;
  sigils: Record<string, { rank: number; active: boolean }>;
  grasp: number;
};
type LegacyOne = Omit<LegacyTwo, 'version' | 'backpackCapacity' | 'grids' | 'resources' | 'clears' | 'pending'> & {
  version: 1;
  grids: Record<'backpack' | 'stash' | 'loot', LegacyStack[]>;
  pending: Omit<Expedition, 'difficulty' | 'stop' | 'stops'> | null;
};
function migrateLegacyGrids(old: LegacyOne): LegacyTwo | null {
  const next: LegacyTwo = {
    ...old, version: 2, backpackCapacity: startingBackpackCapacity, grids: { backpack: [], loot: [] },
    resources: {}, clears: old.achievements.includes('clear') ? ['early'] : [],
    pending: old.pending ? { ...old.pending, difficulty: 'early', stop: 0, stops: [[]] } : null,
  };
  for (const stack of [...old.grids.backpack, ...old.grids.stash, ...old.grids.loot]) {
    if (!Object.hasOwn(items, stack.id) || !isCount(stack.amount) || stack.amount === 0) return null;
    if (items[stack.id].kind === 'key') {
      if (stack.amount !== 1 || next.grids.backpack.some(item => item.id === stack.id) ||
          !insert(next.grids.backpack, 'backpack', stack.id)) return null;
    } else next.resources[stack.id] = (next.resources[stack.id] ?? 0) + stack.amount;
  }
  return next;
}

const legacySigilCosts: Record<string, Cost> = {
  ember: { ashes: 4 }, bounty: { ashes: 6, cinder: 1 }, echo: { ashes: 8, darkness: 1 },
};
function migrateLegacyProgress(old: LegacyTwo): Game | null {
  const { sigils, grasp, ...rest } = old;
  if (!isCount(grasp) || grasp < 2 || grasp > 6 || !sigils || Array.isArray(sigils)) return null;
  const resources = { ...old.resources };
  const refund = (id: string, amount: number) => { resources[id] = (resources[id] ?? 0) + amount; };
  for (const [id, sigil] of Object.entries(sigils)) {
    if (!Object.hasOwn(legacySigilCosts, id) || !isCount(sigil?.rank) || sigil.rank < 1 || sigil.rank > 3) return null;
    for (const [resource, amount] of Object.entries(legacySigilCosts[id])) refund(resource, amount);
    if (sigil.rank > 1) refund('moon', sigil.rank * (sigil.rank - 1) / 2);
  }
  if (grasp > 2) refund('psyche', grasp * (grasp - 1) - 2);
  const next: Game = {
    ...rest, version: 3, resources, powers: { dice: 2 }, garden: [...old.garden, null],
    flags: [...new Set([...old.flags, ...baseUpgrades.filter(offer => offer.flag !== 'plot-4').map(offer => offer.flag!)])],
    stats: { ...initialStats, successes: old.clears.length },
  };
  checkAchievements(next);
  return next;
}

export function decode(raw: string | null): Game | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Game | LegacyOne | LegacyTwo | null;
    const old = parsed?.version === 1 ? migrateLegacyGrids(parsed) : parsed;
    const save = old?.version === 2 ? migrateLegacyProgress(old) : old;
    if (!save || save.version !== 3) return null;
    if (![24, 30, 36].includes(save.backpackCapacity) ||
        !isCount(save.seed) ||
        !isCount(save.trips) ||
        !save.grids || !validGrid(save.grids.backpack, 'backpack', save.backpackCapacity) ||
        !validGrid(save.grids.loot, 'loot', save.backpackCapacity) ||
        !save.resources || Array.isArray(save.resources) || Object.entries(save.resources).some(([id, count]) =>
          !Object.hasOwn(items, id) || items[id].kind === 'key' || !isCount(count)) ||
        !Array.isArray(save.clears) || save.clears.some(id => !Object.hasOwn(difficulties, id)) ||
        !people.every(person => isCount(save.hearts?.[person.id]) && save.hearts[person.id] <= 3) ||
        !Array.isArray(save.equipped) ||
        (save.keepsake !== null && !people.some(person => person.keepsake === save.keepsake)) ||
        !Array.isArray(save.flags) || !save.flags.every(flag => knownFlags.has(flag)) ||
        !Array.isArray(save.achievements) || !save.achievements.every(goal => knownGoals.includes(goal)) ||
        !save.powers || Array.isArray(save.powers) || Object.entries(save.powers).some(([id, rank]) =>
          !Object.hasOwn(powers, id) || !isCount(rank) || rank > powers[id as PowerId].costs.length) ||
        !validLoadout(save.equipped, save.achievements, powerValue(save.powers, 'dice')) ||
        !save.stats || !Object.keys(initialStats).every(id => isCount(save.stats[id as keyof typeof initialStats])) ||
        baseUpgrades.some(offer => offer.requires && save.flags.includes(offer.flag!) && !save.flags.includes(offer.requires)) ||
        !Array.isArray(save.garden) || save.garden.length !== 4 ||
        save.garden.some(plant => plant !== null && (!crops.some(crop => crop.crop === plant.crop) || !isCount(plant.ready))) ||
        (save.parcel !== null && (!deliveries.some(offer => offer.id === save.parcel?.offer) || !isCount(save.parcel.ready)))) return null;
    if (save.pending !== null) {
      const run = save.pending;
      if (!run || !Object.hasOwn(depth, run.outcome) ||
          (run.eventKey !== null && !keys.some(key => key.id === run.eventKey)) ||
          !Object.hasOwn(difficulties, run.difficulty) || !isCount(run.stop) ||
          !Array.isArray(run.stops) || run.stops.length > 11 || run.stop >= run.stops.length ||
          !run.stops.every(stop => Array.isArray(stop) && stop.length <= 3 && stop.every(id => typeof id === 'string' && findSpec(id))) ||
          !Array.isArray(run.dice) || !validLoadout(run.dice.map(roll => roll.id), save.achievements, powerValue(save.powers, 'dice')) ||
          !run.dice.every(roll => dice.some(die =>
            die.id === roll.id && die.faces.some(face => face === roll.face))) ||
          typeof run.temporary !== 'string' ||
          (run.power && (!powers.recovery.values.some(value => value === run.power!.recovery) ||
            !powers.rerolls.values.some(value => value === run.power!.rerolls) ||
            !powers.imprints.values.some(value => value === run.power!.imprints) ||
            (run.power.relic !== null && !starterRelics.some(relic => relic.id === run.power!.relic)) ||
            !run.battle || !isCount(run.battle.health) || run.battle.health > 20 ||
            !isCount(run.battle.healed) || run.battle.healed > run.power.recovery ||
            !isCount(run.battle.rerolled) || run.battle.rerolled > run.power.rerolls ||
            !Array.isArray(run.battle.imprints) || run.battle.imprints.length !== (run.battle.health ? run.power.imprints : 0) ||
            !run.battle.imprints.every(imprint => imprints.includes(imprint))))) return null;
    } else if (save.grids.loot.length) return null;
    return save;
  } catch {
    return null;
  }
}

export type Drop = { id: string; amount: number };
function drop(list: Drop[], id: string, amount = 1): void {
  const existing = list.find(entry => entry.id === id);
  if (existing) existing.amount += amount;
  else list.push({ id, amount });
}
function random(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(value ^ value >>> 15, value | 1);
    mixed ^= mixed + Math.imul(mixed ^ mixed >>> 7, mixed | 61);
    return ((mixed ^ mixed >>> 14) >>> 0) / 4294967296;
  };
}

function expeditionRegions(outcome: Outcome, mix: RegionMix) {
  return regionPools.slice(0, depth[outcome]).map((pair, index) => pair[(mix + index) % 2]);
}

export function regionDrops(mix: RegionMix, outcome: Outcome, index: number, flags: readonly string[]): Drop[] {
  const count = depth[outcome];
  const regions = expeditionRegions(outcome, mix);
  const [first, second] = regions;
  const farthest = regions[regions.length - 1];
  const list: Drop[] = [
    { id: 'bones', amount: [0, 12, 23, 0, 38][count] },
    { id: 'ashes', amount: count + 2 },
    { id: 'psyche', amount: count + 1 },
    { id: zones[first].materials[1], amount: 1 },
  ];
  for (const [position, zone] of regions.entries()) {
    const record = zones[zone];
    drop(list, record.materials[(index + position) % record.materials.length]);
    if (count > 1 && record.trophy) drop(list, record.trophy);
  }
  if (second) {
    drop(list, 'nectar');
    drop(list, 'obol');
    drop(list, 'fabric');
    drop(list, mix === 1 ? 'rubbish' : 'gemstones');
  }
  if (outcome === 'success') {
    drop(list, 'nightmare');
    drop(list, 'star');
    drop(list, 'mystery-seed');
    if (mix === 0) drop(list, 'soot');
    if (flags.includes('wardens')) drop(list, mix === 0 ? 'entropy' : 'gigaros');
  }
  if (flags.includes('pick')) drop(list, zones[farthest].materials[0]);
  if (flags.includes('spade')) drop(list, zones[farthest].materials[2]);
  if (flags.includes('tablet')) drop(list, 'psyche', 2);
  if (flags.includes('rod')) {
    for (const zone of regions) drop(list, fishId(zone, index % 3));
  }
  if (flags.includes('rift') && second) {
    drop(list, zones.rift.materials[index % 3]);
    if (flags.includes('rod')) drop(list, fishId('rift', index % 3));
  }
  return list;
}

function earn(state: Game, id: Goal): void {
  if (!state.achievements.includes(id)) state.achievements.push(id);
}
export function achievementProgress(state: Game, id: Goal) {
  const goal = goals[id];
  if (!('metric' in goal)) return { value: Number(state.achievements.includes(id)), target: 1 };
  const metrics = {
    ...state.stats,
    trips: state.trips,
    hearts: Object.values(state.hearts).reduce((total, hearts) => total + hearts, 0),
    mid: Number(state.clears.includes('mid')),
    hard: Number(state.clears.includes('hard')),
  };
  return { value: Math.min(metrics[goal.metric], goal.target), target: goal.target };
}
function checkAchievements(state: Game) {
  for (const id of knownGoals) {
    if (!('metric' in goals[id])) continue;
    const { value, target } = achievementProgress(state, id);
    if (value === target) earn(state, id);
  }
}

export function unlocked(state: Game, difficulty: Difficulty): boolean {
  return difficulty === 'early' || state.clears.includes(difficulty === 'mid' ? 'early' : 'mid');
}

const expansions: readonly { from: BackpackCapacity; to: BackpackCapacity; clear: Difficulty; cost: Cost }[] = [
  { from: 24, to: 30, clear: 'early', cost: { bones: 24, silver: 9, cinder: 1 } },
  { from: 30, to: 36, clear: 'mid', cost: { bones: 42, bronze: 12, nightmare: 4 } },
];
export function packUpgrade(state: Game) {
  return expansions.find(upgrade => upgrade.from === state.backpackCapacity);
}

function loadStop(state: Game, run: Expedition) {
  state.grids.loot = [];
  if (run.stop === 1 && run.eventKey) {
    state.grids.backpack = state.grids.backpack.filter(stack => stack.id !== run.eventKey);
    earn(state, 'key');
    state.stats.keysUsed++;
  }
  if (run.power) simulateBattle(state, run);
  const offers = run.stops[run.stop].map(id => findSpec(id)!);
  offers.sort((a, b) => b.cells.length - a.cells.length);
  return offers.every(find => insert(state.grids.loot, 'loot', find.id));
}

function simulateBattle(state: Game, run: Expedition) {
  const power = run.power!;
  const randomize = random(state.seed + (state.trips + 1) * 3323 + run.stop * 7901);
  const rollFace = (id: string) => dice.find(die => die.id === id)!.faces[Math.floor(randomize() * 6)];
  let rerolled = 0;
  run.dice = state.equipped.map(id => {
    let face = rollFace(id);
    if (face === 'Blank' && rerolled < power.rerolls) {
      face = rollFace(id);
      rerolled++;
    }
    return { id, face };
  });
  const finalDefeat = run.outcome !== 'success' && run.stop === run.stops.length - 1;
  const guard = run.dice.reduce((total, die) => total + Number(die.face.match(/^Guard (\d+)$/)?.[1] ?? 0), 0);
  const pressure = 2 + 2 * Object.keys(difficulties).indexOf(run.difficulty) + Math.floor(randomize() * 4);
  const health = finalDefeat ? 0 : Math.max(1, (run.battle?.health ?? 20) - Math.max(0, pressure - guard));
  const healed = health ? Math.min(20 - health, power.recovery) : 0;
  const start = Math.floor(randomize() * imprints.length);
  run.battle = {
    health: health + healed, healed, rerolled,
    imprints: health ? Array.from({ length: power.imprints }, (_, index) => imprints[(start + index) % imprints.length]) : [],
  };
}

function depart(state: Game, outcome: Outcome, difficulty: Difficulty): string | null {
  if (!unlocked(state, difficulty)) return 'Clear the previous difficulty first.';
  const randomize = random(state.seed + (state.trips + 1) * 9973);
  const mix = randomize() < 0.5 ? 0 : 1;
  const index = Math.floor(randomize() * 3);
  const drops = regionDrops(mix, outcome, index, state.flags);
  const packed = keys.filter(key => state.grids.backpack.some(stack => stack.id === key.id));
  const event = packed.length && randomize() < 0.5 ? packed[Math.floor(randomize() * packed.length)] : null;
  const regions = expeditionRegions(outcome, mix);
  const zone = regions[regions.length - 1];
  const herb = zones[regions[0]].materials[1];
  const tier = difficulties[difficulty];
  for (const entry of drops) {
    if (['bones', 'ashes', 'psyche'].includes(entry.id)) entry.amount = Math.round(entry.amount * tier.multiplier);
  }
  if (state.flags.includes('hare')) drop(drops, herb);
  if (state.flags.includes('hare-trained')) drop(drops, 'bones', 5);
  if (state.keepsake === 'pressed-leaf') drop(drops, herb);
  if (state.keepsake === 'star-chart') drop(drops, 'psyche', 3);
  if (state.keepsake === 'copper-coin') drop(drops, 'bones', 6);
  const relic = powerValue(state.powers, 'relic') ? starterRelics[Math.floor(randomize() * starterRelics.length)] : null;
  if (relic) drop(drops, relic.resource, relic.amount);

  const rarity = { uncommon: powerValue(state.powers, 'uncommon'), rare: powerValue(state.powers, 'rare') };
  const shapeIds = Array.from({ length: tier.steps[outcome] * 2 }, () => chooseShape(difficulty, randomize, 2, rarity));
  const bundles = bundleFinds(shapeIds, Object.fromEntries(drops.map(({ id, amount }) => [id, amount])), randomize);
  const stops = Array.from({ length: tier.steps[outcome] }, (_, i) => bundles.slice(i * 2, i * 2 + 2));
  if (event) {
    const bonus: Cost = event.id === 'pass' ? { bones: 14 } : event.id === 'token' ? { [fishId(zone, 1)]: 1 } : { fabric: 2 };
    stops[1].push(bundleId(event.id === 'pass' ? chooseShape(difficulty, randomize, 4) : 0, bonus));
  }

  const run: Expedition = {
    outcome, difficulty, stop: 0, stops, eventKey: event?.id ?? null, keepsake: state.keepsake,
    dice: [],
    power: { recovery: powerValue(state.powers, 'recovery'), rerolls: powerValue(state.powers, 'rerolls'),
      imprints: powerValue(state.powers, 'imprints'), relic: relic?.id ?? null },
    temporary: statelessRewards[(state.trips + depth[outcome] - 1) % statelessRewards.length],
  };
  state.pending = run;
  return loadStop(state, run) ? null : 'These finds did not fit in the room tray.';
}

export function apply(previous: Game, action: Action): Result {
  const fail = (message: string): Result => ({ state: previous, message, ok: false });
  if (previous.pending && action.type !== 'move' && action.type !== 'transfer-all' && action.type !== 'advance') return fail('Finish the run first.');
  const state = structuredClone(previous);
  const done = (message: string): Result => {
    checkAchievements(state);
    return { state, message, ok: true };
  };
  const transact = (cost: Cost, reward: Cost = {}): string | null => {
    if (Object.entries(cost).some(([id, amount]) => (state.resources[id] ?? 0) < amount)) return 'You need more resources.';
    for (const [id, amount] of Object.entries(cost)) state.resources[id] -= amount;
    for (const [id, amount] of Object.entries(reward)) {
      if (items[id].kind !== 'key') state.resources[id] = (state.resources[id] ?? 0) + amount;
      else {
        if (state.grids.backpack.some(stack => stack.id === id)) return 'You already packed this key.';
        if (!insert(state.grids.backpack, 'backpack', id, state.backpackCapacity)) return 'There is no room for that key in your backpack.';
      }
    }
    return null;
  };
  const offerStatus = (offer: Offer): string | null => {
    if (offer.flag && state.flags.includes(offer.flag)) return 'Already completed.';
    if (offer.requires && !state.flags.includes(offer.requires)) return 'Complete the prerequisite first.';
    return null;
  };
  switch (action.type) {
    case 'move': {
      if (!state.pending && (action.from.container === 'loot' || action.to.container === 'loot')) return fail('There is no loot tray open.');
      const error = move(state.grids, action.from, action.to, state.backpackCapacity, action.rotation);
      return error ? fail(error) : done('Item moved.');
    }
    case 'transfer-all': {
      if (!state.pending) return fail('There is no loot tray open.');
      const { moved, keysStayed, ranOutOfSpace } = transferAll(state.grids, action, state.backpackCapacity);
      const notes = [ranOutOfSpace ? 'Remaining items need more space.' : '', keysStayed ? 'Event keys stayed in your backpack.' : '']
        .filter(Boolean).join(' ');
      if (!moved) return fail(notes || 'This container is empty.');
      return done(moved + (moved === 1 ? ' item moved.' : ' items moved.') + (notes ? ' ' + notes : ''));
    }
    case 'scrap': {
      if (action.at && action.at.container !== 'backpack') return fail('Select a find in your backpack.');
      const at = action.at && stackAt(state.grids.backpack, action.at.x, action.at.y);
      const picked = (at ? [at] : action.at ? [] : state.grids.backpack).filter(stack => findSpec(stack.id));
      if (!picked.length) return fail('There are no finds to scrap.');
      for (const stack of picked) {
        const find = findSpec(stack.id)!;
        if (find.cells.length >= 5) state.stats.largeScrapped++;
        for (const [id, amount] of Object.entries(find.rewards)) {
          state.resources[id] = (state.resources[id] ?? 0) + amount;
        }
      }
      state.stats.scrapped += picked.length;
      state.grids.backpack = state.grids.backpack.filter(stack => !picked.includes(stack));
      return done(picked.length === 1 ? 'Scrapped one find.' : 'Scrapped ' + picked.length + ' finds.');
    }
    case 'expand-pack': {
      const upgrade = packUpgrade(state);
      if (!upgrade) return fail('Your backpack is fully expanded.');
      if (!state.clears.includes(upgrade.clear)) return fail('Clear ' + difficulties[upgrade.clear].name + ' difficulty first.');
      const error = transact(upgrade.cost);
      if (error) return fail(error);
      state.backpackCapacity = upgrade.to;
      return done('Backpack expanded to ' + upgrade.to + ' cells.');
    }
    case 'offer': {
      if (!Object.hasOwn(offerById, action.id)) return fail('Unknown offer.');
      const offer = offerById[action.id];
      const station = offerStations[offer.id];
      if (station && !isStationOpen(state.flags, station)) return fail('Unlock this service at the Cauldron first.');
      const delayed = deliveries.some(delivery => delivery.id === offer.id);
      const error = offerStatus(offer) ?? (delayed && state.parcel ? 'Collect your current order first.' : null)
        ?? transact(offer.cost, delayed ? undefined : offer.reward);
      if (error) return fail(error);
      if (offer.flag) state.flags.push(offer.flag);
      if (delayed) state.parcel = { offer: offer.id, ready: state.trips + 1 };
      return done(delayed ? 'Order placed. Return after a run.' : offer.name + ' acquired.');
    }
    case 'fish':
    case 'kudos': {
      if (!state.flags.includes('broker-trade')) return fail('Unlock Broker Trade at the Cauldron first.');
      const rate = (action.type === 'fish' ? fishValues : kudosTrade)[action.id];
      if (!rate) return fail('The Broker won’t buy this item.');
      const error = transact({ [action.id]: 1 }, { [action.type === 'fish' ? 'bones' : 'kudos']: rate });
      return error ? fail(error) : done('Trade completed.');
    }
    case 'gift': {
      const person = people.find(entry => entry.id === action.person)!;
      const hearts = state.hearts[person.id];
      if (hearts >= 3) return fail('You have already shared a date.');
      const error = transact({ [hearts === 2 ? person.gift : 'nectar']: 1 });
      if (error) return fail(error);
      state.hearts[person.id]++;
      if (hearts === 0) return done('Gift accepted. A keepsake is waiting in the cabinet.');
      if (hearts === 2) earn(state, 'bond');
      return done(hearts === 2 ? 'A date with ' + person.name + '.' : 'Your bond grew.');
    }
    case 'save-dice': {
      if (!isStationOpen(state.flags, 'dice')) return fail('Open the Dice Box at the Cauldron first.');
      const capacity = powerValue(state.powers, 'dice');
      if (!validLoadout(action.ids, state.achievements, capacity)) return fail('Choose ' + capacity + ' different unlocked dice.');
      state.equipped = [...action.ids];
      return done('Loadout saved.');
    }
    case 'equip-keepsake': {
      if (!isStationOpen(state.flags, 'keepsakes')) return fail('Open Keepsakes at the Cauldron first.');
      const owner = people.find(person => person.keepsake === action.id);
      if (!owner || state.hearts[owner.id] < 1) return fail('Earn this keepsake by giving a gift.');
      state.keepsake = state.keepsake === action.id ? null : action.id;
      return done(state.keepsake ? 'Keepsake equipped.' : 'Keepsake put away.');
    }
    case 'upgrade-power': {
      if (!isStationOpen(state.flags, 'altar')) return fail('Awaken the Altar at the Cauldron first.');
      if (!Object.hasOwn(powers, action.id)) return fail('Unknown Altar power.');
      const power = powers[action.id];
      const rank = state.powers[action.id] ?? 0;
      const cost = power.costs[rank];
      if (!cost) return fail('This power is at maximum rank.');
      const error = transact(cost);
      if (error) return fail(error);
      state.powers[action.id] = rank + 1;
      state.stats.altarRanks++;
      if (action.id === 'dice') {
        const starter = dice.find(die => !('goal' in die) && !state.equipped.includes(die.id))!;
        state.equipped.push(starter.id);
      }
      earn(state, 'altar');
      return done(power.name + ' upgraded · ' + powerLabel(action.id, powerValue(state.powers, action.id)) + '.');
    }
    case 'plant': {
      if (!Number.isInteger(action.slot) || action.slot < 0 || action.slot >= gardenSlots(state.flags) ||
          state.garden[action.slot] !== null) return fail('Choose an unlocked empty plot.');
      const crop = action.seed === 'mystery-seed' ? crops[(state.trips + action.slot) % crops.length]
        : crops.find(entry => entry.seed === action.seed);
      if (!crop) return fail('Choose a seed to plant.');
      const error = transact({ [action.seed]: 1 });
      if (error) return fail(error);
      state.garden[action.slot] = { crop: crop.crop, ready: state.trips + crop.time };
      return done('Planted. Advance growth by finishing runs.');
    }
    case 'harvest': {
      if (!Number.isInteger(action.slot) || action.slot < 0 || action.slot >= gardenSlots(state.flags)) return fail('This plot is locked.');
      const plant = state.garden[action.slot];
      if (!plant || plant.ready > state.trips) return fail('This crop is still growing.');
      const error = transact({}, { [plant.crop]: 1 });
      if (error) return fail(error);
      state.garden[action.slot] = null;
      state.stats.harvests++;
      return done(items[plant.crop].name + ' harvested.');
    }
    case 'collect-parcel': {
      if (!isStationOpen(state.flags, 'ledger')) return fail('Open the Ledger at the Cauldron first.');
      if (!state.parcel || state.parcel.ready > state.trips) return fail('Your order is still on the river.');
      const error = transact({}, offerById[state.parcel.offer].reward);
      if (error) return fail(error);
      state.parcel = null;
      state.stats.deliveries++;
      return done('Parcel collected.');
    }
    case 'depart': {
      const error = depart(state, action.outcome, action.difficulty);
      return error ? fail(error) : done('');
    }
    case 'advance': {
      const run = state.pending;
      if (!run) return fail('There is no run to finish.');
      if (state.grids.loot.length && !action.discard) return fail('Some loot is still in the room.');
      if (run.stop + 1 < run.stops.length) {
        run.stop++;
        return loadStop(state, run) ? done('') : fail('These finds did not fit in the room tray.');
      }
      state.trips++;
      earn(state, 'return');
      if (run.outcome === 'success') {
        state.stats.successes++;
        earn(state, 'clear');
        if (!state.clears.includes(run.difficulty)) state.clears.push(run.difficulty);
      } else state.stats.deaths++;
      const lost = run.outcome === 'success' ? [] : state.grids.backpack.filter(stack => items[stack.id]?.kind === 'key');
      state.grids.backpack = state.grids.backpack.filter(stack => !lost.includes(stack));
      state.grids.loot = [];
      state.pending = null;
      return done(lost.length ? 'Returned with your finds. Keys lost on death · ' + lost.map(stack => items[stack.id].name).join(', ') :
        'Returned to the outpost. Visit the Scrapper to process your finds.');
    }
  }
}
