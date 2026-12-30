import * as T from 'three';
import type { MapLayoutData } from '../data/maps';
import type { BuiltMapScene, ZoneVisual } from './mapBuilder';
import { mulberry32 } from './textures';

// All scenery within the arena is anchored to the same boxes used by bots and ballistics.
export function buildWilderness(layout: MapLayoutData, aniso: number, shadows: boolean): BuiltMapScene {
  const { preset, colliders } = layout;
  const shrine = preset.id === 'ember_shrine';
  const { maxX: X, maxZ: Z } = preset.bounds;
  const group = new T.Group(),
    rand = mulberry32(preset.seed);
  const resources = new Set<{ dispose(): void }>();
  function own<A extends { dispose(): void }>(a: A) {
    resources.add(a);
    return a;
  }
  const loader = new T.TextureLoader();
  function texture(name: string, tile = false) {
    const map = own(loader.load('/assets/' + name + '.webp'));
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = Math.min(aniso, 8);
    if (tile) map.wrapS = map.wrapT = T.MirroredRepeatWrapping;
    return map;
  }
  const basic = (color: number) => own(new T.MeshBasicMaterial({ color }));
  const lit = (color: number, map?: T.Texture) =>
    own(new T.MeshStandardMaterial({ color, map: map ?? null, roughness: 0.94, envMapIntensity: 0.22 }));
  const time = { value: 0 };
  // The camera stays at the center of the sky. Mirror the two panorama edges and blend into the zenith.
  const skyMat = own(
    new T.ShaderMaterial({
      uniforms: {
        sky: { value: texture('maps/' + preset.id, true) },
        topColor: { value: new T.Color(preset.skyColor) },
        offset: { value: shrine ? 0.5 : 0 },
      },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
    void main(){dir=position; gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
      fragmentShader: `uniform sampler2D sky;uniform vec3 topColor;uniform float offset;varying vec3 dir;
   void main(){
     vec3 d=normalize(dir);
     float x=atan(d.x,-d.z)/3.141593+.5+offset;
     float y=asin(clamp(d.y,-1.,1.))*.99+.275;
     vec3 col=texture2D(sky,vec2(x,clamp(y,.015,.998))).rgb;
     gl_FragColor=vec4(mix(col,topColor,smoothstep(.84,1.07,y)),1.);
     #include <colorspace_fragment>
   }`,
    }),
  );
  const sky = new T.Mesh(own(new T.SphereGeometry(160, 48, 32)), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = 9;
  sky.userData.noShadow = true;
  group.add(sky);
  // Grass, trail gravel and fallen leaves blend using world-space path distances. Bake
  // contact shadows into the terrain so low graphics settings retain the same grounding.
  const floor = own(new T.PlaneGeometry(100, 100, 164, 164).rotateX(-Math.PI / 2));
  const trail = texture('wild/trail', true);
  const grass = texture(shrine ? 'wild/leaves' : 'wild/grass', true);
  const terrain = lit(0xffffff, grass);
  function path(x: number, z: number) {
    if (shrine)
      return Math.min(Math.abs(z), Math.abs(x), Math.abs(Math.abs(z) - 19), Math.abs(Math.abs(x) - 18));
    return Math.min(
      Math.abs(x - 3 * Math.sin(z * 0.28)),
      Math.abs(Math.abs(x + 3 * Math.sin(z * 0.17)) - 15),
      Math.abs(Math.abs(z + 3 * Math.sin(x * 0.2)) - 17),
      Math.abs(z - 2 * Math.sin(x * 0.31)),
    );
  }
  const pos = floor.attributes.position;
  const weights = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const outside = Math.max(Math.abs(x) - X, Math.abs(z) - Z, 0);
    const ridge =
      shrine || Math.abs(z) > Z ? outside * (0.21 + 0.12 * Math.sin(x * 0.4) + rand() * 0.1) : -outside * 0.6;
    pos.setY(i, ridge - 0.015 + rand() * 0.029);
    let shade = 0.91 + Math.sin(0.39 * x + Math.sin(z)) * Math.cos(0.47 * z) * 0.09;
    for (const c of colliders) {
      const dx = Math.max(0, Math.abs(x - c.x) - c.w * 0.5),
        dz = Math.max(0, Math.abs(z - c.z) - c.d * 0.5);
      const dist = dx * dx + dz * dz;
      if (dist < 8) shade *= 0.38 + 0.62 * Math.min(1, Math.sqrt(dist) * 0.65);
      if (c.h > 4 && dist < 25) shade *= 0.68 + (0.32 * dist) / 25;
    }
    weights.push(
      T.MathUtils.smoothstep(path(x, z) + rand() * 0.7 + 0.38 * Math.sin(x * 1.8 + z), 1.55, 3.6),
      shade,
    );
  }
  floor.setAttribute('mixData', new T.Float32BufferAttribute(weights, 2));
  floor.computeVertexNormals();
  terrain.onBeforeCompile = (s) => {
    s.uniforms.gravel = { value: trail };
    s.vertexShader =
      'attribute vec2 mixData; varying vec2 blend;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nblend=mixData;');
    s.fragmentShader =
      'uniform sampler2D gravel; varying vec2 blend;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
     vec3 dirt=texture2D(gravel,vMapUv*35.).rgb;
     vec3 moss=texture2D(map,vMapUv*39.).rgb;
     float variation=texture2D(gravel,vMapUv*6.).g;
     float coverage=smoothstep(.05,.98,blend.x+variation*.84-.21);
     diffuseColor.rgb*=mix(dirt*.73,moss*.7,coverage)*blend.y*(.65+variation);
   `,
      );
  };
  const ground = new T.Mesh(floor, terrain);
  ground.receiveShadow = true;
  group.add(ground);
  if (!shrine) {
    const lake = own(
      new T.ShaderMaterial({
        uniforms: { t: time },
        vertexShader:
          'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `uniform float t; varying vec3 p;void main(){
     float ripple=sin(p.x*4.+2.*sin(p.z*1.3+t)+t)*sin(p.z*6.-t+sin(p.x*9.));
     vec3 water=mix(vec3(.035,.27,.3),vec3(.46,.7,.78),smoothstep(28.,90.,length(p.xz)));
     gl_FragColor=vec4(water+ripple*.04+pow(max(ripple,0.),16.)*.55,1.);
     #include <colorspace_fragment>
    }`,
      }),
    );
    const water = new T.Mesh(own(new T.PlaneGeometry(300, 300).rotateX(-Math.PI / 2)), lake);
    water.position.y = -0.28;
    group.add(water);
  }
  const cube = own(new T.BoxGeometry()),
    pole = own(new T.CylinderGeometry(0.49, 0.5, 1, 12)),
    card = own(new T.PlaneGeometry());
  const granite = texture('wild/granite', true),
    stone = lit(0xadada1, granite);
  const boulder = own(new T.BoxGeometry(1, 1, 1, 5, 4, 5));
  const bp = boulder.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const a = bp.getX(i),
      b = bp.getY(i),
      c = bp.getZ(i);
    const f =
      0.78 +
      0.105 / Math.hypot(a, b, c) +
      0.047 * Math.sin(a * 12 + 5 * c + b * 7) +
      0.035 * Math.cos(16 * c + 7 * b);
    bp.setXYZ(i, a * f + b * 0.06, b * f, c * f);
  }
  boulder.computeVertexNormals();
  const wood = lit(0x895332, texture('textures/wood_crate_albedo', true));
  const bark = lit(0x684532, texture('wild/granite', true));
  const dark = lit(0x322721),
    tile = lit(0x272f35),
    plaster = lit(0xc4ae8b),
    red = lit(0xb73916),
    metal = lit(0x323e40),
    gold = lit(0xe49128);
  const glass = basic(0xffbc62),
    signal = basic(0x70ffe6);
  const batches = new Map<T.Material, Map<T.BufferGeometry, T.Matrix4[]>>();
  const dummy = new T.Object3D();
  function put(
    g: T.BufferGeometry,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ry = 0,
    rx = 0,
    rz = 0,
  ) {
    if (!batches.has(m)) batches.set(m, new Map());
    const byGeo = batches.get(m)!;
    if (!byGeo.has(g)) byGeo.set(g, []);
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz, 'YXZ');
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    byGeo.get(g)!.push(dummy.matrix.clone());
  }
  const box = put.bind(null, cube);
  function foliage(name: string, color: number, sway: number) {
    const m = own(
      new T.MeshBasicMaterial({ color, map: texture('wild/' + name), side: T.DoubleSide, alphaTest: 0.47 }),
    );
    // Shift the crowns at the batch level. No vertex shader overrides on instanced cutouts.
    m.userData.sway = sway;
    return m;
  }
  const fir = foliage('spruce', 0xb4cacc, 0.008),
    maple = foliage('maple', 0xffc090, 0.011);
  const fern = foliage('fern', shrine ? 0xcc8e51 : 0x889e7c, 0.062),
    branch = foliage('branch', 0x819b92, 0.05);
  function tree(x: number, z: number, h: number, near: boolean) {
    const autumn = shrine && (near || rand() < 0.66);
    const width = h * (autumn ? 1.06 : 0.68);
    const base = near ? 0 : -0.28;
    const yaw = rand() * 3;
    if (near) {
      put(pole, bark, x, 2.6, z, 0.7, 5.2, 0.7);
      for (let j = 0; j < 5; j++) {
        const a = 1.26 * j;
        put(pole, bark, x + Math.cos(a) * 0.32, 0.26, z - Math.sin(a) * 0.32, 0.17, 1.13, 0.17, a, 0, 0.68);
        put(
          pole,
          bark,
          x + Math.cos(a) * 0.52,
          2.85 + j * 0.36,
          z - Math.sin(a) * 0.52,
          0.145,
          1.54,
          0.145,
          a,
          0,
          -0.98,
        );
      }
      if (!autumn)
        for (let j = 0; j < 23; j++) {
          const a = j * 2.4,
            r = 1.55 - j * 0.05;
          put(
            card,
            branch,
            x + Math.cos(a) * r,
            3 + j * 0.36,
            z - Math.sin(a) * r,
            2.2 * r,
            r * 1.2,
            1,
            a,
            rand(),
            0.12,
          );
        }
    }
    const count = near ? 3 : 2;
    // High canopies keep all playable lanes clear at eye level.
    const rise = near ? (autumn ? 1.45 : 2.25) : base;
    for (let j = 0; j < count; j++)
      put(card, autumn ? maple : fir, x, rise + h / 2, z, width, h, 1, yaw + (j * Math.PI) / count);
  }
  for (let i = 0; i < 230; i++) {
    const side = i % 2 ? 1 : -1;
    let x = (rand() - 0.5) * (X * 2 + 34),
      z = (Z + 3 + rand() * 19) * side;
    if (i % 4 >= 2) {
      if (!shrine) continue;
      x = side * (X + 3 + rand() * 18);
      z = (rand() - 0.5) * Z * 2;
    }
    tree(x, z, 5 + rand() * 14, false);
  }
  for (let i = 0; i < 2250; i++) {
    const x = (rand() - 0.5) * (2 * X + 4),
      z = (rand() - 0.5) * (2 * Z + 4);
    const r = rand();
    if (path(x, z) < 2.45) {
      if (r < 0.42) put(boulder, stone, x, 0, z, 0.12 + r * 0.3, 0.06 + r * 0.15, 0.16, rand() * 6);
      continue;
    }
    const h = 0.18 + r * r * 0.51;
    for (let j = 0; j < 2; j++) put(card, fern, x, h * 0.42, z, h * 1.9, h, 1, j * 1.57 + r * 3);
  }
  function lantern(x: number, z: number, y: number) {
    put(pole, glass, x, y, z, 0.4, 0.66, 0.4);
    for (const sign of [-1, 1]) put(pole, tile, x, y + sign * 0.35, z, 0.46, 0.08, 0.46);
    for (let i = -2; i <= 2; i++) put(pole, red, x, y + i * 0.12, z, 0.41, 0.018, 0.41);
  }
  function gate(x: number, z: number, y: number, axis: number) {
    box(red, x, y - 0.1, z, 11, 0.48, 0.52, axis);
    box(tile, x, y + 0.27, z, 11.6, 0.31, 0.8, axis);
    box(red, x, y - 1.42, z, 9.7, 0.32, 0.28, axis);
    box(gold, x, y - 0.82, z, 0.85, 1.04, 0.38, axis);
    box(dark, x, y - 0.82, z, 0.71, 0.89, 0.41, axis);
    for (const sign of [-1, 1]) {
      box(
        tile,
        x + Math.cos(axis) * 5.8 * sign,
        y + 0.39,
        z - Math.sin(axis) * 5.8 * sign,
        1.4,
        0.33,
        0.85,
        axis,
        0,
        sign * 0.18,
      );
      lantern(x + Math.cos(axis) * 3 * sign, z - Math.sin(axis) * 3 * sign, y - 1.94);
    }
  }
  if (shrine) {
    gate(0, 0, 6, 0);
    gate(19, 22, 5, Math.PI / 2);
    gate(-19, -22, 5, Math.PI / 2);
  }
  for (const c of colliders) {
    const { x, z, w, d, h } = c;
    switch (c.id!.split('_')[0]) {
      case 'edge': {
        const along = w > d;
        const length = along ? w : d;
        for (let i = -length / 2; i <= length / 2; i += 3) {
          const a = along ? x + i : x,
            b = along ? z : z + i;
          put(pole, dark, a, 0.61, b, 0.21, 1.22, 0.21);
          if (shrine && i % 2 === 0) lantern(a, b, 1.62);
          if (along || shrine)
            put(
              boulder,
              stone,
              a + (along ? 0 : Math.sign(x) * 2),
              0.5,
              b + (along ? Math.sign(z) * 2 : 0),
              4,
              1.5 + rand() * 3,
              4,
              rand(),
            );
        }
        for (const y of [0.42, 0.95]) box(wood, x, y, z, along ? w : 0.17, 0.21, along ? 0.17 : d);
        break;
      }
      case 'tree':
        tree(x, z, shrine ? 6 + rand() * 3 : 10 + rand() * 5, true);
        break;
      case 'gate':
        put(pole, red, x, h / 2, z, w, h, d);
        put(pole, tile, x, 0.61, z, 0.76, 1.22, 0.76);
        put(pole, gold, x, 1.23, z, 0.76, 0.085, 0.76);
        break;
      case 'rock':
        put(boulder, stone, x, h * 0.45, z, w * 1.04, h * 1.12, d * 1.03);
        for (let j = 0; j < 8; j++) {
          const a = rand() * 6.28;
          put(
            boulder,
            stone,
            x + Math.cos(a) * w * 0.5,
            0.09,
            z + Math.sin(a) * d * 0.5,
            0.3 + rand() * 0.7,
            0.3 + rand() * 0.45,
            0.39 + rand() * 0.64,
            a,
          );
        }
        break;
      case 'logs': {
        for (let row = 0; row < 3; row++)
          for (let k = 0; k < 3 - row; k++) {
            const off = (k - 1 + row * 0.5) * 0.52,
              y = 0.26 + row * 0.44;
            put(
              pole,
              wood,
              x + (w > d ? 0 : off),
              y,
              z + (w > d ? off : 0),
              0.53,
              Math.max(w, d),
              0.53,
              0,
              w > d ? 0 : Math.PI / 2,
              w > d ? Math.PI / 2 : 0,
            );
          }
        break;
      }
      case 'wall':
        box(plaster, x, h / 2, z, w, h, d);
        box(stone, x, 0.37, z, w + 0.08, 0.74, d + 0.08);
        box(tile, x, h, z, w + 0.38, 0.22, d + 0.38);
        for (const sign of [-1, 1])
          box(dark, x + (sign * (w - 0.3)) / 2, h / 2, z + (sign * (d - 0.3)) / 2, 0.4, h, 0.4);
        break;
      case 'temple':
      case 'cabin': {
        box(shrine ? plaster : wood, x, h / 2, z, w, h, d);
        box(stone, x, 0.34, z, w + 0.14, 0.68, d + 0.14);
        for (let j = 0; j < 10; j++) box(dark, x, 0.72 + j * 0.28, z, w + 0.035, 0.033, d + 0.035);
        for (const s of [-1, 1]) {
          box(
            shrine ? tile : metal,
            x,
            h + 0.44,
            z + s * d * 0.27,
            w + 1.38,
            0.22,
            d * 0.64 + 0.6,
            0,
            s * 0.34,
          );
          box(dark, x, h - 0.18, z + s * d * 0.5, w + 1, 0.31, 0.36);
          box(dark, x, 1.25, z + s * d * 0.51, 1.48, 2.5, 0.12);
          box(wood, x, 1.18, z + s * (d * 0.51 + 0.08), 1.22, 2.35, 0.09);
          for (const t of [-1, 1]) {
            const a = x + w * t * 0.49,
              b = z + d * s * 0.49;
            box(shrine ? red : dark, a, h * 0.5, b, 0.36, h, 0.36);
            box(dark, a, 1.85, z + s * 1.55, 0.27, 1.24, 1.9);
            box(shrine ? glass : tile, a, 1.85, z + s * 1.55, 0.28, 1, 1.69);
            for (let k = -2; k <= 2; k++) box(dark, a, 1.85, z + s * 1.55 + k * 0.34, 0.32, 1, 0.04);
            if (shrine) lantern(x + t * 1.25, b + 0.47 * s, 2.7);
          }
        }
        box(tile, x, h + 0.48 + d * 0.1, z, w + 1.6, 0.3, 0.54);
        break;
      }
      case 'cache':
        box(metal, x, 0.4, z, w, 0.8, d);
        box(gold, x, 0.77, z, w + 0.04, 0.14, d + 0.04);
        for (const s of [-1, 1]) {
          box(dark, x + s * 0.46, 0.45, z, 0.13, 0.9, d + 0.07);
          box(signal, x, 0.44, z + s * 0.43, 0.5, 0.09, 0.045);
          box(signal, x, 0.44, z + s * 0.43, 0.09, 0.47, 0.05);
        }
        box(signal, x, 0.86, z, 0.76, 0.04, 0.16);
    }
  }
  const wind: T.InstancedMesh[] = [];
  for (const [mat, geos] of batches)
    for (const [geo, poses] of geos) {
      const mesh = own(new T.InstancedMesh(geo, mat, poses.length));
      if (mat.userData.sway) wind.push(mesh);
      poses.forEach((pose, i) => mesh.setMatrixAt(i, pose));
      mesh.castShadow = shadows && mat !== fern;
      mesh.receiveShadow = shadows;
      group.add(mesh);
    }
  const zoneVisuals: ZoneVisual[] = layout.zones.map(({ x, z, radius, id }) => {
    const material = own(
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.68, depthWrite: false, side: T.DoubleSide }),
    );
    const ringMesh = new T.Mesh(
      own(new T.RingGeometry(radius - 0.2, radius, 64).rotateX(-Math.PI / 2)),
      material,
    );
    const beaconMesh = new T.Mesh(own(new T.CylinderGeometry(0.09, 0.09, 4, 8)), own(material.clone()));
    ringMesh.position.set(x, 0.04, z);
    beaconMesh.position.set(x, 2, z);
    ringMesh.visible = beaconMesh.visible = false;
    group.add(ringMesh, beaconMesh);
    return { id, material, ringMesh, beaconMesh };
  });
  const dust = own(new T.BufferGeometry());
  const arr = new Float32Array(690 * 3);
  for (let i = 0; i < arr.length; i += 3) {
    arr[i] = (rand() - 0.5) * X * 2;
    arr[i + 1] = rand() * 13;
    arr[i + 2] = (rand() - 0.5) * Z * 2;
  }
  const points = new T.BufferAttribute(arr, 3);
  dust.setAttribute('position', points);
  const dustPoints = new T.Points(
    dust,
    own(
      new T.PointsMaterial({
        size: shrine ? 0.092 : 0.05,
        color: shrine ? 0xff742d : 0xffeea0,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
    ),
  );
  group.add(dustPoints);
  return {
    group,
    zoneVisuals,
    dustPoints,
    fixtureLights: [],
    updateAtmosphere(dt, particles) {
      time.value += dt;
      dustPoints.visible = particles;
      for (const mesh of wind)
        mesh.position.x = Math.sin(time.value * 1.5) * (mesh.material as T.Material).userData.sway;
      if (!particles) return;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += dt * (0.75 + Math.sin(i + time.value));
        if (arr[i] > X) arr[i] = -X;
        arr[i + 1] -= dt * (shrine ? 0.85 : 0.29);
        if (arr[i + 1] < 0) arr[i + 1] = 13;
        arr[i + 2] += dt * Math.cos(i * 0.57 + time.value);
      }
      points.needsUpdate = true;
    },
    dispose() {
      resources.forEach((r) => r.dispose());
    },
  };
}
