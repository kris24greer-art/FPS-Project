import {wildMaps,buildWildLayout} from "./wildfront";
import { MapBoxCollider, MapPreset, MapSpawnPoint, MapZoneDef } from '../types/game';

export const MAP_REGISTRY: MapPreset[] = [
  ...wildMaps,
  // ========= PHASE 1 FEATURED MAPS (5 — All Handcrafted Launch Maps) =========
  {
    id: 'canyon_killhouse',
    name: 'Canyon Killhouse',
    location: 'Redrock Tactical Proving Ground',
    size: 'Medium',
    biome: 'desert',
    handcrafted: true,
    featured: true,
    description: 'Sun-baked desert training compound ringed by red-rock canyon cliffs, featuring Junkyard Lane, twin shipping containers with overhead catwalks, Helicopter Courtyard, and Shanty Town Flank.',
    recommendedPlayers: '4–12',
    skyColor: '#d9b584',
    fogColor: '#d4b282',
    fogDensity: 0.0072,
    sunColor: '#ffe0a8',
    sunIntensity: 2.55,
    hemiSky: '#f5dcba',
    hemiGround: '#7a593a',
    groundMaterial: 'sandstone',
    accentColor: '#c93b2b',
    bounds: { minX: -32, maxX: 32, minZ: -26, maxZ: 26 },
    seed: 100,
  },
  {
    id: 'ironbox',
    name: 'Ironbox',
    location: 'North Sea Port Authority',
    size: 'Small',
    biome: 'industrial',
    handcrafted: true,
    featured: true,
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
    bounds: { minX: -17, maxX: 17, minZ: -17, maxZ: 17 },
    seed: 101,
  },
  {
    id: 'test_map',
    name: 'Test',
    location: 'Unreal Engine 5 · Port Yard',
    size: 'Small',
    biome: 'industrial',
    handcrafted: true,
    featured: true,
    description: 'Unreal Engine 5 exported Shipment arena (test_map.glb) with full 3D containers, cranes, and climbable cover.',
    recommendedPlayers: '2–12',
    skyColor: '#6f87a0',
    fogColor: '#6d8299',
    fogDensity: 0.009,
    sunColor: '#ffe7c4',
    sunIntensity: 2.2,
    hemiSky: '#b5d0ed',
    hemiGround: '#3a3d42',
    groundMaterial: 'asphalt',
    accentColor: '#d48d2b',
    bounds: { minX: -17, maxX: 17, minZ: -17, maxZ: 17 },
    seed: 111,
  },
  {
    id: 'resoforge_tdm',
    name: 'Resoforge Arena',
    location: 'Urban Courtyard · Multi-Level TDM',
    size: 'Medium',
    biome: 'urban',
    handcrafted: true,
    featured: true,
    description: 'Custom 3D low-poly tactical TDM arena (resoforge_tdm.glb) with two-story rooms, flanking lanes, and climbable cover.',
    recommendedPlayers: '2–12',
    skyColor: '#7ea2c7',
    fogColor: '#8ba7c2',
    fogDensity: 0.006,
    sunColor: '#fff0d6',
    sunIntensity: 2.35,
    hemiSky: '#c7dff5',
    hemiGround: '#4a4d52',
    groundMaterial: 'concrete',
    accentColor: '#f59e0b',
    bounds: { minX: -16.8, maxX: 16.8, minZ: -32.4, maxZ: 32.4 },
    seed: 112,
  },
  {
    id: 'culdesac',
    name: 'Oakridge Lane',
    location: 'Nevada Test Sector',
    size: 'Small',
    biome: 'suburb',
    handcrafted: true,
    featured: true,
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
    featured: true,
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
    featured: true,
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
  {
    id: 'neon_terminal',
    name: 'Skyline Terminal',
    location: 'Tokyo Concourse Deck',
    size: 'Medium',
    biome: 'urban',
    handcrafted: false,
    featured: false,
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

  // ========= PHASE 2 CURATED ROSTER MAPS (5 — Total 10 Maps) =========
  {
    id: 'snow_radar',
    name: 'Polar Array',
    location: 'Svalbard Listening Post',
    size: 'Medium',
    biome: 'arctic',
    handcrafted: false,
    featured: false,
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
    featured: false,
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
    id: 'coastal_dockyard',
    name: 'Harbor Pier 4',
    location: 'Baltic Naval Yard',
    size: 'Large',
    biome: 'coastal',
    handcrafted: false,
    featured: false,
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
    id: 'highrise_roof',
    name: 'Apex Helipad',
    location: 'Downtown Financial Spire',
    size: 'Medium',
    biome: 'urban',
    handcrafted: false,
    featured: false,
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
    case "pinefall":
    case "ember_shrine": return buildWildLayout(preset);
    case 'canyon_killhouse':
      return buildCanyonKillhouseLayout(preset);
    case 'ironbox':
    case 'test_map':
      return buildIronboxLayout(preset);
    case 'resoforge_tdm':
      return buildResoforgeTdmLayout(preset);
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

// 0. CANYON KILLHOUSE — Handcrafted 3-lane desert tactical training compound (Junkyard, Center Catwalk, Heli Courtyard, Shanty Flank)
function buildCanyonKillhouseLayout(preset: MapPreset): MapLayoutData {
  const colliders: MapBoxCollider[] = [];
  const { minX, maxX, minZ, maxZ } = preset.bounds;

  // Perimeter concrete/plywood security compound walls
  const wallH = 3.8;
  colliders.push(
    { x: 0, y: 0, z: minZ - 0.5, w: maxX - minX + 2, h: wallH, d: 1, material: 'concrete' },
    { x: 0, y: 0, z: maxZ + 0.5, w: maxX - minX + 2, h: wallH, d: 1, material: 'concrete' },
    { x: minX - 0.5, y: 0, z: 0, w: 1, h: wallH, d: maxZ - minZ + 2, material: 'concrete' },
    { x: maxX + 0.5, y: 0, z: 0, w: 1, h: wallH, d: maxZ - minZ + 2, material: 'concrete' },
  );

  // EAST — Two-story Command Building (Helicopter Courtyard anchor, red-striped facade + rooftop helicopter)
  colliders.push(
    { x: 15.5, y: 0, z: -2.0, w: 10.5, h: 6.4, d: 13.5, material: 'concrete' },
  );

  // NORTH — Shanty Town Flank two-story plywood & cinderblock office row
  colliders.push(
    { x: -12.0, y: 0, z: -17.5, w: 14.0, h: 5.6, d: 5.5, material: 'wood' },
    { x: 4.5, y: 0, z: -17.5, w: 11.0, h: 5.6, d: 5.5, material: 'stucco' },
  );

  // CENTER — Twin double-stacked shipping containers framing Center Lane
  const ch = 3.1;
  colliders.push(
    { x: -5.2, y: 0, z: 3.5, w: 3.1, h: ch, d: 7.4, material: 'container_olive' },
    { x: -5.2, y: ch, z: 3.5, w: 3.1, h: ch, d: 7.4, material: 'container_red' },
    { x: 5.2, y: 0, z: 3.5, w: 3.1, h: ch, d: 7.4, material: 'container_olive' },
    { x: 5.2, y: ch, z: 3.5, w: 3.1, h: ch, d: 7.4, material: 'container_olive' },
    // North-mid shipping container divider (red/blue)
    { x: 0.0, y: 0, z: -6.5, w: 3.1, h: ch, d: 7.0, material: 'container_red' },
    { x: -16.5, y: 0, z: -10.5, w: 6.4, h: ch, d: 3.0, material: 'container_blue' },
  );

  // WEST — Junkyard Lane plywood shacks & shooting-range dividers
  colliders.push(
    { x: -15.5, y: 0, z: 2.5, w: 4.2, h: 3.4, d: 7.8, material: 'wood' },
    { x: -19.5, y: 0, z: -4.5, w: 5.5, h: 3.2, d: 4.0, material: 'wood' },
  );

  // SOUTH — Compound entry divider walls & concrete Jersey barriers
  colliders.push(
    { x: -10.5, y: 0, z: 16.5, w: 7.5, h: 2.6, d: 0.7, material: 'wood' },
    { x: 9.5, y: 0, z: 16.5, w: 7.5, h: 2.6, d: 0.7, material: 'wood' },
    // Scanned concrete Jersey road barriers (auto-upgraded to concrete_road_barrier.glb)
    { x: 0.0, y: 0, z: 12.2, w: 4.2, h: 1.15, d: 0.9, material: 'concrete' },
    { x: 14.5, y: 0, z: 11.5, w: 4.0, h: 1.15, d: 0.9, material: 'concrete' },
    { x: 24.5, y: 0, z: 2.5, w: 0.9, h: 1.15, d: 4.0, material: 'concrete' },
    { x: -22.5, y: 0, z: 12.5, w: 3.8, h: 1.15, d: 0.9, material: 'concrete' },
    { x: -8.5, y: 0, z: -10.5, w: 3.6, h: 1.15, d: 0.9, material: 'concrete' },
    // Scanned military wooden crates (auto-upgraded to wooden_military_crate.glb)
    { x: 0.0, y: 0, z: 4.2, w: 1.6, h: 1.4, d: 1.6, material: 'crate' },
    { x: -11.5, y: 0, z: 8.5, w: 1.8, h: 1.45, d: 1.8, material: 'crate' },
    { x: 11.2, y: 0, z: -11.5, w: 1.7, h: 1.4, d: 1.7, material: 'crate' },
    { x: 23.2, y: 0, z: -11.5, w: 1.8, h: 1.5, d: 1.8, material: 'crate' },
    { x: -24.0, y: 0, z: 1.5, w: 1.7, h: 1.4, d: 1.7, material: 'crate' },
  );

  const spawns: MapSpawnPoint[] = [
    // South / Compound Entry spawns (Alpha)
    { x: -18, y: 0, z: 21.5, yaw: 0, team: 'alpha' },
    { x: -4, y: 0, z: 21.5, yaw: 0, team: 'alpha' },
    { x: 8, y: 0, z: 21.5, yaw: 0, team: 'alpha' },
    { x: 22, y: 0, z: 20.5, yaw: -0.35, team: 'alpha' },
    // North / Shanty Town spawns (Bravo)
    { x: -22, y: 0, z: -22.0, yaw: Math.PI, team: 'bravo' },
    { x: -6, y: 0, z: -22.5, yaw: Math.PI, team: 'bravo' },
    { x: 10, y: 0, z: -22.5, yaw: Math.PI, team: 'bravo' },
    { x: 24, y: 0, z: -20.5, yaw: Math.PI + 0.3, team: 'bravo' },
    // FFA flank spawns
    { x: -26, y: 0, z: -3, yaw: Math.PI * 0.5, team: 'any' },
    { x: 26, y: 0, z: 10, yaw: -Math.PI * 0.5, team: 'any' },
  ];

  const zones: MapZoneDef[] = [
    { id: 'A', label: 'Junkyard', x: -22, y: 0, z: 8, radius: 4.2 },
    { id: 'B', label: 'Center Lane', x: 0, y: 0, z: 0.5, radius: 4.2 },
    { id: 'C', label: 'Heli Courtyard', x: 22, y: 0, z: -8, radius: 4.2 },
    { id: 'HP1', label: 'Center Lane', x: 0, y: 0, z: 0.5, radius: 4.2 },
    { id: 'HP2', label: 'Junkyard Lane', x: -23, y: 0, z: 6, radius: 4.2 },
    { id: 'HP3', label: 'Heli Courtyard', x: 24, y: 0, z: 8, radius: 4.2 },
    { id: 'HP4', label: 'Shanty Flank', x: -2, y: 0, z: -12, radius: 4.2 },
  ];

  const waypoints = [
    { x: 0, z: 0 },
    { x: 0, z: 10 },
    { x: 0, z: -12 },
    { x: -11, z: 0 },
    { x: -23, z: 6 },
    { x: -23, z: -10 },
    { x: 11, z: 10 },
    { x: 24, z: 8 },
    { x: 24, z: -10 },
    { x: -10, z: 20 },
    { x: 10, z: -21 },
  ];

  return {
    preset,
    colliders,
    spawns,
    zones,
    waypoints,
    landmarks: [
      { type: 'tree', x: -38, z: -28, scale: 1.2 },
      { type: 'tree', x: 36, z: -32, scale: 1.3 },
      { type: 'tree', x: -40, z: 18, scale: 1.1 },
      { type: 'tree', x: 42, z: 20, scale: 1.15 },
    ],
  };
}

// 1. IRONBOX — Classic Tight Square Shipment Layout (4 inner container blocks + 4 perimeter containers + open corner spawns)
function buildIronboxLayout(preset: MapPreset): MapLayoutData {
  const colliders: MapBoxCollider[] = [];
  const { minX, maxX, minZ, maxZ } = preset.bounds;

  // Tight square perimeter containment walls (-17..+17 = 34m x 34m)
  const wallH = 3.8;
  colliders.push(
    { x: 0, y: 0, z: minZ - 0.5, w: maxX - minX + 2, h: wallH, d: 1, material: 'concrete' },
    { x: 0, y: 0, z: maxZ + 0.5, w: maxX - minX + 2, h: wallH, d: 1, material: 'concrete' },
    { x: minX - 0.5, y: 0, z: 0, w: 1, h: wallH, d: maxZ - minZ + 2, material: 'concrete' },
    { x: maxX + 0.5, y: 0, z: 0, w: 1, h: wallH, d: maxZ - minZ + 2, material: 'concrete' },
  );

  // Classic 4 Center Container Blocks forming the iconic Shipment '+' cross intersection
  const ch = 3.0;
  // NW inner container (double-stacked)
  colliders.push(
    { x: -4.8, y: 0, z: -4.8, w: 5.2, h: ch, d: 3.6, material: 'container_red' },
    { x: -4.8, y: ch, z: -4.8, w: 5.2, h: ch, d: 3.6, material: 'container_olive' },
  );
  // NE inner container
  colliders.push(
    { x: 4.8, y: 0, z: -4.8, w: 5.2, h: ch, d: 3.6, material: 'container_blue' },
  );
  // SW inner container
  colliders.push(
    { x: -4.8, y: 0, z: 4.8, w: 5.2, h: ch, d: 3.6, material: 'container_yellow' },
  );
  // SE inner container (double-stacked)
  colliders.push(
    { x: 4.8, y: 0, z: 4.8, w: 5.2, h: ch, d: 3.6, material: 'container_olive' },
    { x: 4.8, y: ch, z: 4.8, w: 5.2, h: ch, d: 3.6, material: 'container_red' },
  );

  // 4 Perimeter Mid-Wall Containers matching the Shipment minimap (North, South, West, East)
  colliders.push(
    { x: 0, y: 0, z: -13.2, w: 6.2, h: ch, d: 2.8, material: 'container_yellow' },
    { x: 0, y: 0, z: 13.2, w: 6.2, h: ch, d: 2.8, material: 'container_olive' },
    { x: -13.6, y: 0, z: 0, w: 2.8, h: ch, d: 6.2, material: 'container_blue' },
    { x: 13.6, y: 0, z: 0, w: 2.8, h: ch, d: 6.2, material: 'container_red' },
  );

  // Compact corner spawn cover crates (keeps center cross completely clean & fast!)
  colliders.push(
    { x: -10.8, y: 0, z: -10.8, w: 1.6, h: 1.35, d: 1.6, material: 'crate' },
    { x: 10.8, y: 0, z: 10.8, w: 1.6, h: 1.35, d: 1.6, material: 'crate' },
    { x: -10.8, y: 0, z: 10.8, w: 1.6, h: 1.35, d: 1.6, material: 'concrete' },
    { x: 10.8, y: 0, z: -10.8, w: 1.6, h: 1.35, d: 1.6, material: 'concrete' },
  );

  // Clean open corner spawns facing diagonally into the yard
  const spawns: MapSpawnPoint[] = [
    { x: -14.2, y: 0, z: -14.2, yaw: -Math.PI * 0.75, team: 'alpha' },
    { x: -9.2, y: 0, z: -14.5, yaw: Math.PI, team: 'alpha' },
    { x: -14.5, y: 0, z: -9.2, yaw: -Math.PI * 0.5, team: 'alpha' },
    { x: 14.2, y: 0, z: 14.2, yaw: Math.PI * 0.25, team: 'bravo' },
    { x: 9.2, y: 0, z: 14.5, yaw: 0, team: 'bravo' },
    { x: 14.5, y: 0, z: 9.2, yaw: Math.PI * 0.5, team: 'bravo' },
    { x: -14.2, y: 0, z: 14.2, yaw: -Math.PI * 0.25, team: 'any' },
    { x: 14.2, y: 0, z: -14.2, yaw: Math.PI * 0.75, team: 'any' },
  ];

  const zones: MapZoneDef[] = [
    { id: 'A', label: 'Alpha Corner', x: -13.0, y: 0, z: -13.0, radius: 3.0 },
    { id: 'B', label: 'Center Cross', x: 0, y: 0, z: 0, radius: 3.2 },
    { id: 'C', label: 'Charlie Corner', x: 13.0, y: 0, z: 13.0, radius: 3.0 },
    { id: 'HP1', label: 'Center Cross', x: 0, y: 0, z: 0, radius: 3.2 },
    { id: 'HP2', label: 'North Corner', x: 12.5, y: 0, z: -12.5, radius: 3.0 },
    { id: 'HP3', label: 'South Corner', x: -12.5, y: 0, z: 12.5, radius: 3.0 },
  ];

  const waypoints = [
    { x: 0, z: 0 },
    { x: 0, z: -9.2 },
    { x: 0, z: 9.2 },
    { x: -9.2, z: 0 },
    { x: 9.2, z: 0 },
    { x: -13.5, z: -13.5 },
    { x: 13.5, z: 13.5 },
    { x: -13.5, z: 13.5 },
    { x: 13.5, z: -13.5 },
  ];

  const landmarks = [
    { type: 'crane' as const, x: -24, z: -22, scale: 1.1 },
    { type: 'crane' as const, x: 24, z: 22, scale: 1.0 },
    { type: 'tower' as const, x: 22, z: -24, scale: 1.0 },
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

// 5. Procedural Clean Layout Generator for the 6 curated procedural map presets (guaranteed open lanes & zero crashes)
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

function buildResoforgeTdmLayout(preset: MapPreset): MapLayoutData {
  const colliders: MapBoxCollider[] = [];
  let cid = 0;
  const pushBox = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: MapBoxCollider['material'],
    baseY = 0,
  ) => {
    colliders.push({
      id: `rf_${cid++}`,
      x,
      y: baseY + h / 2,
      z,
      w,
      h,
      d,
      material,
    });
  };

  pushBox(0, -32.8, 34.4, 8, 1.0, 'concrete', 0);
  pushBox(0, 32.8, 34.4, 8, 1.0, 'concrete', 0);
  pushBox(-17.1, 0, 1.0, 8, 66.0, 'concrete', 0);
  pushBox(17.1, 0, 1.0, 8, 66.0, 'concrete', 0);

  pushBox(-3.0, -12.3, 6.4, 3.0, 3.1, 'crate', 0);
  pushBox(3.0, 12.3, 6.4, 3.0, 3.1, 'crate', 0);
  pushBox(-14.1, 21.5, 4.0, 4.2, 6.0, 'concrete', 0);
  pushBox(14.1, -21.5, 4.0, 4.2, 6.0, 'concrete', 0);
  pushBox(-15.2, 16.0, 2.4, 4.0, 0.9, 'concrete', 0);
  pushBox(14.5, 15.6, 4.0, 4.0, 0.9, 'concrete', 0);
  pushBox(-14.5, -15.6, 4.0, 4.0, 0.9, 'concrete', 0);
  pushBox(15.2, -16.0, 2.4, 4.0, 0.9, 'concrete', 0);
  pushBox(9.2, 16.5, 1.6, 1.4, 1.8, 'wood', 0);
  pushBox(-9.2, -16.5, 1.6, 1.4, 1.8, 'wood', 0);
  pushBox(-7.2, 0.0, 2.8, 2.2, 5.2, 'concrete', 0);
  pushBox(7.2, 0.0, 2.8, 2.2, 5.2, 'concrete', 0);

  const spawns: MapSpawnPoint[] = [
    { x: -10, y: 0, z: 27, yaw: 0, team: 'alpha' },
    { x: 0, y: 0, z: 28, yaw: 0, team: 'alpha' },
    { x: 10, y: 0, z: 27, yaw: 0, team: 'alpha' },
    { x: -6, y: 0, z: 23, yaw: 0, team: 'alpha' },
    { x: 6, y: 0, z: 23, yaw: 0, team: 'alpha' },
    { x: -10, y: 0, z: -27, yaw: Math.PI, team: 'bravo' },
    { x: 0, y: 0, z: -28, yaw: Math.PI, team: 'bravo' },
    { x: 10, y: 0, z: -27, yaw: Math.PI, team: 'bravo' },
    { x: -6, y: 0, z: -23, yaw: Math.PI, team: 'bravo' },
    { x: 6, y: 0, z: -23, yaw: Math.PI, team: 'bravo' },
    { x: -12, y: 0, z: 4, yaw: -Math.PI / 2, team: 'any' },
    { x: 12, y: 0, z: -4, yaw: Math.PI / 2, team: 'any' },
  ];

  const zones: MapZoneDef[] = [
    { id: 'A', label: 'A', x: 0, y: 0, z: 20, radius: 4.5 },
    { id: 'B', label: 'B', x: 0, y: 0, z: 0, radius: 5.0 },
    { id: 'C', label: 'C', x: 0, y: 0, z: -20, radius: 4.5 },
    { id: 'HP1', label: 'HP', x: 0, y: 0, z: 0, radius: 5.0 },
    { id: 'HP2', label: 'HP', x: -10, y: 0, z: 12, radius: 4.5 },
    { id: 'HP3', label: 'HP', x: 10, y: 0, z: -12, radius: 4.5 },
    { id: 'HP4', label: 'HP', x: 0, y: 0, z: -18, radius: 4.5 },
  ];

  const waypoints = [
    { x: 0, z: 0 }, { x: -11, z: 0 }, { x: 11, z: 0 },
    { x: 0, z: 18 }, { x: 0, z: -18 },
    { x: -10, z: 10 }, { x: 10, z: -10 },
    { x: 10, z: 10 }, { x: -10, z: -10 },
  ];

  return { preset, colliders, spawns, zones, waypoints, landmarks: [] };
}
