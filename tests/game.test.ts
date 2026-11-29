import assert from 'node:assert/strict';
import { test } from 'node:test';
import { broker, crops, decorations, deliveries, dice, familiar, fishValues, items, keys, kudosTrade, people, rituals, sigils } from '../src/content.ts';
import { apply, decode, newGame, regionDrops, type Action, type Game } from '../src/game.ts';
import { findId, findSpec, scrapYield, shapes } from '../src/finds.ts';
import { footprint, gridSize, insert, occupied, stackAt, validGrid } from '../src/inventory.ts';
import { approach, distance, landmarks, pathBetween, roomAt, rooms, spawn, walkable } from '../src/world.ts';

function doAction(state: Game, action: Action): Game {
  const result = apply(state, action);
  assert.equal(result.ok, true, result.message);
  return result.state;
}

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


test('find sizes range from two to six cells and bigger pieces yield more per cell', () => {
  assert.deepEqual([...new Set(shapes.map(shape => shape.cells.length))], [2, 3, 4, 5, 6]);
  assert.deepEqual([2, 3, 4, 5, 6].map(size => scrapYield(size, 'early')), [3, 6, 10, 15, 21]);
  for (const tier of ['early', 'mid', 'hard'] as const) {
    for (let size = 3; size <= 6; size++) assert(scrapYield(size, tier) / size > scrapYield(size - 1, tier) / (size - 1));
  }
});

test('irregular footprints leave their gaps usable and rotate without losing cells', () => {
  const game = newGame(2);
  const zigzag = findId('silver', 'early', 3);
  game.grids.backpack.push({ id: zigzag, x: 1, y: 1, rotation: 0 }, { id: 'pass', x: 1, y: 0, rotation: 0 });
  assert.equal(occupied(game.grids.backpack), 6);
  assert.equal(stackAt(game.grids.backpack, 1, 1)?.id, 'pass');
  assert.equal(stackAt(game.grids.backpack, 3, 2), undefined);
  assert(validGrid(game.grids.backpack, 'backpack', 24));
  const from = { container: 'backpack', x: 2, y: 1 } as const;
  const bad = apply(game, { type: 'move', from, to: { container: 'backpack', x: 3, y: 5 }, rotation: 1 });
  assert.equal(bad.ok, false);
  assert.equal(bad.state, game);
  const moved = doAction(game, { type: 'move', from, to: { container: 'backpack', x: 2, y: 3 }, rotation: 1 });
  assert.equal(occupied(moved.grids.backpack), 6);
  assert.equal(moved.grids.backpack[1].rotation, 1);
  assert.equal(footprint(zigzag, 1).length, 4);
  assert.deepEqual(decode(JSON.stringify(moved)), moved);
});

test('loot advances one stop at a time and persists the pack and left-behind finds', () => {
  let game = doAction(newGame(6), { type: 'depart', route: 'underworld', outcome: 'success', difficulty: 'early' });
  const planned = game.pending!.stops;
  assert.equal(planned.length, 7);
  assert.equal(planned.flat().length, 14);
  assert.equal(game.grids.loot.length, 2);
  assert.equal(apply(game, { type: 'advance', discard: false }).ok, false);
  const take = game.grids.loot[0];
  const [dx, dy] = footprint(take.id, take.rotation)[0];
  game = doAction(game, { type: 'move', from: { container: 'loot', x: take.x + dx, y: take.y + dy }, to: { container: 'backpack', x: 0, y: 0 } });
  game = doAction(game, { type: 'advance', discard: true });
  assert.equal(game.pending?.stop, 1);
  assert.deepEqual(game.grids.loot.map(find => find.id).sort(), [...planned[1]].sort());
  assert.deepEqual(decode(JSON.stringify(game)), game);
  assert.equal(game.grids.backpack[0].id, take.id);
  while (game.pending) game = doAction(game, { type: 'advance', discard: true });
  assert.equal(game.trips, 1);
  assert.deepEqual(game.clears, ['early']);
  assert.equal(game.grids.backpack[0].id, take.id);
  assert.deepEqual(game.grids.loot, []);
});

test('bulk packing fits only available cells and preserves remaining finds and keys', () => {
  let game = newGame(8);
  game = doAction(game, { type: 'offer', id: 'buy-seal' });
  game = doAction(game, { type: 'depart', route: 'surface', outcome: 'success', difficulty: 'early' });
  const small = findId('bones', 'early', 0);
  game.grids.backpack = [];
  while (insert(game.grids.backpack, 'backpack', small)) {}
  assert.equal(occupied(game.grids.backpack), 24);
  const failed = apply(game, { type: 'transfer-all', from: 'loot', to: 'backpack' });
  assert.equal(failed.ok, false);
  assert.equal(failed.state, game);
  game.grids.backpack.pop();
  const left = game.grids.loot.length;
  const possible = apply(game, { type: 'transfer-all', from: 'loot', to: 'backpack' });
  assert(occupied(possible.state.grids.backpack) <= 24);
  assert(possible.state.grids.loot.length >= left - 1);
  game.grids.backpack = [{ id: 'seal', x: 0, y: 0, rotation: 0 }];
  assert.equal(apply(game, { type: 'transfer-all', from: 'backpack', to: 'loot' }).ok, false);
});

