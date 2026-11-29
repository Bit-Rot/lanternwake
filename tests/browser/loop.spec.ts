
import { expect, test, type Locator, type Page } from '@playwright/test';
import { apply, newGame, saveKey } from '../../src/game.ts';
import { insert } from '../../src/inventory.ts';

test.setTimeout(60000);

async function visit(page: Page, name: string) {
  await page.getByRole('button', { name: 'Outpost Map', exact: true }).click();
  await page.getByRole('dialog', { name: 'Outpost Map' }).getByRole('button', { name: new RegExp('^' + name + '\\b') }).click();
  const dialog = page.getByRole('dialog', { name, exact: true });
  await expect(dialog).toBeVisible({ timeout: 12000 });
  return dialog;
}
const close = (page: Page) => page.getByRole('button', { name: 'Close panel' }).click();
const stash = (page: Page) => page.getByRole('group', { name: 'Stash grid' });
const backpack = (page: Page) => page.getByRole('group', { name: 'Backpack grid' });
const loot = (page: Page) => page.getByRole('group', { name: 'Run loot grid' });
const item = (bag: Locator, id: string) => bag.locator('[data-stack="' + id + '"]');

async function clickOrTap(locator: Locator, mobile: boolean) {
  if (mobile) await locator.tap();
  else await locator.click();
}
async function drag(page: Page, source: Locator, target: Locator) {
  await source.scrollIntoViewIfNeeded();
  await target.scrollIntoViewIfNeeded();
  const [from, to] = await Promise.all([source.boundingBox(), target.boundingBox()]);
  if (!from || !to) throw new Error('Both inventory slots must be visible.');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
}

