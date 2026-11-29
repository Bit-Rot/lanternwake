
import {
  broker, crops, decorations, deliveries, dice, familiar, fishValues, goals, items, keepsakes, keys, kinds, kudosTrade,
  people, rituals, routes, sigils, zones, type Cost, type Offer, type Route,
} from './content.ts';
import { loadoutSize, outcomeLabels, usedGrasp, type Action, type Game } from './game.ts';
import { quantity, startingBackpackCapacity } from './inventory.ts';
import { button, el, picture } from './elements.ts';
import { landmarks, rooms, type LandmarkId, type RoomId } from './world.ts';
import type { Bags } from './bag-view.ts';

export type Page = LandmarkId | 'guide' | 'backpack' | 'journal' | 'loot' | 'settings' | 'reset';
export const panels: Record<Page, string> = {
  gate: 'Run Gate', broker: 'Broker', altar: 'Altar', cauldron: 'Cauldron', stash: 'Stash',
  garden: 'Garden', ledger: 'Delivery Ledger', dice: 'Dice Box', keepsakes: 'Keepsakes',
  familiar: 'Familiar', decorator: 'Decorator', vesper: 'Vesper', ivo: 'Ivo', mara: 'Mara',
  guide: 'Outpost Map', backpack: 'Backpack', journal: 'Journal', loot: 'Run Results',
  settings: 'Settings', reset: 'Reset progress?',
};

type PanelConfig = {
  state: Game;
  page: Page;
  tab: string;
  route: Route;
  plot: number;
  discard: boolean;
  draftDice: readonly string[];
  toggleDie: (id: string) => void;
  cancelLoadout: () => void;
  bags: Bags;
  action: (action: Action) => void;
  setTab: (tab: string) => void;
  setRoute: (route: Route) => void;
  setPlot: (plot: number) => void;
  setDiscard: (discard: boolean) => void;
  showSettings: (page: 'settings' | 'reset') => void;
  resetProgress: () => void;
  go: (id: LandmarkId) => void;
  goToRoom: (id: RoomId) => void;
};

function help(text: string) { return el('p', 'panel-help', text); }
function costText(cost: Cost) {
  return Object.entries(cost).map(([id, value]) => value + ' ' + items[id].name).join(' · ');
}

