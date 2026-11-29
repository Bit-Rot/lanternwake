import { expect, test, type Locator, type Page } from '@playwright/test';
import { dice, resourceText } from '../../src/content.ts';
import { bundleId, findSpec } from '../../src/finds.ts';
import { apply, newGame, saveKey } from '../../src/game.ts';
import { insert } from '../../src/inventory.ts';

test.setTimeout(60000);

async function visit(page: Page, name: string) {
  await page.getByRole('button', { name: 'Outpost Map', exact: true }).click();
  await page.getByRole('dialog', { name: 'Outpost Map' }).getByRole('button', { name, exact: true }).click();
  const dialog = page.getByRole('dialog', { name, exact: true });
  await expect(dialog).toBeVisible({ timeout: 12000 });
  return dialog;
}
const close = (page: Page) => page.getByRole('button', { name: 'Close panel' }).click();
const backpack = (page: Page) => page.getByRole('group', { name: 'Backpack grid' });
const loot = (page: Page) => page.getByRole('group', { name: 'Room loot grid' });
const item = (bag: Locator, id: string) => bag.locator('[data-stack="' + id + '"]');

async function saveFixture(page: Page, fixture: unknown) {
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  }, { key: saveKey, value: JSON.stringify(fixture) });
}
async function nextStop(page: Page, last = false) {
  const trayHasFinds = await loot(page).locator('[data-stack]').count() > 0;
  const results = page.getByRole('dialog', { name: 'Simulated Run' });
  await results.getByRole('button', { name: last ? 'Return to outpost' : 'Next loot stop', exact: true }).click();
  if (trayHasFinds) {
    await results.getByRole('button', { name: last ? 'Leave and return' : 'Leave and continue', exact: true }).click();
  }
}

test('rotates and packs a find across loot stops, reloads, and scraps it in the outpost', async ({ page, isMobile }) => {
  await saveFixture(page, newGame(6));
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('./');
  const pack = page.getByRole('button', { name: 'Backpack', exact: true });
  await expect(pack).toContainText('0 / 24 cells');

  const ivo = await visit(page, 'Ivo');
  await ivo.getByRole('button', { name: 'Gift Nectar' }).click();
  await expect(ivo.getByLabel('1 of 3 hearts')).toBeVisible();
  await close(page);
  const cauldron = await visit(page, 'Cauldron');
  await unlock(cauldron, 'Open Keepsakes');
  await close(page);
  const keepsakes = await visit(page, 'Keepsakes');
  await keepsakes.getByRole('button', { name: 'Equip Star Chart' }).click();
  await close(page);

  const gate = await visit(page, 'Run Gate');
  await expect(gate.getByRole('button', { name: /^Mid/ })).toBeDisabled();
  await expect(gate.getByRole('button', { name: /Underworld|Surface/i })).toHaveCount(0);
  await expect(gate.locator('.loadout').getByText('Star Chart')).toBeVisible();
  await gate.getByRole('button', { name: 'Simulate Run', exact: true }).click();
  const results = page.getByRole('dialog', { name: 'Simulated Run' });
  await expect(results.getByText('Loot stop 1 of 7')).toBeVisible();
  await expect(loot(page).locator('[data-stack]')).toHaveCount(2);
  const first = loot(page).locator('[data-stack]').first();
  const id = (await first.getAttribute('data-stack'))!;
  const reward = findSpec(id)!;
  if (isMobile) await first.tap();
  else await first.click();
  await expect(results.getByText('Scraps into ' + resourceText(reward.rewards), { exact: true })).toBeVisible();
  await results.getByRole('button', { name: 'Rotate', exact: true }).click();
  await backpack(page).getByRole('button', { name: 'Backpack slot 1', exact: true }).click();
  await expect(item(backpack(page), id)).toHaveCount(1);
  await expect(loot(page).locator('[data-stack]')).toHaveCount(1);
  await nextStop(page);
  await expect(results.getByText('Loot stop 2 of 7')).toBeVisible();
  await page.reload();
  await expect(results.getByText('Loot stop 2 of 7')).toBeVisible();
  await expect(item(backpack(page), id)).toHaveCount(1);
  await expect(loot(page).locator('[data-stack]')).toHaveCount(2);
  await results.getByRole('button', { name: 'Take what fits', exact: true }).click();
  await expect(loot(page).locator('[data-stack]')).toHaveCount(0);

  for (let stop = 2; stop <= 7; stop++) await nextStop(page, stop === 7);
  await expect(results).toHaveCount(0);
  const scrapper = await visit(page, 'Scrapper');
  await expect(scrapper.getByRole('heading', { name: 'Scrap yield' })).toBeVisible();
  await expect(scrapper.getByRole('button', { name: 'Expand backpack' })).toHaveCount(0);
  await scrapper.getByRole('button', { name: 'Scrap all', exact: true }).click();
  await expect(backpack(page).locator('[data-stack]')).toHaveCount(0);
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), saveKey);
  for (const [resource, amount] of Object.entries(reward.rewards)) {
    expect(saved.resources[resource]).toBeGreaterThanOrEqual(amount);
  }
  expect(saved.clears).toEqual(['early']);
  expect(errors).toEqual([]);
});

