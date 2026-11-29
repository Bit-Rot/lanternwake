
# Lanternwake

Lanternwake is a playable hub prototype for a dice roguelike. Prepare at a river outpost, choose a mock run at the gate, and bring back whatever you can fit in your pack.

[Play Lanternwake](https://bit-rot.github.io/lanternwake/)

## Play

- Click or tap the ground to move across the plaza and the four neighboring areas. Press **M** to choose a destination or station on the Outpost Map. **J** opens the Journal.
- Press **B** to open the 4 × 6 backpack. Drag finds, or select one and choose a destination. Press **R** or use **Rotate** to turn a selected piece. Arrow keys move focus within a grid.
- The Cauldron, Run Gate, Scrapper, and companions are available from the start. Use **Base upgrades** at the Cauldron to open stations, expand the garden from one plot to four, and add Broker services. **Rituals** holds gathering tools and recipes.
- The Broker’s first shop sells three event keys. Unlock **Supplies** and **Trade** separately at the Cauldron. A matching encounter can spend a key and add loot. Bad and Okay runs destroy any packed keys that remain. Progression resources survive every outcome.
- Gift a companion two Nectar, then offer their preferred date gift. Unlock the cabinet to equip a keepsake. Start with three equipped dice and unlock the Dice Box to swap them. The Journal tracks achievements for 30 additional dice. **Save loadout** confirms your lineup and **Cancel** restores the saved lineup.
- Unlock the Altar to buy permanent ranks for healing after battle, rerolls, Uncommon and Rare find rates, more equipped dice, a random starter relic, and imprint offers. Wider Hand raises the dice limit from three to four to five. Loot stops show the simulated battle results.
- At the Run Gate, select a difficulty and outcome, then choose **Simulate Run**. Bad runs have two loot stops at every difficulty. Successful runs have 7, 9, or 11 stops with two finds per stop, plus a possible key event. Advancing leaves that room’s remaining finds behind. Packed finds survive every outcome.
- Finds can contain several resources. Early runs use the pre-packing resource totals, with material sources from across the old routes. Mid and Hard multiply the common resource budget by 1.25 and 1.5. Shape weight is `n × (n + 1) ÷ 2` for a piece occupying `n` cells, which gives larger finds a greater share of common rewards.
- The **Scrapper** credits every resource shown on a find. The Cauldron offers 5 × 6 and 6 × 6 backpack expansions after clearing Early and Mid runs. Purchases, recipes, and gifts draw from the resource balance.
- Older saves retain their open stations, three garden plots, and five equipped dice. Paid sigil and Grasp costs return to the resource balance. Legacy materials from the old stash and bag system also become part of the resource balance. Use **Settings**, then **Reset progress**, to start a fresh game.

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

The built-in ImageGen tool produced the original raster assets in [public/art](public/art). The prompt set covered five assets, with sheets cropped and encoded as WebP for the game.

1. **Sanctuary**. Fixed overhead orthographic view of a dark fantasy witch-ferryman outpost. Broad basalt flagstone courtyard, jade river, violet shadows, cypress and foxglove, with a pale mint stone gate beyond the floor. Widescreen composition with clear walkable space.
2. **Cast**. A transparent four-column sheet of original full-body characters. Copper-cloaked ferryman, green-clad gardener with white braids, midnight-blue cartographer with a gold star chart, and auburn-haired smith in a bronze and leather apron. Painterly, angular silhouettes.
3. **Props**. A transparent 4 × 3 isometric sheet for the market stall, altar, cauldron, stash, garden, ledger, dice box, keepsake cabinet, hare, brazier, backpack, and loot sack. Legible silhouettes with lantern light and copper, violet, and jade accents.
4. **Expanded outpost**. Use the original sanctuary as a style reference. Paint a basalt plaza and four connected courts with clear bridges. Frame a mint portal to the north, a lamp-lit market to the west, a foxglove grove to the east, and a forge terrace to the south. Leave open floors for characters and stations.
5. **Scrapper**. Paint an isolated isometric brass-and-iron hand press on a violet stone base, with a cogwheel, a lantern, and shards in a shallow tray. Keep the silhouette readable at station scale.
