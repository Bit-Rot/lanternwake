
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { broker, crops, decorations, deliveries, familiar, fishValues, items, keys, kudosTrade, people, rituals, routes, sigils } from '../src/content.ts';
import { apply, decode, newGame, regionDrops, type Action, type Game } from '../src/game.ts';
import { gridSize, insert, quantity, stackAt, type Stack } from '../src/inventory.ts';
import { approach, distance, landmarks, pathBetween, roomAt, rooms, spawn, walkable } from '../src/world.ts';

function doAction(state: Game, action: Action): Game {
  const result = apply(state, action);
  assert.equal(result.ok, true, result.message);
  return result.state;
}
function give(state: Game, id: string, amount = 1) {
  assert.ok(insert(state.grids.backpack, 'backpack', id, amount, state.backpackCapacity), id);
}
function legacyGame(seed: number) {
  return decode(JSON.stringify({ ...newGame(seed), backpackCapacity: undefined }))!;
}
function packKeys(state: Game) {
  for (const key of keys) give(state, key.id);
}
const stock = (state: Game, id: string) => quantity(state.grids.backpack, id);
const flags = ['pick', 'spade', 'rod', 'tablet', 'rift', 'wardens'];

test('regional pools and station economies cover the permanent catalogue', () => {
  const sources = new Set<string>();
  for (const route of ['underworld', 'surface'] as const) {
    for (const outcome of ['bad', 'okay', 'success'] as const) {
      for (let index = 0; index < 12; index++) {
        for (const { id } of regionDrops(route, outcome, index, flags)) sources.add(id);
      }
    }
  }
  const sinks = new Set<string>([...Object.keys(fishValues), ...Object.keys(kudosTrade), ...keys.map(key => key.id), 'nectar', 'psyche', 'moon', 'mystery-seed']);
  for (const person of people) sinks.add(person.gift);
  for (const crop of crops) {
    sinks.add(crop.seed);
    sources.add(crop.crop);
  }
  for (const offer of [...broker, ...rituals, ...familiar, ...decorations, ...deliveries]) {
    for (const id of Object.keys(offer.cost)) sinks.add(id);
    if (offer.reward) for (const id of Object.keys(offer.reward)) sources.add(id);
  }
  for (const sigil of sigils) for (const id of Object.keys(sigil.cost)) sinks.add(id);
  sources.add('kudos');
  assert.deepEqual([...Object.keys(items)].filter(id => !sources.has(id)), []);
  assert.deepEqual([...Object.keys(items)].filter(id => !sinks.has(id)), []);
  assert.deepEqual([...sources].filter(id => !items[id]), []);
  assert.deepEqual([...sinks].filter(id => !items[id]), []);
  assert.equal(Object.keys(fishValues).length, 27);
  assert.equal(crops.length, 9);

  const late = regionDrops('surface', 'success', 1, flags);
  assert(late.some(drop => drop.id === 'lens'));
  assert(late.some(drop => drop.id === 'gigaros'));
  assert(!regionDrops('surface', 'okay', 1, flags).some(drop => drop.id === 'lens'));
});

test('overlapping, overflowing, and partial stack placements preserve amounts', () => {
  let game = legacyGame(1);
  give(game, 'seal');
  const seal = game.grids.backpack.find(entry => entry.id === 'seal')!;
  const from = { container: 'backpack', ...seal } as const;
  const overflow = apply(game, { type: 'move', from, to: { container: 'backpack', x: 9, y: 2 } });
  assert.equal(overflow.ok, false);
  assert.equal(overflow.state, game);
  assert.equal(apply(game, { type: 'move', from, to: { container: 'stash', x: 0, y: 0 } }).ok, false);
  assert.equal(apply(game, { type: 'move', from, to: { container: 'backpack', x: 0, y: 0 } }).ok, false);
  game = doAction(game, { type: 'move', from, to: { container: 'backpack', x: 8, y: 2 } });
  assert.equal(stackAt(game.grids.backpack, 9, 3)?.id, 'seal');
  give(game, 'bones', 60);
  game = doAction(game, { type: 'move', from: { container: 'backpack', x: 0, y: 0 }, to: { container: 'stash', x: 0, y: 0 } });
  give(game, 'bones', 70);
  const wallet = game.grids.backpack.find(stack => stack.id === 'bones')!;
  game = doAction(game, { type: 'move', from: { container: 'stash', x: 0, y: 0 }, to: { container: 'backpack', ...wallet } });
  assert.equal(stock(game, 'bones'), 99);
  assert.equal(quantity(game.grids.stash, 'bones'), 73);
});

test('failed purchases do not spend Bones and stashed Bones cannot pay', () => {
  let game = newGame(1);
  game = doAction(game, { type: 'move', from: { container: 'backpack', x: 0, y: 0 }, to: { container: 'stash', x: 0, y: 0 } });
  assert.equal(apply(game, { type: 'offer', id: 'buy-pass' }).ok, false);
  game = doAction(game, { type: 'move', from: { container: 'stash', x: 0, y: 0 }, to: { container: 'backpack', x: 0, y: 0 } });
  const [cols, rows] = gridSize('backpack', game.backpackCapacity);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (!stackAt(game.grids.backpack, x, y)) game.grids.backpack.push({ id: 'moly', amount: 1, x, y });
  }
  const result = apply(game, { type: 'offer', id: 'buy-seal' });
  assert.equal(result.ok, false);
  assert.match(result.message, /no room/);
  assert.equal(stock(result.state, 'bones'), 42);
});