test('walks, gifts, trades, equips, and resumes an extracted death run', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Lanternwake' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Backpack', exact: true })).toContainText('5 / 10 cells');
  const player = page.locator('img[src$="/player.webp"]');
  const before = await player.evaluate(element => (element as HTMLElement).style.top);
  const board = await page.locator('.world').boundingBox();
  if (!board) throw new Error('Could not locate the map.');
  const x = board.x + board.width * .51;
  const y = board.y + board.height * .52;
  if (isMobile) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await expect.poll(async () => player.evaluate(element => (element as HTMLElement).style.top)).not.toBe(before);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await clickOrTap(page.getByRole('button', { name: 'Ivo', exact: true }), isMobile);
  const dialogue = page.getByRole('dialog', { name: 'Ivo' });
  await expect(dialogue).toBeVisible({ timeout: 12000 });
  await clickOrTap(dialogue.getByRole('button', { name: 'Gift Nectar' }), isMobile);
  await expect(dialogue.getByLabel('1 of 3 hearts')).toBeVisible();
  await close(page);

  const cabinet = await visit(page, 'Keepsakes');
  await cabinet.getByRole('button', { name: 'Equip Star Chart' }).click();
  await expect(cabinet.getByRole('button', { name: 'Unequip' })).toBeVisible();
  await close(page);

  const broker = await visit(page, 'Broker');
  const pass = broker.locator('article').filter({ has: page.getByRole('heading', { name: 'Silk Pass' }) });
  await pass.getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(pass.getByRole('button', { name: 'Packed' })).toBeDisabled();
  await close(page);

  const cargo = await visit(page, 'Stash');
  await clickOrTap(item(backpack(page), 'bones'), isMobile);
  await clickOrTap(stash(page).getByRole('button', { name: 'Stash slot 1', exact: true }), isMobile);
  await expect(item(stash(page), 'bones')).toHaveAttribute('aria-label', 'Bones, 32');
  await expect(item(backpack(page), 'bones')).toHaveCount(0);
  await clickOrTap(item(stash(page), 'bones'), isMobile);
  await clickOrTap(backpack(page).getByRole('button', { name: 'Backpack slot 1', exact: true }), isMobile);
  await expect(item(backpack(page), 'bones')).toHaveAttribute('aria-label', 'Bones, 32');
  await cargo.getByRole('button', { name: 'Stash all' }).click();
  await expect(item(stash(page), 'bones')).toHaveAttribute('aria-label', 'Bones, 32');
  await expect(item(backpack(page), 'pass')).toHaveCount(1);
  await cargo.getByRole('button', { name: 'Withdraw all' }).click();
  await expect(item(backpack(page), 'bones')).toHaveAttribute('aria-label', 'Bones, 32');
  await expect(cargo).toBeVisible();
  await expect(backpack(page).locator('.grid-cell')).toHaveCount(10);
  await close(page);

  const altar = await visit(page, 'Altar');
  await altar.locator('article').filter({ has: page.getByRole('heading', { name: 'Ember' }) })
    .getByRole('button', { name: 'Unlock' }).click();
  await expect(altar.getByRole('heading', { name: 'Ember · Rank 1' })).toBeVisible();
  await close(page);
  const dice = await visit(page, 'Dice Box');
  await dice.getByRole('button', { name: 'Unequip Flint' }).click();
  await expect(dice.getByRole('button', { name: 'Save loadout' })).toBeDisabled();
  await dice.getByRole('button', { name: 'Cancel', exact: true }).click();
  await visit(page, 'Dice Box');
  await expect(dice.getByRole('button', { name: 'Unequip Flint' })).toBeVisible();
  await dice.getByRole('button', { name: 'Equip Sundial' }).click();
  await expect(dice.getByRole('button', { name: 'Save loadout' })).toBeDisabled();
  await dice.getByRole('button', { name: 'Unequip Flint' }).click();
  await expect(dice.getByRole('button', { name: 'Unequip Wick' })).toBeVisible();
  await dice.getByRole('button', { name: 'Save loadout' }).click();
  await expect(dice).toHaveCount(0);

  const gate = await visit(page, 'Run Gate');
  await expect(gate.getByText('Temporary run simulator')).toBeVisible();
  await expect(gate.locator('.loadout').getByText('Sundial')).toBeVisible();
  await expect(gate.locator('.loadout').getByText('Flint')).toHaveCount(0);
  await expect(gate.locator('.loadout').getByText('Star Chart')).toBeVisible();
  await gate.getByRole('button', { name: /^Surface/ }).click();
  await gate.getByRole('button', { name: /^Okay run/ }).click();
  const results = page.getByRole('dialog', { name: 'Run Results' });
  await expect(results.getByText('Okay run · Surface')).toBeVisible();
  await expect(item(backpack(page), 'pass')).toHaveCount(0);
  await expect(item(backpack(page), 'bones')).toHaveAttribute('aria-label', 'Bones, 32');
  const earnedAshes = item(loot(page), 'ashes');
  const carriedAshes = item(backpack(page), 'ashes');
  if (isMobile) {
    await clickOrTap(earnedAshes, true);
    await clickOrTap(carriedAshes, true);
  } else await drag(page, earnedAshes, carriedAshes);
  await expect(carriedAshes).toHaveAttribute('aria-label', 'Ashes, 5');
  await expect(earnedAshes).toHaveCount(0);
  await page.reload();
  await expect(results).toBeVisible();
  await expect(carriedAshes).toHaveAttribute('aria-label', 'Ashes, 5');
  await expect(earnedAshes).toHaveCount(0);
  await results.getByRole('button', { name: 'Return to outpost' }).click();
  await expect(results.getByText(/remaining loot stacks behind/)).toBeVisible();
  await results.getByRole('button', { name: 'Keep looting' }).click();
  await results.getByRole('button', { name: 'Take all loot' }).click();
  await expect(results.getByText(/remaining items need more space/i)).toBeVisible();
  await expect(loot(page).locator('[data-stack]').first()).toBeVisible();
  await results.getByRole('button', { name: 'Move all to loot' }).click();
  await expect(backpack(page).locator('[data-stack]')).toHaveCount(0);
  await results.getByRole('button', { name: 'Take all loot' }).click();
  await expect(loot(page).locator('[data-stack]').first()).toBeVisible();
  await results.getByRole('button', { name: 'Return to outpost' }).click();
  await results.getByRole('button', { name: 'Leave remaining loot' }).click();
  await expect(results).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a map pin walks to another room and the camera follows across the river', async ({ page }) => {
  await page.goto('./');
  const outpost = page.locator('.world');
  await expect(page.getByText('Lantern Plaza', { exact: true })).toHaveCount(0);
  for (const [id, y] of [['dice', 21], ['keepsakes', 21], ['altar', 80], ['cauldron', 75]] as const) {
    await expect(outpost.locator('[data-landmark="' + id + '"]')).toHaveAttribute('style', new RegExp('top: ' + y + '%'));
  }
  const initial = await outpost.boundingBox();
  await page.getByRole('button', { name: 'Outpost Map', exact: true }).click();
  const map = page.getByRole('dialog', { name: 'Outpost Map' });
  await expect(map.getByText('Lantern Plaza', { exact: true })).toHaveCount(0);
  await map.getByRole('button', { name: 'Walk to Foxglove Grove' }).click();
  const player = page.locator('img[src$="/player.webp"]');
  await expect.poll(() => player.evaluate(element => (element as HTMLElement).style.left)).toBe('83%');
  await expect.poll(async () => (await outpost.boundingBox())!.x).toBeLessThan(initial!.x - 150);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Bad and Successful runs consume or preserve keys according to the outcome', async ({ page }) => {
  let fixture = newGame(1);
  for (let seed = 1; seed < 90; seed++) {
    fixture = newGame(seed);
    insert(fixture.grids.backpack, 'backpack', 'pass', 1);
    const trial = apply(fixture, { type: 'depart', route: 'underworld', outcome: 'success' });
    if (trial.state.pending?.eventKey === null) break;
  }
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  }, { key: saveKey, value: JSON.stringify(fixture) });
  await page.goto('./');
  const gate = await visit(page, 'Run Gate');
  await gate.getByRole('button', { name: /^Successful run/ }).click();
  const results = page.getByRole('dialog', { name: 'Run Results' });
  await expect(results.getByText(/returned safely/)).toBeVisible();
  await expect(item(backpack(page), 'pass')).toHaveCount(1);
  await results.getByRole('button', { name: 'Return to outpost' }).click();
  await results.getByRole('button', { name: 'Leave remaining loot' }).click();

  await visit(page, 'Run Gate');
  await gate.getByRole('button', { name: /^Bad run/ }).click();
  await expect(results.getByText('Bad run · Underworld')).toBeVisible();
  await expect(item(backpack(page), 'pass')).toHaveCount(0);
  await expect(item(backpack(page), 'nectar')).toHaveCount(1);
});

