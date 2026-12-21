import { MapBoxCollider, MapPreset, MapSpawnPoint, MapZoneDef } from '../types/game';

export const MAP_REGISTRY: MapPreset[] = [
  // ========= 4 HANDCRAFTED LAUNCH MAPS =========
  {
    id: 'ironbox',
    name: 'Ironbox',
    location: 'North Sea Port Authority',
    size: 'Small',
    biome: 'industrial',
    handcrafted: true,
    description: 'Compact 4-container shipping-yard killbox engineered for non-stop close-quarters chaos and fast lane rotations.',
    recommendedPlayers: '2–10',
    skyColor: '#6f87a0',
    fogColor: '#6d8299',
    fogDensity: 0.011,
    sunColor: '#ffe7c4',
    sunIntensity: 2.1,
    hemiSky: '#a8c6e8',
    hemiGround: '#3d3f44',
    groundMaterial: 'asphalt',
    accentColor: '#e07a2c',
    bounds: { minX: -22, maxX: 22, minZ: -22, maxZ: 22 },
    seed: 101,
  },
  {
    id: 'culdesac',
    name: 'Oakridge Lane',
    location: 'Nevada Test Sector',
    size: 'Small',
    biome: 'suburb',
    handcrafted: true,
    description: 'Symmetrical three-lane residential cul-de-sac with dual two-story homes, backyard flank lanes, and a central vehicle chokepoint.',
    recommendedPlayers: '4–12',
    skyColor: '#8db8de',
    fogColor: '#9fc0d9',
    fogDensity: 0.0075,
    sunColor: '#fff0d4',
    sunIntensity: 2.4,
    hemiSky: '#b7daf5',
    hemiGround: '#6e5e4b',
    groundMaterial: 'asphalt',
    accentColor: '#e0a938',
    bounds: { minX: -32, maxX: 32, minZ: -24, maxZ: 24 },
    seed: 102,
  },
  {
    id: 'bazaar',
    name: 'Mirage Souk',
    location: 'Al-Khor Market Quarter',
    size: 'Medium',
    biome: 'desert',
    handcrafted: true,
    description: 'Sun-scorched desert bazaar featuring sandstone arches, market stalls, a central fountain square, and elevated sniper overlooks.',
    recommendedPlayers: '6–12',
    skyColor: '#d9b98c',
    fogColor: '#d6b88e',
    fogDensity: 0.008,
    sunColor: '#ffe2ad',
    sunIntensity: 2.5,
    hemiSky: '#f0d8b4',
    hemiGround: '#7a5d3b',
    groundMaterial: 'sandstone',
    accentColor: '#d97b2b',
    bounds: { minX: -36, maxX: 36, minZ: -32, maxZ: 32 },
    seed: 103,
  },
  {
    id: 'freight',
    name: 'Depot 09',
    location: 'Rotterdam Rail Freight Hub',
    size: 'Medium',
    biome: 'warehouse',
    handcrafted: true,
    description: 'Indoor cargo warehouse lined with industrial steel racking, loading bays, forklift cover, and catwalk sightlines.',
    recommendedPlayers: '4–12',
    skyColor: '#2d3745',
    fogColor: '#2a3340',
    fogDensity: 0.012,
    sunColor: '#e8effa',
    sunIntensity: 1.7,
    hemiSky: '#8fa5c4',
    hemiGround: '#32363d',
    groundMaterial: 'concrete',
    accentColor: '#3ea1d9',
    bounds: { minX: -32, maxX: 32, minZ: -26, maxZ: 26 },
    seed: 104,
  },

  // ========= 21 PROCEDURAL MULTIPLAYER MAP PRESETS (Total 25) =========
  {
    id: 'neon_terminal',
    name: 'Skyline Terminal',
    location: 'Tokyo Concourse Deck',
    size: 'Medium',
    biome: 'urban',
    handcrafted: false,
    description: 'Elevated transit concourse with security checkpoints, glass jetways, and sleek flanking corridors.',
    recommendedPlayers: '6–12',
    skyColor: '#1f2b3d',
    fogColor: '#243247',
    fogDensity: 0.009,
    sunColor: '#cbdcf7',
    sunIntensity: 1.8,
    hemiSky: '#6e8db8',
    hemiGround: '#242933',
    groundMaterial: 'concrete',
    accentColor: '#38bdf8',
    bounds: { minX: -32, maxX: 32, minZ: -26, maxZ: 26 },
    seed: 205,
  },
  {
    id: 'coastal_dockyard',
    name: 'Harbor Pier 4',
    location: 'Baltic Naval Yard',
    size: 'Large',
    biome: 'coastal',
    handcrafted: false,
    description: 'Misty coastal dockyard with drydock trenches, crane pedestals, and long pier sniper lines.',
    recommendedPlayers: '8–16',
    skyColor: '#6b8294',
    fogColor: '#758b9c',
    fogDensity: 0.0085,
    sunColor: '#f7e5cb',
    sunIntensity: 1.9,
    hemiSky: '#9db7cc',
    hemiGround: '#384047',
    groundMaterial: 'concrete',
    accentColor: '#3b82f6',
    bounds: { minX: -38, maxX: 38, minZ: -32, maxZ: 32 },
    seed: 206,
  },
  {
    id: 'snow_radar',
    name: 'Polar Array',
    location: 'Svalbard Listening Post',
    size: 'Medium',
    biome: 'arctic',
    handcrafted: false,
    description: 'Snowbound radar outpost carved around geodesic comm bunkers and frozen vehicle staging pads.',
    recommendedPlayers: '6–12',
    skyColor: '#a6bccf',
    fogColor: '#b3c6d6',
    fogDensity: 0.0095,
    sunColor: '#f2f7ff',
    sunIntensity: 2.1,
    hemiSky: '#d4e5f5',
    hemiGround: '#6f7e8c',
    groundMaterial: 'snow',
    accentColor: '#60a5fa',
    bounds: { minX: -34, maxX: 34, minZ: -30, maxZ: 30 },
    seed: 207,
  },
  {
    id: 'oil_derrick',
    name: 'Rustbelt Rig',
    location: 'Permian Basin',
    size: 'Small',
    biome: 'desert',
    handcrafted: false,
    description: 'Dusty desert oil tower killbox with central derrick verticality and pipeline flank paths.',
    recommendedPlayers: '2–10',
    skyColor: '#cfa778',
    fogColor: '#cca57a',
    fogDensity: 0.01,
    sunColor: '#ffdfb0',
    sunIntensity: 2.4,
    hemiSky: '#ebd0a9',
    hemiGround: '#6b4d32',
    groundMaterial: 'sandstone',
    accentColor: '#f59e0b',
    bounds: { minX: -24, maxX: 24, minZ: -24, maxZ: 24 },
    seed: 208,
  },
  {
    id: 'killhouse_sim',
    name: 'CQB Killhouse',
    location: 'Fort Bragg Training Annex',
    size: 'Small',
    biome: 'warehouse',
    handcrafted: false,
    description: 'Plywood tactical shoothouse inside a hangar for rapid reflex drills and tight corner duels.',
    recommendedPlayers: '2–8',
    skyColor: '#383e47',
    fogColor: '#353b44',
    fogDensity: 0.013,
    sunColor: '#fff2db',
    sunIntensity: 1.9,
    hemiSky: '#9aa5b5',
    hemiGround: '#403a34',
    groundMaterial: 'concrete',
    accentColor: '#f97316',
    bounds: { minX: -22, maxX: 22, minZ: -22, maxZ: 22 },
    seed: 209,
  },
  {
    id: 'crossfire_ave',
    name: 'Crosswind Blvd',
    location: 'Karkuk Downtown',
    size: 'Medium',
    biome: 'desert',
    handcrafted: false,
    description: 'Wide main boulevard split by wrecked transports and flanked by multi-room storefront interiors.',
    recommendedPlayers: '6–12',
    skyColor: '#d1b58e',
    fogColor: '#cdb38e',
    fogDensity: 0.0085,
    sunColor: '#ffe6bd',
    sunIntensity: 2.3,
    hemiSky: '#ebd7b7',
    hemiGround: '#6e5b44',
    groundMaterial: 'asphalt',
    accentColor: '#d97706',
    bounds: { minX: -36, maxX: 36, minZ: -28, maxZ: 28 },
    seed: 210,
  },
  {
    id: 'highrise_roof',
    name: 'Apex Helipad',
    location: 'Downtown Financial Spire',
    size: 'Medium',
    biome: 'urban',
    handcrafted: false,
    description: 'Skyscraper construction rooftop with twin office decks, central helipad, and maintenance vents.',
    recommendedPlayers: '6–12',
    skyColor: '#7ca3cc',
    fogColor: '#8eb1d4',
    fogDensity: 0.007,
    sunColor: '#fff2dc',
    sunIntensity: 2.2,
    hemiSky: '#b5d2ed',
    hemiGround: '#495059',
    groundMaterial: 'concrete',
    accentColor: '#eab308',
    bounds: { minX: -34, maxX: 34, minZ: -26, maxZ: 26 },
    seed: 211,
  },
  {
    id: 'firing_range',
    name: 'Redline Range',
    location: 'Sierra Proving Grounds',
    size: 'Small',
    biome: 'forest',
    handcrafted: false,
    description: 'Military live-fire training compound with steel target bunkers, trailer office, and central tower.',
    recommendedPlayers: '4–10',
    skyColor: '#87acc9',
    fogColor: '#91b3cc',
    fogDensity: 0.0085,
    sunColor: '#ffebc7',
    sunIntensity: 2.2,
    hemiSky: '#b4d1e6',
    hemiGround: '#544a38',
    groundMaterial: 'sandstone',
    accentColor: '#ef4444',
    bounds: { minX: -28, maxX: 28, minZ: -24, maxZ: 24 },
    seed: 212,
  },
  {
    id: 'foundry_mill',
    name: 'Smelter Works',
    location: 'Ruhr Steel Complex',
    size: 'Medium',
    biome: 'industrial',
    handcrafted: false,
    description: 'Heavy metallurgical foundry packed with blast furnaces, slag vats, and iron walkways.',
    recommendedPlayers: '6–12',
    skyColor: '#3a3430',
    fogColor: '#423933',
    fogDensity: 0.011,
    sunColor: '#ffcaa0',
    sunIntensity: 1.9,
    hemiSky: '#9c8676',
    hemiGround: '#332d29',
    groundMaterial: 'metal',
    accentColor: '#ea580c',
    bounds: { minX: -32, maxX: 32, minZ: -28, maxZ: 28 },
    seed: 213,
  },
  {
    id: 'alpine_chalet',
    name: 'Summit Lodge',
    location: 'Tyrol Ridge',
    size: 'Medium',
    biome: 'arctic',
    handcrafted: false,
    description: 'High-altitude cable-car station and timber ski complex overlooking snowy pines.',
    recommendedPlayers: '6–12',
    skyColor: '#9cb7d1',
    fogColor: '#adc4db',
    fogDensity: 0.008,
    sunColor: '#fff6e8',
    sunIntensity: 2.2,
    hemiSky: '#cfe2f5',
    hemiGround: '#5f6c78',
    groundMaterial: 'snow',
    accentColor: '#0ea5e9',
    bounds: { minX: -34, maxX: 34, minZ: -28, maxZ: 28 },
    seed: 214,
  },
  {
    id: 'quarry_pit',
    name: 'Granite Quarry',
    location: 'Bavarian Excavation Site',
    size: 'Large',
    biome: 'industrial',
    handcrafted: false,
    description: 'Stepped limestone pit featuring crusher plants, stone blocks, and multi-elevation crossfire.',
    recommendedPlayers: '8–16',
    skyColor: '#91a8bd',
    fogColor: '#9eb2c4',
    fogDensity: 0.007,
    sunColor: '#fff0d6',
    sunIntensity: 2.2,
    hemiSky: '#bdd0e0',
    hemiGround: '#59554d',
    groundMaterial: 'concrete',
    accentColor: '#eab308',
    bounds: { minX: -38, maxX: 38, minZ: -34, maxZ: 34 },
    seed: 215,
  },
  {
    id: 'vacant_office',
    name: 'Pripyat Wing',
    location: 'Sector 4 Admin Block',
    size: 'Small',
    biome: 'warehouse',
    handcrafted: false,
    description: 'Tight office cubicles and concrete warehouse bays designed for shotgun and SMG pressure.',
    recommendedPlayers: '4–10',
    skyColor: '#5c6670',
    fogColor: '#636d78',
    fogDensity: 0.011,
    sunColor: '#e6e8eb',
    sunIntensity: 1.8,
    hemiSky: '#98a3ad',
    hemiGround: '#3e4247',
    groundMaterial: 'concrete',
    accentColor: '#94a3b8',
    bounds: { minX: -28, maxX: 28, minZ: -24, maxZ: 24 },
    seed: 216,
  },
  {
    id: 'crash_zone',
    name: 'Downed Hawk',
    location: 'Eastern Quarter',
    size: 'Medium',
    biome: 'desert',
    handcrafted: false,
    description: 'Urban courtyard centered around a downed transport hull with tight alleyways and roof angles.',
    recommendedPlayers: '6–12',
    skyColor: '#c7aa85',
    fogColor: '#c4aa89',
    fogDensity: 0.009,
    sunColor: '#ffe3ba',
    sunIntensity: 2.3,
    hemiSky: '#e8d0b0',
    hemiGround: '#635340',
    groundMaterial: 'asphalt',
    accentColor: '#f59e0b',
    bounds: { minX: -34, maxX: 34, minZ: -30, maxZ: 30 },
    seed: 217,
  },
  {
    id: 'boneyard_air',
    name: 'Scrapyard 14',
    location: 'Mojave Airfield',
    size: 'Small',
    biome: 'desert',
    handcrafted: false,
    description: 'Decommissioned aircraft fuselages and hangars forming dense, fast-paced cover tunnels.',
    recommendedPlayers: '4–12',
    skyColor: '#cfa97a',
    fogColor: '#cba87d',
    fogDensity: 0.009,
    sunColor: '#ffe4b8',
    sunIntensity: 2.4,
    hemiSky: '#f0d7b4',
    hemiGround: '#6e573d',
    groundMaterial: 'sandstone',
    accentColor: '#f97316',
    bounds: { minX: -30, maxX: 30, minZ: -24, maxZ: 24 },
    seed: 218,
  },
  {
    id: 'veranda_estate',
    name: 'Villa Solis',
    location: 'Mediterranean Coast',
    size: 'Medium',
    biome: 'suburb',
    handcrafted: false,
    description: 'Symmetrical luxury estate with courtyard pool, stone colonnades, and dual garage flank routes.',
    recommendedPlayers: '6–12',
    skyColor: '#7eb2e0',
    fogColor: '#91bde3',
    fogDensity: 0.007,
    sunColor: '#fff3db',
    sunIntensity: 2.4,
    hemiSky: '#b7daf5',
    hemiGround: '#786b59',
    groundMaterial: 'concrete',
    accentColor: '#06b6d4',
    bounds: { minX: -34, maxX: 34, minZ: -28, maxZ: 28 },
    seed: 219,
  },
  {
    id: 'pine_lumber',
    name: 'Timberline Mill',
    location: 'Cascade Ridge',
    size: 'Large',
    biome: 'forest',
    handcrafted: false,
    description: 'Forested sawmill featuring stacked log yards, drying sheds, and long wooded ridge angles.',
    recommendedPlayers: '8–16',
    skyColor: '#7d9db8',
    fogColor: '#8ba7bf',
    fogDensity: 0.008,
    sunColor: '#ffeed1',
    sunIntensity: 2.1,
    hemiSky: '#aac4d9',
    hemiGround: '#4a4334',
    groundMaterial: 'sandstone',
    accentColor: '#22c55e',
    bounds: { minX: -38, maxX: 38, minZ: -32, maxZ: 32 },
    seed: 220,
  },
  {
    id: 'subway_metro',
    name: 'Concourse B',
    location: 'Central Metro Hub',
    size: 'Medium',
    biome: 'warehouse',
    handcrafted: false,
    description: 'Underground rail platform with parked metro cars, pillar galleries, and ticket-hall flanks.',
    recommendedPlayers: '6–12',
    skyColor: '#1b212b',
    fogColor: '#1f2630',
    fogDensity: 0.013,
    sunColor: '#d9e6f7',
    sunIntensity: 1.6,
    hemiSky: '#6b7e96',
    hemiGround: '#242930',
    groundMaterial: 'concrete',
    accentColor: '#38bdf8',
    bounds: { minX: -34, maxX: 34, minZ: -24, maxZ: 24 },
    seed: 221,
  },
  {
    id: 'dam_spillway',
    name: 'Hydro Spillway',
    location: 'Carpathian Reservoir',
    size: 'Large',
    biome: 'coastal',
    handcrafted: false,
    description: 'Concrete turbine deck and floodgate walkways spanning a high mountain reservoir.',
    recommendedPlayers: '8–16',
    skyColor: '#7692ab',
    fogColor: '#869fb5',
    fogDensity: 0.0075,
    sunColor: '#fff0d9',
    sunIntensity: 2.1,
    hemiSky: '#abc4db',
    hemiGround: '#434a52',
    groundMaterial: 'concrete',
    accentColor: '#0284c7',
    bounds: { minX: -40, maxX: 40, minZ: -30, maxZ: 30 },
    seed: 222,
  },
  {
    id: 'shanty_ridge',
    name: 'Hillside Favela',
    location: 'South Ridge Terrace',
    size: 'Medium',
    biome: 'suburb',
    handcrafted: false,
    description: 'Dense terraced alleys and stacked cinderblock homes packed with ambush angles.',
    recommendedPlayers: '6–12',
    skyColor: '#89b4db',
    fogColor: '#98bddb',
    fogDensity: 0.008,
    sunColor: '#ffefd1',
    sunIntensity: 2.3,
    hemiSky: '#b7d6f0',
    hemiGround: '#665242',
    groundMaterial: 'concrete',
    accentColor: '#f59e0b',
    bounds: { minX: -32, maxX: 32, minZ: -30, maxZ: 30 },
    seed: 223,
  },
  {
    id: 'missile_silo',
    name: 'Launch Pad 04',
    location: 'Baikonur Steppe',
    size: 'Large',
    biome: 'industrial',
    handcrafted: false,
    description: 'Cold-war rocket gantry complex with blast deflectors, fuel silos, and command bunkers.',
    recommendedPlayers: '8–16',
    skyColor: '#8ca1b5',
    fogColor: '#99acc0',
    fogDensity: 0.0075,
    sunColor: '#ffeed4',
    sunIntensity: 2.2,
    hemiSky: '#b8cadb',
    hemiGround: '#54514b',
    groundMaterial: 'concrete',
    accentColor: '#ef4444',
    bounds: { minX: -38, maxX: 38, minZ: -34, maxZ: 34 },
    seed: 224,
  },
  {
    id: 'citadel_plaza',
    name: 'Old Town Plaza',
    location: 'Prague Historic Core',
    size: 'Medium',
    biome: 'urban',
    handcrafted: false,
    description: 'Cobblestone European square bordered by clock-tower cafés, stone arcades, and fountain cover.',
    recommendedPlayers: '6–12',
    skyColor: '#88a3bd',
    fogColor: '#95adc4',
    fogDensity: 0.008,
    sunColor: '#ffebd0',
    sunIntensity: 2.1,
    hemiSky: '#b3c9de',
    hemiGround: '#524b44',
    groundMaterial: 'asphalt',
    accentColor: '#d97706',
    bounds: { minX: -34, maxX: 34, minZ: -30, maxZ: 30 },
    seed: 225,
  },
];

