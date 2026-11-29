
import {
  crops, decorations, deliveries, dice, familiar, fishValues, goals, items, keepsakes, keys, kinds, kudosTrade,
  people, resourceText, rituals, zones, type Cost, type Goal, type Offer, type Outcome,
} from './content.ts';
import { achievementProgress, keyOffers, outcomeLabels, packUpgrade, supplyOffers, unlocked, type Action, type Game } from './game.ts';
import { difficulties, findSpec, type Difficulty } from './finds.ts';
import { gridSize, stackAt, startingBackpackCapacity } from './inventory.ts';
import { baseUpgrades, gardenSlots, isStationOpen, powerIds, powerLabel, powers, powerValue, starterRelics, stationUpgrades } from './progression.ts';
import { button, el, picture } from './elements.ts';
import { landmarks, rooms, type LandmarkId, type RoomId } from './world.ts';
import type { Bags } from './bag-view.ts';

export type Page = LandmarkId | 'guide' | 'backpack' | 'journal' | 'loot' | 'settings' | 'reset';
export const panels: Record<Page, string> = {
  gate: 'Run Gate', broker: 'Broker', altar: 'Altar', cauldron: 'Cauldron', scrapper: 'Scrapper',
  garden: 'Garden', ledger: 'Delivery Ledger', dice: 'Dice Box', keepsakes: 'Keepsakes',
  familiar: 'Familiar', decorator: 'Decorator', vesper: 'Vesper', ivo: 'Ivo', mara: 'Mara',
  guide: 'Outpost Map', backpack: 'Backpack', journal: 'Journal', loot: 'Simulated Run',
  settings: 'Settings', reset: 'Reset progress?',
};

type PanelConfig = {
  state: Game;
  page: Page;
  tab: string;
  difficulty: Difficulty;
  outcome: Outcome;
  plot: number;
  discard: boolean;
  draftDice: readonly string[];
  toggleDie: (id: string) => void;
  cancelLoadout: () => void;
  bags: Bags;
  action: (action: Action) => void;
  setTab: (tab: string) => void;
  setDifficulty: (difficulty: Difficulty) => void;
  setOutcome: (outcome: Outcome) => void;
  setPlot: (plot: number) => void;
  setDiscard: (discard: boolean) => void;
  showSettings: (page: 'settings' | 'reset') => void;
  resetProgress: () => void;
  go: (id: LandmarkId) => void;
  goToRoom: (id: RoomId) => void;
};

function help(text: string) { return el('p', 'panel-help', text); }

