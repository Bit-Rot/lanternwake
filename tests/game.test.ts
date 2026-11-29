import assert from 'node:assert/strict';
import { test } from 'node:test';
import { broker, crops, decorations, deliveries, dice, familiar, fishValues, goals, items, keys, kudosTrade, people, rituals } from '../src/content.ts';
import { achievementProgress, apply, decode, newGame, regionDrops, type Action, type Game } from '../src/game.ts';
import { bundleFinds, bundleId, chooseShape, findSpec, shapeWeight, shapes } from '../src/finds.ts';
import { footprint, gridSize, insert, occupied, stackAt, validGrid } from '../src/inventory.ts';
import { baseUpgrades, gardenSlots, isStationOpen, powerIds, powers, powerValue, starterRelics } from '../src/progression.ts';
import { approach, distance, landmarks, pathBetween, roomAt, rooms, spawn, walkable } from '../src/world.ts';

function doAction(state: Game, action: Action): Game {
  const result = apply(state, action);
  assert.equal(result.ok, true, result.message);
  return result.state;
}

const flags = ['pick', 'spade', 'rod', 'tablet', 'rift', 'wardens'];

test('regional pools and station economies cover the permanent catalogue', () => {
  const sources = new Set<string>();
  for (const mix of [0, 1] as const) {
    for (const outcome of ['bad', 'okay', 'success'] as const) {
      for (let index = 0; index < 12; index++) {
        for (const { id } of regionDrops(mix, outcome, index, flags)) sources.add(id);
      }
    }
  }
  const sinks = new Set<string>([...Object.keys(fishValues), ...Object.keys(kudosTrade), ...keys.map(key => key.id), 'nectar', 'psyche', 'moon', 'mystery-seed']);
  for (const person of people) sinks.add(person.gift);
  for (const crop of crops) {
    sinks.add(crop.seed);
    sources.add(crop.crop);
  }
  for (const offer of [...baseUpgrades, ...broker, ...rituals, ...familiar, ...decorations, ...deliveries]) {
    for (const id of Object.keys(offer.cost)) sinks.add(id);
    if (offer.reward) for (const id of Object.keys(offer.reward)) sources.add(id);
  }
  for (const id of powerIds) for (const cost of powers[id].costs) for (const resource of Object.keys(cost)) sinks.add(resource);
  sources.add('kudos');
  assert.deepEqual([...Object.keys(items)].filter(id => !sources.has(id)), []);
  assert.deepEqual([...Object.keys(items)].filter(id => !sinks.has(id)), []);
  assert.deepEqual([...sources].filter(id => !items[id]), []);
  assert.deepEqual([...sinks].filter(id => !items[id]), []);
  assert.equal(Object.keys(fishValues).length, 27);
  assert.equal(crops.length, 9);

  const late = regionDrops(0, 'success', 1, flags);
  assert(late.some(drop => drop.id === 'lens'));
  assert(regionDrops(1, 'success', 1, flags).some(drop => drop.id === 'gigaros'));
  assert(!regionDrops(0, 'okay', 1, flags).some(drop => drop.id === 'lens'));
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


test('find sizes range from two to six cells and larger shapes get a bigger share per cell', () => {
  assert.deepEqual([...new Set(shapes.map(shape => shape.cells.length))], [2, 3, 4, 5, 6]);
  assert.deepEqual([2, 3, 4, 5, 6].map(shapeWeight), [3, 6, 10, 15, 21]);
  const [small, large] = bundleFinds([0, 6], { bones: 38, ashes: 6, psyche: 5 }, () => 0.5)
    .map(id => findSpec(id)!);
  assert(large.rewards.bones / 6 > small.rewards.bones / 2);
  assert.equal(small.rewards.bones + large.rewards.bones, 38);
});

function totalRewards(ids: string[]) {
  const totals: Record<string, number> = {};
  for (const id of ids) for (const [resource, count] of Object.entries(findSpec(id)!.rewards)) {
    totals[resource] = (totals[resource] ?? 0) + count;
  }
  return totals;
}

test('mixed finds preserve the pre-packing drop totals and keep Cinder scarce', () => {
  for (const [outcome, bones, ashes, psyche] of [['bad', 12, 3, 2], ['okay', 23, 4, 3], ['success', 38, 6, 5]] as const) {
    const budgets = [0, 1].flatMap(mix => [0, 1, 2].map(index =>
      Object.fromEntries(regionDrops(mix as 0 | 1, outcome, index, []).map(({ id, amount }) => [id, amount]))));
    let cinders = 0;
    for (let seed = 0; seed < 32; seed++) {
      const game = doAction(newGame(seed), { type: 'depart', outcome, difficulty: 'early' });
      const ids = game.pending!.stops.flat();
      const total = totalRewards(ids);
      assert.deepEqual([total.bones, total.ashes, total.psyche], [bones, ashes, psyche]);
      assert(budgets.some(budget =>
        Object.keys(budget).length === Object.keys(total).length &&
        Object.entries(budget).every(([id, amount]) => total[id] === amount)));
      const finds = ids.map(id => findSpec(id)!);
      assert(finds.filter(find => find.rewards.bones).length > finds.length / 2);
      for (const find of finds.filter(find => find.rewards.cinder)) {
        cinders++;
        assert.equal(find.rewards.cinder, 1);
        assert(find.rewards.bones > 0 && find.rewards.ashes > 0);
      }
    }
    if (outcome === 'bad') assert.equal(cinders, 0);
    else assert(cinders > 0 && cinders < 32);
  }
});

test('new bad runs have two loot stops at every difficulty', () => {
  for (const [difficulty, bones] of [['early', 12], ['mid', 15], ['hard', 18]] as const) {
    const game = newGame(2);
    game.clears = ['early', 'mid'];
    const result = doAction(game, { type: 'depart', outcome: 'bad', difficulty });
    assert.equal(result.pending!.stops.length, 2);
    assert.equal(totalRewards(result.pending!.stops.flat()).bones, bones);
  }
});

test('irregular footprints leave their gaps usable and rotate without losing cells', () => {
  const game = newGame(2);
  const zigzag = bundleId(3, { silver: 10, bones: 3 });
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
  let game = doAction(newGame(6), { type: 'depart', outcome: 'success', difficulty: 'early' });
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
  game = doAction(game, { type: 'offer', id: 'open-broker' });
  game = doAction(game, { type: 'offer', id: 'buy-seal' });
  game = doAction(game, { type: 'depart', outcome: 'success', difficulty: 'early' });
  const small = bundleId(0, { bones: 3 });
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
  assert.equal(apply(game, { type: 'depart', outcome: 'success', difficulty: 'mid' }).ok, false);
  assert.equal(apply(game, { type: 'expand-pack' }).ok, false);
  assert(insert(game.grids.backpack, 'backpack', bundleId(3, { silver: 10, bones: 3 })));
  assert(insert(game.grids.backpack, 'backpack', bundleId(0, { cinder: 3, ashes: 1, bones: 2 })));
  game = doAction(game, { type: 'offer', id: 'open-broker' });
  game = doAction(game, { type: 'offer', id: 'buy-pass' });
  game = doAction(game, { type: 'scrap' });
  assert.equal(game.resources.silver, 10);
  assert.equal(game.resources.cinder, 3);
  assert.equal(game.resources.ashes, 6);
  assert.equal(game.resources.bones, 29);
  assert.deepEqual(game.grids.backpack.map(stack => stack.id), ['pass']);
  assert.equal(apply(game, { type: 'scrap' }).ok, false);
  game = doAction(game, { type: 'depart', outcome: 'success', difficulty: 'early' });
  while (game.pending) game = doAction(game, { type: 'advance', discard: true });
  game = doAction(game, { type: 'expand-pack' });
  assert.deepEqual(gridSize('backpack', game.backpackCapacity), [5, 6]);
  assert.equal(game.resources.silver, 1);
  game = doAction(game, { type: 'depart', outcome: 'success', difficulty: 'mid' });
  assert.equal(game.pending!.stops.length, 9);
  while (game.pending) game = doAction(game, { type: 'advance', discard: true });
  game.resources.bones = 42;
  game.resources.bronze = 12;
  game.resources.nightmare = 4;
  const expanded = doAction(game, { type: 'expand-pack' });
  assert.deepEqual(gridSize('backpack', expanded.backpackCapacity), [6, 6]);
  const hard = doAction(expanded, { type: 'depart', outcome: 'success', difficulty: 'hard' });
  assert.equal(hard.pending!.stops.length, 11);
  assert(hard.pending!.stops.flat().every(id => findSpec(id)));
});

test('packed keys occupy cells until their event, then death removes remaining keys', () => {
  const observed = new Set();
  for (let seed = 1; seed < 35; seed++) {
    let game = newGame(seed);
    for (const key of keys) assert(insert(game.grids.backpack, 'backpack', key.id));
    const outcome = seed % 2 ? 'okay' : 'success';
    game = doAction(game, { type: 'depart', outcome, difficulty: 'early' });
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
  const equipped = dice.slice(0, 5).map(die => die.id);
  const legacy = {
    ...newGame(10), version: 1, backpackCapacity: 40, equipped, sigils: {}, grasp: 2, garden: [null, null, null],
    grids: { backpack: [{ id: 'bones', amount: 17 }, { id: 'pass', amount: 1 }], stash: [{ id: 'silver', amount: 5 }], loot: [{ id: 'bones', amount: 6 }] },
    pending: { route: 'underworld', outcome: 'success', eventKey: null, keepsake: null,
      dice: dice.slice(0, 5).map(die => ({ id: die.id, face: die.faces[0] })), temporary: 'Legacy run' },
    trips: 4, achievements: ['return', 'clear'],
  };
  const loaded = decode(JSON.stringify(legacy))!;
  assert.equal(loaded.version, 3);
  assert.equal(loaded.trips, 4);
  assert.equal(loaded.backpackCapacity, 24);
  assert.deepEqual(loaded.resources, { bones: 23, silver: 5 });
  assert.equal(loaded.grids.backpack[0].id, 'pass');
  assert.equal(loaded.pending?.stops.length, 1);
  assert.equal(doAction(loaded, { type: 'advance', discard: false }).trips, 5);
  assert.deepEqual(decode(JSON.stringify(loaded)), loaded);
});

test('migration preserves version 2 stations and loadout and refunds Altar purchases once', () => {
  const equipped = ['wick', 'pollen', 'breakwater', 'sundial', 'moth'];
  const legacy = {
    ...newGame(40), version: 2, equipped, achievements: ['altar', 'clear'], clears: ['early'],
    garden: [null, null, { crop: 'nightshade', ready: 5 }], sigils: { bounty: { rank: 3, active: true } }, grasp: 4,
  };
  const game = decode(JSON.stringify(legacy))!;
  assert.equal(game.version, 3);
  assert.deepEqual(game.equipped, equipped);
  assert.equal(powerValue(game.powers, 'dice'), 5);
  assert.equal(gardenSlots(game.flags), 3);
  assert.equal(game.garden[2]?.crop, 'nightshade');
  assert.equal(game.resources.ashes, 11);
  assert.equal(game.resources.cinder, 1);
  assert.equal(game.resources.moon, 3);
  assert.equal(game.resources.psyche, 13);
  assert(game.flags.includes('broker-trade') && game.flags.includes('broker-supplies'));
  assert.deepEqual(decode(JSON.stringify(game)), game);
});

test('saved single-resource finds keep their original payout', () => {
  const old = newGame(17);
  old.grids.backpack = [{ id: 'find:silver:mid:3', x: 0, y: 0, rotation: 0 }];
  const loaded = decode(JSON.stringify(old))!;
  assert.deepEqual(doAction(loaded, { type: 'scrap' }).resources.silver, 12);
});

test('vendors, gifts, gardening and dice work from the resource balance', () => {
  let game = newGame(11);
  Object.assign(game.resources, { ashes: 12, moly: 1 });
  const setup = ['sundial', ...game.equipped.slice(1)];
  game = doAction(game, { type: 'offer', id: 'open-dice' });
  assert.equal(apply(game, { type: 'save-dice', ids: setup }).ok, false);
  game = doAction(game, { type: 'offer', id: 'open-altar' });
  game = doAction(game, { type: 'upgrade-power', id: 'recovery' });
  game = doAction(game, { type: 'save-dice', ids: setup });
  game = doAction(game, { type: 'gift', person: 'ivo' });
  assert.equal(apply(game, { type: 'equip-keepsake', id: 'star-chart' }).ok, false);
  game = doAction(game, { type: 'offer', id: 'open-keepsakes' });
  game = doAction(game, { type: 'equip-keepsake', id: 'star-chart' });
  const beforeGarden = apply(game, { type: 'plant', slot: 0, seed: 'nightshade-seed' });
  assert.equal(beforeGarden.ok, false);
  game = doAction(game, { type: 'offer', id: 'open-garden' });
  game = doAction(game, { type: 'plant', slot: 0, seed: 'nightshade-seed' });
  game = doAction(game, { type: 'depart', outcome: 'bad', difficulty: 'early' });
  assert.equal(game.pending?.keepsake, 'star-chart');
  assert(game.pending?.dice.some(die => die.id === 'sundial'));
  while (game.pending) game = doAction(game, { type: 'advance', discard: true });
  game = doAction(game, { type: 'harvest', slot: 0 });
  assert.equal(game.resources.nightshade, 1);
  assert.equal(game.stats.harvests, 1);
});

test('new games gate services and add garden plots in order', () => {
  let game = newGame(8);
  assert.deepEqual(landmarks.filter(site => isStationOpen(game.flags, site.id)).map(site => site.id),
    ['gate', 'ivo', 'scrapper', 'vesper', 'mara', 'cauldron']);
  Object.assign(game.resources, { bones: 200, moly: 1, fabric: 1, psyche: 40, nightshade: 1, lotus: 3, wheat: 2, moon: 1, silver: 1, obol: 2 });
  const buy = (id: string) => { game = doAction(game, { type: 'offer', id }); };
  for (const id of ['buy-pass', 'buy-ashes', 'open-supplies', 'open-trade', 'plot-two', 'delivery-ashes']) {
    assert.equal(apply(game, { type: 'offer', id }).ok, false, id);
  }
  buy('open-broker');
  buy('buy-pass');
  assert.equal(apply(game, { type: 'offer', id: 'buy-ashes' }).ok, false);
  assert.equal(apply(game, { type: 'kudos', id: 'silver' }).ok, false);
  buy('open-supplies');
  buy('buy-ashes');
  assert.equal(apply(game, { type: 'kudos', id: 'silver' }).ok, false);
  buy('open-trade');
  game = doAction(game, { type: 'kudos', id: 'silver' });
  buy('open-ledger');
  buy('delivery-ashes');
  const plots = ['open-garden', 'plot-two', 'plot-three', 'plot-four'];
  for (const [index, id] of plots.entries()) {
    assert.equal(gardenSlots(game.flags), index);
    if (plots[index + 1]) assert.equal(apply(game, { type: 'offer', id: plots[index + 1] }).ok, false);
    buy(id);
  }
  assert.equal(gardenSlots(game.flags), 4);
  assert.equal(apply(game, { type: 'plant', slot: 4, seed: 'nightshade-seed' }).ok, false);
  game = doAction(game, { type: 'plant', slot: 3, seed: 'nightshade-seed' });
  assert.deepEqual(decode(JSON.stringify(game)), game);
});

test('Altar powers rank up and affect simulated battles, dice, and relic rewards', () => {
  let game = newGame(75);
  assert.equal(game.equipped.length, 3);
  assert.equal(apply(game, { type: 'upgrade-power', id: 'recovery' }).ok, false);
  game = doAction(game, { type: 'offer', id: 'open-dice' });
  game.resources.ashes = 500;
  game = doAction(game, { type: 'offer', id: 'open-altar' });
  assert.equal(apply(game, { type: 'upgrade-power', id: 'rerolls' }).ok, false);
  Object.assign(game.resources, { cinder: 10, fabric: 10, moon: 20, star: 10, psyche: 200 });
  for (const id of powerIds) {
    for (const [index, cost] of powers[id].costs.entries()) {
      const before = game.resources;
      game = doAction(game, { type: 'upgrade-power', id });
      assert.equal(powerValue(game.powers, id), powers[id].values[index + 1]);
      for (const [resource, amount] of Object.entries(cost)) assert.equal(game.resources[resource], before[resource] - amount);
    }
    assert.equal(apply(game, { type: 'upgrade-power', id }).ok, false);
  }
  assert.equal(game.equipped.length, 5);
  assert.equal(new Set(game.equipped).size, 5);
  assert(game.achievements.includes('altar-twelve'));
  const comparison = doAction(newGame(75), { type: 'depart', outcome: 'bad', difficulty: 'early' });
  game = doAction(game, { type: 'depart', outcome: 'bad', difficulty: 'early' });
  const run = game.pending!;
  assert.equal(run.dice.length, 5);
  assert.equal(run.power?.recovery, 3);
  assert.equal(run.power?.rerolls, 2);
  assert.equal(run.battle?.imprints.length, 3);
  assert(run.battle!.rerolled <= 2);
  const relic = starterRelics.find(entry => entry.id === run.power?.relic)!;
  assert(relic);
  assert.equal(totalRewards(run.stops.flat())[relic.resource],
    totalRewards(comparison.pending!.stops.flat())[relic.resource] + relic.amount);
  assert.deepEqual(decode(JSON.stringify(game)), game);
  game = doAction(game, { type: 'advance', discard: true });
  assert.equal(game.pending?.battle?.health, 0);
  game = doAction(game, { type: 'advance', discard: true });
  assert.equal(game.stats.deaths, 1);

  const countByCells = (rarity: { uncommon: number; rare: number }) => {
    const counts = Array<number>(7).fill(0);
    for (let index = 0; index < 100; index++) {
      const shape = chooseShape('early', () => (index + 0.5) / 100, 2, rarity);
      counts[shapes[shape].cells.length]++;
    }
    return [counts[4], counts[5] + counts[6]];
  };
  assert.deepEqual(countByCells({ uncommon: 0, rare: 0 }), [20, 10]);
  assert.deepEqual(countByCells({ uncommon: 30, rare: 6 }), [50, 16]);
});

test('each achievement unlocks one die, and progress unlocks it for the Dice Box', () => {
  assert.equal(Object.keys(goals).length, 30);
  assert.deepEqual(dice.flatMap(die => 'goal' in die ? [die.goal] : []).sort(), Object.keys(goals).sort());
  assert.equal(new Set(dice.map(die => die.id)).size, 35);
  assert(dice.every(die => die.faces.length === 6));
  let game = doAction(newGame(33), { type: 'offer', id: 'open-dice' });
  const ids = ['cairn', ...game.equipped.slice(1)];
  for (let trip = 0; trip < 3; trip++) {
    assert.deepEqual(achievementProgress(game, 'trail-three'), { value: trip, target: 3 });
    assert.equal(apply(game, { type: 'save-dice', ids }).ok, false);
    game = doAction(game, { type: 'depart', outcome: 'bad', difficulty: 'early' });
    while (game.pending) game = doAction(game, { type: 'advance', discard: true });
  }
  assert(game.achievements.includes('fall-three'));
  assert.deepEqual(doAction(game, { type: 'save-dice', ids }).equipped, ids);
});