export function buildPanel(config: PanelConfig): HTMLElement {
  const { state, page, tab, route, plot, discard, action, setTab, setRoute, setPlot, setDiscard, go, bags } = config;
  const content = el('div', 'panel-content panel-' + page);
  const pack = state.grids.backpack;
  const current = (id: string) => quantity(pack, id);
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
  const price = (cost: Cost) => el('span', 'price' + (canPay(cost) ? '' : ' shortfall'), costText(cost));
  const transferable = () => pack.some(stack => items[stack.id].kind !== 'key');
  const row = (heading: string, description: string, controls: HTMLElement, cost?: Cost, icon?: string) =>
    el('article', 'offer', icon ? el('span', 'aside-glyph', icon) : null,
      el('div', 'offer-copy', el('h3', '', heading), el('p', '', description)),
      el('div', 'offer-action', cost ? price(cost) : null, controls));
  const showOffers = (offers: Offer[], label: string) => offers.map(offer => {
    const done = !!offer.flag && state.flags.includes(offer.flag);
    const key = keys.find(entry => offer.reward && entry.id in offer.reward);
    const owned = key && current(key.id) > 0;
    const locked = offer.requires && !state.flags.includes(offer.requires);
    const prerequisite = [...rituals, ...familiar].find(entry => entry.flag === offer.requires);
    const description = locked && prerequisite ? 'Requires ' + prerequisite.name + '. ' + offer.description :
      key ? offer.description + ' ' + key.w + ' × ' + key.h + ' cells.' : offer.description;
    return row(offer.name, description,
      act(done ? 'Completed' : owned ? 'Packed' : locked ? 'Locked' : label, { type: 'offer', id: offer.id },
        done || !!owned || !!locked || !canPay(offer.cost) || (label === 'Order' && state.parcel !== null)),
      offer.cost, key ? '⚿' : undefined);
  });

  if (page === 'settings') {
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
  } else if (page === 'stash') {
    content.append(help('Store materials here to free backpack space. Withdraw what you need before shopping or gifting.'),
      el('div', 'transfer-actions',
        act('Stash all', { type: 'transfer-all', from: 'backpack', to: 'stash' }, !transferable(), 'button primary'),
        act('Withdraw all', { type: 'transfer-all', from: 'stash', to: 'backpack' }, state.grids.stash.length === 0)),
      bags.view('backpack', 'stash'));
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
        control.setAttribute('aria-label', site.name);
        control.setAttribute('aria-description', site.description);
        control.append(el('span', 'aside-glyph', site.glyph), el('span', '', el('strong', '', site.name), el('small', '', site.description)));
        list.append(control);
      }
      content.append(list);
    }
  } else if (page === 'journal') {
    content.append(tabs(['Achievements', 'Resources']));
    if (tab === 'Resources') content.append(resourceList());
    else {
      for (const [id, goal] of Object.entries(goals)) {
        const unlocked = state.achievements.some(entry => entry === id);
        const reward = dice.find(die => 'goal' in die && die.goal === id)!;
        content.append(row(goal.name, goal.description + ' Unlocks ' + reward.name + '.', el('span', unlocked ? 'badge minted' : 'badge', unlocked ? 'Earned' : 'Locked'), undefined, reward.glyph));
      }
    }
  } else if (page === 'broker') {
    content.append(help('Bones in your backpack pay for purchases.'), tabs(['Keys', 'Supplies', 'Trade']));
    if (tab === 'Trade') {
      const goods = Object.keys({ ...fishValues, ...kudosTrade }).filter(id => current(id) > 0);
      if (!goods.length) content.append(help('Bring fish, minerals, plants, or trophies to trade.'));
      for (const id of goods) {
        const fish = id in fishValues;
        const gain = fish ? fishValues[id] + ' Bones' : kudosTrade[id] + ' Kudos';
        content.append(row(items[id].name, current(id) + ' in your backpack · Receive ' + gain,
          act('Trade one', { type: fish ? 'fish' : 'kudos', id }), undefined, kinds[items[id].kind].glyph));
      }
    } else {
      const keyTab = tab !== 'Supplies';
      const stock = broker.filter(offer => offer.id.startsWith('buy-') &&
        keys.some(key => 'buy-' + key.id === offer.id) === keyTab);
      content.append(...showOffers(stock, 'Buy'));
    }
  } else if (page === 'cauldron') {
    content.append(help('Brew reagents, craft gathering tools, and open new services.'), ...showOffers(rituals, 'Craft'));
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
    content.append(help('Plant a seed from your backpack. Each completed run advances every plot.'));
    const plots = el('div', 'plot-list');
    state.garden.forEach((plant, i) => {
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
      if (!seeds.length) content.append(help('Your backpack has no seeds.'));
      for (const seed of seeds) content.append(row(seed.name, current(seed.id) + ' in backpack.',
        act('Plant', { type: 'plant', slot: plot, seed: seed.id }), undefined, '✿'));
    }
  } else if (page === 'altar') {
    const capacityCost = { psyche: state.grasp * 2 };
    content.append(row('Altar capacity', usedGrasp(state) + ' of ' + state.grasp + ' capacity used.',
      act(state.grasp === 6 ? 'Maximum' : 'Increase capacity', { type: 'grasp' }, state.grasp >= 6 || !canPay(capacityCost)),
      state.grasp >= 6 ? undefined : capacityCost, '⬡'));
    for (const sigil of sigils) {
      const progress = state.sigils[sigil.id];
      const cost = progress ? { moon: progress.rank } : sigil.cost;
      const controls = progress ? el('div', 'inline-actions',
        act(progress.active ? 'Set aside' : 'Activate', { type: 'toggle-sigil', id: sigil.id },
          !progress.active && usedGrasp(state) + sigil.load > state.grasp),
        progress.rank < 3 ? act('Strengthen', { type: 'rank-sigil', id: sigil.id }, !canPay(cost)) : null)
        : act('Unlock', { type: 'unlock-sigil', id: sigil.id }, !canPay(cost));
      content.append(row(sigil.name + (progress ? ' · Rank ' + progress.rank : ''), sigil.load + ' capacity. ' + sigil.description,
        controls, progress?.rank === 3 ? undefined : cost, sigil.symbol));
    }
  } else if (page === 'dice') {
    const { draftDice, toggleDie, cancelLoadout } = config;
    const extra = draftDice.length - loadoutSize;
    const tally = el('strong', 'dice-tally' + (extra > 0 ? ' over-capacity' : ''),
      draftDice.length + ' / ' + loadoutSize + ' dice selected');
    tally.setAttribute('role', 'status');
    const cancel = button('Cancel', cancelLoadout);
    cancel.dataset.focusKey = 'cancel-loadout';
    content.append(el('div', 'dice-toolbar', tally, cancel,
      act('Save loadout', { type: 'save-dice', ids: draftDice }, draftDice.length !== loadoutSize, 'button primary')),
      help(extra > 0 ? 'Unequip ' + extra + (extra === 1 ? ' die' : ' dice') + ' to save.' : 'Choose any five unlocked dice for your next run.'));
    const list = el('div', 'dice-list');
    for (const die of dice) {
      const locked = 'goal' in die && !state.achievements.includes(die.goal);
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
    content.append(help('Earn keepsakes by gifting companions. Equip one to add its bonus to your next loot bag.'));
    for (const gear of keepsakes) {
      const owner = people.find(person => person.keepsake === gear.id)!;
      const locked = !state.hearts[owner.id];
      const worn = state.keepsake === gear.id;
      content.append(row(gear.name, locked ? 'Earn by giving Nectar to ' + owner.name + '.' : gear.description,
        act(worn ? 'Unequip' : locked ? 'Locked' : 'Equip ' + gear.name, { type: 'equip-keepsake', id: gear.id }, locked), undefined, gear.glyph));
    }
  } else if (page === 'gate') {
    content.append(el('div', 'mock-note', el('span', '', '✧'), 'Temporary run simulator'));
    const choices = el('div', 'route-choices', ...Object.entries(routes).map(([id, data]) => {
      const control = button('', () => setRoute(id as Route), 'route');
      control.setAttribute('aria-label', data.name);
      control.setAttribute('aria-description', data.description);
      control.setAttribute('aria-pressed', String(route === id));
      control.dataset.focusKey = 'route-' + id;
      control.append(el('span', 'aside-glyph', id === 'underworld' ? '☾' : '☀'), el('strong', '', data.name), el('small', '', data.description));
      return control;
    }));
    const outcomeDetail = { bad: 'Death in the first region', okay: 'Death farther along the route', success: 'Full clear and safe return' };
    content.append(choices, loadout(state.equipped, state.keepsake), el('div', 'outcomes',
      ...Object.entries(outcomeLabels).map(([id, label]) => {
        const outcome = id as keyof typeof outcomeLabels;
        const control = act(label, { type: 'depart', route, outcome }, false, 'button outcome ' + outcome);
        control.append(el('small', '', outcomeDetail[outcome]));
        return control;
      })));
  } else if (page === 'loot' && state.pending) {
    const run = state.pending;
    const success = run.outcome === 'success';
    const activeKey = keys.find(key => key.id === run.eventKey);
    const triggered = activeKey ? activeKey.name + ' spent. ' + activeKey.event : '';
    const lost = run.lost.map(id => items[id].name);
    content.append(el('div', 'run-banner' + (success ? ' run-clear' : ''),
      el('span', 'aside-glyph', success ? '✧' : '☽'),
      el('div', '', el('strong', '', outcomeLabels[run.outcome] + ' · ' + routes[run.route].name),
        el('p', '', success ? 'You returned safely. Unused keys survived.' : 'You fell. Your progression materials survived.')),
      el('span', 'badge', 'Simulated')));
    if (triggered) content.append(el('p', 'run-note', triggered));
    if (lost.length) content.append(el('p', 'run-note lost', 'Keys lost on death · ' + lost.join(', ')));
    const worn = keepsakes.find(gear => gear.id === run.keepsake);
    const report = el('details', 'run-report', el('summary', '', 'Loadout and run details'),
      loadout(run.dice.map(die => die.id), run.keepsake, run.dice.map(die => die.face)),
      help(run.temporary + ' appeared during this run.'),
      worn ? help(worn.name + ' · ' + worn.description) : null);
    content.append(report, el('div', 'transfer-actions',
      act('Take all loot', { type: 'transfer-all', from: 'loot', to: 'backpack' }, state.grids.loot.length === 0, 'button primary'),
      act('Move all to loot', { type: 'transfer-all', from: 'backpack', to: 'loot' }, !transferable())),
      bags.view('loot', 'backpack'));
    if (discard) {
      content.append(el('div', 'panel-footer', el('p', '', 'Leave ' + state.grids.loot.length + ' remaining loot stacks behind? Everything still in the loot bag will be discarded.'),
        button('Keep looting', () => setDiscard(false)), act('Leave remaining loot', { type: 'return', discard: true }, false, 'button danger')));
    } else {
      content.append(el('div', 'panel-footer', button('Return to outpost', () => {
        if (state.grids.loot.length) setDiscard(true);
        else action({ type: 'return', discard: false });
      }, 'button primary')));
    }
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
              !current(gift), 'button primary'), el('small', '', current(gift) + ' in backpack')))));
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

function resourceList() {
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
        el('small', '', sources(item.id))));
    }
    if (!list.childElementCount) list.append(help('No matching resource.'));
  };
  field.addEventListener('input', filter);
  filter();
  return el('div', 'catalogue', field, list);
}
