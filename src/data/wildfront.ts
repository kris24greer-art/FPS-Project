import type { MapBoxCollider, MapPreset, MapSpawnPoint, MapZoneDef } from '../types/game';
import type { MapLayoutData } from './maps';

export const wildMaps: MapPreset[] = [
  {
    id: 'pinefall',
    name: 'Pinefall',
    location: 'British Columbia, Canada',
    description:
      'Cut through a logging camp between granite outcrops. Take the lakeside trail to flank the open timber yard.',
    size: 'Medium',
    biome: 'forest',
    handcrafted: true,
    featured: true,
    recommendedPlayers: '6–12',
    skyColor: '#5492c9',
    fogColor: '#b7d4da',
    fogDensity: 0.0105,
    sunColor: '#ffe0b2',
    sunIntensity: 3.25,
    hemiSky: '#c5e3ff',
    hemiGround: '#818262',
    groundMaterial: 'sandstone',
    accentColor: '#ff9236',
    bounds: { minX: -32, maxX: 32, minZ: -37, maxZ: 37 },
    seed: 721,
  },
  {
    id: 'ember_shrine',
    name: 'Ember Shrine',
    location: 'Yamanashi, Japan',
    description:
      'Fight beneath scarlet maples. Cross the torii courtyard or slip through the lantern gardens behind the temple walls.',
    size: 'Medium',
    biome: 'forest',
    handcrafted: true,
    featured: true,
    recommendedPlayers: '6–12',
    skyColor: '#b18f9c',
    fogColor: '#ffcca4',
    fogDensity: 0.012,
    sunColor: '#ffbc82',
    sunIntensity: 3.4,
    hemiSky: '#ffe4da',
    hemiGround: '#885956',
    groundMaterial: 'sandstone',
    accentColor: '#f56027',
    bounds: { minX: -36, maxX: 36, minZ: -30, maxZ: 30 },
    seed: 812,
  },
];

export const isWildMap = (id: string) => wildMaps.some((m) => m.id === id);

