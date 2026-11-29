
export type Outcome = 'bad' | 'okay' | 'success';
export type Kind = 'currency' | 'mineral' | 'plant' | 'seed' | 'fish' | 'trophy' | 'reagent' | 'gift' | 'key';
export type Cost = Readonly<Record<string, number>>;
export type Item = {
  id: string;
  name: string;
  kind: Kind;
  w: number;
  h: number;
  cap: number;
  role: string;
};
export const kinds: Record<Kind, { glyph: string; color: string }> = {
  currency: { glyph: '✧', color: '#efd494' },
  mineral: { glyph: '◆', color: '#a4d2ef' },
  plant: { glyph: '❧', color: '#88dab0' },
  seed: { glyph: '✿', color: '#d9e99d' },
  fish: { glyph: '◈', color: '#8adbd4' },
  trophy: { glyph: '♜', color: '#ebaa91' },
  reagent: { glyph: '✦', color: '#cbb4ff' },
  gift: { glyph: '♥', color: '#f2a0b4' },
  key: { glyph: '⚿', color: '#eac18f' },
};

const catalogue: Item[] = [];
function add(id: string, name: string, kind: Kind, role: string, cap = 12, w = 1, h = 1) {
  catalogue.push({ id, name, kind, role, cap, w, h });
}

add('bones', 'Bones', 'currency', 'Pay for Cauldron upgrades, Broker supplies, and keys.', 99);
add('ashes', 'Ashes', 'currency', 'Improve Altar powers and craft a mining pick.', 60);
add('psyche', 'Psyche', 'currency', 'Improve Altar powers, expand the garden, and distill Shadow.', 60);
add('obol', 'Obol Points', 'currency', 'Order a delivery at the Ledger.');
add('kudos', 'Kudos', 'currency', 'Commission upgrades to the outpost.', 99);
add('nectar', 'Nectar', 'gift', 'Give to companions to build a bond.');
add('baths', 'Bath Salts', 'gift', 'Invite Vesper to spend an evening at the spring.');
add('lures', 'Twin Lures', 'gift', 'Invite Ivo to fish after dusk.');
add('ambrosia', 'Ambrosia', 'gift', 'Share a bottle with Mara.');

const minerals = {
  silver: 'Silver', limestone: 'Limestone', glassrock: 'Glassrock', marble: 'Marble',
  bronze: 'Bronze', iron: 'Iron', adamant: 'Adamant', fangs: 'Fangs',
  scales: 'Serpent Scales', flux: 'Flux', gemstones: 'Gemstones',
};
const herbs = { moly: 'Moly', lotus: 'Lotus', myrtle: 'Myrtle', shaderot: 'Shaderot', moss: 'Moss',
  driftwood: 'Driftwood', iris: 'Iris', rubbish: 'Rubbish', soot: 'House Soot' };
for (const [id, name] of Object.entries(minerals)) add(id, name, 'mineral', 'Use in a tool or ritual, or trade for Kudos.');
for (const [id, name] of Object.entries(herbs)) add(id, name, 'plant', 'Use in a ritual or trade for Kudos.');
const trophies = {
  cinder: 'Cinder', pearl: 'Pearl', tears: 'Tears', sand: 'Zodiac Sand', wool: 'Wool',
  apple: 'Golden Apple', feather: 'Feather', lens: 'Void Lens', entropy: 'Entropy', gigaros: 'Gigaros',
};
for (const [id, name] of Object.entries(trophies)) add(id, name, 'trophy', 'Use in a ritual or trade for Kudos.', 6, 1, 2);
for (const [id, name, role] of [
  ['fabric', 'Fate Fabric', 'Weave into tools and rituals.'],
  ['shadow', 'Shadow', 'Open advanced rituals at the cauldron.'],
  ['darkness', 'Darkness', 'Trade with the Broker for Kudos.'],
  ['moon', 'Moon Dust', 'Buy advanced ranks at the Altar.'],
  ['star', 'Star Dust', 'Train a familiar or brew Moon Dust.'],
  ['nightmare', 'Nightmare', 'Spend on high-tier rites.'],
  ['delight', 'Witch’s Delight', 'Bond with and train a familiar.'],
] as const) add(id, name, 'reagent', role);

