
import { items, kinds } from './content.ts';
import { button, el, picture } from './elements.ts';
import { gridSize, stackAt, startingBackpackCapacity, type BackpackCapacity, type Container, type Grid, type Place, type Stack } from './inventory.ts';

export const containerLabels = { backpack: 'Backpack', stash: 'Stash', loot: 'Run loot' } as const;
const containerArt = { backpack: 'pack', stash: 'stash', loot: 'loot' };
export function occupied(grid: Grid): number {
  return grid.reduce((used, stack) => used + items[stack.id].w * items[stack.id].h, 0);
}
type Grids = Record<Container, Grid>;

export class Bags {
  private selection: Place | null = null;
  private drag: { from: Place; startX: number; startY: number; moved: boolean; dx: number; dy: number } | null = null;
  private ghost = el('div', 'drag-ghost');
  private suppressClick = false;

  constructor(
    private readonly host: HTMLElement,
    private readonly read: () => Grids,
    private readonly capacity: () => BackpackCapacity,
    private readonly onMove: (from: Place, to: Place) => boolean,
    private readonly refresh: () => void,
  ) {
    this.host.append(this.ghost);
    this.ghost.hidden = true;
    window.addEventListener('pointermove', event => this.onDrag(event));
    window.addEventListener('pointerup', event => this.drop(event));
    window.addEventListener('pointercancel', () => this.clearDrag());
    this.host.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return;
      const item = event.target.closest<HTMLButtonElement>('[data-stack]');
      if (!item) return;
      const from = this.coordinates(item);
      const grabbed = this.pointerCell(event, item.closest<HTMLElement>('[data-grid]')!);
      this.drag = { from, startX: event.clientX, startY: event.clientY, moved: false,
        dx: grabbed.x - from.x, dy: grabbed.y - from.y };
    });
  }

  clear() {
    this.selection = null;
    this.clearDrag();
  }

  private coordinates(element: HTMLElement): Place {
    return { container: element.dataset.bag as Container, x: Number(element.dataset.x), y: Number(element.dataset.y) };
  }

  private pointerCell(event: PointerEvent, grid: HTMLElement): Place {
    const container = grid.dataset.grid as Container;
    const [columns, rows] = gridSize(container, this.capacity());
    const bounds = grid.getBoundingClientRect();
    const x = Math.min(columns - 1, Math.floor((event.clientX - bounds.left) / bounds.width * columns));
    const y = Math.min(rows - 1, Math.floor((event.clientY - bounds.top) / bounds.height * rows));
    return { container, x, y };
  }

  private onDrag(event: PointerEvent) {
    const drag = this.drag;
    if (!event.isPrimary || !drag) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
    const stack = stackAt(this.read()[drag.from.container], drag.from.x, drag.from.y);
    if (!stack) return this.clearDrag();
    drag.moved = true;
    this.ghost.textContent = items[stack.id].name;
    this.ghost.hidden = false;
    this.ghost.style.left = event.clientX + 13 + 'px';
    this.ghost.style.top = event.clientY + 13 + 'px';
  }

  private clearDrag() {
    this.drag = null;
    this.ghost.hidden = true;
  }

  private drop(event: PointerEvent) {
    if (!event.isPrimary) return;
    const drag = this.drag;
    this.clearDrag();
    if (!drag?.moved) return;
    this.suppressClick = true;
    setTimeout(() => { this.suppressClick = false; }, 150);
    const grid = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-grid]');
    if (!grid) return;
    const cell = this.pointerCell(event, grid);
    const stacks = this.read();
    const source = stackAt(stacks[drag.from.container], drag.from.x, drag.from.y);
    const target = stackAt(stacks[cell.container], cell.x, cell.y);
    const place = target && target !== source && source?.id === target.id ? cell :
      { ...cell, x: cell.x - drag.dx, y: cell.y - drag.dy };
    this.selection = null;
    this.onMove(drag.from, place);
  }

  private select(place: Place, stack?: Stack) {
    if (this.suppressClick) return;
    const current = this.selection;
    if (!current) {
      if (stack) this.selection = place;
      this.refresh();
      return;
    }
    if (current.container === place.container && current.x === place.x && current.y === place.y) {
      this.selection = null;
      this.refresh();
      return;
    }
    this.selection = null;
    if (!this.onMove(current, place)) this.selection = current;
  }

  private cellAttrs(element: HTMLButtonElement, id: Container, x: number, y: number) {
    element.dataset.bag = id;
    element.dataset.x = String(x);
    element.dataset.y = String(y);
    element.dataset.focusKey = [id, x, y].join('-');
  }

  private navigate(event: KeyboardEvent, id: Container) {
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const step = arrows[event.key];
    if (!step || !(event.target instanceof HTMLButtonElement)) return;
    event.preventDefault();
    const point = this.coordinates(event.target);
    const [width, height] = gridSize(id, this.capacity());
    const grid = this.read()[id];
    const current = stackAt(grid, point.x, point.y);
    for (let x = point.x + step[0], y = point.y + step[1]; x >= 0 && x < width && y >= 0 && y < height; x += step[0], y += step[1]) {
      const item = stackAt(grid, x, y);
      if (item && item === current) continue;
      const selector = item ? '[data-stack][data-focus-key="' + [id, item.x, item.y].join('-') + '"]'
        : '[data-focus-key="' + [id, x, y].join('-') + '"]';
      this.host.querySelector<HTMLElement>(selector)?.focus();
      break;
    }
  }

  private tile(id: Container, stack: Stack): HTMLButtonElement {
    const spec = items[stack.id];
    const type = kinds[spec.kind];
    const place = { container: id, x: stack.x, y: stack.y };
    const tile = button('', () => this.select(place, stack), 'item-tile');
    this.cellAttrs(tile, id, stack.x, stack.y);
    tile.dataset.stack = stack.id;
    tile.style.gridArea = (stack.y + 1) + ' / ' + (stack.x + 1) + ' / span ' + spec.h + ' / span ' + spec.w;
    tile.style.setProperty('--item-color', type.color);
    tile.title = spec.name + ' · ' + spec.role;
    tile.setAttribute('aria-label', spec.name + ', ' + stack.amount);
    const itemGlyphs: Record<string, string> = { bones: '✦', ashes: '♨', psyche: '◈', nectar: '♥', obol: '⊙', kudos: '✵' };
    tile.append(el('span', 'item-glyph', itemGlyphs[stack.id] ?? type.glyph), el('span', 'item-amount', stack.amount));
    const selected = this.selection;
    const active = selected?.container === id && selected.x === stack.x && selected.y === stack.y;
    tile.classList.toggle('selected', active);
    tile.setAttribute('aria-pressed', String(active));
    return tile;
  }

  view(...containers: Container[]): HTMLElement {
    const collection = el('div', 'bags' + (containers.length > 1 ? ' bag-pair' : ''));
    for (const id of containers) {
      const stacks = this.read()[id];
      const [width, height] = gridSize(id, this.capacity());
      const grid = el('div', 'item-grid');
      grid.dataset.grid = id;
      grid.style.setProperty('--cols', String(width));
      grid.style.setProperty('--rows', String(height));
      grid.setAttribute('role', 'group');
      grid.setAttribute('aria-label', containerLabels[id] + ' grid');
      grid.addEventListener('keydown', event => this.navigate(event, id));
      let firstAvailable = true;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const tile = button('', () => this.select({ container: id, x, y }), 'grid-cell');
          tile.style.gridArea = (y + 1) + ' / ' + (x + 1);
          this.cellAttrs(tile, id, x, y);
          tile.tabIndex = -1;
          tile.setAttribute('aria-label', containerLabels[id] + ' slot ' + (y * width + x + 1));
          if (stackAt(stacks, x, y)) tile.setAttribute('aria-hidden', 'true');
          else if (firstAvailable) {
            tile.tabIndex = 0;
            firstAvailable = false;
          }
          grid.append(tile);
        }
      }
      for (const stack of stacks) grid.append(this.tile(id, stack));
      const heading = el('div', 'bag-heading', picture(containerArt[id], 'bag-art'),
        containers.length > 1 ? el('h3', '', containerLabels[id]) : null,
        el('span', '', occupied(stacks) + ' / ' + width * height + ' cells'));
      const compact = id === 'backpack' && this.capacity() === startingBackpackCapacity;
      collection.append(el('section', 'bag bag-' + id + (compact ? ' bag-compact' : ''), heading, grid));
    }
    const selected = this.selection && stackAt(this.read()[this.selection.container], this.selection.x, this.selection.y);
    const hint = selected
      ? el('div', 'bag-hint selected-hint', el('strong', '', items[selected.id].name + ' ×' + selected.amount),
        ' · ' + items[selected.id].role + ' ', el('span', '', 'Choose a destination slot.'))
      : el('div', 'bag-hint', 'Drag an item, or select it and choose a slot. Use arrow keys to move between slots.');
    return el('div', 'bag-content', collection, hint);
  }
}
