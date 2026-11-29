
import './style.css';
import { Bags } from './bag-view.ts';
import { items, type Outcome, type Route } from './content.ts';
import { button, el, picture } from './elements.ts';
import type { Difficulty } from './finds.ts';
import { apply, decode, newGame, saveKey, type Action, type Game } from './game.ts';
import { occupied } from './inventory.ts';
import { buildPanel, panels, type Page } from './panels.ts';
import { HubScene } from './scene.ts';

const root = document.querySelector<HTMLElement>('#app')!;
function load() {
  try { return decode(localStorage.getItem(saveKey)); }
  catch { return null; }
}
let state = load() ?? newGame();
let page: Page | null = null;
let route: Route = 'underworld';
let difficulty: Difficulty = 'early';
let outcome: Outcome = 'success';
let tab = '';
let plot = 0;
let discard = false;
let draftDice: string[] = [];
let focusBack: HTMLElement | null = null;
let toastTimer: number | undefined;

const field = el('div', 'field');
const hud = el('header', 'hud');
const bottom = el('div', 'bottom-hud');
const toast = el('div', 'toast');
const dialog = el('dialog', 'panel');
const dialogTop = el('div', 'panel-top');
const dialogTitle = el('h2', 'panel-title');
const panelBody = el('div', 'panel-body');
const panelMessage = el('div', 'panel-message');
const close = button('×', () => open(null), 'icon-button close');
close.setAttribute('aria-label', 'Close panel');
dialogTitle.id = 'panel-title';
dialog.setAttribute('aria-labelledby', dialogTitle.id);
for (const status of [toast, panelMessage]) {
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.hidden = true;
}
dialogTop.append(dialogTitle, close);
dialog.append(dialogTop, panelBody, panelMessage);
root.append(field, hud, bottom, toast, dialog);
toast.hidden = true;

const scene = new HubScene(field, id => open(id));
const bags = new Bags(dialog, () => state.grids, () => state.backpackCapacity,
  (from, to, rotation) => action({ type: 'move', from, to, rotation }), repaint);

const settings = button('', () => open('settings'), 'crest settings-toggle');
settings.setAttribute('aria-label', 'Settings');
settings.setAttribute('aria-haspopup', 'dialog');
settings.title = 'Settings';
settings.append(el('span', 'menu-lines'));
const brand = el('div', 'brand', settings, el('h1', '', 'Lanternwake'));
const trip = el('span', 'trip-count');
const coins = new Map<string, HTMLElement>();
const wallet = el('div', 'wallet');
for (const [id, icon] of [['bones', '✦'], ['ashes', '♨'], ['psyche', '◈'], ['nectar', '♥']]) {
  const count = el('strong', '', '0');
  const chain = el('div', 'wallet-item wallet-' + id, el('span', 'wallet-glyph', icon),
    el('div', 'wallet-copy', el('span', 'wallet-label', items[id].name), count));
  chain.setAttribute('role', 'group');
  chain.title = items[id].name + ' in your balance';
  wallet.append(chain);
  coins.set(id, count);
}
hud.append(brand, el('div', 'trip-pill', el('span', '', '◇'), trip), wallet);

const navigation = el('nav', 'hud-nav');
navigation.setAttribute('aria-label', 'Outpost controls');
function navButton(label: string, mark: string, shortcut: string, target: Page) {
  const entry = button('', () => open(target), 'nav-button');
  entry.setAttribute('aria-label', label);
  entry.setAttribute('aria-keyshortcuts', shortcut);
  entry.append(el('span', 'nav-glyph', mark), el('span', 'nav-label', label), el('kbd', '', shortcut));
  return entry;
}
navigation.append(navButton('Outpost Map', '⌖', 'M', 'guide'), navButton('Journal', '▤', 'J', 'journal'));
const instructions = el('div', 'move-hint', el('span', 'move-glyph', '◇'),
  el('span', 'mouse-hint', 'Click the ground to move'), el('span', 'touch-hint', 'Tap the ground to move'),
  el('span', 'desktop-only', ' · Click a marker to interact'));
const packCount = el('small');
const pack = button('', () => open('backpack'), 'pack-button');
pack.setAttribute('aria-label', 'Backpack');
pack.setAttribute('aria-keyshortcuts', 'B');
pack.append(picture('pack', 'pack-image'), el('span', '', el('strong', '', 'Backpack'), packCount), el('kbd', '', 'B'));
bottom.append(navigation, instructions, pack);

function notify(message: string, error = false) {
  clearTimeout(toastTimer);
  for (const status of [toast, panelMessage]) status.hidden = true;
  const target = page ? panelMessage : toast;
  target.textContent = message;
  target.classList.toggle('error', error);
  target.hidden = false;
  toastTimer = window.setTimeout(() => { target.hidden = true; }, error ? 5500 : 3300);
}

function updateHud() {
  const trips = state.trips;
  trip.textContent = trips === 0 ? 'First departure' : trips + (trips === 1 ? ' run completed' : ' runs completed');
  for (const [id, count] of coins) {
    const balance = state.resources[id] ?? 0;
    count.textContent = String(balance);
    count.closest('.wallet-item')?.setAttribute('aria-label', items[id].name + ', ' + balance + ' in your balance');
  }
  packCount.textContent = occupied(state.grids.backpack) + ' / ' + state.backpackCapacity + ' cells';
  dialog.classList.toggle('compact-pack', page === 'backpack');
  scene.update(state.flags);
}