test('a map pin walks to another room and the camera follows across the river', async ({ page }) => {
  await page.goto('./');
  const outpost = page.locator('.world');
  await expect(page.getByText('Lantern Plaza', { exact: true })).toHaveCount(0);
  const initial = await outpost.boundingBox();
  await page.getByRole('button', { name: 'Outpost Map', exact: true }).click();
  const map = page.getByRole('dialog', { name: 'Outpost Map' });
  await map.getByRole('button', { name: 'Walk to Foxglove Grove' }).click();
  const player = page.locator('img[src$="/player.webp"]');
  await expect.poll(() => player.evaluate(element => (element as HTMLElement).style.left), { timeout: 10000 }).toBe('83%');
  await expect.poll(async () => (await outpost.boundingBox())!.x).toBeLessThan(initial!.x - 150);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('dragging from inside a find carries the complete shape into the pack', async ({ page }) => {
  const game = apply(newGame(7), { type: 'depart', outcome: 'success', difficulty: 'early' }).state;
  const zigzag = bundleId(3, { silver: 10, bones: 3 });
  game.grids.loot = [{ id: zigzag, x: 0, y: 0, rotation: 0 }];
  await saveFixture(page, game);
  await page.goto('./');
  const from = loot(page).locator('[data-piece="' + zigzag + '"][data-x="0"][data-y="1"]');
  const to = backpack(page).getByRole('button', { name: 'Backpack slot 9', exact: true });
  await expect(from).toBeVisible();
  const source = (await from.boundingBox())!;
  const target = (await to.boundingBox())!;
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(loot(page).locator('[data-stack]')).toHaveCount(0);
  await expect(backpack(page).locator('[data-piece="' + zigzag + '"]')).toHaveCount(4);
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), saveKey);
  expect(saved.grids.backpack).toEqual([{ id: zigzag, x: 0, y: 1, rotation: 0 }]);
});

test('keeps keys until the end of a failed run and returns with packed loot', async ({ page }) => {
  let game = newGame(1);
  for (let seed = 1; seed < 90; seed++) {
    game = newGame(seed);
    insert(game.grids.backpack, 'backpack', 'pass');
    const trial = apply(game, { type: 'depart', outcome: 'bad', difficulty: 'early' });
    if (trial.state.pending?.eventKey === null) break;
  }
  await saveFixture(page, game);
  await page.goto('./');
  const gate = await visit(page, 'Run Gate');
  await gate.getByRole('button', { name: 'Bad run', exact: true }).click();
  await gate.getByRole('button', { name: 'Simulate Run', exact: true }).click();
  const results = page.getByRole('dialog', { name: 'Simulated Run' });
  await expect(results.getByText('Loot stop 1 of 2')).toBeVisible();
  await expect(item(backpack(page), 'pass')).toHaveCount(1);
  await results.getByRole('button', { name: 'Take what fits' }).click();
  await nextStop(page);
  await expect(results.getByText('Loot stop 2 of 2')).toBeVisible();
  await nextStop(page, true);
  await page.getByRole('button', { name: 'Backpack', exact: true }).click();
  await expect(item(backpack(page), 'pass')).toHaveCount(0);
  await expect(backpack(page).locator('[data-stack]')).toHaveCount(2);
});

test('Settings cancels or resets a migrated game to a fresh 4 × 6 backpack', async ({ page }) => {
  const legacy = {
    ...newGame(123), version: 1, trips: 4, equipped: dice.slice(0, 5).map(die => die.id),
    sigils: {}, grasp: 2, garden: [null, null, null],
    grids: {
      backpack: [{ id: 'silver', amount: 7 }, { id: 'pass', amount: 1 }],
      stash: [{ id: 'cinder', amount: 1 }],
      loot: [],
    },
  };
  await saveFixture(page, legacy);
  await page.goto('./');
  const pack = page.getByRole('button', { name: 'Backpack', exact: true });
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  const menu = page.getByRole('dialog', { name: 'Settings' });
  const confirmation = page.getByRole('dialog', { name: 'Reset progress?' });
  await expect(pack).toContainText('2 / 24 cells');
  await settings.click();
  await menu.getByRole('button', { name: 'Reset progress' }).click();
  await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(menu).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), saveKey)).toBe(JSON.stringify(legacy));
  await menu.getByRole('button', { name: 'Reset progress' }).click();
  await confirmation.getByRole('button', { name: 'Reset and start over' }).click();
  await expect(settings).toBeFocused();
  await expect(pack).toContainText('0 / 24 cells');
  await page.reload();
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), saveKey);
  expect(saved).toEqual(newGame(saved.seed));
  await pack.click();
  await expect(backpack(page).locator('.grid-cell')).toHaveCount(24);
});

