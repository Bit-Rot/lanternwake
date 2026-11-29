
import {
  broker, crops, decorations, deliveries, dice, familiar, fishId, fishValues, items, keys, kudosTrade, people,
  rituals, routes, sigils, zones, type Cost, type Goal, type KeyId, type Offer, type Outcome, type PersonId,
  type Route, type Zone,
} from './content.ts';
import {
  insert, legacyBackpackCapacity, move, quantity, spend, startingBackpackCapacity, trade, transferAll, validGrid,
  type BackpackCapacity, type Container, type Grid, type Place, type Transfer,
} from './inventory.ts';

export const saveKey = 'lanternwake-progress-v1';
export const loadoutSize = 5;
export const outcomeLabels: Record<Outcome, string> = { bad: 'Bad run', okay: 'Okay run', success: 'Successful run' };
const depth: Record<Outcome, number> = { bad: 1, okay: 2, success: 4 };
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
  route: Route;
  outcome: Outcome;
  eventKey: KeyId | null;
  lost: KeyId[];
  dice: { id: string; face: string }[];
  keepsake: string | null;
  temporary: string;
};
export type Game = {
  version: 1;
  seed: number;
  backpackCapacity: BackpackCapacity;
  grids: Record<Container, Grid>;
  trips: number;
  attempt: Record<Route, number>;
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
  | { type: 'move'; from: Place; to: Place }
  | ({ type: 'transfer-all' } & Transfer)
  | { type: 'save-dice'; ids: readonly string[] }
  | { type: 'offer' | 'fish' | 'kudos' | 'equip-keepsake' | 'unlock-sigil' | 'toggle-sigil' | 'rank-sigil'; id: string }
  | { type: 'gift'; person: PersonId }
  | { type: 'plant'; slot: number; seed: string }
  | { type: 'harvest'; slot: number }
  | { type: 'grasp' | 'collect-parcel' }
  | { type: 'depart'; route: Route; outcome: Outcome }
  | { type: 'return'; discard: boolean };
export type Result = { state: Game; message: string; ok: boolean };

export function newGame(seed = crypto.getRandomValues(new Uint32Array(1))[0]): Game {
  const backpack: Grid = [
    { id: 'bones', amount: 42, x: 0, y: 0 },
    { id: 'ashes', amount: 5, x: 1, y: 0 },
    { id: 'psyche', amount: 3, x: 2, y: 0 },
    { id: 'nectar', amount: 1, x: 0, y: 1 },
    { id: 'nightshade-seed', amount: 1, x: 1, y: 1 },
  ];
  return {
    version: 1, seed, backpackCapacity: startingBackpackCapacity, grids: { backpack, stash: [], loot: [] },
    trips: 0, attempt: { underworld: 0, surface: 0 },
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

export function decode(raw: string | null): Game | null {
  if (!raw) return null;
  try {
    const save = JSON.parse(raw) as Game;
    if (!save || save.version !== 1) return null;
    if (!Object.hasOwn(save, 'backpackCapacity')) save.backpackCapacity = legacyBackpackCapacity;
    if ((save.backpackCapacity !== startingBackpackCapacity && save.backpackCapacity !== legacyBackpackCapacity) ||
        !isCount(save.seed) ||
        !isCount(save.trips) || !isCount(save.attempt?.underworld) || !isCount(save.attempt?.surface) ||
        !save.grids || !validGrid(save.grids.backpack, 'backpack', save.backpackCapacity) ||
        !validGrid(save.grids.stash, 'stash') || !validGrid(save.grids.loot, 'loot') ||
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
      if (!run || !Object.hasOwn(routes, run.route) || !Object.hasOwn(depth, run.outcome) ||
          (run.eventKey !== null && !keys.some(key => key.id === run.eventKey)) ||
          !Array.isArray(run.lost) || !run.lost.every(id => keys.some(key => key.id === id)) ||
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

export function regionDrops(route: Route, outcome: Outcome, index: number, flags: readonly string[]): Drop[] {
  const count = depth[outcome];
  const routeZones = routes[route].zones.slice(0, count);
  const [first, second] = routeZones;
  const farthest = routeZones[routeZones.length - 1];
  const list: Drop[] = [
    { id: 'bones', amount: [0, 12, 23, 0, 38][count] },
    { id: 'ashes', amount: count + 2 },
    { id: 'psyche', amount: count + 1 },
    { id: zones[first].materials[1], amount: 1 },
  ];
  for (const zone of routeZones) {
    const record = zones[zone];
    drop(list, record.materials[(index + routeZones.indexOf(zone)) % record.materials.length]);
    if (count > 1 && record.trophy) drop(list, record.trophy);
  }
  if (second) {
    drop(list, 'nectar');
    drop(list, 'obol');
    drop(list, 'fabric');
    drop(list, route === 'surface' ? 'rubbish' : 'gemstones');
  }
  if (outcome === 'success') {
    drop(list, 'nightmare');
    drop(list, 'star');
    drop(list, 'mystery-seed');
    if (route === 'underworld') drop(list, 'soot');
    if (flags.includes('wardens')) drop(list, route === 'underworld' ? 'entropy' : 'gigaros');
  }
  if (flags.includes('pick')) drop(list, zones[farthest].materials[0]);
  if (flags.includes('spade')) drop(list, zones[farthest].materials[2]);
  if (flags.includes('tablet')) drop(list, 'psyche', 2);
  if (flags.includes('rod')) {
    for (const zone of routeZones) drop(list, fishId(zone, index % 3));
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

function depart(state: Game, route: Route, outcome: Outcome): string | null {
  const index = state.attempt[route]++;
  const randomize = random(state.seed + (state.trips + 1) * 9973 + (route === 'surface' ? 1259 : 0));
  const drops = regionDrops(route, outcome, index, state.flags);
  const packed = keys.filter(key => quantity(state.grids.backpack, key.id));
  const event = packed.length && randomize() < 0.5 ? packed[Math.floor(randomize() * packed.length)] : null;
  const zone = routes[route].zones[depth[outcome] - 1];
  const herb = zones[routes[route].zones[0]].materials[1];
  if (event) {
    spend(state.grids.backpack, { [event.id]: 1 });
    if (event.id === 'pass') drop(drops, 'bones', 14);
    if (event.id === 'token') drop(drops, fishId(zone, 1));
    if (event.id === 'seal') drop(drops, 'fabric', 2);
    earn(state, 'key');
  }
  const lost = outcome === 'success' ? [] : packed.filter(key => key.id !== event?.id).map(key => key.id);
  spend(state.grids.backpack, Object.fromEntries(lost.map(id => [id, 1])));

  if (state.flags.includes('hare')) drop(drops, herb);
  if (state.flags.includes('hare-trained')) drop(drops, 'bones', 5);
  if (state.keepsake === 'pressed-leaf') drop(drops, herb);
  if (state.keepsake === 'star-chart') drop(drops, 'psyche', 3);
  if (state.keepsake === 'copper-coin') drop(drops, 'bones', 6);
  if (rank(state, 'ember')) drop(drops, 'bones', 4 * rank(state, 'ember'));
  if (rank(state, 'echo')) drop(drops, 'psyche', 2 * rank(state, 'echo'));
  if (rank(state, 'bounty')) drop(drops, zones[zone].materials[0], rank(state, 'bounty'));

  const bag: Grid = [];
  // Largest footprints first prevents fragmentation in the reward grid.
  drops.sort((a, b) => items[b.id].w * items[b.id].h - items[a.id].w * items[a.id].h);
  for (const { id, amount } of drops) {
    if (!insert(bag, 'loot', id, amount)) return 'The reward bag is too small for this result.';
  }
  state.grids.loot = bag;
  state.pending = {
    route, outcome, eventKey: event?.id ?? null, lost, keepsake: state.keepsake,
    dice: state.equipped.map(id => ({
      id, face: dice.find(die => die.id === id)!.faces[Math.floor(randomize() * 6)],
    })),
    temporary: statelessRewards[(index + depth[outcome] - 1) % statelessRewards.length],
  };
  return null;
}

export function apply(previous: Game, action: Action): Result {
  const fail = (message: string): Result => ({ state: previous, message, ok: false });
  if (previous.pending && action.type !== 'move' && action.type !== 'transfer-all' && action.type !== 'return') return fail('Finish gathering your loot first.');
  const state = structuredClone(previous);
  const done = (message: string): Result => ({ state, message, ok: true });
  const transact = (cost: Cost, reward?: Cost): string | null => {
    const result = trade(state.grids.backpack, cost, reward, state.backpackCapacity);
    if (typeof result === 'string') return result;
    state.grids.backpack = result;
    return null;
  };
  const offerStatus = (offer: Offer): string | null => {
    if (offer.flag && state.flags.includes(offer.flag)) return 'Already completed.';
    if (offer.requires && !state.flags.includes(offer.requires)) return 'Complete the prerequisite first.';
    return null;
  };
  const unavailable = (from: Container, to: Container) => {
    const closed = state.pending ? 'stash' : 'loot';
    if (from !== closed && to !== closed) return null;
    return state.pending ? 'The stash is back at camp.' : 'There is no loot bag open.';
  };

  switch (action.type) {
    case 'move': {
      const error = unavailable(action.from.container, action.to.container) ??
        move(state.grids, action.from, action.to, state.backpackCapacity);
      return error ? fail(error) : done('Item moved.');
    }
    case 'transfer-all': {
      const error = unavailable(action.from, action.to);
      if (error) return fail(error);
      const { moved, keysStayed, ranOutOfSpace } = transferAll(state.grids, action, state.backpackCapacity);
      const notes = [ranOutOfSpace ? 'Remaining items need more space.' : '', keysStayed ? 'Event keys stayed in your backpack.' : '']
        .filter(Boolean).join(' ');
      if (!moved) return fail(notes || 'This container is empty.');
      return done(moved + (moved === 1 ? ' item moved.' : ' items moved.') + (notes ? ' ' + notes : ''));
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
      const error = depart(state, action.route, action.outcome);
      return error ? fail(error) : done('Your loot bag is ready.');
    }
    case 'return': {
      const run = state.pending;
      if (!run) return fail('There is no run to finish.');
      if (state.grids.loot.length && !action.discard) return fail('Some loot is still in the bag.');
      state.trips++;
      earn(state, 'return');
      if (run.outcome === 'success') earn(state, 'clear');
      state.grids.loot = [];
      state.pending = null;
      return done('Returned to the outpost.');
    }
  }
}