export const MAP_BY_ID: Record<string, MapPreset> = Object.fromEntries(
  MAP_REGISTRY.map((m) => [m.id, m]),
);

export interface MapLayoutData {
  preset: MapPreset;
  colliders: MapBoxCollider[];
  spawns: MapSpawnPoint[];
  zones: MapZoneDef[];
  waypoints: { x: number; z: number }[];
  landmarks: { type: 'crane' | 'tower' | 'minaret' | 'truss' | 'radar' | 'tree'; x: number; z: number; scale?: number }[];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function getMapLayout(mapId: string): MapLayoutData {
  const preset = MAP_BY_ID[mapId] ?? MAP_REGISTRY[0];
  switch (preset.id) {
    case 'ironbox':
      return buildIronboxLayout(preset);
    case 'culdesac':
      return buildCuldesacLayout(preset);
    case 'bazaar':
      return buildBazaarLayout(preset);
    case 'freight':
      return buildFreightLayout(preset);
    default:
      return buildProceduralLayout(preset);
  }
}

// 1. IRONBOX — Compact 4-container shipping-yard killbox (Shipment-inspired)
function buildIronboxLayout(preset: MapPreset): MapLayoutData {
  const colliders: MapBoxCollider[] = [];
  const { minX, maxX, minZ, maxZ } = preset.bounds;

  // Perimeter security fencing / concrete jersey wall border (waist + fence posts built in 3D builder, low containment walls here)
  const wallH = 3.6;
  colliders.push(
    { x: 0, y: 0, z: minZ - 0.5, w: maxX - minX + 2, h: wallH, d: 1, material: 'concrete' },
    { x: 0, y: 0, z: maxZ + 0.5, w: maxX - minX + 2, h: wallH, d: 1, material: 'concrete' },
    { x: minX - 0.5, y: 0, z: 0, w: 1, h: wallH, d: maxZ - minZ + 2, material: 'concrete' },
    { x: maxX + 0.5, y: 0, z: 0, w: 1, h: wallH, d: maxZ - minZ + 2, material: 'concrete' },
  );

  // 4 Primary Center Containers forming the classic 4-lane cross killbox
  // Slightly angled/offset pairs with crisp center intersection
  const cw = 3.0;
  const ch = 3.1;
  const cd = 7.4;

  // NW Red Container (stacked double-height on back half for silhouette)
  colliders.push(
    { x: -6.2, y: 0, z: -6.2, w: cw, h: ch, d: cd, material: 'container_red' },
    { x: -6.2, y: ch, z: -6.2, w: cw, h: ch, d: cd, material: 'container_olive' },
  );
  // NE Blue Container
  colliders.push(
    { x: 6.2, y: 0, z: -6.2, w: cd, h: ch, d: cw, material: 'container_blue' },
  );
  // SW Yellow Container
  colliders.push(
    { x: -6.2, y: 0, z: 6.2, w: cd, h: ch, d: cw, material: 'container_yellow' },
  );
  // SE Olive Container (double-stacked)
  colliders.push(
    { x: 6.2, y: 0, z: 6.2, w: cw, h: ch, d: cd, material: 'container_olive' },
    { x: 6.2, y: ch, z: 6.2, w: cw, h: ch, d: cd, material: 'container_red' },
  );

  // Outer perimeter flanking containers (leaving wide 4.5m perimeter corridors)
  colliders.push(
    { x: -16.5, y: 0, z: -1.5, w: 3.0, h: ch, d: 7.2, material: 'container_blue' },
    { x: 16.5, y: 0, z: 1.5, w: 3.0, h: ch, d: 7.2, material: 'container_red' },
    { x: -1.5, y: 0, z: -16.5, w: 7.2, h: ch, d: 3.0, material: 'container_yellow' },
    { x: 1.5, y: 0, z: 16.5, w: 7.2, h: ch, d: 3.0, material: 'container_olive' },
  );

  // Tactical wooden crate & concrete barrier cover clusters
  colliders.push(
    { x: 0, y: 0, z: 0, w: 2.2, h: 1.25, d: 2.2, material: 'crate' }, // center waist-high headglitch crate
    { x: -12, y: 0, z: -12, w: 2.4, h: 1.4, d: 1.4, material: 'crate' },
    { x: 12, y: 0, z: 12, w: 2.4, h: 1.4, d: 1.4, material: 'crate' },
    { x: -12, y: 0, z: 12, w: 1.6, h: 1.35, d: 2.2, material: 'concrete' },
    { x: 12, y: 0, z: -12, w: 1.6, h: 1.35, d: 2.2, material: 'concrete' },
    { x: -1.8, y: 0, z: -11.5, w: 1.5, h: 1.2, d: 1.5, material: 'crate' },
    { x: 1.8, y: 0, z: 11.5, w: 1.5, h: 1.2, d: 1.5, material: 'crate' },
  );

  // Spawns placed in open corners facing diagonally toward center (never facing a wall!)
  const spawns: MapSpawnPoint[] = [
    { x: -17.5, y: 0, z: -17.5, yaw: -Math.PI * 0.75, team: 'alpha' },
    { x: -12.0, y: 0, z: -18.5, yaw: Math.PI, team: 'alpha' },
    { x: -18.5, y: 0, z: -11.0, yaw: -Math.PI * 0.5, team: 'alpha' },
    { x: 17.5, y: 0, z: 17.5, yaw: Math.PI * 0.25, team: 'bravo' },
    { x: 12.0, y: 0, z: 18.5, yaw: 0, team: 'bravo' },
    { x: 18.5, y: 0, z: 11.0, yaw: Math.PI * 0.5, team: 'bravo' },
    { x: -17.5, y: 0, z: 17.5, yaw: -Math.PI * 0.25, team: 'any' },
    { x: 17.5, y: 0, z: -17.5, yaw: Math.PI * 0.75, team: 'any' },
  ];

  const zones: MapZoneDef[] = [
    { id: 'A', label: 'Alpha Dock', x: -14.5, y: 0, z: -14.5, radius: 3.4 },
    { id: 'B', label: 'Center Yard', x: 0, y: 0, z: 0, radius: 3.8 },
    { id: 'C', label: 'Charlie Dock', x: 14.5, y: 0, z: 14.5, radius: 3.4 },
    { id: 'HP1', label: 'Center Yard', x: 0, y: 0, z: 0, radius: 3.8 },
    { id: 'HP2', label: 'North Lane', x: 12, y: 0, z: -14, radius: 3.4 },
    { id: 'HP3', label: 'South Lane', x: -12, y: 0, z: 14, radius: 3.4 },
  ];

  const waypoints = [
    { x: 0, z: 0 },
    { x: 0, z: -11 },
    { x: 0, z: 11 },
    { x: -11, z: 0 },
    { x: 11, z: 0 },
    { x: -15, z: -15 },
    { x: 15, z: 15 },
    { x: -15, z: 15 },
    { x: 15, z: -15 },
    { x: -11, z: -18 },
    { x: 11, z: 18 },
  ];

  const landmarks = [
    { type: 'crane' as const, x: -30, z: -28, scale: 1.1 },
    { type: 'crane' as const, x: 30, z: 26, scale: 1.0 },
    { type: 'tower' as const, x: 28, z: -30, scale: 1.0 },
  ];

  return { preset, colliders, spawns, zones, waypoints, landmarks };
}

// 2. OAKRIDGE LANE — Symmetrical Three-Lane Residential Cul-de-Sac
function buildCuldesacLayout(preset: MapPreset): MapLayoutData {
  const colliders: MapBoxCollider[] = [];
  const { minX, maxX, minZ, maxZ } = preset.bounds;

  // White/wood suburban perimeter fences
  colliders.push(
    { x: 0, y: 0, z: minZ - 0.5, w: maxX - minX + 2, h: 2.6, d: 0.8, material: 'wood' },
    { x: 0, y: 0, z: maxZ + 0.5, w: maxX - minX + 2, h: 2.6, d: 0.8, material: 'wood' },
    { x: minX - 0.5, y: 0, z: 0, w: 0.8, h: 2.6, d: maxZ - minZ + 2, material: 'wood' },
    { x: maxX + 0.5, y: 0, z: 0, w: 0.8, h: 2.6, d: maxZ - minZ + 2, material: 'wood' },
  );

  // West House (Alpha side) with open pass-through breezeway + garage block
  colliders.push(
    { x: -14, y: 0, z: -9, w: 9, h: 5.5, d: 8, material: 'stucco' },
    { x: -14, y: 5.5, z: -9, w: 9.8, h: 1.2, d: 8.8, material: 'roof' },
    { x: -14, y: 0, z: 9, w: 8, h: 4.5, d: 7, material: 'stucco' },
    { x: -14, y: 4.5, z: 9, w: 8.8, h: 1.0, d: 7.8, material: 'roof' },
  );

  // East House (Bravo side) — symmetrical mirror
  colliders.push(
    { x: 14, y: 0, z: 9, w: 9, h: 5.5, d: 8, material: 'container_yellow' },
    { x: 14, y: 5.5, z: 9, w: 9.8, h: 1.2, d: 8.8, material: 'roof' },
    { x: 14, y: 0, z: -9, w: 8, h: 4.5, d: 7, material: 'container_yellow' },
    { x: 14, y: 4.5, z: -9, w: 8.8, h: 1.0, d: 7.8, material: 'roof' },
  );

  // Central School Bus & Box Truck angled across the cul-de-sac street (iconic mid cover)
  colliders.push(
    { x: -1.8, y: 0, z: -3.2, w: 2.8, h: 2.8, d: 8.5, material: 'container_yellow' },
    { x: 3.4, y: 0, z: 3.5, w: 2.8, h: 2.9, d: 7.5, material: 'container_blue' },
  );

  // Front yard sedans, garden planters, and backyard sheds
  colliders.push(
    { x: -2.5, y: 0, z: 12.5, w: 4.5, h: 1.45, d: 2.1, material: 'container_red' },
    { x: 2.5, y: 0, z: -12.5, w: 4.5, h: 1.45, d: 2.1, material: 'container_olive' },
    { x: -24, y: 0, z: 0, w: 3.2, h: 2.2, d: 4.0, material: 'wood' },
    { x: 24, y: 0, z: 0, w: 3.2, h: 2.2, d: 4.0, material: 'wood' },
    { x: -7, y: 0, z: -17, w: 3.0, h: 1.3, d: 1.5, material: 'concrete' },
    { x: 7, y: 0, z: 17, w: 3.0, h: 1.3, d: 1.5, material: 'concrete' },
  );

  const spawns: MapSpawnPoint[] = [
    { x: -27, y: 0, z: -15, yaw: -Math.PI * 0.5, team: 'alpha' },
    { x: -27, y: 0, z: 15, yaw: -Math.PI * 0.5, team: 'alpha' },
    { x: -28, y: 0, z: -6, yaw: -Math.PI * 0.5, team: 'alpha' },
    { x: 27, y: 0, z: 15, yaw: Math.PI * 0.5, team: 'bravo' },
    { x: 27, y: 0, z: -15, yaw: Math.PI * 0.5, team: 'bravo' },
    { x: 28, y: 0, z: 6, yaw: Math.PI * 0.5, team: 'bravo' },
    { x: 0, y: 0, z: -19, yaw: Math.PI, team: 'any' },
    { x: 0, y: 0, z: 19, yaw: 0, team: 'any' },
  ];

  const zones: MapZoneDef[] = [
    { id: 'A', label: 'West Driveway', x: -21, y: 0, z: 0, radius: 3.5 },
    { id: 'B', label: 'Mid Bus Lane', x: 0.5, y: 0, z: 0, radius: 3.6 },
    { id: 'C', label: 'East Driveway', x: 21, y: 0, z: 0, radius: 3.5 },
    { id: 'HP1', label: 'Center Street', x: 0.5, y: 0, z: 0, radius: 3.6 },
    { id: 'HP2', label: 'North Yard', x: -4, y: 0, z: -18, radius: 3.4 },
    { id: 'HP3', label: 'South Yard', x: 4, y: 0, z: 18, radius: 3.4 },
  ];

  const waypoints = [
    { x: 0, z: 0 },
    { x: 0, z: -17 },
    { x: 0, z: 17 },
    { x: -8, z: 0 },
    { x: 8, z: 0 },
    { x: -21, z: -14 },
    { x: -21, z: 14 },
    { x: 21, z: -14 },
    { x: 21, z: 14 },
    { x: -14, z: 0 },
    { x: 14, z: 0 },
  ];

  const landmarks = [
    { type: 'tower' as const, x: 0, z: -38, scale: 1.2 },
    { type: 'tree' as const, x: -38, z: -18, scale: 1.1 },
    { type: 'tree' as const, x: 38, z: 18, scale: 1.2 },
    { type: 'tree' as const, x: -36, z: 22, scale: 1.0 },
    { type: 'tree' as const, x: 36, z: -22, scale: 1.15 },
  ];

  return { preset, colliders, spawns, zones, waypoints, landmarks };
}

// 3. MIRAGE SOUK — Desert Market Courtyard
function buildBazaarLayout(preset: MapPreset): MapLayoutData {
  const colliders: MapBoxCollider[] = [];
  const { minX, maxX, minZ, maxZ } = preset.bounds;

  // Sandstone perimeter walls
  colliders.push(
    { x: 0, y: 0, z: minZ - 0.6, w: maxX - minX + 2, h: 4.5, d: 1.2, material: 'sandstone' },
    { x: 0, y: 0, z: maxZ + 0.6, w: maxX - minX + 2, h: 4.5, d: 1.2, material: 'sandstone' },
    { x: minX - 0.6, y: 0, z: 0, w: 1.2, h: 4.5, d: maxZ - minZ + 2, material: 'sandstone' },
    { x: maxX + 0.6, y: 0, z: 0, w: 1.2, h: 4.5, d: maxZ - minZ + 2, material: 'sandstone' },
  );

  // Central octagonal-style stone fountain base & pillars
  colliders.push(
    { x: 0, y: 0, z: 0, w: 4.4, h: 1.2, d: 4.4, material: 'sandstone' },
    { x: 0, y: 1.2, z: 0, w: 1.6, h: 2.2, d: 1.6, material: 'stucco' },
  );

  // Four Quarter-Compound Adobe Buildings creating rich alleyways & courtyard angles
  colliders.push(
    // NW Tea House
    { x: -16, y: 0, z: -14, w: 11, h: 5.2, d: 9, material: 'stucco' },
    // NE Spice Bazaar Hall
    { x: 16, y: 0, z: -14, w: 10, h: 6.0, d: 10, material: 'sandstone' },
    // SW Carpet Workshop
    { x: -16, y: 0, z: 14, w: 10, h: 5.8, d: 10, material: 'sandstone' },
    // SE Clock Courtyard Building
    { x: 16, y: 0, z: 14, w: 11, h: 5.0, d: 9, material: 'stucco' },
  );

  // Market stalls, sandstone arches/pillars, and crate cover
  colliders.push(
    { x: -7, y: 0, z: -7, w: 2.4, h: 1.4, d: 3.6, material: 'wood' },
    { x: 7, y: 0, z: 7, w: 2.4, h: 1.4, d: 3.6, material: 'wood' },
    { x: -7, y: 0, z: 7, w: 3.4, h: 1.35, d: 2.2, material: 'crate' },
    { x: 7, y: 0, z: -7, w: 3.4, h: 1.35, d: 2.2, material: 'crate' },
    { x: 0, y: 0, z: -18, w: 5.5, h: 1.5, d: 2.0, material: 'sandstone' },
    { x: 0, y: 0, z: 18, w: 5.5, h: 1.5, d: 2.0, material: 'sandstone' },
    { x: -24, y: 0, z: 0, w: 2.4, h: 2.6, d: 5.5, material: 'sandstone' },
    { x: 24, y: 0, z: 0, w: 2.4, h: 2.6, d: 5.5, material: 'sandstone' },
  );

  const spawns: MapSpawnPoint[] = [
    { x: -30, y: 0, z: -24, yaw: -Math.PI * 0.75, team: 'alpha' },
    { x: -30, y: 0, z: 24, yaw: -Math.PI * 0.25, team: 'alpha' },
    { x: -31, y: 0, z: -6, yaw: -Math.PI * 0.5, team: 'alpha' },
    { x: 30, y: 0, z: 24, yaw: Math.PI * 0.25, team: 'bravo' },
    { x: 30, y: 0, z: -24, yaw: Math.PI * 0.75, team: 'bravo' },
    { x: 31, y: 0, z: 6, yaw: Math.PI * 0.5, team: 'bravo' },
    { x: 0, y: 0, z: -26, yaw: Math.PI, team: 'any' },
    { x: 0, y: 0, z: 26, yaw: 0, team: 'any' },
  ];

  const zones: MapZoneDef[] = [
    { id: 'A', label: 'West Arch', x: -17, y: 0, z: 0, radius: 3.6 },
    { id: 'B', label: 'Souk Fountain', x: 0, y: 0, z: -8, radius: 3.6 },
    { id: 'C', label: 'East Arch', x: 17, y: 0, z: 0, radius: 3.6 },
    { id: 'HP1', label: 'Souk Plaza', x: 0, y: 0, z: 8, radius: 3.6 },
    { id: 'HP2', label: 'North Alley', x: 0, y: 0, z: -24, radius: 3.5 },
    { id: 'HP3', label: 'South Alley', x: 0, y: 0, z: 24, radius: 3.5 },
  ];

  const waypoints = [
    { x: 0, z: -8 },
    { x: 0, z: 8 },
    { x: -12, z: 0 },
    { x: 12, z: 0 },
    { x: 0, z: -24 },
    { x: 0, z: 24 },
    { x: -26, z: -18 },
    { x: -26, z: 18 },
    { x: 26, z: -18 },
    { x: 26, z: 18 },
  ];

  const landmarks = [
    { type: 'minaret' as const, x: -38, z: -38, scale: 1.2 },
    { type: 'minaret' as const, x: 40, z: 34, scale: 1.0 },
  ];

  return { preset, colliders, spawns, zones, waypoints, landmarks };
}

// 4. DEPOT 09 — Indoor Cargo Warehouse
function buildFreightLayout(preset: MapPreset): MapLayoutData {
  const colliders: MapBoxCollider[] = [];
  const { minX, maxX, minZ, maxZ } = preset.bounds;

  // High warehouse concrete walls
  const wallH = 9.5;
  colliders.push(
    { x: 0, y: 0, z: minZ - 0.6, w: maxX - minX + 2, h: wallH, d: 1.2, material: 'concrete' },
    { x: 0, y: 0, z: maxZ + 0.6, w: maxX - minX + 2, h: wallH, d: 1.2, material: 'concrete' },
    { x: minX - 0.6, y: 0, z: 0, w: 1.2, h: wallH, d: maxZ - minZ + 2, material: 'concrete' },
    { x: maxX + 0.6, y: 0, z: 0, w: 1.2, h: wallH, d: maxZ - minZ + 2, material: 'concrete' },
  );

  // Symmetrical industrial racking aisles & cargo containers inside the warehouse
  colliders.push(
    { x: -12, y: 0, z: -10, w: 8, h: 4.2, d: 2.6, material: 'metal' },
    { x: 12, y: 0, z: -10, w: 8, h: 4.2, d: 2.6, material: 'metal' },
    { x: -12, y: 0, z: 10, w: 8, h: 4.2, d: 2.6, material: 'metal' },
    { x: 12, y: 0, z: 10, w: 8, h: 4.2, d: 2.6, material: 'metal' },
  );

  // Center loading bay freight containers + office control booth
  colliders.push(
    { x: 0, y: 0, z: -4.2, w: 6.5, h: 3.1, d: 2.8, material: 'container_blue' },
    { x: 0, y: 0, z: 4.2, w: 6.5, h: 3.1, d: 2.8, material: 'container_red' },
    { x: -22, y: 0, z: 0, w: 4.5, h: 3.8, d: 7.5, material: 'concrete' },
    { x: 22, y: 0, z: 0, w: 4.5, h: 3.8, d: 7.5, material: 'concrete' },
  );

  // Pallet stacks & forklift cover
  colliders.push(
    { x: -8, y: 0, z: 0, w: 2.4, h: 1.5, d: 2.4, material: 'crate' },
    { x: 8, y: 0, z: 0, w: 2.4, h: 1.5, d: 2.4, material: 'crate' },
    { x: 0, y: 0, z: -16, w: 3.4, h: 1.4, d: 2.2, material: 'crate' },
    { x: 0, y: 0, z: 16, w: 3.4, h: 1.4, d: 2.2, material: 'crate' },
    { x: -17, y: 0, z: -18, w: 2.6, h: 1.6, d: 2.6, material: 'crate' },
    { x: 17, y: 0, z: 18, w: 2.6, h: 1.6, d: 2.6, material: 'crate' },
  );

  const spawns: MapSpawnPoint[] = [
    { x: -27, y: 0, z: -18, yaw: -Math.PI * 0.6, team: 'alpha' },
    { x: -27, y: 0, z: 18, yaw: -Math.PI * 0.4, team: 'alpha' },
    { x: -28, y: 0, z: -8, yaw: -Math.PI * 0.5, team: 'alpha' },
    { x: 27, y: 0, z: 18, yaw: Math.PI * 0.4, team: 'bravo' },
    { x: 27, y: 0, z: -18, yaw: Math.PI * 0.6, team: 'bravo' },
    { x: 28, y: 0, z: 8, yaw: Math.PI * 0.5, team: 'bravo' },
    { x: 0, y: 0, z: -21, yaw: Math.PI, team: 'any' },
    { x: 0, y: 0, z: 21, yaw: 0, team: 'any' },
  ];

  const zones: MapZoneDef[] = [
    { id: 'A', label: 'West Loading Bay', x: -15, y: 0, z: 0, radius: 3.5 },
    { id: 'B', label: 'Central Cargo', x: 0, y: 0, z: 0, radius: 3.2 },
    { id: 'C', label: 'East Loading Bay', x: 15, y: 0, z: 0, radius: 3.5 },
    { id: 'HP1', label: 'Central Cargo', x: 0, y: 0, z: 0, radius: 3.2 },
    { id: 'HP2', label: 'North Aisle', x: 0, y: 0, z: -20, radius: 3.4 },
    { id: 'HP3', label: 'South Aisle', x: 0, y: 0, z: 20, radius: 3.4 },
  ];

  const waypoints = [
    { x: 0, z: 0 },
    { x: -13, z: 0 },
    { x: 13, z: 0 },
    { x: 0, z: -12 },
    { x: 0, z: 12 },
    { x: -22, z: -16 },
    { x: -22, z: 16 },
    { x: 22, z: -16 },
    { x: 22, z: 16 },
  ];

  const landmarks = [
    { type: 'truss' as const, x: 0, z: -14, scale: 1 },
    { type: 'truss' as const, x: 0, z: 0, scale: 1 },
    { type: 'truss' as const, x: 0, z: 14, scale: 1 },
  ];

  return { preset, colliders, spawns, zones, waypoints, landmarks };
}

// 5. Procedural Clean Layout Generator for all 21 remaining map presets (guaranteed open lanes & zero crashes)
function buildProceduralLayout(preset: MapPreset): MapLayoutData {
  const rng = seededRand(preset.seed);
  const colliders: MapBoxCollider[] = [];
  const { minX, maxX, minZ, maxZ } = preset.bounds;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  const matPalette: Record<MapPreset['biome'], MapBoxCollider['material'][]> = {
    industrial: ['container_red', 'container_blue', 'metal', 'concrete', 'crate'],
    suburb: ['stucco', 'wood', 'container_yellow', 'concrete', 'crate'],
    desert: ['sandstone', 'stucco', 'wood', 'crate', 'concrete'],
    warehouse: ['metal', 'concrete', 'container_blue', 'crate', 'container_olive'],
    arctic: ['snow', 'concrete', 'metal', 'container_blue', 'crate'],
    urban: ['concrete', 'stucco', 'metal', 'container_olive', 'crate'],
    coastal: ['concrete', 'container_blue', 'container_red', 'metal', 'crate'],
    forest: ['wood', 'concrete', 'container_olive', 'crate', 'stucco'],
  };
  const mats = matPalette[preset.biome];
  const wallMat: MapBoxCollider['material'] =
    preset.biome === 'desert' ? 'sandstone' : preset.biome === 'suburb' ? 'wood' : 'concrete';

  // Perimeter containment
  const wallH = preset.biome === 'warehouse' ? 8 : 3.8;
  colliders.push(
    { x: 0, y: 0, z: minZ - 0.5, w: spanX + 2, h: wallH, d: 1, material: wallMat },
    { x: 0, y: 0, z: maxZ + 0.5, w: spanX + 2, h: wallH, d: 1, material: wallMat },
    { x: minX - 0.5, y: 0, z: 0, w: 1, h: wallH, d: spanZ + 2, material: wallMat },
    { x: maxX + 0.5, y: 0, z: 0, w: 1, h: wallH, d: spanZ + 2, material: wallMat },
  );

  // Symmetrical 3-lane structure placement (guaranteed open center and flanking lanes)
  const qx = spanX * 0.24;
  const qz = spanZ * 0.26;
  const primaryW = 6 + rng() * 3.5;
  const primaryD = 5.5 + rng() * 3.5;
  const primaryH = 3.6 + rng() * 2.4;

  const pairs: [number, number][] = [
    [-qx, -qz],
    [qx, qz],
    [-qx, qz],
    [qx, -qz],
  ];

  pairs.forEach(([px, pz], idx) => {
    const mat = mats[idx % mats.length];
    colliders.push({
      x: px,
      y: 0,
      z: pz,
      w: idx % 2 === 0 ? primaryW : primaryD,
      h: primaryH,
      d: idx % 2 === 0 ? primaryD : primaryW,
      material: mat,
    });
  });

  // Central focal cover (low enough to jump/peek around, wide clear lanes on all sides)
  colliders.push({
    x: 0,
    y: 0,
    z: 0,
    w: 2.8 + rng() * 1.4,
    h: 1.4 + rng() * 0.9,
    d: 2.8 + rng() * 1.4,
    material: mats[2],
  });

  // Mid-lane tactical barriers & cover crates (symmetrical)
  for (let i = 0; i < 4; i++) {
    const bx = (0.14 + rng() * 0.22) * (maxX - 6);
    const bz = (rng() - 0.5) * (maxZ - 8) * 1.4;
    if (Math.hypot(bx, bz) < 6) continue;
    const mat = mats[(i + 3) % mats.length];
    colliders.push(
      { x: bx, y: 0, z: bz, w: 2.2, h: 1.45, d: 1.8, material: mat },
      { x: -bx, y: 0, z: -bz, w: 2.2, h: 1.45, d: 1.8, material: mat },
    );
  }

  const spawnX = maxX - 5;
  const spawnZ = maxZ - 5;
  const spawns: MapSpawnPoint[] = [
    { x: -spawnX, y: 0, z: -spawnZ * 0.6, yaw: -Math.PI * 0.5, team: 'alpha' },
    { x: -spawnX, y: 0, z: spawnZ * 0.6, yaw: -Math.PI * 0.5, team: 'alpha' },
    { x: -spawnX, y: 0, z: 0, yaw: -Math.PI * 0.5, team: 'alpha' },
    { x: spawnX, y: 0, z: spawnZ * 0.6, yaw: Math.PI * 0.5, team: 'bravo' },
    { x: spawnX, y: 0, z: -spawnZ * 0.6, yaw: Math.PI * 0.5, team: 'bravo' },
    { x: spawnX, y: 0, z: 0, yaw: Math.PI * 0.5, team: 'bravo' },
    { x: 0, y: 0, z: -spawnZ, yaw: Math.PI, team: 'any' },
    { x: 0, y: 0, z: spawnZ, yaw: 0, team: 'any' },
  ];

  const zones: MapZoneDef[] = [
    { id: 'A', label: 'Alpha Sector', x: -spanX * 0.3, y: 0, z: 0, radius: 3.5 },
    { id: 'B', label: 'Center Hub', x: 0, y: 0, z: 0, radius: 3.6 },
    { id: 'C', label: 'Charlie Sector', x: spanX * 0.3, y: 0, z: 0, radius: 3.5 },
    { id: 'HP1', label: 'Center Hub', x: 0, y: 0, z: 0, radius: 3.6 },
    { id: 'HP2', label: 'North Wing', x: 0, y: 0, z: -spanZ * 0.36, radius: 3.5 },
    { id: 'HP3', label: 'South Wing', x: 0, y: 0, z: spanZ * 0.36, radius: 3.5 },
  ];

  const waypoints = [
    { x: 0, z: -spanZ * 0.36 },
    { x: 0, z: spanZ * 0.36 },
    { x: -spanX * 0.35, z: 0 },
    { x: spanX * 0.35, z: 0 },
    { x: -spanX * 0.36, z: -spanZ * 0.36 },
    { x: spanX * 0.36, z: spanZ * 0.36 },
    { x: -spanX * 0.36, z: spanZ * 0.36 },
    { x: spanX * 0.36, z: -spanZ * 0.36 },
  ];

  const landmarkType =
    preset.biome === 'arctic'
      ? 'radar'
      : preset.biome === 'desert'
      ? 'minaret'
      : preset.biome === 'forest'
      ? 'tree'
      : preset.biome === 'warehouse'
      ? 'truss'
      : 'tower';

  const landmarks = [
    { type: landmarkType as 'radar' | 'minaret' | 'tree' | 'truss' | 'tower', x: maxX + 12, z: -maxZ - 8, scale: 1.1 },
    { type: landmarkType as 'radar' | 'minaret' | 'tree' | 'truss' | 'tower', x: -maxX - 12, z: maxZ + 8, scale: 1.0 },
  ];

  return { preset, colliders, spawns, zones, waypoints, landmarks };
}