test('all outcomes, with and without a matching event, resolve key loss once', () => {
  for (const outcome of ['bad', 'okay', 'success'] as const) {
    const observed = new Set<string | null>();
    for (let seed = 1; seed < 80; seed++) {
      const initial = legacyGame(seed);
      packKeys(initial);
      const game = doAction(initial, { type: 'depart', route: 'underworld', outcome });
      const run = game.pending!;
      observed.add(run.eventKey);
      assert.equal(run.dice.length, 5);
      assert.equal(stock(game, 'bones'), 42);
      assert.equal(stock(game, 'nectar'), 1);
      for (const key of keys) {
        assert.equal(stock(game, key.id), outcome === 'success' && key.id !== run.eventKey ? 1 : 0);
        assert.equal(run.lost.includes(key.id), outcome !== 'success' && key.id !== run.eventKey);
      }
      assert.equal(game.achievements.includes('key'), !!run.eventKey);
      assert.equal(apply(game, { type: 'depart', route: 'underworld', outcome }).ok, false);
      const bonus = run.eventKey === 'pass' ? 'bones' : run.eventKey === 'seal' ? 'fabric'
        : run.eventKey === 'token' ? 'fish-' + routes.underworld.zones[{ bad: 0, okay: 1, success: 3 }[outcome]] + '-1' : null;
      if (bonus) assert(quantity(game.grids.loot, bonus) >= 1);
    }
    assert.deepEqual(observed, new Set([...keys.map(key => key.id), null]));
  }
});

test('looting survives serialization and confirms any discarded rewards', () => {
  let game = doAction(newGame(8), { type: 'depart', route: 'surface', outcome: 'success' });
  const ashes = game.grids.loot.find(stack => stack.id === 'ashes')!;
  game = doAction(game, { type: 'move', from: { container: 'loot', ...ashes }, to: { container: 'backpack', x: 1, y: 0 } });
  assert.equal(stock(game, 'ashes'), 11);
  game = decode(JSON.stringify(game))!;
  assert.equal(stock(game, 'ashes'), 11);
  assert.equal(quantity(game.grids.loot, 'ashes'), 0);
  assert.equal(apply(game, { type: 'return', discard: false }).ok, false);
  game = doAction(game, { type: 'return', discard: true });
  assert.equal(game.pending, null);
  assert.deepEqual(game.achievements, ['return', 'clear']);
  assert.equal(game.trips, 1);
  assert.equal(stock(game, 'ashes'), 11);
  assert.equal(apply(game, { type: 'return', discard: true }).ok, false);
});

test('gifts, altar upgrades, gardening, deliveries and dice loadout persist', () => {
  let game = newGame(11);
  const setup = ['sundial', ...game.equipped.slice(1)];
  assert.equal(apply(game, { type: 'save-dice', ids: setup }).ok, false);
  game = doAction(game, { type: 'unlock-sigil', id: 'ember' });
  game = doAction(game, { type: 'save-dice', ids: setup });
  game = doAction(game, { type: 'gift', person: 'vesper' });
  game = doAction(game, { type: 'equip-keepsake', id: 'pressed-leaf' });
  give(game, 'nectar');
  give(game, 'baths');
  game = doAction(game, { type: 'gift', person: 'vesper' });
  game = doAction(game, { type: 'gift', person: 'vesper' });
  assert.equal(game.hearts.vesper, 3);
  assert(game.achievements.includes('bond'));
  assert.equal(stock(game, 'baths'), 0);
  game = doAction(game, { type: 'plant', slot: 0, seed: 'nightshade-seed' });
  assert.equal(apply(game, { type: 'harvest', slot: 0 }).ok, false);
  give(game, 'obol');
  game = doAction(game, { type: 'offer', id: 'delivery-ashes' });
  assert.equal(apply(game, { type: 'collect-parcel' }).ok, false);
  game = doAction(game, { type: 'depart', route: 'underworld', outcome: 'bad' });
  assert.equal(game.pending?.keepsake, 'pressed-leaf');
  assert(game.pending?.dice.some(die => die.id === 'sundial'));
  assert(game.pending?.dice.some(die => die.id === 'wick'));
  assert.deepEqual(decode(JSON.stringify(game)), game);
  assert.equal(quantity(game.grids.loot, 'bones'), 16);
  assert.equal(quantity(game.grids.loot, 'moly'), 2);
  game = doAction(game, { type: 'return', discard: true });
  game = doAction(game, { type: 'harvest', slot: 0 });
  game = doAction(game, { type: 'collect-parcel' });
  assert.equal(stock(game, 'nightshade'), 1);
  assert.equal(stock(game, 'ashes'), 13);
  assert.deepEqual(decode(JSON.stringify(game)), game);
});

