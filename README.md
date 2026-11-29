
# Lanternwake

Lanternwake is a playable hub prototype for a dice roguelike. Prepare at a river outpost, choose a mock run at the gate, and bring back whatever you can fit in your pack.

[Play Lanternwake](https://bit-rot.github.io/lanternwake/)

## Play

- Click or tap the ground to move across the plaza and the four neighboring areas. Press **M** to choose a destination or station on the Outpost Map. **J** opens the Journal.
- Press **B** to open the backpack. New saves start with a 5 × 2 grid and existing saves keep their 10 × 4 grid. Drag items, or select an item and a destination. Arrow keys move focus within a grid. Use the bulk buttons at the Stash and in run results to move what fits. Overflow stays in its source bag and event keys stay in the backpack. Purchases, recipes, and gifts use the items you have on hand.
- The Broker sells three event keys. A matching encounter can spend a key and add loot. Bad and Okay runs are deaths and destroy any packed keys that remain. Progression resources survive every outcome.
- Gift a companion two Nectar, then offer their preferred date gift. Equip one keepsake in the cabinet and choose any five unlocked dice at the Dice Box. **Save loadout** confirms your lineup and **Cancel** restores the saved lineup.
- At the Run Gate, select a route and outcome. Transfer items from the run loot bag to extract them. Your choices and progress are saved in your browser.
- Use **Settings** next to the game title, then **Reset progress**, to erase your saved game and start with a 10-slot backpack.

## Develop

Use Node 24.

~~~sh
npm ci
npm run dev
npm run check
npm test
npx playwright install chromium
npm run test:browser
npm run build
~~~

The Pages workflow runs checks and desktop and mobile Chromium tests before deploying the static build from main. The browser tests accept a deployed URL through the LANTERNWAKE_URL environment variable. Game rules in src/game.ts take explicit actions and apply their results to a versioned save. The resource catalogue and shop tables live in src/content.ts.

## References and artwork

The progression and resource families draw from the [Hades II resource catalogue](https://hades2.guide.neonspace.dev/knowledge/resources/), [Supergiant’s launch notes](https://www.supergiantgames.com/blog/hades2-now-available/), and its [relationship update](https://www.supergiantgames.com/blog/hades2-unseen-update/). The routes, fish names, companion stories, inventory economics, and progression costs are Lanternwake adaptations. The dice use mechanical ideas from the local Slice & Dice character reference and analysis.

The built-in ImageGen tool produced the original raster assets in [public/art](public/art). The prompt set covered four assets, with sheets cropped and encoded as WebP for the game.

1. **Sanctuary**. Fixed overhead orthographic view of a dark fantasy witch-ferryman outpost. Broad basalt flagstone courtyard, jade river, violet shadows, cypress and foxglove, with a pale mint stone gate beyond the floor. Widescreen composition with clear walkable space.
2. **Cast**. A transparent four-column sheet of original full-body characters. Copper-cloaked ferryman, green-clad gardener with white braids, midnight-blue cartographer with a gold star chart, and auburn-haired smith in a bronze and leather apron. Painterly, angular silhouettes.
3. **Props**. A transparent 4 × 3 isometric sheet for the market stall, altar, cauldron, stash, garden, ledger, dice box, keepsake cabinet, hare, brazier, backpack, and loot sack. Legible silhouettes with lantern light and copper, violet, and jade accents.
4. **Expanded outpost**. Use the original sanctuary as a style reference. Paint a basalt plaza and four connected courts with clear bridges. Frame a mint portal to the north, a lamp-lit market to the west, a foxglove grove to the east, and a forge terrace to the south. Leave open floors for characters and stations.