export function buildWildLayout(preset: MapPreset): MapLayoutData {
  const shrine = preset.id === 'ember_shrine';
  const colliders: MapBoxCollider[] = [];
  const spawns: MapSpawnPoint[] = [];
  const zones: MapZoneDef[] = [];
  const waypoints: { x: number; z: number }[] = [];
  const { maxX: X, maxZ: Z } = preset.bounds;
  // Half-turn symmetry gives both teams equivalent approaches. The shrine plays east-west.
  for (const side of [1, -1]) {
    const add = (
      kind: string,
      x: number,
      z: number,
      w: number,
      h: number,
      d: number,
      material: MapBoxCollider['material'] = 'wood',
      y = 0,
    ) => {
      colliders.push({ id: kind + '_' + colliders.length, x: x * side, y, z: z * side, w, h, d, material });
    };
    const rock = (x: number, z: number, w: number, h: number, d: number) =>
      add('rock', x, z, w, h, d, 'concrete');
    const tree = (x: number, z: number) => add('tree', x, z, 0.68, 7, 0.68);
    const team = side === 1 ? 'alpha' : 'bravo';
    const spawn = (x: number, z: number) =>
      spawns.push({
        x: x * side,
        z: z * side,
        y: 0,
        team,
        yaw: (side === 1 ? 0 : Math.PI) + (shrine ? Math.PI / 2 : 0),
      });
    const flag = (x: number, z: number) => {
      const label = side === 1 ? 'A' : 'C';
      zones.push({ id: label, label, x: x * side, z: z * side, y: 0, radius: 4.2 });
    };
    const patrol = (x: number, z: number) => waypoints.push({ x: x * side, z: z * side });
    add('edge', X + 0.55, 0, 1.1, 1.1, Z * 2 + 1);
    add('edge', 0, Z + 0.55, X * 2, 1.1, 1.1);
    if (shrine) {
      for (const z of [-20, -11, -4, 5, 13, 21]) spawn(31, z);
      flag(19, 3);
      add('temple', 24, 12, 5, 3.6, 9, 'stucco');
      add('temple', 22, -12, 6, 3.6, 7, 'stucco');
      add('wall', 11, 13, 11, 2.3, 0.65, 'stucco');
      add('wall', 13, -3, 0.65, 2.3, 10, 'stucco');
      add('wall', 3, 23, 10, 1.4, 0.65, 'stucco');
      add('gate', 4, 0, 0.65, 6, 0.65);
      add('gate', 19, 19, 0.65, 5, 0.65);
      add('gate', 19, 25, 0.65, 5, 0.65);
      rock(25, -1, 3.6, 2.4, 4.2);
      rock(7, 6, 4, 1.45, 3);
      rock(5, -9, 3, 2.3, 4);
      rock(14, -21, 6, 1.95, 4);
      rock(27, -23, 3, 2.6, 4);
      rock(11, 20, 3, 1.2, 3);
      for (const [x, z] of [
        [3, 10],
        [11, 7],
        [18, 15],
        [8, -16],
        [26, 4],
        [30, 26],
        [29, -16],
        [9, 26],
        [32, -26],
        [16, -15],
        [1, 19],
      ])
        tree(x, z);
      add('cache', 15, 9, 1.4, 0.85, 0.85, 'metal');
      add('cache', 8, -23, 1.4, 0.85, 0.85, 'metal');
      patrol(10, 0);
      patrol(16, -11);
      patrol(1, -16);
      patrol(19, 22);
      patrol(28, 1);
      patrol(13, 10);
    } else {
      for (const x of [-23, -15, -6, 5, 13, 22]) spawn(x, 32);
      flag(-3, 21);
      add('cabin', 15, 16, 8, 3.5, 6);
      add('cabin', -19, 6, 6, 3.5, 9);
      add('logs', 6, 24, 6, 1.4, 1.6);
      add('logs', -8, 8, 6, 1.4, 1.6);
      add('logs', 25, 0, 1.6, 1.4, 6);
      add('logs', -21, 25, 6, 1.4, 1.6);
      rock(1, 13, 5, 2.65, 4);
      rock(-12, 24, 4, 2.35, 6);
      rock(19, 27, 5, 2.4, 3);
      rock(-25, 16, 5, 2.8, 5);
      rock(7, 1, 4, 3.1, 6);
      rock(21, 7, 4, 1.6, 3);
      rock(-4, 28, 6, 1.85, 3);
      rock(-14, 14, 3, 1.35, 3);
      for (const [x, z] of [
        [-7, 16],
        [7, 16],
        [10, 20],
        [-15, 20],
        [25, 21],
        [27, 28],
        [-22, 13],
        [-11, 4],
        [19, 2],
        [3, 7],
        [12, 8],
        [26, 10],
        [12, 29],
        [-28, 5],
        [-27, 34],
      ])
        tree(x, z);
      add('cache', -17, 16, 1.4, 0.85, 0.85, 'metal');
      add('cache', 23, 19, 1.4, 0.85, 0.85, 'metal');
      patrol(-13, 0);
      patrol(12, 4);
      patrol(6, 11);
      patrol(-19, 19);
      patrol(25, 15);
      patrol(-27, 0);
    }
    spawns.push({
      x: shrine ? 0 : 28 * side,
      z: shrine ? 26 * side : 0,
      y: 0,
      team: 'any',
      yaw: shrine ? (side === 1 ? 0 : Math.PI) : (side * Math.PI) / 2,
    });
  }
  zones.push({ id: 'B', label: 'B', x: 0, z: 0, y: 0, radius: 4 });
  const hills = shrine
    ? [
        [0, 0],
        [19, 22],
        [-19, -22],
        [0, 16],
      ]
    : [
        [0, 0],
        [-20, 19],
        [20, -19],
        [11, 10],
      ];
  hills.forEach(([x, z], i) =>
    zones.push({ id: (['HP1', 'HP2', 'HP3', 'HP4'] as const)[i], label: 'HP', x, y: 0, z, radius: 4.5 }),
  );
  waypoints.push(...zones.map(({ x, z }) => ({ x, z })));
  return { preset, colliders, zones, spawns, waypoints, landmarks: [] };
}