export function buildPanel(config: PanelConfig): HTMLElement {
  const { state, page, tab, difficulty, outcome, plot, discard, action, setTab, setPlot, setDiscard, go, bags } = config;
  const content = el('div', 'panel-content panel-' + page);
  const pack = state.grids.backpack;
  const current = (id: string) => state.resources[id] ?? 0;
  const canPay = (cost: Cost) => Object.entries(cost).every(([id, amount]) => current(id) >= amount);
  const act = (label: string, request: Action, disabled = false, className = 'button') => {
    const node = button(label, () => action(request), className, disabled);
    node.dataset.focusKey = request.type + '-' + ('id' in request ? request.id : 'slot' in request ? request.slot : label);
    return node;
  };
  const tabs = (labels: string[], active = tab || labels[0]) => el('div', 'tabs', ...labels.map(label => {
    const control = button(label, () => setTab(label), 'tab');
    control.setAttribute('aria-pressed', String(active === label));
    control.dataset.focusKey = 'tab-' + label;
    return control;
  }));
  const price = (cost: Cost) => el('span', 'price' + (canPay(cost) ? '' : ' shortfall'), resourceText(cost));
  const transferable = () => pack.some(stack => findSpec(stack.id));
  const row = (heading: string, description: string, controls: HTMLElement, cost?: Cost, icon?: string) =>
    el('article', 'offer', icon ? el('span', 'aside-glyph', icon) : null,
      el('div', 'offer-copy', el('h3', '', heading), el('p', '', description)),
      el('div', 'offer-action', cost ? price(cost) : null, controls));
  const showOffers = (offers: Offer[], label: string) => offers.map(offer => {
    const done = !!offer.flag && state.flags.includes(offer.flag);
    const key = keys.find(entry => offer.reward && entry.id in offer.reward);
    const owned = key && pack.some(stack => stack.id === key.id);
    const locked = offer.requires && !state.flags.includes(offer.requires);
    const prerequisite = [...baseUpgrades, ...rituals, ...familiar].find(entry => entry.flag === offer.requires);
    const description = locked && prerequisite ? 'Requires ' + prerequisite.name + '. ' + offer.description :
      key ? offer.description + ' ' + key.w + ' × ' + key.h + ' cells.' : offer.description;
    return row(offer.name, description,
      act(done ? 'Completed' : owned ? 'Packed' : locked ? 'Locked' : label, { type: 'offer', id: offer.id },
        done || !!owned || !!locked || !canPay(offer.cost) || (label === 'Order' && state.parcel !== null)),
      offer.cost, key ? '⚿' : undefined);
  });

  const station = stationUpgrades[page];
  if (station && !isStationOpen(state.flags, page)) {
    content.append(row(station.name, 'Unlock at the Cauldron. ' + station.description,
      button('Walk to Cauldron', () => go('cauldron'), 'button primary'), station.cost, '◇'));
  } else if (page === 'settings') {
    const reset = button('Reset progress', () => config.showSettings('reset'), 'button danger');
    reset.dataset.focusKey = 'show-reset';
    content.append(row('Saved game', 'Start a new game with a ' + startingBackpackCapacity + '-slot backpack.', reset));
  } else if (page === 'reset') {
    const cancel = button('Cancel', () => config.showSettings('settings'));
    cancel.dataset.focusKey = 'cancel-reset';
    content.append(help('This will permanently erase your saved Lanternwake progress in this browser, including your items and unlocks.'),
      el('div', 'panel-footer', cancel, button('Reset and start over', config.resetProgress, 'button danger')));
  } else if (page === 'backpack') {
    content.append(bags.view('backpack'));
  } else if (page === 'scrapper') {
    const yieldByResource: Record<string, number> = {};
    for (const stack of pack) {
      const find = findSpec(stack.id);
      if (!find) continue;
      for (const [id, amount] of Object.entries(find.rewards)) yieldByResource[id] = (yieldByResource[id] ?? 0) + amount;
    }
    const at = bags.selectedPlace();
    const selected = at && stackAt(pack, at.x, at.y);
    const overview = el('div', 'scrapper-summary',
      el('section', 'offer', el('div', 'offer-copy', el('h3', '', 'Scrap yield'),
        help(resourceText(yieldByResource) || 'Bring finds back from a run to break them down.')),
      el('div', 'offer-action',
        act('Scrap selected', { type: 'scrap', at }, !selected || !findSpec(selected.id)),
        act('Scrap all', { type: 'scrap' }, !transferable(), 'button primary'))));
    content.append(help('Break down finds to add their resources to your balance.'),
      el('div', 'scrapper-layout', overview, bags.view('backpack')));
  } else if (page === 'guide') {
    const overview = el('div', 'room-overview', picture('outpost', 'room-overview-art'));
    content.append(overview);
    for (const room of rooms) {
      const pin = button(room.glyph, () => config.goToRoom(room.id), 'room-pin');
      pin.style.left = room.x + '%';
      pin.style.top = room.y + '%';
      pin.setAttribute('aria-label', 'Walk to ' + room.name);
      overview.append(pin);
      const list = el('div', 'wayfinder-group');
      for (const site of landmarks.filter(entry => entry.room === room.id)) {
        const control = button('', () => go(site.id), 'wayfinder-row');
        const description = isStationOpen(state.flags, site.id) ? site.description : 'Unlock at the Cauldron';
        control.setAttribute('aria-label', site.name);
        control.setAttribute('aria-description', description);
        control.append(el('span', 'aside-glyph', site.glyph), el('span', '', el('strong', '', site.name), el('small', '', description)));
        list.append(control);
      }
      content.append(list);
    }
  } else if (page === 'journal') {
    content.append(tabs(['Achievements', 'Resources']));
    if (tab === 'Resources') content.append(resourceList(state.resources));
    else {
      for (const id of Object.keys(goals) as Goal[]) {
        const goal = goals[id];
        const earned = state.achievements.includes(id);
        const { value, target } = achievementProgress(state, id);
        const reward = dice.find(die => 'goal' in die && die.goal === id)!;
        content.append(row(goal.name, goal.description + ' Unlocks ' + reward.name + '.',
          el('span', earned ? 'badge minted' : 'badge', earned ? 'Earned' : value + ' / ' + target), undefined, reward.glyph));
      }
    }
  } else if (page === 'broker') {
    const services = ['Keys'];
    if (state.flags.includes('broker-supplies')) services.push('Supplies');
    if (state.flags.includes('broker-trade')) services.push('Trade');
    const service = services.includes(tab) ? tab : 'Keys';
    content.append(tabs(services, service));
    if (service === 'Trade') {
      const goods = Object.keys({ ...fishValues, ...kudosTrade }).filter(id => current(id) > 0);
      if (!goods.length) content.append(help('Bring fish, minerals, plants, or trophies to trade.'));
      for (const id of goods) {
        const fish = id in fishValues;
        const gain = fish ? fishValues[id] + ' Bones' : kudosTrade[id] + ' Kudos';
        content.append(row(items[id].name, current(id) + ' in your balance · Receive ' + gain,
          act('Trade one', { type: fish ? 'fish' : 'kudos', id }), undefined, kinds[items[id].kind].glyph));
      }
    } else {
      const stock = service === 'Supplies' ? supplyOffers : keyOffers;
      content.append(...showOffers(stock, 'Buy'));
    }
  } else if (page === 'cauldron') {
    content.append(tabs(['Base upgrades', 'Rituals']));
    if (tab === 'Rituals') content.append(...showOffers(rituals, 'Craft'));
    else {
      content.append(...showOffers(baseUpgrades, 'Unlock'));
      const upgrade = packUpgrade(state);
      const [width, height] = gridSize('backpack', state.backpackCapacity);
      if (upgrade) {
        const eligible = state.clears.includes(upgrade.clear);
        content.append(row('Expand backpack to ' + (width + 1) + ' × ' + height,
          eligible ? 'Add one column to your backpack.' : 'Clear ' + difficulties[upgrade.clear].name + ' difficulty to unlock.',
          act('Expand backpack', { type: 'expand-pack' }, !eligible || !canPay(upgrade.cost)), upgrade.cost));
      } else content.append(help('Your backpack is fully expanded at ' + width + ' × ' + height + '.'));
    }
  } else if (page === 'familiar') {
    content.append(help('Biscuit has a nose for plants and loose change.'), ...showOffers(familiar, 'Offer'));
  } else if (page === 'decorator') {
    content.append(help('Trade spare reagents for Kudos at the Broker, then spend them on the outpost.'), ...showOffers(decorations, 'Commission'));
  } else if (page === 'ledger') {
    if (state.parcel) {
      const ready = state.parcel.ready <= state.trips;
      const order = deliveries.find(offer => offer.id === state.parcel?.offer)!;
      content.append(row(order.name, ready ? 'Your parcel is ready.' : 'Your order arrives after the next run.',
        act('Collect parcel', { type: 'collect-parcel' }, !ready, 'button primary')));
    }
    content.append(help('Order supplies with Obol Points recovered from expeditions.'), ...showOffers(deliveries, 'Order'));
  } else if (page === 'garden') {
    content.append(help('Plant a seed from your resource balance. Each completed run advances every plot.'));
    const plots = el('div', 'plot-list');
    state.garden.slice(0, gardenSlots(state.flags)).forEach((plant, i) => {
      const selected = i === plot;
      const control = button('', () => setPlot(i), 'plot');
      control.dataset.focusKey = 'plot-' + i;
      control.setAttribute('aria-pressed', String(selected));
      control.append(el('span', 'aside-glyph', plant ? '❧' : '◇'), el('strong', '', 'Plot ' + (i + 1)),
        el('small', '', plant ? items[plant.crop].name : 'Empty soil'));
      plots.append(control);
    });
    content.append(plots);
    const plant = state.garden[plot];
    if (plant) {
      const remaining = plant.ready - state.trips;
      content.append(row(items[plant.crop].name,
        remaining > 0 ? remaining + (remaining === 1 ? ' run' : ' runs') + ' until harvest.' : 'Ready to harvest.',
        act('Harvest', { type: 'harvest', slot: plot }, remaining > 0, 'button primary')));
    } else {
      const seeds = Object.values(items).filter(item => item.kind === 'seed' && current(item.id));
      if (!seeds.length) content.append(help('You have no seeds to plant.'));
      for (const seed of seeds) content.append(row(seed.name, current(seed.id) + ' available.',
        act('Plant', { type: 'plant', slot: plot, seed: seed.id }), undefined, '✿'));
    }
  } else if (page === 'altar') {
    content.append(help('Purchased ranks are permanent and apply automatically to each run.'));
    for (const id of powerIds) {
      const power = powers[id];
      const rank = state.powers[id] ?? 0;
      const cost = power.costs[rank];
      const stats = 'Current ' + powerLabel(id, power.values[rank]) +
        (cost ? ' · Next ' + powerLabel(id, power.values[rank + 1]) : '');
      content.append(row(power.name + ' · Rank ' + rank + ' / ' + power.costs.length, power.description + ' ' + stats,
        act(cost ? 'Upgrade' : 'Max rank', { type: 'upgrade-power', id }, !cost || !canPay(cost)), cost, power.glyph));
    }
  } else if (page === 'dice') {
    const { draftDice, toggleDie, cancelLoadout } = config;
    const loadoutSize = powerValue(state.powers, 'dice');
    const extra = draftDice.length - loadoutSize;
    const tally = el('strong', 'dice-tally' + (extra > 0 ? ' over-capacity' : ''),
      draftDice.length + ' / ' + loadoutSize + ' dice selected');
    tally.setAttribute('role', 'status');
    const cancel = button('Cancel', cancelLoadout);
    cancel.dataset.focusKey = 'cancel-loadout';
    content.append(el('div', 'dice-toolbar', tally, cancel,
      act('Save loadout', { type: 'save-dice', ids: draftDice }, draftDice.length !== loadoutSize, 'button primary')),
      help(extra > 0 ? 'Unequip ' + extra + (extra === 1 ? ' die' : ' dice') + ' to save.' : 'Choose ' + loadoutSize + ' unlocked dice for your next run.'),
      tabs(['Unlocked', 'All dice']));
    const list = el('div', 'dice-list');
    for (const die of dice) {
      const locked = 'goal' in die && !state.achievements.includes(die.goal);
      if (locked && tab !== 'All dice') continue;
      const equipped = draftDice.includes(die.id);
      const toggle = button(locked ? 'Locked' : (equipped ? 'Unequip ' : 'Equip ') + die.name,
        () => toggleDie(die.id), 'button', locked);
      toggle.dataset.focusKey = 'toggle-die-' + die.id;
      const faceList = el('div', 'die-faces', ...die.faces.map(face => el('span', face === 'Blank' ? 'face blank' : 'face', face)));
      list.append(el('article', 'die-card' + (equipped ? ' equipped' : ''),
        el('div', 'die-head', el('span', 'die-glyph', die.glyph), el('div', '', el('small', 'eyebrow', die.role), el('h3', '', die.name))),
        faceList, locked && 'goal' in die ? el('p', 'lock-text', goals[die.goal].description) : null, toggle));
    }
    content.append(list);
  } else if (page === 'keepsakes') {
    content.append(help('Earn keepsakes by gifting companions. Equip one to affect the finds on your next run.'));
    for (const gear of keepsakes) {
      const owner = people.find(person => person.keepsake === gear.id)!;
      const locked = !state.hearts[owner.id];
      const worn = state.keepsake === gear.id;
      content.append(row(gear.name, locked ? 'Earn by giving Nectar to ' + owner.name + '.' : gear.description,
        act(worn ? 'Unequip' : locked ? 'Locked' : 'Equip ' + gear.name, { type: 'equip-keepsake', id: gear.id }, locked), undefined, gear.glyph));
    }
  } else if (page === 'gate') {
    const tiers = el('div', 'run-options', el('h3', 'eyebrow', 'Difficulty'),
      el('div', 'outcomes', ...Object.entries(difficulties).map(([id, tier]) => {
        const available = unlocked(state, id as Difficulty);
        const chip = button(tier.name, () => config.setDifficulty(id as Difficulty), 'button run-choice', !available);
        chip.dataset.focusKey = 'difficulty-' + id;
        chip.setAttribute('aria-pressed', String(id === difficulty));
        chip.append(el('small', '', available ? tier.steps[outcome] + ' stops · ' + tier.multiplier + '× common loot' : 'Clear ' + (id === 'mid' ? 'Early' : 'Mid') + ' first'));
        return chip;
      })));
    const outcomes = el('div', 'run-options', el('h3', 'eyebrow', 'Simulated outcome'),
      el('div', 'outcomes', ...Object.entries(outcomeLabels).map(([id, label]) => {
        const choice = button(label, () => config.setOutcome(id as Outcome), 'button run-choice');
        choice.setAttribute('aria-pressed', String(id === outcome));
        choice.dataset.focusKey = 'outcome-' + id;
        return choice;
      })));
    content.append(tiers, outcomes, loadout(state.equipped, state.keepsake));
    if (transferable()) content.append(help('Your backpack still has finds. Visit the Scrapper if you want more room before leaving.'));
    content.append(el('div', 'panel-footer', act('Simulate Run', { type: 'depart', difficulty, outcome }, !unlocked(state, difficulty), 'button primary')));
  } else if (page === 'loot' && state.pending) {
    const run = state.pending;
    const last = run.stop + 1 === run.stops.length;
    const remaining = state.grids.loot.length;
    const activeKey = run.stop === 1 && keys.find(key => key.id === run.eventKey);
    const badge = el('span', 'badge', difficulties[run.difficulty].name);
    const stop = el('div', 'run-banner run-clear', el('span', 'aside-glyph', '✧'),
      el('div', '', el('strong', '', 'Loot stop ' + (run.stop + 1) + ' of ' + run.stops.length),
        el('p', '', outcomeLabels[run.outcome])), badge);
    content.append(stop);
    if (activeKey) content.append(el('p', 'run-note', activeKey.name + ' spent. ' + activeKey.event));
    const worn = keepsakes.find(gear => gear.id === run.keepsake);
    const relic = starterRelics.find(entry => entry.id === run.power?.relic);
    content.append(el('div', 'transfer-actions',
      act('Take what fits', { type: 'transfer-all', from: 'loot', to: 'backpack' }, remaining === 0),
      act('Move all to room', { type: 'transfer-all', from: 'backpack', to: 'loot' }, !transferable())),
      bags.view('loot', 'backpack'));
    const footer = el('div', 'panel-footer');
    if (discard) {
      footer.append(el('p', '', 'Leave ' + remaining + (remaining === 1 ? ' find' : ' finds') + ' in this room?'),
        button('Keep packing', () => setDiscard(false)),
        act(last ? 'Leave and return' : 'Leave and continue', { type: 'advance', discard: true }, false, 'button danger'));
    } else {
      if (last && run.outcome !== 'success') footer.append(el('p', '', 'This run ends in a death. You keep your finds and lose any remaining keys.'));
      footer.append(button(last ? 'Return to outpost' : 'Next loot stop', () => {
          if (remaining) setDiscard(true);
          else action({ type: 'advance', discard: false });
        }, 'button primary'));
    }
    content.append(footer, el('details', 'run-report', el('summary', '', 'Simulated battle and loadout'),
      loadout(run.dice.map(die => die.id), run.keepsake, run.dice.map(die => die.face)),
      run.battle ? help(run.battle.health + ' / 20 HP · ' + run.battle.healed + ' recovered · ' +
        run.battle.rerolled + ' / ' + run.power?.rerolls + ' rerolls used') : null,
      run.battle?.imprints.length ? help('Imprint offers · ' + run.battle.imprints.join(', ')) : null,
      relic ? help('Starter relic · ' + relic.name + ' added ' + resourceText({ [relic.resource]: relic.amount }) + ' to this run’s loot.') : null,
      help(run.temporary + ' appeared during this run.'), worn ? help(worn.description) : null));
  } else {
    const person = people.find(entry => entry.id === page);
    if (person) {
      const hearts = state.hearts[person.id];
      const gift = hearts === 2 ? person.gift : 'nectar';
      const meter = el('div', 'hearts', ...[0, 1, 2].map(index => el('span', hearts > index ? 'filled' : '', '♥')));
      meter.setAttribute('aria-label', hearts + ' of 3 hearts');
      content.append(el('div', 'conversation', el('div', 'portrait', picture(person.art, 'portrait-art')),
        el('div', 'dialogue-copy', el('div', 'eyebrow', person.role), meter,
          el('p', 'line' + (hearts === 3 ? ' date' : ''), hearts === 3 ? person.date : '“' + person.lines[hearts] + '”'),
          hearts === 3 ? el('span', 'badge minted', 'Three hearts') : el('div', 'gift-action',
            act((hearts === 2 ? 'Offer ' : 'Gift ') + items[gift].name, { type: 'gift', person: person.id },
              !current(gift), 'button primary'), el('small', '', current(gift) + ' available')))));
    }
  }
  return content;
}

