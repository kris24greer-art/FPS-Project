import type { LethalId, Vec3, MapBoxCollider } from '../types/game';
import { rayHitActor, rayIntersectsBoxWithNormal } from './rules';

export const charges = {
  frag: { speed: 16, fuse: 1.65, damage: 138, radius: 6.2, color: 0x566440 },
  semtex: { speed: 18, fuse: 1.1, damage: 165, radius: 5, color: 0xe48932 },
  thermite: { speed: 20, fuse: 1.8, damage: 36, radius: 3.7, color: 0xff4310 },
  c4: { speed: 11, fuse: 45, damage: 195, radius: 7, color: 0x34433d },
} satisfies Record<LethalId, { speed: number; fuse: number; damage: number; radius: number; color: number }>;

export type SmokeScreen = { x: number; y: number; z: number; life: number };
export function smokeBlocks(a: Vec3, b: Vec3, clouds: SmokeScreen[]) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    dy = b.y - a.y;
  const length = dx * dx + dz * dz + dy * dy;
  if (length < 2.25) return false;
  return clouds.some((s) => {
    const t = Math.max(0, Math.min(1, ((s.x - a.x) * dx + (s.z - a.z) * dz + (s.y - a.y) * dy) / length));
    return s.life > 1 && Math.hypot(a.x + dx * t - s.x, a.y + dy * t - s.y, a.z + dz * t - s.z) < 3.4;
  });
}

// Sweep the whole step to keep high-velocity projectiles from skipping thin cover.
export function projectileImpact(
  p: Vec3,
  v: Vec3,
  dt: number,
  boxes: MapBoxCollider[],
  targets: Vec3[] = [],
) {
  const speed = Math.hypot(v.x, v.y, v.z);
  if (speed < 0.0001) return null;
  const dir = { x: v.x / speed, y: v.y / speed, z: v.z / speed };
  let dist = speed * dt;
  let normal: Vec3 | null = null;
  if (dir.y < 0 && p.y + dir.y * dist <= 0.08) {
    dist = Math.max(0, (0.08 - p.y) / dir.y);
    normal = { x: 0, y: 1, z: 0 };
  }
  for (const box of boxes) {
    if (box.collidable === false) continue;
    const hit = rayIntersectsBoxWithNormal(p, dir, box, dist);
    if (hit && hit.dist <= dist) {
      dist = hit.dist;
      normal = hit.normal;
    }
  }
  // Only impact-fused rockets supply actor positions. Check actors before
  // the closest solid face so a target behind cover cannot trigger an early hit.
  for (const target of targets) {
    const hit = rayHitActor(p, dir, target, dist);
    if (hit && hit.dist < dist) {
      dist = hit.dist;
      normal = { x: -dir.x, y: -dir.y, z: -dir.z };
    }
  }
  if (!normal) return null;
  const advance = Math.max(0, dist - 0.025);
  return { x: p.x + dir.x * advance, y: p.y + dir.y * advance, z: p.z + dir.z * advance, normal };
}
