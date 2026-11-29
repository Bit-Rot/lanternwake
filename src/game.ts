
import {
  broker, crops, decorations, deliveries, dice, familiar, fishId, fishValues, items, keys, kudosTrade, people,
  rituals, sigils, zones, type Cost, type Goal, type KeyId, type Offer, type Outcome, type PersonId, type Zone,
} from './content.ts';
import {
  insert, move, stackAt, startingBackpackCapacity, transferAll, validGrid,
  type BackpackCapacity, type Grids, type Place, type Rotation, type Transfer,
} from './inventory.ts';
import { bundleFinds, bundleId, chooseShape, difficulties, findSpec, type Difficulty } from './finds.ts';

export const saveKey = 'lanternwake-progress-v1';
export const loadoutSize = 5;
export const outcomeLabels: Record<Outcome, string> = { bad: 'Bad run', okay: 'Okay run', success: 'Successful run' };
const depth: Record<Outcome, number> = { bad: 1, okay: 2, success: 4 };
const regionPools: readonly (readonly [Zone, Zone])[] = [
  ['verge', 'city'], ['brine', 'reef'], ['meadow', 'heights'], ['crypt', 'summit'],
];
type RegionMix = 0 | 1;
const offerById = Object.fromEntries([...broker, ...rituals, ...familiar, ...decorations, ...deliveries].map(offer => [offer.id, offer]));
const knownFlags = new Set(Object.values(offerById).flatMap(offer => offer.flag ? [offer.flag] : []));
const knownGoals: readonly Goal[] = ['return', 'clear', 'key', 'altar', 'bond'];
const statelessRewards = [
  'Olympian blessing', 'Hermes blessing', 'Centaur Heart', 'Die Reforge', 'Rival Offer', 'Moon Gift',
  'Gold Crowns', 'Path of Stars', 'Pom of Power', 'Soul Tonic',
];

type Plant = { crop: string; ready: number };
type Parcel = { offer: string; ready: number };
type Expedition = {
  outcome: Outcome;
  difficulty: Difficulty;
  stop: number;
  stops: string[][];
  eventKey: KeyId | null;
  dice: { id: string; face: string }[];
  keepsake: string | null;
  temporary: string;
};
export type Game = {
  version: 2;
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
  sigils: Record<string, { rank: number; active: boolean }>;
  grasp: number;
  garden: (Plant | null)[];
  parcel: Parcel | null;
  pending: Expedition | null;
};
export type Action =
  | { type: 'move'; from: Place; to: Place; rotation?: Rotation }
  | ({ type: 'transfer-all' } & Transfer)
  | { type: 'save-dice'; ids: readonly string[] }
  | { type: 'offer' | 'fish' | 'kudos' | 'equip-keepsake' | 'unlock-sigil' | 'toggle-sigil' | 'rank-sigil'; id: string }
  | { type: 'gift'; person: PersonId }
  | { type: 'plant'; slot: number; seed: string }
  | { type: 'harvest'; slot: number }
  | { type: 'grasp' | 'collect-parcel' }
  | { type: 'depart'; outcome: Outcome; difficulty: Difficulty }
  | { type: 'advance'; discard: boolean }
  | { type: 'scrap'; at?: Place }
  | { type: 'expand-pack' };
export type Result = { state: Game; message: string; ok: boolean };