test('scrapping credits the shown yield and improvements expand after successful runs', () => {
  let game = newGame(8);
  assert.deepEqual(gridSize('backpack', game.backpackCapacity), [4, 6]);
  assert.equal(apply(game, { type: 'depart', route: 'underworld', outcome: 'success', difficulty: 'mid' }).ok, false);
  assert.equal(apply(game, { type: 'expand-pack' }).ok, false);
  assert(insert(game.grids.backpack, 'backpack', findId('silver', 'early', 3)));
  assert(insert(game.grids.backpack, 'backpack', findId('cinder', 'early', 0)));
  game = doAction(game, { type: 'offer', id: 'buy-pass' });
  game = doAction(game, { type: 'scrap' });
  assert.equal(game.resources.silver, 10);
  assert.equal(game.resources.cinder, 3);
  assert.deepEqual(game.grids.backpack.map(stack => stack.id), ['pass']);
  assert.equal(apply(game, { type: 'scrap' }).ok, false);
  game = doAction(game, { type: 'depart', route: 'underworld', outcome: 'success', difficulty: 'early' });
  while (game.pending) game = doAction(game, { type: 'advance', discard: true });
  game = doAction(game, { type: 'expand-pack' });
  assert.deepEqual(gridSize('backpack', game.backpackCapacity), [5, 6]);
  assert.equal(game.resources.silver, 1);
  game = doAction(game, { type: 'depart', route: 'surface', outcome: 'success', difficulty: 'mid' });
  assert.equal(game.pending!.stops.length, 9);
  while (game.pending) game = doAction(game, { type: 'advance', discard: true });
  game.resources.bones = 42;
  game.resources.bronze = 12;
  game.resources.nightmare = 4;
  const expanded = doAction(game, { type: 'expand-pack' });
  assert.deepEqual(gridSize('backpack', expanded.backpackCapacity), [6, 6]);
  const hard = doAction(expanded, { type: 'depart', route: 'underworld', outcome: 'success', difficulty: 'hard' });
  assert.equal(hard.pending!.stops.length, 11);
  assert(hard.pending!.stops.flat().every(id => findSpec(id)));
});

test('packed keys occupy cells until their event, then death removes remaining keys', () => {
  const observed = new Set();
  for (let seed = 1; seed < 35; seed++) {
    let game = newGame(seed);
    for (const key of keys) assert(insert(game.grids.backpack, 'backpack', key.id));
    const outcome = seed % 2 ? 'okay' : 'success';
    game = doAction(game, { type: 'depart', route: 'underworld', outcome, difficulty: 'early' });
    const chosen = game.pending!.eventKey;
    observed.add(chosen);
    assert.equal(game.grids.backpack.length, 3);
    game = doAction(game, { type: 'advance', discard: true });
    assert.equal(game.grids.backpack.length, chosen ? 2 : 3);
    assert.equal(game.grids.loot.length, chosen ? 3 : 2);
    while (game.pending) game = doAction(game, { type: 'advance', discard: true });
    assert.equal(game.grids.backpack.length, outcome === 'success' ? chosen ? 2 : 3 : 0);
    assert.equal(game.resources.bones, 42);
  }
  assert.deepEqual(observed, new Set([null, ...keys.map(key => key.id)]));
});

test('legacy saves keep resources, keys, and progression including pending loot', () => {
  const legacy = {
    ...newGame(10), version: 1, backpackCapacity: 40,
    grids: { backpack: [{ id: 'bones', amount: 17 }, { id: 'pass', amount: 1 }], stash: [{ id: 'silver', amount: 5 }], loot: [{ id: 'bones', amount: 6 }] },
    pending: { route: 'underworld', outcome: 'success', eventKey: null, keepsake: null,
      dice: newGame(10).equipped.map(id => ({ id, face: dice.find(entry => entry.id === id)!.faces[0] })), temporary: 'Legacy run' },
    trips: 4, achievements: ['return', 'clear'],
  };
  const loaded = decode(JSON.stringify(legacy))!;
  assert.equal(loaded.version, 2);
  assert.equal(loaded.trips, 4);
  assert.equal(loaded.backpackCapacity, 24);
  assert.deepEqual(loaded.resources, { bones: 23, silver: 5 });
  assert.equal(loaded.grids.backpack[0].id, 'pass');
  assert.equal(loaded.pending?.stops.length, 1);
  assert.equal(doAction(loaded, { type: 'advance', discard: false }).trips, 5);
  assert.deepEqual(decode(JSON.stringify(loaded)), loaded);
});

test('vendors, gifts, gardening and dice work from the resource balance', () => {
  let game = newGame(11);
  const setup = ['sundial', ...game.equipped.slice(1)];
  assert.equal(apply(game, { type: 'save-dice', ids: setup }).ok, false);
  game = doAction(game, { type: 'unlock-sigil', id: 'ember' });
  game = doAction(game, { type: 'save-dice', ids: setup });
  game = doAction(game, { type: 'gift', person: 'ivo' });
  game = doAction(game, { type: 'equip-keepsake', id: 'star-chart' });
  game = doAction(game, { type: 'plant', slot: 0, seed: 'nightshade-seed' });
  game = doAction(game, { type: 'depart', route: 'underworld', outcome: 'bad', difficulty: 'early' });
  assert.equal(game.pending?.keepsake, 'star-chart');
  assert(game.pending?.dice.some(die => die.id === 'sundial'));
  while (game.pending) game = doAction(game, { type: 'advance', discard: true });
  game = doAction(game, { type: 'harvest', slot: 0 });
  assert.equal(game.resources.nightshade, 1);
});