test('the most crowded run tables fit and invalid saves are rejected', () => {
  const base = legacyGame(16);
  base.flags = [...flags, 'hare', 'hare-trained'];
  base.keepsake = 'pressed-leaf';
  base.sigils = { ember: { rank: 3, active: true }, bounty: { rank: 3, active: true }, echo: { rank: 3, active: true } };
  base.grasp = 6;
  packKeys(base);
  for (const route of ['underworld', 'surface'] as const) {
    for (let i = 0; i < 6; i++) {
      base.attempt[route] = i;
      const game = doAction(base, { type: 'depart', route, outcome: 'success' });
      assert(decode(JSON.stringify(game)));
    }
  }
  const broken = newGame(1);
  broken.grids.backpack.push({ id: 'seal', amount: 1, x: 9, y: 3 } satisfies Stack);
  assert.equal(decode(JSON.stringify(broken)), null);
  assert.equal(decode('invalid'), null);
});

test('every station can be approached and the path routes around blocked footprints', () => {
  for (const room of rooms) {
    assert(pathBetween(spawn, room));
    for (const landmark of landmarks) {
      assert.equal(roomAt(landmark)?.id, landmark.room, landmark.name);
      const near = approach(landmark, room);
      assert(near, landmark.name);
      assert(distance(near, landmark) < 3.4);
      const path = pathBetween(room, near);
      assert(path?.length, room.name + ' to ' + landmark.name);
    }
  }
  const from = { x: 53.1, y: 50.7 };
  const to = { x: 58.1, y: 50.7 };
  const path = pathBetween(from, to);
  assert(path && path.length > 1);
  let prior = from;
  for (const point of path) {
    for (let i = 1; i <= 20; i++) assert(walkable({ x: prior.x + (point.x - prior.x) * i / 20, y: prior.y + (point.y - prior.y) * i / 20 }));
    prior = point;
  }
  assert.equal(pathBetween(spawn, { x: 1, y: 1 }), null);
});

test('loadout saves require five distinct unlocked dice and accept legacy lineups', () => {
  const game = newGame(11);
  assert.deepEqual(decode(JSON.stringify(game)), game);
  for (const ids of [game.equipped.slice(1), [...game.equipped, 'sundial'], Array(5).fill('flint'), ['bogus', ...game.equipped.slice(1)]]) {
    const result = apply(game, { type: 'save-dice', ids });
    assert.equal(result.ok, false);
    assert.equal(result.state, game);
  }
});

test('bulk transfers merge what fits and retain overflow and event keys', () => {
  let game = newGame(1);
  give(game, 'pass');
  assert.equal(apply(game, { type: 'transfer-all', from: 'loot', to: 'backpack' }).ok, false);
  game = doAction(game, { type: 'transfer-all', from: 'backpack', to: 'stash' });
  assert.equal(stock(game, 'pass'), 1);
  assert.equal(game.grids.backpack.length, 1);
  assert.equal(quantity(game.grids.stash, 'bones'), 42);
  assert.equal(apply(game, { type: 'transfer-all', from: 'backpack', to: 'stash' }).ok, false);
  game = doAction(game, { type: 'transfer-all', from: 'stash', to: 'backpack' });
  assert.equal(stock(game, 'bones'), 42);
  assert.equal(game.grids.stash.length, 0);
  game = doAction(game, { type: 'depart', route: 'surface', outcome: 'success' });
  assert.equal(apply(game, { type: 'transfer-all', from: 'backpack', to: 'stash' }).ok, false);

  const packedKey = stock(game, 'pass');
  game = doAction(game, { type: 'transfer-all', from: 'backpack', to: 'loot' });
  assert.equal(stock(game, 'pass'), packedKey);
  const incoming = quantity(game.grids.loot, 'bones');
  give(game, 'bones', 95);
  const [cols, rows] = gridSize('backpack', game.backpackCapacity);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (!stackAt(game.grids.backpack, x, y)) game.grids.backpack.push({ id: 'lotus', amount: items.lotus.cap, x, y });
  }
  game = doAction(game, { type: 'transfer-all', from: 'loot', to: 'backpack' });
  assert.equal(stock(game, 'bones'), 99);
  assert.equal(quantity(game.grids.loot, 'bones'), incoming - 4);
  assert.deepEqual(decode(JSON.stringify(game)), game);
});

test('new packs start with ten cells and previous saves keep their grid and items', () => {
  const starter = newGame(1);
  assert.equal(starter.backpackCapacity, 10);
  assert.deepEqual(gridSize('backpack', starter.backpackCapacity), [5, 2]);
  assert.equal(apply(starter, { type: 'offer', id: 'buy-seal' }).ok, true);
  const old = legacyGame(1);
  old.grids.backpack.push({ id: 'seal', amount: 1, x: 8, y: 2 });
  const loaded = decode(JSON.stringify({ ...old, backpackCapacity: undefined }))!;
  assert.equal(loaded.backpackCapacity, 40);
  assert.deepEqual(loaded.grids, old.grids);
  assert.deepEqual(decode(JSON.stringify(loaded)), loaded);
});