export function newGame(seed = crypto.getRandomValues(new Uint32Array(1))[0]): Game {
  return {
    version: 2, seed, backpackCapacity: startingBackpackCapacity, grids: { backpack: [], loot: [] },
    resources: { bones: 42, ashes: 5, psyche: 3, nectar: 1, 'nightshade-seed': 1 }, clears: [],
    trips: 0,
    hearts: { vesper: 0, ivo: 0, mara: 0 }, equipped: dice.slice(0, loadoutSize).map(die => die.id),
    keepsake: null, flags: [], achievements: [], sigils: {}, grasp: 2,
    garden: [null, null, null], parcel: null, pending: null,
  };
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function validLoadout(ids: readonly string[], achievements: readonly Goal[]): boolean {
  return ids.length === loadoutSize && new Set(ids).size === loadoutSize && ids.every(id =>
    dice.some(die => die.id === id && (!('goal' in die) || achievements.includes(die.goal))));
}

type LegacyStack = { id: string; amount: number };
type Legacy = Omit<Game, 'version' | 'backpackCapacity' | 'grids' | 'resources' | 'clears' | 'pending'> & {
  version: 1;
  grids: Record<'backpack' | 'stash' | 'loot', LegacyStack[]>;
  pending: Omit<Expedition, 'difficulty' | 'stop' | 'stops'> | null;
};
function migrate(old: Legacy): Game | null {
  const next: Game = {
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

export function decode(raw: string | null): Game | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Game | Legacy | null;
    const save = parsed?.version === 1 ? migrate(parsed) : parsed;
    if (!save || save.version !== 2) return null;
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
        !validLoadout(save.equipped, save.achievements) ||
        !isCount(save.grasp) || save.grasp < 2 || save.grasp > 6 ||
        !save.sigils || Array.isArray(save.sigils) || Object.entries(save.sigils).some(([id, sigil]) =>
          !sigils.some(def => def.id === id) || !isCount(sigil?.rank) ||
          sigil.rank < 1 || sigil.rank > 3 || typeof sigil.active !== 'boolean') ||
        usedGrasp(save) > save.grasp || !Array.isArray(save.garden) || save.garden.length !== 3 ||
        save.garden.some(plant => plant !== null && (!crops.some(crop => crop.crop === plant.crop) || !isCount(plant.ready))) ||
        (save.parcel !== null && (!deliveries.some(offer => offer.id === save.parcel?.offer) || !isCount(save.parcel.ready)))) return null;
    if (save.pending !== null) {
      const run = save.pending;
      if (!run || !Object.hasOwn(depth, run.outcome) ||
          (run.eventKey !== null && !keys.some(key => key.id === run.eventKey)) ||
          !Object.hasOwn(difficulties, run.difficulty) || !isCount(run.stop) ||
          !Array.isArray(run.stops) || run.stops.length > 11 || run.stop >= run.stops.length ||
          !run.stops.every(stop => Array.isArray(stop) && stop.length <= 3 && stop.every(id => typeof id === 'string' && findSpec(id))) ||
          !Array.isArray(run.dice) || !validLoadout(run.dice.map(roll => roll.id), save.achievements) ||
          !run.dice.every(roll => dice.some(die =>
            die.id === roll.id && die.faces.some(face => face === roll.face))) ||
          typeof run.temporary !== 'string') return null;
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
function rank(state: Game, id: string): number {
  return state.sigils[id]?.active ? state.sigils[id].rank : 0;
}
export function usedGrasp(state: Game): number {
  return sigils.reduce((sum, sigil) => sum + (state.sigils[sigil.id]?.active ? sigil.load : 0), 0);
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
  }
  const offers = run.stops[run.stop].map(id => findSpec(id)!);
  offers.sort((a, b) => b.cells.length - a.cells.length);
  return offers.every(find => insert(state.grids.loot, 'loot', find.id));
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
  if (rank(state, 'ember')) drop(drops, 'bones', 4 * rank(state, 'ember'));
  if (rank(state, 'echo')) drop(drops, 'psyche', 2 * rank(state, 'echo'));
  if (rank(state, 'bounty')) drop(drops, zones[zone].materials[0], rank(state, 'bounty'));

  const shapeIds = Array.from({ length: tier.steps[outcome] * 2 }, () => chooseShape(difficulty, randomize));
  const bundles = bundleFinds(shapeIds, Object.fromEntries(drops.map(({ id, amount }) => [id, amount])), randomize);
  const stops = Array.from({ length: tier.steps[outcome] }, (_, i) => bundles.slice(i * 2, i * 2 + 2));
  if (event) {
    const bonus: Cost = event.id === 'pass' ? { bones: 14 } : event.id === 'token' ? { [fishId(zone, 1)]: 1 } : { fabric: 2 };
    stops[1].push(bundleId(event.id === 'pass' ? chooseShape(difficulty, randomize, 4) : 0, bonus));
  }

  const run: Expedition = {
    outcome, difficulty, stop: 0, stops, eventKey: event?.id ?? null, keepsake: state.keepsake,
    dice: state.equipped.map(id => ({
      id, face: dice.find(die => die.id === id)!.faces[Math.floor(randomize() * 6)],
    })),
    temporary: statelessRewards[(state.trips + depth[outcome] - 1) % statelessRewards.length],
  };
  state.pending = run;
  return loadStop(state, run) ? null : 'These finds did not fit in the room tray.';
}

export function apply(previous: Game, action: Action): Result {
  const fail = (message: string): Result => ({ state: previous, message, ok: false });
  if (previous.pending && action.type !== 'move' && action.type !== 'transfer-all' && action.type !== 'advance') return fail('Finish the run first.');
  const state = structuredClone(previous);
  const done = (message: string): Result => ({ state, message, ok: true });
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
        for (const [id, amount] of Object.entries(find.rewards)) {
          state.resources[id] = (state.resources[id] ?? 0) + amount;
        }
      }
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
      const offer = offerById[action.id];
      if (!offer) return fail('Unknown offer.');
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
      if (!validLoadout(action.ids, state.achievements)) return fail('Choose five different unlocked dice.');
      state.equipped = [...action.ids];
      return done('Loadout saved.');
    }
    case 'equip-keepsake': {
      const owner = people.find(person => person.keepsake === action.id);
      if (!owner || state.hearts[owner.id] < 1) return fail('Earn this keepsake by giving a gift.');
      state.keepsake = state.keepsake === action.id ? null : action.id;
      return done(state.keepsake ? 'Keepsake equipped.' : 'Keepsake put away.');
    }
    case 'unlock-sigil': {
      const sigil = sigils.find(entry => entry.id === action.id);
      if (!sigil || state.sigils[action.id]) return fail('This sigil is already unlocked.');
      const error = transact(sigil.cost);
      if (error) return fail(error);
      state.sigils[sigil.id] = { rank: 1, active: usedGrasp(state) + sigil.load <= state.grasp };
      earn(state, 'altar');
      return done(sigil.name + ' unlocked.');
    }
    case 'toggle-sigil': {
      const sigil = sigils.find(entry => entry.id === action.id);
      const progress = state.sigils[action.id];
      if (!sigil || !progress) return fail('Unlock this sigil first.');
      if (!progress.active && usedGrasp(state) + sigil.load > state.grasp) return fail('Not enough altar capacity.');
      progress.active = !progress.active;
      return done(progress.active ? 'Sigil activated.' : 'Sigil set aside.');
    }
    case 'rank-sigil': {
      const sigil = state.sigils[action.id];
      if (!sigil || sigil.rank >= 3) return fail('This sigil can’t be raised further.');
      const error = transact({ moon: sigil.rank });
      if (error) return fail(error);
      sigil.rank++;
      return done('Sigil strengthened.');
    }
    case 'grasp': {
      if (state.grasp >= 6) return fail('The altar is at maximum capacity.');
      const error = transact({ psyche: state.grasp * 2 });
      if (error) return fail(error);
      state.grasp++;
      return done('Altar capacity increased.');
    }
    case 'plant': {
      if (!Number.isInteger(action.slot) || state.garden[action.slot] !== null) return fail('Choose an empty plot.');
      const crop = action.seed === 'mystery-seed' ? crops[(state.trips + action.slot) % crops.length]
        : crops.find(entry => entry.seed === action.seed);
      if (!crop) return fail('Choose a seed to plant.');
      const error = transact({ [action.seed]: 1 });
      if (error) return fail(error);
      state.garden[action.slot] = { crop: crop.crop, ready: state.trips + crop.time };
      return done('Planted. Advance growth by finishing runs.');
    }
    case 'harvest': {
      const plant = state.garden[action.slot];
      if (!plant || plant.ready > state.trips) return fail('This crop is still growing.');
      const error = transact({}, { [plant.crop]: 1 });
      if (error) return fail(error);
      state.garden[action.slot] = null;
      return done(items[plant.crop].name + ' harvested.');
    }
    case 'collect-parcel': {
      if (!state.parcel || state.parcel.ready > state.trips) return fail('Your order is still on the river.');
      const error = transact({}, offerById[state.parcel.offer].reward);
      if (error) return fail(error);
      state.parcel = null;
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
        earn(state, 'clear');
        if (!state.clears.includes(run.difficulty)) state.clears.push(run.difficulty);
      }
      const lost = run.outcome === 'success' ? [] : state.grids.backpack.filter(stack => items[stack.id]?.kind === 'key');
      state.grids.backpack = state.grids.backpack.filter(stack => !lost.includes(stack));
      state.grids.loot = [];
      state.pending = null;
      return done(lost.length ? 'Returned with your finds. Keys lost on death · ' + lost.map(stack => items[stack.id].name).join(', ') :
        'Returned to the outpost. Visit the Scrapper to process your finds.');
    }
  }
}