test('Settings can cancel a reset or replace a 40-slot save with a fresh game', async ({ page }) => {
  const legacy = { ...newGame(123), backpackCapacity: undefined, trips: 4 };
  legacy.hearts.ivo = 1;
  legacy.keepsake = 'star-chart';
  legacy.grids.backpack.push({ id: 'silver', amount: 7, x: 8, y: 2 });
  legacy.grids.stash.push({ id: 'cinder', amount: 1, x: 4, y: 3 });
  const raw = JSON.stringify(legacy);
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, value);
      localStorage.setItem('other-game-progress', 'keep');
    }
  }, { key: saveKey, value: raw });
  await page.goto('./');
  const pack = page.getByRole('button', { name: 'Backpack', exact: true });
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  const menu = page.getByRole('dialog', { name: 'Settings' });
  const confirmation = page.getByRole('dialog', { name: 'Reset progress?' });
  await expect(pack).toContainText('6 / 40 cells');
  await settings.click();
  await menu.getByRole('button', { name: 'Reset progress', exact: true }).click();
  await expect(confirmation.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(menu).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), saveKey)).toBe(raw);

  await menu.getByRole('button', { name: 'Reset progress', exact: true }).click();
  await confirmation.getByRole('button', { name: 'Reset and start over' }).click();
  await expect(confirmation).toHaveCount(0);
  await expect(settings).toBeFocused();
  await expect(pack).toContainText('5 / 10 cells');
  const [saved, unrelated] = await page.evaluate(key => [
    JSON.parse(localStorage.getItem(key)!), localStorage.getItem('other-game-progress'),
  ] as const, saveKey);
  expect(saved).toEqual(newGame(saved.seed));
  expect(unrelated).toBe('keep');
  await page.reload();
  await expect(pack).toContainText('5 / 10 cells');
  await pack.click();
  await expect(backpack(page).locator('.grid-cell')).toHaveCount(10);
  await expect(item(backpack(page), 'silver')).toHaveCount(0);
});