export const crops = [
  { seed: 'nightshade-seed', name: 'Nightshade Seeds', crop: 'nightshade', harvest: 'Nightshade', time: 1 },
  { seed: 'cattail-seed', name: 'Cattail Seeds', crop: 'cattail', harvest: 'Cattail', time: 1 },
  { seed: 'garlic-clove', name: 'Garlic Cloves', crop: 'garlic', harvest: 'Garlic', time: 1 },
  { seed: 'wheat-seed', name: 'Wheat Seeds', crop: 'wheat', harvest: 'Wheat', time: 2 },
  { seed: 'poppy-seed', name: 'Poppy Seeds', crop: 'poppy', harvest: 'Poppy', time: 2 },
  { seed: 'mandrake-seed', name: 'Mandrake Seeds', crop: 'mandrake', harvest: 'Mandrake Root', time: 2 },
  { seed: 'olive-branch', name: 'Olive Branch', crop: 'olive', harvest: 'Olive', time: 2 },
  { seed: 'plankton', name: 'Plankton', crop: 'snake-reed', harvest: 'Snake-reed', time: 2 },
  { seed: 'origin-seed', name: 'Origin Seeds', crop: 'thalamus', harvest: 'Thalamus', time: 2 },
];
for (const crop of crops) {
  add(crop.seed, crop.name, 'seed', 'Plant in the garden. Simulated runs advance growth.');
  add(crop.crop, crop.harvest, 'plant', 'Use in a ritual or trade for Kudos.');
}
add('mystery-seed', 'Mystery Seeds', 'seed', 'Plant in the garden for a surprise harvest.');

export const zones = {
  verge: { name: 'The Veilwood', materials: ['silver', 'moly', 'nightshade-seed'], trophy: 'cinder', fish: ['Fen Dart', 'Duskscale', 'Lunafin'] },
  brine: { name: 'The Drowned Galleries', materials: ['limestone', 'lotus', 'cattail-seed'], trophy: 'pearl', fish: ['Briar Clam', 'Brinekipper', 'Shellcrown'] },
  meadow: { name: 'The Mourning Fields', materials: ['glassrock', 'myrtle', 'wheat-seed'], trophy: 'tears', fish: ['Mirefin', 'Black Lampfish', 'Vesper Eel'] },
  crypt: { name: 'The Deep Crypt', materials: ['marble', 'shaderot', 'poppy-seed'], trophy: 'sand', fish: ['Crypt Minnow', 'Gilt Carp', 'Ivory Sturgeon'] },
  city: { name: 'The Fallen City', materials: ['bronze', 'moss', 'garlic-clove'], trophy: 'wool', fish: ['Soot Perch', 'Roof Eel', 'Belljaw'] },
  reef: { name: 'The Shipbreak Reef', materials: ['iron', 'driftwood', 'mandrake-seed'], trophy: 'apple', fish: ['Salt Prawn', 'Iron Crab', 'Sailfin Squid'] },
  heights: { name: 'The Thunder Steps', materials: ['adamant', 'iris', 'olive-branch'], trophy: 'feather', fish: ['Cliff Bleak', 'Rain Chub', 'Thunder Bream'] },
  summit: { name: 'The Pale Crown', materials: ['fangs', 'scales', 'plankton'], trophy: 'lens', fish: ['Pale Loach', 'Frost Lamprey', 'Spire Ray'] },
  rift: { name: 'The Fracture', materials: ['darkness', 'flux', 'origin-seed'], trophy: null, fish: ['Gloom Sprat', 'Glass Jelly', 'Void Ray'] },
} as const;
export type Zone = keyof typeof zones;
export function fishId(zone: Zone, rarity: number) { return 'fish-' + zone + '-' + rarity; }
export const fishValues: Record<string, number> = {};
for (const [zone, def] of Object.entries(zones)) {
  def.fish.forEach((name, rank) => {
    const id = fishId(zone as Zone, rank);
    fishValues[id] = [8, 16, 30][rank];
    add(id, name, 'fish', 'Sell this catch to the Broker for ' + fishValues[id] + ' Bones.', 6, rank === 0 ? 1 : 2);
  });
}