function repaint() {
  updateHud();
  if (!page) return;
  const focusKey = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.focusKey : undefined;
  const scroll = panelBody.scrollTop;
  panelBody.replaceChildren(buildPanel({
    state, page, tab, route, difficulty, outcome, plot, discard, bags, action,
    draftDice,
    toggleDie: id => {
      if (draftDice.includes(id)) draftDice = draftDice.filter(die => die !== id);
      else draftDice = [...draftDice, id];
      repaint();
    },
    cancelLoadout: () => open(null),
    setTab: value => { tab = value; repaint(); },
    setRoute: value => { route = value; repaint(); },
    setDifficulty: value => { difficulty = value; repaint(); },
    setOutcome: value => { outcome = value; repaint(); },
    setPlot: value => { plot = value; repaint(); },
    setDiscard: value => {
      discard = value;
      repaint();
      panelBody.querySelector<HTMLButtonElement>(value ? '.danger' : '.panel-footer button')?.focus();
    },
    showSettings: open,
    resetProgress,
    go: id => { open(null, false); scene.visit(id); },
    goToRoom: id => { open(null, false); scene.visitRoom(id); },
  }));
  panelBody.scrollTop = scroll;
  if (focusKey) {
    const selector = '[data-focus-key="' + CSS.escape(focusKey) + '"]';
    const control = panelBody.querySelector<HTMLElement>('[data-stack]' + selector) ?? panelBody.querySelector<HTMLElement>(selector);
    if (control && !control.matches(':disabled')) control.focus({ preventScroll: true });
    else if (!close.hidden) close.focus({ preventScroll: true });
    else dialogTitle.focus({ preventScroll: true });
  }
}

function open(next: Page | null, restore = true) {
  if (state.pending) next = 'loot';
  if (next === page && dialog.open) return;
  if (!page && next && document.activeElement instanceof HTMLElement) focusBack = document.activeElement;
  const previous = page;
  page = next;
  draftDice = next === 'dice' ? [...state.equipped] : [];
  scene.stop();
  bags.clear();
  tab = '';
  plot = 0;
  discard = false;
  toast.hidden = panelMessage.hidden = true;
  if (!next) {
    if (dialog.open) dialog.close();
    if (restore) focusBack?.focus({ preventScroll: true });
    focusBack = null;
    return;
  }
  dialog.dataset.panel = next;
  dialog.classList.toggle('wide', ['loot', 'scrapper', 'dice', 'guide'].includes(next));
  dialogTitle.textContent = panels[next];
  close.hidden = next === 'loot' || next === 'dice';
  repaint();
  panelBody.scrollTop = 0;
  if (!dialog.open) dialog.showModal();
  if (next === 'reset' || (next === 'settings' && previous === 'reset')) {
    const key = next === 'reset' ? 'cancel-reset' : 'show-reset';
    panelBody.querySelector<HTMLButtonElement>('[data-focus-key="' + key + '"]')?.focus({ preventScroll: true });
  } else if (close.hidden) {
    dialogTitle.tabIndex = -1;
    dialogTitle.focus({ preventScroll: true });
  } else close.focus({ preventScroll: true });
}

function switchProfile(next: Game) {
  state = next;
  route = 'underworld';
  difficulty = 'early';
  outcome = 'success';
  scene.returnToCamp();
  open(null);
  repaint();
}

function resetProgress() {
  if (page !== 'reset') return;
  const fresh = newGame();
  try { localStorage.setItem(saveKey, JSON.stringify(fresh)); }
  catch {
    notify('Couldn’t reset progress. Browser storage is unavailable.', true);
    return;
  }
  switchProfile(fresh);
  notify('Progress reset. Your new backpack has ' + fresh.backpackCapacity + ' slots.');
}

function action(request: Action): boolean {
  const result = apply(state, request);
  if (!result.ok) {
    notify(result.message, true);
    return false;
  }
  state = result.state;
  if (request.type === 'transfer-all' || request.type === 'scrap' || request.type === 'advance') {
    bags.clear();
    discard = false;
  }
  let saved = true;
  try { localStorage.setItem(saveKey, JSON.stringify(state)); }
  catch { saved = false; }
  if (request.type === 'depart') open('loot');
  else if (request.type === 'save-dice') open(null);
  else if (request.type === 'advance' && !state.pending) {
    scene.returnToCamp();
    open(null);
  }
  repaint();
  if (request.type === 'advance' && state.pending) {
    panelBody.scrollTop = 0;
    dialogTitle.focus({ preventScroll: true });
  }
  if (result.message || !saved) notify(saved ? result.message : 'Browser storage is unavailable. Progress is saved for this session only.', !saved);
  else panelMessage.hidden = true;
  return true;
}

dialog.addEventListener('cancel', event => {
  event.preventDefault();
  if (page === 'reset') open('settings');
  else if (!state.pending) open(null);
});
window.addEventListener('keydown', event => {
  if (dialog.open || event.repeat || event.metaKey || event.ctrlKey || event.altKey ||
      event.target instanceof HTMLInputElement) return;
  const shortcuts: Record<string, Page> = { b: 'backpack', m: 'guide', j: 'journal' };
  const next = shortcuts[event.key.toLowerCase()];
  if (next) {
    event.preventDefault();
    open(next);
  }
});
window.addEventListener('storage', event => {
  if (event.key !== saveKey) return;
  const elsewhere = decode(event.newValue);
  if (!elsewhere) return;
  if (elsewhere.seed !== state.seed) {
    switchProfile(elsewhere);
    return;
  }
  state = elsewhere;
  if (state.pending) open('loot');
  else if (page === 'loot') open(null);
  bags.clear();
  repaint();
});

updateHud();
if (state.pending) open('loot');