function loadout(equipped: readonly string[], keepsake: string | null, faces?: string[]) {
  return el('div', 'loadout',
    ...equipped.map((id, i) => {
      const die = dice.find(entry => entry.id === id);
      return die ? el('span', 'loadout-die', el('span', '', die.glyph), die.name + (faces ? ' · ' + faces[i] : '')) : null;
    }),
    el('span', 'loadout-gear', keepsakes.find(entry => entry.id === keepsake)?.name ?? 'No keepsake'));
}

function resourceList(balance: Record<string, number>) {
  const field = el('input', 'search');
  field.type = 'search';
  field.placeholder = 'Search resources';
  field.setAttribute('aria-label', 'Search resources');
  const list = el('div', 'resource-list');
  const sources = (id: string) => {
    const crop = crops.find(entry => entry.crop === id);
    if (crop) return 'Garden · ' + crop.name;
    const area = Object.entries(zones).find(([zone, data]) =>
      data.materials.some(entry => entry === id) || data.trophy === id || id.startsWith('fish-' + zone + '-'));
    if (area) return area[1].name + (items[id].kind === 'fish' ? ' · Fishing' : '');
    const recipes = rituals.filter(offer => offer.reward && id in offer.reward);
    if (recipes.length) return 'Cauldron · ' + recipes[0].name;
    if (keys.some(key => key.id === id) || ['baths', 'lures', 'ambrosia', 'kudos'].includes(id)) return 'Broker';
    return 'Expeditions';
  };
  const filter = () => {
    const query = field.value.trim().toLowerCase();
    list.replaceChildren();
    for (const item of Object.values(items).filter(item =>
      [item.name, item.kind, sources(item.id)].some(value => value.toLowerCase().includes(query)))) {
      list.append(el('article', 'resource-row',
        el('span', 'aside-glyph', kinds[item.kind].glyph),
        el('div', '', el('h3', '', item.name), el('p', '', item.role)),
        el('small', '', sources(item.id), item.kind === 'key' ? null : el('strong', 'resource-balance', (balance[item.id] ?? 0) + ' owned'))));
    }
    if (!list.childElementCount) list.append(help('No matching resource.'));
  };
  field.addEventListener('input', filter);
  filter();
  return el('div', 'catalogue', field, list);
}