export const keys = [
  { id: 'pass', name: 'Silk Pass', price: 10, w: 1, h: 2, event: 'A tollkeeper opened a supply cache.' },
  { id: 'token', name: 'Fisher’s Token', price: 15, w: 2, h: 1, event: 'A river guide helped land a rare catch.' },
  { id: 'seal', name: 'Grave Seal', price: 20, w: 2, h: 2, event: 'A sealed reliquary gave up an extra reagent.' },
] as const;
export type KeyId = typeof keys[number]['id'];
for (const key of keys) add(key.id, key.name, 'key', 'Automatically spent if its event occurs. Lost on death.', 1, key.w, key.h);
export const items = Object.fromEntries(catalogue.map(item => [item.id, item])) as Record<string, Item>;
export function resourceText(resources: Cost): string {
  return Object.entries(resources).map(([id, count]) => count + ' ' + items[id].name).join(' · ');
}
export const kudosTrade = Object.fromEntries(catalogue.filter(item =>
  ['mineral', 'plant', 'trophy'].includes(item.kind) || item.id === 'darkness',
).map(item => [item.id, item.kind === 'trophy' ? 5 : item.kind === 'mineral' ? 3 : 2]));

export type Offer = {
  id: string; name: string; description: string; cost: Cost; reward?: Cost; flag?: string; requires?: string;
};
export const broker: Offer[] = [
  { id: 'buy-nectar', name: 'Nectar', description: 'A gift for a companion.', cost: { bones: 12 }, reward: { nectar: 1 } },
  { id: 'buy-ashes', name: 'Ashes', description: 'Light the altar.', cost: { bones: 8 }, reward: { ashes: 5 } },
  { id: 'buy-psyche', name: 'Psyche', description: 'Improve powers at the Altar.', cost: { bones: 10 }, reward: { psyche: 5 } },
  { id: 'buy-fabric', name: 'Fate Fabric', description: 'An alchemical thread.', cost: { bones: 18 }, reward: { fabric: 1 } },
  { id: 'buy-moon', name: 'Moon Dust', description: 'Strengthens Altar powers.', cost: { bones: 24 }, reward: { moon: 1 }, requires: 'lunar' },
  { id: 'buy-star', name: 'Star Dust', description: 'A late-route reagent.', cost: { bones: 40 }, reward: { star: 1 }, requires: 'lunar' },
  { id: 'buy-nightmare', name: 'Nightmare', description: 'A reward from difficult routes.', cost: { bones: 48 }, reward: { nightmare: 1 }, requires: 'lunar' },
  { id: 'buy-baths', name: 'Bath Salts', description: 'An invitation to the spring.', cost: { bones: 20 }, reward: { baths: 1 }, requires: 'gifts' },
  { id: 'buy-lures', name: 'Twin Lures', description: 'A pair for a night on the river.', cost: { bones: 22 }, reward: { lures: 1 }, requires: 'gifts' },
  { id: 'buy-ambrosia', name: 'Ambrosia', description: 'Uncork on a special evening.', cost: { bones: 28 }, reward: { ambrosia: 1 }, requires: 'gifts' },
  ...keys.map(key => ({
    id: 'buy-' + key.id, name: key.name, description: items[key.id].role,
    cost: { bones: key.price }, reward: { [key.id]: 1 },
  })),
];
export const rituals: Offer[] = [
  { id: 'tool-pick', name: 'Crescent Pick', description: 'Gather an extra mineral on every route.', cost: { ashes: 4 }, flag: 'pick' },
  { id: 'tool-spade', name: 'Silver Spade', description: 'Dig up an extra seed on every route.', cost: { silver: 2 }, flag: 'spade' },
  { id: 'tool-rod', name: 'River Rod', description: 'Add fishing to every route.', cost: { fabric: 1, bronze: 1 }, flag: 'rod' },
  { id: 'tool-tablet', name: 'Shade Tablet', description: 'Gather 2 extra Psyche on every route.', cost: { silver: 2, limestone: 1 }, flag: 'tablet' },
  { id: 'gift-rite', name: 'Rite of Hospitality', description: 'Open the Broker’s special gift stock.', cost: { moly: 1, moss: 1 }, flag: 'gifts' },
  { id: 'shadow-brew', name: 'Distill Shadow', description: 'Brew a vial for advanced rituals.', cost: { ashes: 5, psyche: 5, fabric: 1 }, reward: { shadow: 1 } },
  { id: 'moon-rite', name: 'Consecrate the Altar', description: 'Make Moon Dust and unlock arcane stock at the Broker.', cost: { cinder: 1, ashes: 3, fabric: 1 }, reward: { moon: 2 }, flag: 'lunar' },
  { id: 'moon-brew', name: 'Starlight Distillation', description: 'Refine Star Dust into Moon Dust.', cost: { star: 1, lotus: 1 }, reward: { moon: 2 }, requires: 'lunar' },
  { id: 'delight-brew', name: 'Familiar’s Feast', description: 'Brew a treat to bond with a familiar.', cost: { nectar: 1, lotus: 1 }, reward: { delight: 1 } },
  { id: 'echo-rite', name: 'Open the Fracture', description: 'Reveal rare materials and fish from the Fracture.', cost: { shadow: 1, glassrock: 1 }, flag: 'rift' },
  { id: 'warden-rite', name: 'Challenge the Last Wardens', description: 'Add Entropy and Gigaros to successful runs.', cost: { nightmare: 1, sand: 1, lens: 1 }, flag: 'wardens' },
];
export const deliveries: Offer[] = [
  { id: 'delivery-ashes', name: 'Altar Supplies', description: 'Receive Ashes and Psyche after one run.', cost: { obol: 1 }, reward: { ashes: 12, psyche: 8 } },
  { id: 'delivery-fabric', name: 'The Weaver’s Parcel', description: 'Receive Fate Fabric after one run.', cost: { obol: 1 }, reward: { fabric: 3 } },
  { id: 'delivery-dust', name: 'A Moonlit Parcel', description: 'Receive Moon Dust after one run.', cost: { obol: 2 }, reward: { moon: 3 } },
];
export const familiar: Offer[] = [
  { id: 'adopt', name: 'Bond with Biscuit', description: 'A marsh hare who scavenges one extra herb per run.', cost: { delight: 1 }, flag: 'hare' },
  { id: 'train', name: 'Train Biscuit', description: 'Biscuit adds 5 Bones to the loot offered each run.', cost: { delight: 1, star: 1, wheat: 1 }, flag: 'hare-trained', requires: 'hare' },
];
export const decorations: Offer[] = [
  { id: 'brazier', name: 'Riverlight Brazier', description: 'Light the courtyard with mint flame.', cost: { kudos: 8 }, flag: 'brazier' },
  { id: 'bloom', name: 'Moonflowers', description: 'Bring a carpet of moonflowers to the outpost.', cost: { kudos: 12, iris: 1 }, flag: 'bloom' },
];

