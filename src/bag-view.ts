import { items, kinds, resourceText } from './content.ts';
import { el, button, picture } from './elements.ts';
import { findSpec } from './finds.ts';
import {
  canMove, footprint, gridSize, inventoryKind, inventoryName, occupied, rotate, stackAt,
  type BackpackCapacity, type Container, type Grids, type Place, type Rotation, type Stack,
} from './inventory.ts';

const labels = { backpack: 'Backpack', loot: 'Room loot' };
const currencyMarks: Record<string, { glyph: string; color: string }> = {
  bones: { glyph: '✦', color: '#efd494' },
  ashes: { glyph: '♨', color: '#e89983' },
  psyche: { glyph: '◈', color: '#bfadf4' },
};
type Selection = { from: Place; rotation: Rotation };
type Drag = Selection & { x: number; y: number; dx: number; dy: number; moved: boolean };

export class Bags {
  private selection: Selection | null = null;
  private drag: Drag | null = null;
  private highlighted: HTMLElement[] = [];
  private ghost = el('div', 'drag-ghost');
  private suppressClick = false;

  constructor(
    private readonly host: HTMLElement,
    private readonly read: () => Grids,
    private readonly capacity: () => BackpackCapacity,
    private readonly onMove: (from: Place, to: Place, rotation: Rotation) => boolean,
    private readonly refresh: () => void,
  ) {
    this.host.append(this.ghost);
    this.ghost.hidden = true;
    window.addEventListener('pointermove', event => this.pointerMove(event));
    window.addEventListener('pointerup', event => this.drop(event));
    window.addEventListener('pointercancel', () => this.clearDrag());
    this.host.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return;
      const cell = event.target.closest<HTMLElement>('[data-piece]');
      if (!cell) return;
      const from = this.coordinates(cell);
      const stack = stackAt(this.read()[from.container], from.x, from.y)!;
      this.drag = { from, rotation: stack.rotation, x: event.clientX, y: event.clientY, moved: false,
        dx: from.x - stack.x, dy: from.y - stack.y };
    });
    this.host.addEventListener('keydown', event => {
      if (event.key.toLowerCase() === 'r' && this.selection) {
        event.preventDefault();
        this.turn();
      }
    });
  }

  clear() {
    this.selection = null;
    this.clearDrag();
  }

  selectedPlace(): Place | undefined { return this.selection?.from; }

  private turn() {
    if (!this.selection) return;
    this.selection.rotation = rotate(this.selection.rotation);
    this.refresh();
  }

  private coordinates(element: HTMLElement): Place {
    return { container: element.dataset.bag as Container, x: Number(element.dataset.x), y: Number(element.dataset.y) };
  }

  private pointerCell(event: PointerEvent, grid: HTMLElement): Place {
    const container = grid.dataset.grid as Container;
    const [columns, rows] = gridSize(container, this.capacity());
    const bounds = grid.getBoundingClientRect();
    return {
      container,
      x: Math.min(columns - 1, Math.floor((event.clientX - bounds.left) / bounds.width * columns)),
      y: Math.min(rows - 1, Math.floor((event.clientY - bounds.top) / bounds.height * rows)),
    };
  }

  private clearPreview() {
    for (const tile of this.highlighted) tile.classList.remove('preview-ok', 'preview-blocked');
    this.highlighted = [];
  }

  private pointerDestination(event: PointerEvent, drag?: Drag) {
    const grid = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-grid]');
    if (!grid) return null;
    const cell = this.pointerCell(event, grid);
    return { grid, to: { ...cell, x: cell.x - (drag?.dx ?? 0), y: cell.y - (drag?.dy ?? 0) } };
  }

  private pointerMove(event: PointerEvent) {
    if (!event.isPrimary) return;
    const drag = this.drag;
    if (drag && !drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
    this.clearPreview();
    const active = drag ?? this.selection;
    if (!active) return;
    const stack = stackAt(this.read()[active.from.container], active.from.x, active.from.y);
    if (!stack) return;
    if (drag) {
      drag.moved = true;
      this.ghost.hidden = false;
      this.ghost.textContent = inventoryName(stack.id);
      this.ghost.style.left = event.clientX + 13 + 'px';
      this.ghost.style.top = event.clientY + 13 + 'px';
    }
    const target = this.pointerDestination(event, drag ?? undefined);
    if (!target) return;
    const { grid, to } = target;
    const style = canMove(this.read(), active.from, to, this.capacity(), active.rotation) ? 'preview-ok' : 'preview-blocked';
    for (const [x, y] of footprint(stack.id, active.rotation)) {
      const tile = grid.querySelector<HTMLElement>('.grid-cell[data-x="' + (to.x + x) + '"][data-y="' + (to.y + y) + '"]');
      if (tile) {
        tile.classList.add(style);
        this.highlighted.push(tile);
      }
    }
  }

  private clearDrag() {
    this.drag = null;
    this.ghost.hidden = true;
    this.clearPreview();
  }

  private drop(event: PointerEvent) {
    if (!event.isPrimary) return;
    const drag = this.drag;
    this.clearDrag();
    if (!drag?.moved) return;
    this.suppressClick = true;
    setTimeout(() => { this.suppressClick = false; }, 150);
    const target = this.pointerDestination(event, drag);
    if (!target) return;
    const selection = this.selection;
    this.selection = null;
    if (!this.onMove(drag.from, target.to, drag.rotation)) this.selection = selection;
  }

  private select(place: Place) {
    if (this.suppressClick) return;
    const current = this.selection;
    const stack = stackAt(this.read()[place.container], place.x, place.y);
    if (!current) {
      if (stack) {
        this.selection = { from: place, rotation: stack.rotation };
        this.refresh();
      }
      return;
    }
    const selected = this.read()[current.from.container];
    const picked = stackAt(selected, current.from.x, current.from.y);
    this.selection = null;
    if (place.container === current.from.container && picked && stack === picked) {
      if (current.rotation === picked.rotation) this.refresh();
      else if (!this.onMove(current.from, { ...place, x: picked.x, y: picked.y }, current.rotation)) this.selection = current;
      return;
    }
    if (!this.onMove(current.from, place, current.rotation)) this.selection = current;
  }

  private cellAttrs(element: HTMLElement, id: Container, x: number, y: number) {
    element.dataset.bag = id;
    element.dataset.x = String(x);
    element.dataset.y = String(y);
    element.dataset.focusKey = [id, x, y].join('-');
    element.style.gridArea = (y + 1) + ' / ' + (x + 1);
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
      const [dx, dy] = item ? footprint(item.id, item.rotation)[0] : [0, 0];
      const key = [id, item ? item.x + dx : x, item ? item.y + dy : y].join('-');
      this.host.querySelector<HTMLElement>((item ? '[data-stack]' : '.grid-cell') + '[data-focus-key="' + key + '"]')?.focus();
      break;
    }
  }

  private tiles(id: Container, stack: Stack): HTMLElement[] {
    const find = findSpec(stack.id);
    const type = (find && currencyMarks[find.primary]) || kinds[inventoryKind(stack.id)];
    const selected = this.selection?.from;
    const active = id === selected?.container && stackAt(this.read()[id], selected.x, selected.y) === stack;
    const name = inventoryName(stack.id);
    const details = find ? resourceText(find.rewards) + ' when scrapped' : items[stack.id].role;
    const cells = footprint(stack.id, stack.rotation);
    return cells.map(([dx, dy], index) => {
      const x = stack.x + dx, y = stack.y + dy;
      const cell = index === 0 ? button('', () => this.select({ container: id, x, y }), 'item-tile')
        : el('span', 'item-tile item-segment');
      if (index === 0) {
        cell.dataset.stack = stack.id;
        cell.setAttribute('aria-label', name + ', ' + details);
        cell.setAttribute('aria-pressed', String(active));
        cell.append(el('span', 'item-glyph', type.glyph));
        if (find) cell.append(el('span', 'item-amount', find.rewards[find.primary] + (Object.keys(find.rewards).length > 1 ? '+' : '')));
      } else {
        cell.setAttribute('aria-hidden', 'true');
        cell.addEventListener('click', () => this.select({ container: id, x, y }));
      }
      cell.dataset.piece = stack.id;
      cell.style.setProperty('--item-color', type.color);
      const openSides = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([nx, ny]) =>
        !cells.some(([x, y]) => x === dx + nx && y === dy + ny));
      const edge = openSides.map(open => open ? '1px' : '0').join(' ');
      cell.style.borderWidth = edge;
      cell.style.margin = edge;
      cell.style.borderRadius = openSides.map((open, i) => open && openSides[(i + 3) % 4] ? '4px' : '0').join(' ');
      cell.classList.toggle('selected', active);
      cell.title = name + ' · ' + details;
      this.cellAttrs(cell, id, x, y);
      return cell;
    });
  }

  view(...containers: Container[]): HTMLElement {
    const collection = el('div', 'bags');
    if (containers.length > 1) collection.style.gridTemplateColumns = containers
      .map(id => 'minmax(0, ' + gridSize(id, this.capacity())[0] + 'fr)').join(' ');
    for (const id of containers) {
      const stacks = this.read()[id];
      const [width, height] = gridSize(id, this.capacity());
      const grid = el('div', 'item-grid');
      grid.dataset.grid = id;
      grid.style.setProperty('--cols', String(width));
      grid.style.setProperty('--rows', String(height));
      grid.setAttribute('role', 'group');
      grid.setAttribute('aria-label', labels[id] + ' grid');
      grid.addEventListener('keydown', event => this.navigate(event, id));
      let firstAvailable = true;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const cell = button('', () => this.select({ container: id, x, y }), 'grid-cell');
          this.cellAttrs(cell, id, x, y);
          cell.tabIndex = -1;
          cell.setAttribute('aria-label', labels[id] + ' slot ' + (y * width + x + 1));
          if (stackAt(stacks, x, y)) cell.setAttribute('aria-hidden', 'true');
          else if (firstAvailable) {
            cell.tabIndex = 0;
            firstAvailable = false;
          }
          grid.append(cell);
        }
      }
      for (const stack of stacks) grid.append(...this.tiles(id, stack));
      const heading = el('div', 'bag-heading', picture(id === 'backpack' ? 'pack' : 'loot', 'bag-art'),
        containers.length > 1 ? el('h3', '', labels[id]) : null,
        el('span', '', occupied(stacks) + ' / ' + width * height + ' cells'));
      collection.append(el('section', 'bag bag-' + id, heading, grid));
    }
    const active = this.selection;
    const selected = active && stackAt(this.read()[active.from.container], active.from.x, active.from.y);
    const hint = el('div', 'bag-hint selected-hint');
    if (active && selected) {
      const find = findSpec(selected.id);
      const cells = footprint(selected.id, active.rotation);
      const preview = el('span', 'shape-preview');
      for (const [x, y] of cells) {
        const cell = el('i');
        cell.style.gridArea = (y + 1) + ' / ' + (x + 1);
        preview.append(cell);
      }
      const spin = button('Rotate', () => this.turn());
      spin.dataset.focusKey = 'rotate-item';
      hint.append(el('div', 'selection-description', el('strong', '', inventoryName(selected.id)),
        el('span', '', find ? 'Scraps into ' + resourceText(find.rewards) : items[selected.id].role)),
        preview, spin);
    } else hint.append('Drag items, or select an item and choose a slot. Rotate with R.');
    return el('div', 'bag-content', collection, hint);
  }
}