const offer = (panel: Locator, name: string) => panel.locator('.offer').filter({
  has: panel.page().getByRole('heading', { name, exact: true }),
});
const unlock = (panel: Locator, name: string) => offer(panel, name).getByRole('button', { name: 'Unlock', exact: true }).click();

test('Cauldron unlocks the Broker and each service separately', async ({ page }) => {
  const start = newGame(124);
  Object.assign(start.resources, { fabric: 1, bones: 80 });
  await saveFixture(page, start);
  await page.goto('./');

  const lockedBroker = await visit(page, 'Broker');
  await expect(lockedBroker.getByText(/Unlock at the Cauldron/)).toBeVisible();
  await lockedBroker.getByRole('button', { name: 'Walk to Cauldron' }).click();
  const cauldron = page.getByRole('dialog', { name: 'Cauldron', exact: true });
  await expect(cauldron).toBeVisible({ timeout: 12000 });
  await expect(offer(cauldron, 'Stock Broker Supplies').getByRole('button', { name: 'Locked' })).toBeDisabled();
  await unlock(cauldron, 'Summon Broker');
  await close(page);

  const broker = await visit(page, 'Broker');
  await expect(broker.getByRole('button', { name: 'Keys', exact: true })).toBeVisible();
  await expect(broker.getByRole('button', { name: 'Supplies', exact: true })).toHaveCount(0);
  await expect(broker.getByRole('button', { name: 'Trade', exact: true })).toHaveCount(0);
  await expect(broker.getByRole('button', { name: 'Buy', exact: true })).toHaveCount(3);
  await close(page);

  await visit(page, 'Cauldron');
  await unlock(cauldron, 'Stock Broker Supplies');
  await unlock(cauldron, 'Open Broker Trade');
  await close(page);
  await visit(page, 'Broker');
  await broker.getByRole('button', { name: 'Supplies', exact: true }).click();
  await expect(offer(broker, 'Nectar')).toBeVisible();
  await broker.getByRole('button', { name: 'Trade', exact: true }).click();
  await expect(broker.getByText(/Bring fish/)).toBeVisible();
});

test('Altar increases the dice limit and the Dice Box saves any four unlocked dice', async ({ page }) => {
  const start = newGame(125);
  start.resources.ashes = 15;
  await saveFixture(page, start);
  await page.goto('./');
  const cauldron = await visit(page, 'Cauldron');
  await unlock(cauldron, 'Open Dice Box');
  await unlock(cauldron, 'Awaken Altar');
  await close(page);

  const diceBox = await visit(page, 'Dice Box');
  await expect(diceBox.getByRole('status')).toContainText('3 / 3 dice selected');
  await diceBox.getByRole('button', { name: 'All dice', exact: true }).click();
  await expect(diceBox.locator('.die-card')).toHaveCount(35);
  await diceBox.getByRole('button', { name: 'Cancel', exact: true }).click();

  const altar = await visit(page, 'Altar');
  await offer(altar, 'Wider Hand · Rank 0 / 2').getByRole('button', { name: 'Upgrade' }).click();
  await expect(offer(altar, 'Wider Hand · Rank 1 / 2')).toContainText('Current 4');
  await close(page);

  await visit(page, 'Dice Box');
  await expect(diceBox.getByRole('status')).toContainText('4 / 4 dice selected');
  await diceBox.getByRole('button', { name: 'Equip Sundial', exact: true }).click();
  await expect(diceBox.getByRole('button', { name: 'Save loadout', exact: true })).toBeDisabled();
  await diceBox.getByRole('button', { name: 'Unequip Moth', exact: true }).click();
  await diceBox.getByRole('button', { name: 'Save loadout', exact: true }).click();
  await expect(diceBox).toHaveCount(0);
  const gate = await visit(page, 'Run Gate');
  await expect(gate.locator('.loadout-die')).toHaveCount(4);
  await expect(gate.locator('.loadout-die').getByText('Sundial')).toBeVisible();
  await gate.getByRole('button', { name: 'Simulate Run', exact: true }).click();
  const results = page.getByRole('dialog', { name: 'Simulated Run' });
  await results.getByText('Simulated battle and loadout', { exact: true }).click();
  await expect(results.getByText(/\/ 20 HP/)).toBeVisible();
  await expect(results.getByText(/Imprint offers/)).toBeVisible();
});