export const keepsakes = [
  { id: 'pressed-leaf', name: 'Pressed Leaf', source: 'Vesper', glyph: '❧', description: 'Adds one herb from your route.' },
  { id: 'star-chart', name: 'Star Chart', source: 'Ivo', glyph: '✧', description: 'Adds 3 Psyche to the loot offered each run.' },
  { id: 'copper-coin', name: 'Copper Coin', source: 'Mara', glyph: '◉', description: 'Adds 6 Bones to the loot offered each run.' },
] as const;
export const people = [
  { id: 'vesper', name: 'Vesper', role: 'Night gardener', art: 'vesper', gift: 'baths', keepsake: 'pressed-leaf',
    lines: ['The weeds know your footsteps already. Try not to disappoint them.', 'I saved you the first leaf. The plant can spare it. Probably.', 'I know a spring farther upriver. We could go once the lanterns are lit.'],
    date: 'At the spring Vesper lets her braids down, one at a time. You stay until the last of the lanterns goes out.' },
  { id: 'ivo', name: 'Ivo', role: 'Cartographer', art: 'ivo', gift: 'lures', keepsake: 'star-chart',
    lines: ['That north star keeps drifting. Or perhaps it’s me.', 'I marked a point on this chart where the sky is almost quiet.', 'Take me fishing one night. I promise to leave the compass behind.'],
    date: 'You never get a bite. Ivo claims the fish were listening, then quietly tells you what he wished on the first star.' },
  { id: 'mara', name: 'Mara', role: 'Outpost smith', art: 'mara', gift: 'ambrosia', keepsake: 'copper-coin',
    lines: ['Set your pack by the forge if it’s wet. Coin dries faster than regret.', 'I found that coin in an old boot. You can tell people a better story.', 'Bring something worth uncorking and I’ll close the forge early.'],
    date: 'Mara sets two cups on the cooling anvil. By dawn you’ve told each other every story you used to keep for the road.' },
] as const;
export type PersonId = typeof people[number]['id'];
export const dice = [
  { id: 'flint', name: 'Flint', role: 'Striker', glyph: '✹', faces: ['Hit 3', 'Guard 1', 'Hit 2', 'Hit 1', 'Hit 2', 'Blank'] },
  { id: 'moth', name: 'Moth', role: 'Skirmisher', glyph: '◈', faces: ['Range 2', 'Dodge', 'Hit 1', 'Blank', 'Pierce 2', 'Blank'] },
  { id: 'bulwark', name: 'Bulwark', role: 'Warden', glyph: '▣', faces: ['Guard 4', 'Hit 1', 'Guard 2', 'Blank', 'Guard 2', 'Hit 1'] },
  { id: 'pollen', name: 'Pollen', role: 'Mender', glyph: '✿', faces: ['Heal 3', 'Charge 1', 'Heal 2', 'Cleanse', 'Heal 3', 'Blank'] },
  { id: 'wick', name: 'Wick', role: 'Channeler', glyph: '✧', faces: ['Charge 3', 'Blank', 'Charge 1', 'Hit 1', 'Charge 2', 'Blank'] },
  { id: 'splitter', name: 'Splitter', role: 'Striker', glyph: '✶', faces: ['Cleave 3', 'Hit 2', 'Hit 1', 'Guard 1', 'Hit 1', 'Blank'], goal: 'return' },
  { id: 'needle', name: 'Needle', role: 'Skirmisher', glyph: '◇', faces: ['Poison 2', 'Dodge', 'Hit 2', 'Poison 1', 'Blank', 'Pierce 1'], goal: 'key' },
  { id: 'breakwater', name: 'Breakwater', role: 'Warden', glyph: '⬢', faces: ['Guard 3', 'Redirect', 'Guard 2', 'Guard 1', 'Hit 2', 'Blank'], goal: 'clear' },
  { id: 'tansy', name: 'Tansy', role: 'Mender', glyph: '❧', faces: ['Regen 2', 'Heal 2', 'Charge 1', 'Poison 1', 'Heal 1', 'Blank'], goal: 'bond' },
  { id: 'sundial', name: 'Sundial', role: 'Channeler', glyph: '☼', faces: ['Refresh', 'Guard 2', 'Charge 2', 'Blank', 'Charge 1', 'Charge 1'], goal: 'altar' },
  { id: 'cairn', name: 'Cairn', role: 'Warden', glyph: '▣', faces: ['Guard 3','Guard 3','Guard 2','Guard 1','Hit 2','Blank'], goal: 'trail-three' },
  { id: 'drift', name: 'Drift', role: 'Skirmisher', glyph: '◇', faces: ['Range 3','Dodge','Pierce 2','Hit 2','Blank','Blank'], goal: 'trail-seven' },
  { id: 'waystone', name: 'Waystone', role: 'Channeler', glyph: '✧', faces: ['Charge 3','Refresh','Charge 2','Guard 2','Charge 1','Blank'], goal: 'trail-twelve' },
  { id: 'northstar', name: 'Northstar', role: 'Channeler', glyph: '✧', faces: ['Refresh','Charge 4','Charge 3','Cleanse','Charge 1','Blank'], goal: 'trail-twenty' },
  { id: 'furnace', name: 'Furnace', role: 'Striker', glyph: '✹', faces: ['Hit 4','Hit 3','Cleave 2','Hit 2','Blank','Blank'], goal: 'win-two' },
  { id: 'lark', name: 'Lark', role: 'Mender', glyph: '❧', faces: ['Heal 4','Regen 3','Heal 2','Charge 2','Cleanse','Blank'], goal: 'win-five' },
  { id: 'daybreak', name: 'Daybreak', role: 'Striker', glyph: '✹', faces: ['Cleave 4','Hit 4','Hit 3','Pierce 2','Guard 1','Blank'], goal: 'win-ten' },
  { id: 'reef', name: 'Reef', role: 'Warden', glyph: '▣', faces: ['Redirect','Guard 4','Guard 3','Guard 2','Cleanse','Blank'], goal: 'clear-mid' },
  { id: 'eclipse', name: 'Eclipse', role: 'Channeler', glyph: '✧', faces: ['Refresh','Charge 5','Charge 3','Cleave 2','Guard 2','Blank'], goal: 'clear-hard' },
  { id: 'cinderling', name: 'Cinderling', role: 'Striker', glyph: '✹', faces: ['Hit 5','Hit 3','Hit 2','Hit 2','Blank','Blank'], goal: 'fall-three' },
  { id: 'lockpick', name: 'Lockpick', role: 'Skirmisher', glyph: '◇', faces: ['Pierce 4','Dodge','Range 2','Poison 2','Guard 1','Blank'], goal: 'keys-three' },
  { id: 'latch', name: 'Latch', role: 'Skirmisher', glyph: '◇', faces: ['Dodge','Range 4','Pierce 3','Poison 2','Blank','Blank'], goal: 'keys-six' },
  { id: 'tinker', name: 'Tinker', role: 'Channeler', glyph: '✧', faces: ['Charge 3','Guard 2','Charge 2','Hit 2','Charge 1','Blank'], goal: 'scrap-eight' },
  { id: 'rivet', name: 'Rivet', role: 'Warden', glyph: '▣', faces: ['Guard 4','Guard 3','Hit 3','Guard 2','Guard 1','Blank'], goal: 'scrap-twenty-four' },
  { id: 'bellows', name: 'Bellows', role: 'Striker', glyph: '✹', faces: ['Cleave 4','Hit 4','Hit 2','Hit 2','Guard 2','Blank'], goal: 'scrap-sixty' },
  { id: 'geode', name: 'Geode', role: 'Warden', glyph: '▣', faces: ['Guard 5','Guard 3','Guard 3','Hit 2','Blank','Blank'], goal: 'large-three' },
  { id: 'meteor', name: 'Meteor', role: 'Striker', glyph: '✹', faces: ['Hit 6','Cleave 3','Hit 3','Pierce 2','Blank','Blank'], goal: 'large-eight' },
  { id: 'sweetpea', name: 'Sweetpea', role: 'Mender', glyph: '❧', faces: ['Heal 3','Heal 3','Regen 2','Guard 2','Heal 1','Blank'], goal: 'hearts-two' },
  { id: 'hearth', name: 'Hearth', role: 'Mender', glyph: '❧', faces: ['Heal 4','Regen 3','Heal 3','Guard 2','Cleanse','Blank'], goal: 'hearts-six' },
  { id: 'evergreen', name: 'Evergreen', role: 'Mender', glyph: '❧', faces: ['Heal 5','Regen 4','Heal 3','Cleanse','Guard 2','Blank'], goal: 'hearts-nine' },
  { id: 'sorrel', name: 'Sorrel', role: 'Mender', glyph: '❧', faces: ['Heal 3','Poison 3','Regen 2','Heal 2','Charge 1','Blank'], goal: 'harvest-three' },
  { id: 'bramble', name: 'Bramble', role: 'Skirmisher', glyph: '◇', faces: ['Poison 4','Pierce 3','Poison 2','Dodge','Hit 2','Blank'], goal: 'harvest-eight' },
  { id: 'courier', name: 'Courier', role: 'Skirmisher', glyph: '◇', faces: ['Range 4','Dodge','Hit 3','Pierce 2','Charge 1','Blank'], goal: 'deliveries-three' },
  { id: 'hallow', name: 'Hallow', role: 'Channeler', glyph: '✧', faces: ['Charge 4','Guard 3','Refresh','Charge 2','Hit 2','Blank'], goal: 'altar-five' },
  { id: 'votive', name: 'Votive', role: 'Channeler', glyph: '✧', faces: ['Charge 5','Refresh','Charge 3','Heal 2','Charge 2','Blank'], goal: 'altar-twelve' },
] as const;
export const goals = {
  return: { name: 'There and Back', description: 'Finish a simulated run.' },
  clear: { name: 'Beyond the Gate', description: 'Complete a successful run.' },
  key: { name: 'An Open Door', description: 'Trigger a packed key event.' },
  altar: { name: 'Ash and Intention', description: 'Buy an altar upgrade.' },
  bond: { name: 'Keep a Light On', description: 'Reach three hearts with a companion.' },
  'trail-three': { name: 'Wear a Path', description: 'Finish 3 runs.', metric: 'trips', target: 3 },
  'trail-seven': { name: 'Know the Turns', description: 'Finish 7 runs.', metric: 'trips', target: 7 },
  'trail-twelve': { name: 'Old Roads', description: 'Finish 12 runs.', metric: 'trips', target: 12 },
  'trail-twenty': { name: 'Roadkeeper', description: 'Finish 20 runs.', metric: 'trips', target: 20 },
  'win-two': { name: 'A Second Dawn', description: 'Complete 2 successful runs.', metric: 'successes', target: 2 },
  'win-five': { name: 'The Long Return', description: 'Complete 5 successful runs.', metric: 'successes', target: 5 },
  'win-ten': { name: 'Ten Dawns', description: 'Complete 10 successful runs.', metric: 'successes', target: 10 },
  'clear-mid': { name: 'Deeper Waters', description: 'Clear Mid difficulty.', metric: 'mid', target: 1 },
  'clear-hard': { name: 'Light in the Deep', description: 'Clear Hard difficulty.', metric: 'hard', target: 1 },
  'fall-three': { name: 'Rise Again', description: 'Return after dying 3 times.', metric: 'deaths', target: 3 },
  'keys-three': { name: 'Through the Keyhole', description: 'Trigger 3 packed key events.', metric: 'keysUsed', target: 3 },
  'keys-six': { name: 'Doors Remember', description: 'Trigger 6 packed key events.', metric: 'keysUsed', target: 6 },
  'scrap-eight': { name: 'Useful Pieces', description: 'Break down 8 finds.', metric: 'scrapped', target: 8 },
  'scrap-twenty-four': { name: 'Nothing Wasted', description: 'Break down 24 finds.', metric: 'scrapped', target: 24 },
  'scrap-sixty': { name: 'Keep the Forge Lit', description: 'Break down 60 finds.', metric: 'scrapped', target: 60 },
  'large-three': { name: 'Heavy Haul', description: 'Break down 3 finds of at least 5 cells.', metric: 'largeScrapped', target: 3 },
  'large-eight': { name: 'Worth the Weight', description: 'Break down 8 finds of at least 5 cells.', metric: 'largeScrapped', target: 8 },
  'hearts-two': { name: 'A Familiar Face', description: 'Earn 2 hearts across your companions.', metric: 'hearts', target: 2 },
  'hearts-six': { name: 'Room at the Table', description: 'Earn 6 hearts across your companions.', metric: 'hearts', target: 6 },
  'hearts-nine': { name: 'All Our Evenings', description: 'Earn all 9 companion hearts.', metric: 'hearts', target: 9 },
  'harvest-three': { name: 'The First Basket', description: 'Harvest 3 crops.', metric: 'harvests', target: 3 },
  'harvest-eight': { name: 'Tended Soil', description: 'Harvest 8 crops.', metric: 'harvests', target: 8 },
  'deliveries-three': { name: 'Across the River', description: 'Collect 3 Ledger deliveries.', metric: 'deliveries', target: 3 },
  'altar-five': { name: 'Steady Flame', description: 'Buy 5 Altar ranks.', metric: 'altarRanks', target: 5 },
  'altar-twelve': { name: 'Brightest Flame', description: 'Buy 12 Altar ranks.', metric: 'altarRanks', target: 12 },
} as const;
export type Goal = keyof typeof goals;
