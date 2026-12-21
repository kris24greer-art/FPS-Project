import * as THREE from 'three';
import { CAMO_OPTIONS } from '../data/weapons';
import { WeaponAttachments, WeaponDef } from '../types/game';
import { applyCamoFinishToMaterial, createFittedWeaponModelInstance, loadWeaponModelTemplate } from './realAssets';
import { getSharedCombatTextures } from './textures';

export interface BuiltWeaponModel {
  root: THREE.Group;
  muzzlePoint: THREE.Vector3;
  muzzleFlashMesh: THREE.Object3D;
  ejectionPoint: THREE.Vector3;
  /** Exact ADS Y alignment computed from mounted 3D GLB top rail (box.max.y). */
  adsOffsetY?: number;
  /** Exact ADS Z offset computed from mounted 3D GLB rear stock (box.max.z) to prevent camera near-plane clipping. */
  adsOffsetZ?: number;
  dispose: () => void;
}

export interface BuildWeaponOptions {
  /** Include gloved first-person operator arms & hands gripping the weapon (true in FPS view, false in Armory preview). */
  showArms?: boolean;
  /** Optional callback fired when a sculpted 3D weapon GLB finishes async mount (used by on-demand Armory preview). */
  onGlbMounted?: () => void;
}

/**
 * Helper to create a chamfered/beveled box along Z via ExtrudeGeometry so receivers,
 * slides, handguards, and optic hoods catch real specular edge highlights.
 */
function createBeveledExtrude(
  width: number,
  height: number,
  length: number,
  bevel = 0.005,
): THREE.ExtrudeGeometry {
  const hw = Math.max(0.004, width * 0.5 - bevel);
  const hh = Math.max(0.004, height * 0.5 - bevel);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, length - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    steps: 1,
  });
  geo.center();
  return geo;
}

/**
 * Creates a swept curved banana-style rifle/SMG magazine profile extruded along X.
 */
function createCurvedMagazine(width: number, height: number, depth: number, curveOffset: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // 2D shape in YZ plane (x=Z forward/back, y=Y up/down), then rotated so depth is X width
  shape.moveTo(-depth * 0.5, 0);
  shape.lineTo(depth * 0.5, 0);
  shape.quadraticCurveTo(depth * 0.5 - curveOffset * 0.45, -height * 0.55, depth * 0.45 - curveOffset, -height);
  shape.lineTo(-depth * 0.48 - curveOffset, -height - 0.008);
  shape.quadraticCurveTo(-depth * 0.5 - curveOffset * 0.45, -height * 0.55, -depth * 0.5, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.012, width - 0.004),
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -(width - 0.004) * 0.5);
  geo.rotateY(Math.PI / 2);
  return geo;
}

/**
 * Builds a high-detail composite procedural 3D weapon viewmodel from WeaponDef + WeaponAttachments.
 * Supports all 8 weapon archetypes (AR, SMG, Shotgun, LMG, Sniper, Marksman, Handgun, Launcher)
 * with beveled receivers, instanced Picatinny rail teeth, ventilated handguards, curved mags,
 * glass optics with glowing reticles, muzzle brakes, PBR brushed metal/polymer materials,
 * and optional gloved first-person arms.
 * Forward barrel direction is -Z (Three.js camera forward).
 */
export function buildWeaponViewmodel(
  weapon: WeaponDef,
  attachments: WeaponAttachments,
  options: BuildWeaponOptions = {},
): BuiltWeaponModel {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const sharedTex = getSharedCombatTextures();
  const camo = CAMO_OPTIONS.find((c) => c.id === attachments.camo);
  const bodyColor = camo && camo.colorHex ? camo.colorHex : weapon.geometry.primaryColor;
  const accentColor = camo && camo.accentHex ? camo.accentHex : weapon.geometry.accentColor;

  const isBrass = attachments.camo === 'gilded_brass';
  const isWood = weapon.geometry.handguardStyle === 'wood' && attachments.camo === 'factory';

  // PBR Brushed Anodized Gunmetal / Cerakote Receiver Material
  const bodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(bodyColor),
      normalMap: sharedTex.brushedNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: sharedTex.brushedRough,
      roughness: isBrass ? 0.28 : 0.48,
      metalness: isBrass ? 0.94 : 0.78,
      envMapIntensity: 1.65,
    }),
  );

  // Handguard / Secondary Accent Material (Matte Polymer or Oiled Wood)
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentColor),
      normalMap: isWood ? sharedTex.brushedNormal : sharedTex.polymerNormal,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughness: isWood ? 0.68 : 0.78,
      metalness: isWood ? 0.1 : 0.26,
      envMapIntensity: 1.12,
    }),
  );

  if (
    attachments.camo === 'bo1_gold' ||
    attachments.camo === 'dark_matter' ||
    attachments.camo === 'diamond_mastery' ||
    attachments.camo === 'dark_aether'
  ) {
    applyCamoFinishToMaterial(bodyMat, attachments.camo, camo?.colorHex, false);
    if (attachments.camo === 'dark_matter' || attachments.camo === 'dark_aether') {
      applyCamoFinishToMaterial(accentMat, attachments.camo, camo?.colorHex, false);
    }
  }

  // Cold-hammer-forged Gunmetal Steel (Barrels, Rails, Muzzle Brakes, Bolt)
  const gunmetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2c323c'),
      normalMap: sharedTex.brushedNormal,
      normalScale: new THREE.Vector2(0.46, 0.46),
      roughnessMap: sharedTex.brushedRough,
      roughness: 0.36,
      metalness: 0.92,
      envMapIntensity: 1.78,
    }),
  );

  // Bright Machined Steel (Bolt Carrier, Ejection Port Steel, Turret Accents, Match Flutes)
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#8e98a6'),
      normalMap: sharedTex.brushedNormal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.22,
      metalness: 0.95,
      envMapIntensity: 1.9,
    }),
  );

  // Stippled Matte Tactical Polymer (Grips, Mags, Buttpad, Optic Housings)
  const polymerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#191e25'),
      normalMap: sharedTex.polymerNormal,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughness: 0.84,
      metalness: 0.16,
      envMapIntensity: 0.92,
    }),
  );

  // Dark Recessed Interior Shadow (Vents, Ejection Cavity, Barrel Bore)
  const cavityMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#080a0e'),
      roughness: 0.96,
      metalness: 0.08,
    }),
  );

  // Brass Accent (Ammo Belt / Shell Tips / Sight Screws)
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d4aa4c'),
      roughness: 0.24,
      metalness: 0.94,
      envMapIntensity: 1.65,
    }),
  );

  // Crystal-Clear Anti-Reflective Optical Lens Glass (subtle tint, unobstructed view)
  const lensGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: attachments.optic === 'thermal' ? 0x38bdf8 : 0x93c5fd,
      roughness: 0.06,
      metalness: 0.15,
      envMapIntensity: 0.6,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  // Glowing Reticle / Tritium Sight Material
  const reticleGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: attachments.optic === 'thermal' ? 0x38bdf8 : 0xff3b30,
    }),
  );
  const tritiumGreenMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
    }),
  );

  const g = weapon.geometry;
  const isPistol = weapon.weaponClass === 'Handgun';
  const isLauncher = weapon.weaponClass === 'Launcher';
  const isShotgun = weapon.weaponClass === 'Shotgun';
  const isLMG = weapon.weaponClass === 'LMG';
  const isSniper = weapon.weaponClass === 'Sniper' || weapon.weaponClass === 'Marksman';

  // =========================================================================
  // 1. BEVELED UPPER & LOWER RECEIVER SILHOUETTE
  // =========================================================================
  if (isLauncher) {
    // Tubular Military Rocket Launcher Body + Flared Exhaust Cone
    const mainTubeGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, g.bodyLength + g.barrelLength, 16));
    mainTubeGeo.rotateX(Math.PI / 2);
    const mainTube = new THREE.Mesh(mainTubeGeo, bodyMat);
    mainTube.position.set(0, 0.01, -g.barrelLength * 0.32);
    root.add(mainTube);

    // Front protective rubber ring & rear Venturi exhaust bell
    const frontRingGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.045, 16));
    frontRingGeo.rotateX(Math.PI / 2);
    const frontRing = new THREE.Mesh(frontRingGeo, polymerMat);
    frontRing.position.set(0, 0.01, -g.bodyLength * 0.5 - g.barrelLength * 0.82);
    root.add(frontRing);

    const rearBellGeo = trackGeo(new THREE.CylinderGeometry(0.054, 0.072, 0.14, 16));
    rearBellGeo.rotateX(Math.PI / 2);
    const rearBell = new THREE.Mesh(rearBellGeo, gunmetalMat);
    rearBell.position.set(0, 0.01, g.bodyLength * 0.52);
    root.add(rearBell);

    // Side optical targeting pod
    const pod = new THREE.Mesh(trackGeo(createBeveledExtrude(0.04, 0.05, 0.14, 0.005)), polymerMat);
    pod.position.set(-0.062, 0.032, -0.06);
    root.add(pod);
  } else {
    // Upper Receiver (beveled metallic upper housing)
    const upperH = g.bodyHeight * 0.56;
    const lowerH = g.bodyHeight * 0.46;
    const upperGeo = trackGeo(createBeveledExtrude(g.bodyWidth, upperH, g.bodyLength, 0.005));
    const upper = new THREE.Mesh(upperGeo, bodyMat);
    upper.position.set(0, g.bodyHeight * 0.22, 0);
    root.add(upper);

    // Lower Receiver (polymer or dark alloy lower + flared magwell)
    const lowerLen = isPistol ? g.bodyLength * 0.86 : g.bodyLength * 0.82;
    const lowerGeo = trackGeo(createBeveledExtrude(g.bodyWidth * 0.94, lowerH, lowerLen, 0.004));
    const lower = new THREE.Mesh(lowerGeo, isPistol ? polymerMat : bodyMat);
    lower.position.set(0, -g.bodyHeight * 0.25, g.bodyLength * 0.04);
    root.add(lower);

    // Flared Magwell Collar (non-shotgun/non-pistol)
    if (!isPistol && g.magStyle !== 'tube') {
      const magZ = g.stockStyle === 'bullpup' ? g.bodyLength * 0.34 : -g.bodyLength * 0.14;
      const magwell = new THREE.Mesh(
        trackGeo(createBeveledExtrude(g.bodyWidth * 1.04, 0.034, 0.068, 0.004)),
        polymerMat,
      );
      magwell.position.set(0, -g.bodyHeight * 0.44, magZ);
      root.add(magwell);
    }

    // Recessed Ejection Port + Brushed Steel Bolt Carrier (Right Side +X)
    const portLen = isPistol ? 0.042 : 0.072;
    const portCavity = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.006, upperH * 0.46, portLen)),
      cavityMat,
    );
    portCavity.position.set(g.bodyWidth * 0.5 - 0.001, g.bodyHeight * 0.24, -0.02);
    root.add(portCavity);

    const boltFace = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.007, upperH * 0.38, portLen * 0.78)),
      steelMat,
    );
    boltFace.position.set(g.bodyWidth * 0.5 - 0.003, g.bodyHeight * 0.24, -0.022);
    root.add(boltFace);

    // Shell Deflector bump behind ejection port
    if (!isPistol) {
      const deflector = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.012, 0.018, 0.016)),
        gunmetalMat,
      );
      deflector.position.set(g.bodyWidth * 0.5 + 0.004, g.bodyHeight * 0.22, 0.034);
      root.add(deflector);
    }

    // Charging Handle / Sniper Bolt Handle / Pistol Slide Serrations
    if (isSniper) {
      const boltStem = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.0045, 0.0045, 0.042, 8)),
        steelMat,
      );
      boltStem.rotation.z = Math.PI / 2 - 0.35;
      boltStem.position.set(g.bodyWidth * 0.5 + 0.016, g.bodyHeight * 0.14, 0.045);
      root.add(boltStem);
      const boltKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.011, 10, 8)), polymerMat);
      boltKnob.position.set(g.bodyWidth * 0.5 + 0.034, g.bodyHeight * 0.06, 0.045);
      root.add(boltKnob);
    } else if (isPistol) {
      // Slide rear serration ribs on both sides
      const serGeo = trackGeo(new THREE.BoxGeometry(g.bodyWidth + 0.003, upperH * 0.62, 0.004));
      for (let i = 0; i < 5; i++) {
        const ser = new THREE.Mesh(serGeo, gunmetalMat);
        ser.position.set(0, g.bodyHeight * 0.22, g.bodyLength * 0.24 + i * 0.009);
        root.add(ser);
      }
    } else {
      // T-Handle or Side Tactical Charging Handle
      const chargeHandle = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.036, 0.012, 0.014)),
        gunmetalMat,
      );
      chargeHandle.position.set(0, g.bodyHeight * 0.32, g.bodyLength * 0.5 + 0.008);
      root.add(chargeHandle);

      // Left-side Fire Selector Switch
      const selector = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.006, 0.008, 0.022)),
        steelMat,
      );
      selector.position.set(-g.bodyWidth * 0.5 - 0.002, -g.bodyHeight * 0.12, g.bodyLength * 0.22);
      selector.rotation.x = 0.4;
      root.add(selector);
    }

    // LMG Hinged Feed-Tray Cover + Brass Cartridge Belt Feed
    if (isLMG) {
      const feedTray = new THREE.Mesh(
        trackGeo(createBeveledExtrude(g.bodyWidth * 1.06, 0.024, g.bodyLength * 0.52, 0.004)),
        gunmetalMat,
      );
      feedTray.position.set(0, g.bodyHeight * 0.52, -0.02);
      root.add(feedTray);

      // Visible brass cartridge links curving from box mag into left feed port
      const roundGeo = trackGeo(new THREE.CylinderGeometry(0.0042, 0.0045, 0.036, 8));
      roundGeo.rotateX(Math.PI / 2);
      for (let i = 0; i < 4; i++) {
        const rMesh = new THREE.Mesh(roundGeo, brassMat);
        rMesh.position.set(
          -g.bodyWidth * 0.52 - i * 0.006,
          -g.bodyHeight * 0.05 - i * 0.016,
          -g.bodyLength * 0.12,
        );
        rMesh.rotation.z = 0.55;
        root.add(rMesh);
      }
    }
  }

  // =========================================================================
  // 2. PICATINNY RAIL BASE + INSTANCED RAIL TEETH (Crisp Specular Catch-Light)
  // =========================================================================
  const barrelType = attachments.barrel ?? 'standard';
  const barrelLenMult =
    barrelType === 'long_heavy'
      ? 1.28
      : barrelType === 'short_cqb'
      ? 0.72
      : barrelType === 'fluted_match'
      ? 1.14
      : 1.0;
  const barrelRadMult =
    barrelType === 'long_heavy'
      ? 1.24
      : barrelType === 'short_cqb'
      ? 0.95
      : barrelType === 'fluted_match'
      ? 1.1
      : 1.0;
  const hgScale =
    barrelType === 'long_heavy'
      ? 1.2
      : barrelType === 'short_cqb'
      ? 0.74
      : barrelType === 'fluted_match'
      ? 1.04
      : 1.0;

  const effectiveBarrelLen = isLauncher ? g.barrelLength : g.barrelLength * barrelLenMult;
  const effectiveBarrelRad = isLauncher ? g.barrelRadius : g.barrelRadius * barrelRadMult;
  const handguardLen = isPistol ? 0.0 : Math.min(effectiveBarrelLen * 0.78, g.barrelLength * 0.62 * hgScale);

  if (!isPistol && !isLauncher) {
    const totalRailLen = g.bodyLength * 0.88 + handguardLen * 0.86;
    const railCenterZ = -handguardLen * 0.42;
    const railY = g.bodyHeight * 0.5 + 0.005;

    const railBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(g.bodyWidth * 0.48, 0.009, totalRailLen)),
      gunmetalMat,
    );
    railBase.position.set(0, railY, railCenterZ);
    root.add(railBase);

    // Instanced Picatinny rail teeth lugs along top rail (single draw call!)
    const toothPitch = 0.016;
    const toothCount = Math.min(42, Math.max(8, Math.floor(totalRailLen / toothPitch)));
    const toothGeo = trackGeo(new THREE.BoxGeometry(g.bodyWidth * 0.56, 0.0065, 0.008));
    const teethInst = new THREE.InstancedMesh(toothGeo, gunmetalMat, toothCount);
    const dummy = new THREE.Object3D();
    const startZ = railCenterZ + totalRailLen * 0.5 - 0.012;
    for (let i = 0; i < toothCount; i++) {
      dummy.position.set(0, railY + 0.007, startZ - i * toothPitch);
      dummy.updateMatrix();
      teethInst.setMatrixAt(i, dummy.matrix);
    }
    teethInst.instanceMatrix.needsUpdate = true;
    root.add(teethInst);
  }

  // =========================================================================
  // 3. VENTILATED HANDGUARD / SHROUD + GAS BLOCK + BARREL ATTACHMENT VARIANTS
  // =========================================================================
  const barrelZ = -g.bodyLength * 0.5 - effectiveBarrelLen * 0.5;
  if (!isLauncher) {
    if (!isPistol) {
      // Chamfered M-LOK / Quad-Rail Handguard (thicker reinforced shroud on long_heavy)
      const hgZ = -g.bodyLength * 0.5 - handguardLen * 0.48;
      const hgWidthScale = barrelType === 'long_heavy' ? 1.03 : barrelType === 'short_cqb' ? 0.91 : 0.94;
      const hgHeightScale = barrelType === 'long_heavy' ? 0.9 : 0.84;
      const hgGeo = trackGeo(
        createBeveledExtrude(g.bodyWidth * hgWidthScale, g.bodyHeight * hgHeightScale, handguardLen, 0.006),
      );
      const handguard = new THREE.Mesh(hgGeo, accentMat);
      handguard.position.set(0, 0.006, hgZ);
      root.add(handguard);

      // Recessed Handguard Cooling Vents (Instanced on left & right flanks)
      const ventCount = Math.min(9, Math.max(2, Math.floor(handguardLen / 0.04)));
      const ventGeo = trackGeo(new THREE.BoxGeometry(g.bodyWidth * (hgWidthScale + 0.04), 0.011, 0.022));
      const vents = new THREE.InstancedMesh(ventGeo, cavityMat, ventCount);
      const vDummy = new THREE.Object3D();
      const vStart = -g.bodyLength * 0.5 - 0.032;
      for (let i = 0; i < ventCount; i++) {
        vDummy.position.set(0, 0.018, vStart - i * 0.036);
        vDummy.updateMatrix();
        vents.setMatrixAt(i, vDummy.matrix);
      }
      vents.instanceMatrix.needsUpdate = true;
      root.add(vents);

      // Heavy Marksman Shroud Front Collar + Heat-Sink Ribs
      if (barrelType === 'long_heavy') {
        const shroudRing = new THREE.Mesh(
          trackGeo(createBeveledExtrude(g.bodyWidth * 1.06, g.bodyHeight * 0.94, 0.024, 0.003)),
          gunmetalMat,
        );
        shroudRing.position.set(0, 0.006, -g.bodyLength * 0.5 - handguardLen + 0.012);
        root.add(shroudRing);
      }

      // Front Gas Block & Gas Tube
      const gasBlock = new THREE.Mesh(
        trackGeo(
          createBeveledExtrude(
            g.bodyWidth * (barrelType === 'long_heavy' ? 0.72 : 0.62),
            g.bodyHeight * 0.72,
            barrelType === 'long_heavy' ? 0.034 : 0.026,
            0.003,
          ),
        ),
        gunmetalMat,
      );
      gasBlock.position.set(0, g.bodyHeight * 0.16, -g.bodyLength * 0.5 - handguardLen - 0.018);
      root.add(gasBlock);

      const gasTubeGeo = trackGeo(new THREE.CylinderGeometry(0.0045, 0.0045, handguardLen * 0.95, 8));
      gasTubeGeo.rotateX(Math.PI / 2);
      const gasTube = new THREE.Mesh(gasTubeGeo, steelMat);
      gasTube.position.set(0, g.bodyHeight * 0.34, hgZ);
      root.add(gasTube);
    }

    // Main Cold-Hammer-Forged Barrel (extended/heavy/CQB/fluted-match)
    const barrelGeo = trackGeo(
      new THREE.CylinderGeometry(effectiveBarrelRad, effectiveBarrelRad * 1.12, effectiveBarrelLen, 16),
    );
    barrelGeo.rotateX(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, barrelType === 'fluted_match' ? steelMat : gunmetalMat);
    barrel.position.set(0, g.bodyHeight * 0.14, barrelZ);
    root.add(barrel);

    // Fluted Match-Grade Longitudinal Milled Barrel Flutes + Crown Collar
    if (barrelType === 'fluted_match') {
      const exposedLen = Math.max(0.06, effectiveBarrelLen - handguardLen * 0.85);
      const fluteZ = -g.bodyLength * 0.5 - effectiveBarrelLen + exposedLen * 0.5 + 0.01;
      const fluteGeo = trackGeo(new THREE.BoxGeometry(0.0042, 0.0042, exposedLen * 0.82));
      for (let f = 0; f < 4; f++) {
        const ang = (f / 4) * Math.PI * 2 + Math.PI / 4;
        const flute = new THREE.Mesh(fluteGeo, cavityMat);
        flute.position.set(
          Math.cos(ang) * effectiveBarrelRad * 0.92,
          g.bodyHeight * 0.14 + Math.sin(ang) * effectiveBarrelRad * 0.92,
          fluteZ,
        );
        flute.rotation.z = ang;
        root.add(flute);
      }
      const matchCollarGeo = trackGeo(
        new THREE.CylinderGeometry(effectiveBarrelRad * 1.32, effectiveBarrelRad * 1.32, 0.018, 14),
      );
      matchCollarGeo.rotateX(Math.PI / 2);
      const matchCollar = new THREE.Mesh(matchCollarGeo, gunmetalMat);
      matchCollar.position.set(0, g.bodyHeight * 0.14, -g.bodyLength * 0.5 - effectiveBarrelLen + 0.015);
      root.add(matchCollar);
    } else if (barrelType === 'long_heavy') {
      // Heavy bull-barrel harmonic stabilizer sleeve
      const heavySleeveGeo = trackGeo(
        new THREE.CylinderGeometry(effectiveBarrelRad * 1.28, effectiveBarrelRad * 1.34, effectiveBarrelLen * 0.36, 14),
      );
      heavySleeveGeo.rotateX(Math.PI / 2);
      const heavySleeve = new THREE.Mesh(heavySleeveGeo, gunmetalMat);
      heavySleeve.position.set(0, g.bodyHeight * 0.14, -g.bodyLength * 0.5 - effectiveBarrelLen * 0.72);
      root.add(heavySleeve);
    }

    // Under-barrel magazine tube + ribbed pump slide for Shotguns
    if (g.magStyle === 'tube' || isShotgun) {
      const tubeGeo = trackGeo(
        new THREE.CylinderGeometry(effectiveBarrelRad * 0.88, effectiveBarrelRad * 0.88, effectiveBarrelLen * 0.88, 12),
      );
      tubeGeo.rotateX(Math.PI / 2);
      const tube = new THREE.Mesh(tubeGeo, gunmetalMat);
      tube.position.set(0, -g.bodyHeight * 0.22, barrelZ + 0.025);
      root.add(tube);

      // Ribbed Shotgun Pump Forend
      const pumpGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.028, Math.min(0.15, handguardLen * 0.78), 12));
      pumpGeo.rotateX(Math.PI / 2);
      const pump = new THREE.Mesh(pumpGeo, isWood ? accentMat : polymerMat);
      pump.position.set(0, -g.bodyHeight * 0.22, -g.bodyLength * 0.5 - handguardLen * 0.52);
      root.add(pump);
    }
  }

  // =========================================================================
  // 4. ERGONOMIC PISTOL GRIP (RearGrip Variants) + TRIGGER GUARD + CURVED TRIGGER
  // =========================================================================
  const gripZ = isPistol ? g.bodyLength * 0.28 : g.bodyLength * 0.24;
  const rearGripType = attachments.rearGrip ?? 'standard';
  const gripBaseY = -g.bodyHeight * 0.5 - 0.048;

  if (rearGripType === 'skeleton') {
    // CNC Skeletonized Alloy Frame Grip with weight-reduction through-cutouts
    const gripFrame = new THREE.Mesh(
      trackGeo(createBeveledExtrude(g.bodyWidth * 0.64, 0.118, 0.044, 0.004)),
      gunmetalMat,
    );
    gripFrame.position.set(0, gripBaseY, gripZ);
    gripFrame.rotation.x = 0.28;
    root.add(gripFrame);

    for (const cyOff of [-0.022, 0.018]) {
      const cutout = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(g.bodyWidth * 0.68, 0.024, 0.022)),
        cavityMat,
      );
      cutout.position.set(0, gripBaseY + cyOff, gripZ + cyOff * 0.28);
      cutout.rotation.x = 0.28;
      root.add(cutout);
    }

    // Bright machined edge accent rails along front & back straps
    const strapRail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(g.bodyWidth * 0.36, 0.105, 0.048)),
      steelMat,
    );
    strapRail.position.set(0, gripBaseY, gripZ);
    strapRail.rotation.x = 0.28;
    root.add(strapRail);
  } else if (rearGripType === 'rubberized') {
    // Contoured Overmolded Tactical Rubber Grip with ergonomic finger grooves & palm swell
    const rubberMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#1c252e'),
        normalMap: sharedTex.polymerNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.94,
        metalness: 0.06,
        envMapIntensity: 0.75,
      }),
    );
    const gripMesh = new THREE.Mesh(
      trackGeo(createBeveledExtrude(g.bodyWidth * 0.75, 0.12, 0.05, 0.006)),
      rubberMat,
    );
    gripMesh.position.set(0, gripBaseY, gripZ);
    gripMesh.rotation.x = 0.28;
    root.add(gripMesh);

    // Molded horizontal finger groove ribs along front strap
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.005, 0.005, g.bodyWidth * 0.72, 8)),
        rubberMat,
      );
      rib.rotation.z = Math.PI / 2;
      const dy = -0.028 + r * 0.024;
      rib.position.set(0, gripBaseY + dy, gripZ - 0.024 + dy * 0.28);
      root.add(rib);
    }
  } else if (rearGripType === 'stippled') {
    // High-Traction Stippled Speed Tape Wrap with angled tactical tape bands
    const tapeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#30353d'),
        normalMap: sharedTex.polymerNormal,
        normalScale: new THREE.Vector2(1.05, 1.05),
        roughness: 0.92,
        metalness: 0.08,
      }),
    );
    const tapeAccentMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#4a4338'),
        normalMap: sharedTex.polymerNormal,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughness: 0.9,
        metalness: 0.06,
      }),
    );
    const gripMesh = new THREE.Mesh(
      trackGeo(createBeveledExtrude(g.bodyWidth * 0.69, 0.118, 0.047, 0.005)),
      tapeMat,
    );
    gripMesh.position.set(0, gripBaseY, gripZ);
    gripMesh.rotation.x = 0.28;
    root.add(gripMesh);

    // 4 overlapping tactical grip-tape bands wrapped diagonally
    for (let b = 0; b < 4; b++) {
      const dy = -0.036 + b * 0.024;
      const band = new THREE.Mesh(
        trackGeo(createBeveledExtrude(g.bodyWidth * 0.74, 0.015, 0.051, 0.002)),
        b % 2 === 0 ? tapeAccentMat : tapeMat,
      );
      band.position.set(0, gripBaseY + dy, gripZ + dy * 0.28);
      band.rotation.set(0.28, 0, b % 2 === 0 ? 0.08 : -0.08);
      root.add(band);
    }
  } else {
    // Standard factory ergonomic polymer grip
    const gripGeo = trackGeo(createBeveledExtrude(g.bodyWidth * 0.68, 0.118, 0.046, 0.005));
    const gripMesh = new THREE.Mesh(gripGeo, polymerMat);
    gripMesh.position.set(0, gripBaseY, gripZ);
    gripMesh.rotation.x = 0.28;
    root.add(gripMesh);
  }

  // Trigger Guard Frame + Trigger Blade
  const tgBottom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.006, 0.056)), polymerMat);
  tgBottom.position.set(0, -g.bodyHeight * 0.5 - 0.036, gripZ - 0.048);
  root.add(tgBottom);

  const tgFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.038, 0.006)), polymerMat);
  tgFront.position.set(0, -g.bodyHeight * 0.5 - 0.018, gripZ - 0.074);
  tgFront.rotation.x = -0.22;
  root.add(tgFront);

  const trigger = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.005, 0.026, 0.006)), steelMat);
  trigger.position.set(0, -g.bodyHeight * 0.5 - 0.016, gripZ - 0.042);
  trigger.rotation.x = 0.35;
  root.add(trigger);

  // =========================================================================
  // 5. SCULPTED STOCK (Buffer Tube + Cheek Riser + Rubber Recoil Pad)
  // =========================================================================
  if (g.stockStyle !== 'none' && g.stockStyle !== 'bullpup' && !isLauncher) {
    const stockLen = g.stockStyle === 'folded' ? 0.08 : 0.22;
    const stockStartZ = g.bodyLength * 0.5;

    if (g.stockStyle === 'skeleton') {
      // Twin tubular folding struts + buttplate
      for (const sy of [0.022, -0.028]) {
        const strutGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.008, stockLen, 10));
        strutGeo.rotateX(Math.PI / 2);
        const strut = new THREE.Mesh(strutGeo, gunmetalMat);
        strut.position.set(0, sy, stockStartZ + stockLen * 0.5);
        root.add(strut);
      }
    } else if (g.stockStyle === 'tactical') {
      // Cylindrical buffer tube + sloped SOPMOD tactical buttstock
      const bufGeo = trackGeo(new THREE.CylinderGeometry(0.017, 0.017, stockLen * 0.72, 12));
      bufGeo.rotateX(Math.PI / 2);
      const buf = new THREE.Mesh(bufGeo, gunmetalMat);
      buf.position.set(0, 0.018, stockStartZ + stockLen * 0.36);
      root.add(buf);

      const cheek = new THREE.Mesh(
        trackGeo(createBeveledExtrude(g.bodyWidth * 0.82, g.bodyHeight * 0.92, stockLen * 0.65, 0.006)),
        polymerMat,
      );
      cheek.position.set(0, -0.004, stockStartZ + stockLen * 0.64);
      root.add(cheek);
    } else {
      // Solid contoured stock (wood or sniper chassis with cheek riser)
      const solid = new THREE.Mesh(
        trackGeo(createBeveledExtrude(g.bodyWidth * 0.78, g.bodyHeight * 0.92, stockLen, 0.006)),
        isWood ? accentMat : polymerMat,
      );
      solid.position.set(0, -0.012, stockStartZ + stockLen * 0.48);
      root.add(solid);

      if (isSniper) {
        const riser = new THREE.Mesh(
          trackGeo(createBeveledExtrude(g.bodyWidth * 0.72, 0.022, stockLen * 0.48, 0.004)),
          polymerMat,
        );
        riser.position.set(0, g.bodyHeight * 0.44, stockStartZ + stockLen * 0.5);
        root.add(riser);
      }
    }

    // Ribbed Rubber Buttpad
    const buttpad = new THREE.Mesh(
      trackGeo(createBeveledExtrude(g.bodyWidth * 0.86, g.bodyHeight * 1.18, 0.022, 0.004)),
      polymerMat,
    );
    buttpad.position.set(0, -0.016, stockStartZ + stockLen);
    root.add(buttpad);
  }

  // =========================================================================
  // 6. MAGAZINE (Curved Banana / Drum / LMG Box / Straight Tactical)
  // =========================================================================
  const magMult = attachments.mag === 'extended' ? 1.32 : 1.0;
  const magZ = g.stockStyle === 'bullpup' ? g.bodyLength * 0.34 : -g.bodyLength * 0.14;

  if (attachments.mag === 'drum' || g.magStyle === 'drum') {
    const drumGeo = trackGeo(new THREE.CylinderGeometry(0.064, 0.064, 0.058, 20));
    drumGeo.rotateX(Math.PI / 2);
    const drum = new THREE.Mesh(drumGeo, polymerMat);
    drum.position.set(0, -g.bodyHeight * 0.5 - 0.054, magZ);
    root.add(drum);
    // Drum hub cap
    const hubGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.066, 14));
    hubGeo.rotateX(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, gunmetalMat);
    hub.position.copy(drum.position);
    root.add(hub);
  } else if (g.magStyle === 'box') {
    const boxH = 0.115 * magMult;
    const boxMag = new THREE.Mesh(
      trackGeo(createBeveledExtrude(0.105, boxH, 0.09, 0.005)),
      accentMat,
    );
    boxMag.position.set(0, -g.bodyHeight * 0.5 - boxH * 0.52, magZ);
    root.add(boxMag);
  } else if (g.magStyle !== 'tube' && g.magStyle !== 'rocket') {
    const magH = (g.magStyle === 'pistol' ? 0.088 : 0.155) * magMult;
    const magW = g.bodyWidth * 0.58;
    const magD = g.magStyle === 'straight' ? 0.044 : 0.052;
    if (g.magStyle === 'curved') {
      const curvedGeo = trackGeo(createCurvedMagazine(magW, magH, magD, 0.038 * magMult));
      const magMesh = new THREE.Mesh(curvedGeo, polymerMat);
      magMesh.position.set(0, -g.bodyHeight * 0.44, magZ);
      root.add(magMesh);
    } else {
      const magMesh = new THREE.Mesh(
        trackGeo(createBeveledExtrude(magW, magH, magD, 0.003)),
        polymerMat,
      );
      magMesh.position.set(0, -g.bodyHeight * 0.5 - magH * 0.44, isPistol ? gripZ + 0.01 : magZ);
      if (isPistol) magMesh.rotation.x = 0.28;
      root.add(magMesh);
    }
  }

  // =========================================================================
  // 7. PORTED MUZZLE BRAKE / SUPPRESSOR / FLASH HIDER
  // =========================================================================
  let muzzleEndZ = -g.bodyLength * 0.5 - effectiveBarrelLen;
  if (!isLauncher) {
    if (attachments.muzzle === 'suppressor') {
      const supLen = 0.175;
      const supGeo = trackGeo(new THREE.CylinderGeometry(effectiveBarrelRad * 1.75, effectiveBarrelRad * 1.82, supLen, 16));
      supGeo.rotateX(Math.PI / 2);
      const sup = new THREE.Mesh(supGeo, polymerMat);
      sup.position.set(0, g.bodyHeight * 0.14, muzzleEndZ - supLen * 0.46);
      root.add(sup);

      // Heat-treated mounting collar ring
      const collarGeo = trackGeo(new THREE.CylinderGeometry(effectiveBarrelRad * 1.95, effectiveBarrelRad * 1.95, 0.022, 16));
      collarGeo.rotateX(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, steelMat);
      collar.position.set(0, g.bodyHeight * 0.14, muzzleEndZ - 0.01);
      root.add(collar);
      muzzleEndZ -= supLen * 0.92;
    } else {
      // Tactical Multi-Port Muzzle Brake (always give barrels a detailed muzzle device!)
      const isHeavy = attachments.muzzle === 'compensator' || attachments.muzzle === 'heavy_brake' || isSniper;
      const brakeLen = isHeavy ? 0.068 : 0.044;
      const brakeW = effectiveBarrelRad * (isHeavy ? 3.1 : 2.3);
      const brakeH = effectiveBarrelRad * (isHeavy ? 2.55 : 2.3);
      const brake = new THREE.Mesh(
        trackGeo(createBeveledExtrude(brakeW, brakeH, brakeLen, 0.0025)),
        gunmetalMat,
      );
      brake.position.set(0, g.bodyHeight * 0.14, muzzleEndZ - brakeLen * 0.45);
      root.add(brake);

      // Dark gas baffle ports along sides of muzzle brake
      for (let i = 0; i < (isHeavy ? 3 : 2); i++) {
        const port = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(brakeW + 0.002, brakeH * 0.48, 0.009)),
          cavityMat,
        );
        port.position.set(0, g.bodyHeight * 0.14, muzzleEndZ - 0.014 - i * 0.016);
        root.add(port);
      }
      muzzleEndZ -= brakeLen * 0.9;
    }

    // Dark recessed barrel muzzle bore
    const bore = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(effectiveBarrelRad * 0.72, 12)), cavityMat);
    bore.rotation.y = Math.PI;
    bore.position.set(0, g.bodyHeight * 0.14, muzzleEndZ - 0.002);
    root.add(bore);
  }

  // =========================================================================
  // 8. UNDER-BARREL FOREGRIP / BIPOD
  // =========================================================================
  const gripAttachZ = -g.bodyLength * 0.5 - handguardLen * 0.52;
  if (attachments.grip !== 'none' && !isPistol && !isLauncher) {
    if (attachments.grip === 'angled') {
      const ag = new THREE.Mesh(trackGeo(createBeveledExtrude(0.03, 0.036, 0.1, 0.004)), polymerMat);
      ag.position.set(0, -g.bodyHeight * 0.46 - 0.016, gripAttachZ);
      ag.rotation.x = -0.24;
      root.add(ag);
    } else if (attachments.grip === 'bipod') {
      const mount = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.02, 0.04)), gunmetalMat);
      mount.position.set(0, -g.bodyHeight * 0.46 - 0.008, gripAttachZ - 0.04);
      root.add(mount);
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.007, 0.145, 8)), gunmetalMat);
        leg.position.set(side * 0.034, -g.bodyHeight * 0.46 - 0.056, gripAttachZ - 0.04);
        leg.rotation.z = side * 0.28;
        root.add(leg);
      }
    } else {
      const vgH = attachments.grip === 'stubby' ? 0.068 : 0.105;
      const vg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.017, vgH, 12)), polymerMat);
      vg.position.set(0, -g.bodyHeight * 0.46 - vgH * 0.5, gripAttachZ);
      root.add(vg);
    }
  }

  // =========================================================================
  // 9. GLASS OPTIC ATTACHMENTS & HOODED TRITIUM IRON SIGHTS
  // =========================================================================
  const opticBaseY = g.bodyHeight * 0.5 + 0.016;
  const opticCenterY = g.bodyHeight * 0.5 + 0.044;
  if (attachments.optic === 'red_dot' || attachments.optic === 'holo') {
    const isHolo = attachments.optic === 'holo';
    const w = isHolo ? 0.048 : 0.038;
    const h = isHolo ? 0.044 : 0.035;
    const d = isHolo ? 0.078 : 0.056;
    const z = -0.025;

    // Chamfered QD Rail Mount Base
    const base = new THREE.Mesh(trackGeo(createBeveledExtrude(w, 0.016, d, 0.003)), gunmetalMat);
    base.position.set(0, opticBaseY, z);
    root.add(base);

    // Side Hood Pillars + Top Protective Arch
    for (const s of [-1, 1]) {
      const pillar = new THREE.Mesh(
        trackGeo(createBeveledExtrude(0.0065, h, d * 0.68, 0.0018)),
        polymerMat,
      );
      pillar.position.set(s * (w * 0.44), opticCenterY, z);
      root.add(pillar);
    }
    const topHood = new THREE.Mesh(
      trackGeo(createBeveledExtrude(w, 0.007, d * 0.68, 0.0018)),
      polymerMat,
    );
    topHood.position.set(0, opticCenterY + h * 0.5, z);
    root.add(topHood);

    // Windage & Elevation Turret Knobs
    const knob = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.008, 10)), steelMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(w * 0.52, opticBaseY + 0.01, z);
    root.add(knob);

    // Anti-reflective coated glass window pane
    const glass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w * 0.78, h * 0.84)), lensGlassMat);
    glass.position.set(0, opticCenterY, z - d * 0.14);
    glass.renderOrder = 2;
    root.add(glass);

    // Crisp Glowing Reticle Dot (+ Outer Ring for Holographic!)
    const dot = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.0022, 12)), reticleGlowMat);
    dot.position.set(0, opticCenterY, z - d * 0.12);
    dot.renderOrder = 3;
    root.add(dot);

    if (isHolo) {
      const ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.0072, 0.0086, 20)), reticleGlowMat);
      ring.position.set(0, opticCenterY, z - d * 0.12);
      ring.renderOrder = 3;
      root.add(ring);
    }
  } else if (attachments.optic === 'acog' || attachments.optic === 'sniper_8x' || attachments.optic === 'thermal') {
    const isLong = attachments.optic === 'sniper_8x';
    const tubeLen = isLong ? 0.24 : 0.15;
    const tubeRad = isLong ? 0.019 : 0.017;
    const scopeY = opticCenterY + 0.01;
    const z = -0.025;

    // Twin Scope Mount Rings
    for (const rz of [-tubeLen * 0.26, tubeLen * 0.24]) {
      const mountBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.022, 0.018)), gunmetalMat);
      mountBase.position.set(0, opticBaseY + 0.008, z + rz);
      root.add(mountBase);
      const ringGeo = trackGeo(new THREE.CylinderGeometry(tubeRad * 1.18, tubeRad * 1.18, 0.016, 14));
      ringGeo.rotateX(Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, gunmetalMat);
      ring.position.set(0, scopeY, z + rz);
      root.add(ring);
    }

    // Main Scope Tube
    const bodyGeo = trackGeo(new THREE.CylinderGeometry(tubeRad, tubeRad, tubeLen, 16));
    bodyGeo.rotateX(Math.PI / 2);
    const scopeTube = new THREE.Mesh(bodyGeo, polymerMat);
    scopeTube.position.set(0, scopeY, z);
    root.add(scopeTube);

    // Flared Front Objective Bell
    const objGeo = trackGeo(new THREE.CylinderGeometry(tubeRad * 1.38, tubeRad, 0.055, 16));
    objGeo.rotateX(Math.PI / 2);
    const objBell = new THREE.Mesh(objGeo, polymerMat);
    objBell.position.set(0, scopeY, z - tubeLen * 0.5 - 0.02);
    root.add(objBell);

    // Flared Rear Eyepiece Bell + Ocular Glass Lens
    const eyeGeo = trackGeo(new THREE.CylinderGeometry(tubeRad, tubeRad * 1.24, 0.044, 16));
    eyeGeo.rotateX(Math.PI / 2);
    const eyeBell = new THREE.Mesh(eyeGeo, polymerMat);
    eyeBell.position.set(0, scopeY, z + tubeLen * 0.5 + 0.016);
    root.add(eyeBell);

    const lens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(tubeRad * 1.05, 16)), lensGlassMat);
    lens.position.set(0, scopeY, z + tubeLen * 0.5 + 0.039);
    lens.renderOrder = 2;
    root.add(lens);

    // Top Elevation & Side Windage Turrets
    const topTurret = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.016, 12)), steelMat);
    topTurret.position.set(0, scopeY + tubeRad + 0.006, z);
    root.add(topTurret);

    const sideTurret = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.014, 12)), steelMat);
    sideTurret.rotation.z = Math.PI / 2;
    sideTurret.position.set(tubeRad + 0.005, scopeY, z);
    root.add(sideTurret);
  } else if (!isLauncher) {
    // Hooded Front Sight Post + Rear Diopter with Glowing Tritium Night Dots
    const frontZ = isPistol ? -g.bodyLength * 0.42 : -g.bodyLength * 0.5 - handguardLen * 0.88;
    const frontPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.004, 0.024, 0.007)), gunmetalMat);
    frontPost.position.set(0, opticBaseY + 0.01, frontZ);
    root.add(frontPost);

    const frontDot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0022, 8, 8)), tritiumGreenMat);
    frontDot.position.set(0, opticBaseY + 0.019, frontZ + 0.004);
    root.add(frontDot);

    if (!isPistol) {
      const frontHood = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.013, 0.0024, 8, 16)), gunmetalMat);
      frontHood.position.set(0, opticBaseY + 0.014, frontZ);
      root.add(frontHood);
    }

    const rearZ = g.bodyLength * 0.36;
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.021, 0.012)), gunmetalMat);
      ear.position.set(s * 0.011, opticBaseY + 0.009, rearZ);
      root.add(ear);
      const rDot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0018, 6, 6)), tritiumGreenMat);
      rDot.position.set(s * 0.011, opticBaseY + 0.015, rearZ + 0.007);
      root.add(rDot);
    }
  }

  // =========================================================================
  // 10. GLOVED FIRST-PERSON OPERATOR ARMS & HANDS (FPS Camera Rig Only)
  // =========================================================================
  if (options.showArms) {
    const sleeveMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#23292d'),
        bumpMap: sharedTex.polymerBump,
        bumpScale: 0.008,
        roughness: 0.94,
        metalness: 0.04,
      }),
    );
    const cuffMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#181c20'),
        roughness: 0.9,
        metalness: 0.06,
      }),
    );
    const gloveMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#1a1e24'),
        bumpMap: sharedTex.polymerBump,
        bumpScale: 0.006,
        roughness: 0.86,
        metalness: 0.08,
      }),
    );
    const knuckleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#2e343e'),
        roughness: 0.56,
        metalness: 0.3,
      }),
    );

    const armsGroup = new THREE.Group();
    const yAxis = new THREE.Vector3(0, 1, 0);
    const buildAlignedArm = (
      wrist: THREE.Vector3,
      elbow: THREE.Vector3,
      rWrist: number,
      rElbow: number,
    ) => {
      const dir = new THREE.Vector3().subVectors(elbow, wrist);
      const len = dir.length();
      const mid = new THREE.Vector3().addVectors(wrist, elbow).multiplyScalar(0.5);
      const quat = new THREE.Quaternion().setFromUnitVectors(yAxis, dir.clone().normalize());

      const sleeve = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(rElbow, rWrist, len, 12)),
        sleeveMat,
      );
      sleeve.position.copy(mid);
      sleeve.quaternion.copy(quat);
      armsGroup.add(sleeve);

      // Velcro tactical cuff snug at the wrist
      const cuffPos = new THREE.Vector3().lerpVectors(wrist, elbow, 0.14);
      const cuff = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(rWrist * 1.12, rWrist * 1.06, 0.036, 12)),
        cuffMat,
      );
      cuff.position.copy(cuffPos);
      cuff.quaternion.copy(quat);
      armsGroup.add(cuff);
    };

    // Right Trigger Hand + Forearm (tucked cleanly toward lower-right)
    const rWrist = new THREE.Vector3(0.018, -g.bodyHeight * 0.5 - 0.065, gripZ + 0.032);
    const rElbow = new THREE.Vector3(0.115, -g.bodyHeight * 0.5 - 0.24, gripZ + 0.28);
    buildAlignedArm(rWrist, rElbow, 0.028, 0.04);

    const rPalm = new THREE.Mesh(trackGeo(createBeveledExtrude(0.052, 0.052, 0.066, 0.008)), gloveMat);
    rPalm.position.set(0.01, -g.bodyHeight * 0.5 - 0.05, gripZ + 0.008);
    rPalm.rotation.x = 0.22;
    armsGroup.add(rPalm);

    const rKnuckles = new THREE.Mesh(trackGeo(createBeveledExtrude(0.054, 0.02, 0.022, 0.005)), knuckleMat);
    rKnuckles.position.set(0.022, -g.bodyHeight * 0.5 - 0.04, gripZ - 0.01);
    armsGroup.add(rKnuckles);

    // Left Support Hand + Forearm (anchored snugly onto handguard / underbarrel, exiting cleanly to lower-left)
    const supportZ = isPistol
      ? gripZ - 0.008
      : isLauncher
      ? -0.05
      : -g.bodyLength * 0.5 - handguardLen * 0.34;
    const supportY = isPistol
      ? -g.bodyHeight * 0.5 - 0.056
      : -g.bodyHeight * 0.5 - 0.014;

    const lPalm = new THREE.Mesh(trackGeo(createBeveledExtrude(0.058, 0.044, 0.072, 0.009)), gloveMat);
    lPalm.position.set(isPistol ? -0.014 : -0.016, supportY, supportZ);
    lPalm.rotation.set(0.08, 0.14, -0.22);
    armsGroup.add(lPalm);

    // Gloved C-clamp thumb hugging the side of the handguard
    if (!isPistol) {
      const lThumb = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.01, 0.028, 4, 8)), gloveMat);
      lThumb.rotation.z = Math.PI / 2 - 0.22;
      lThumb.position.set(-g.bodyWidth * 0.52, supportY + 0.032, supportZ - 0.006);
      armsGroup.add(lThumb);
    }

    const lWrist = new THREE.Vector3(-0.036, supportY - 0.016, supportZ + 0.03);
    const lElbow = new THREE.Vector3(-0.26, supportY - 0.21, supportZ + 0.27);
    buildAlignedArm(lWrist, lElbow, 0.028, 0.039);

    root.add(armsGroup);
  }

  // =========================================================================
  // 11. MULTI-PLANE STAR SPRITE MUZZLE FLASH (Additive Blending)
  // =========================================================================
  const muzzleFlashGroup = new THREE.Group();
  const flashMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: sharedTex.muzzleStar,
      color: 0xffd27d,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  // Front star disk (visible head-on and at grazing angles)
  const frontStar = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.24, 0.24)), flashMat);
  muzzleFlashGroup.add(frontStar);

  // Two crossed elongated side flame cones along -Z
  const sidePlaneGeo = trackGeo(new THREE.PlaneGeometry(0.28, 0.13));
  const flameH = new THREE.Mesh(sidePlaneGeo, flashMat);
  flameH.rotation.y = Math.PI / 2;
  flameH.position.z = -0.1;
  muzzleFlashGroup.add(flameH);

  const flameV = new THREE.Mesh(sidePlaneGeo, flashMat);
  flameV.rotation.y = Math.PI / 2;
  flameV.rotation.x = Math.PI / 2;
  flameV.position.z = -0.1;
  muzzleFlashGroup.add(flameV);

  const muzzlePoint = new THREE.Vector3(0, isLauncher ? 0.01 : g.bodyHeight * 0.14, muzzleEndZ - 0.02);
  muzzleFlashGroup.position.copy(muzzlePoint);
  muzzleFlashGroup.visible = false;
  muzzleFlashGroup.name = '__muzzle_flash__';
  root.add(muzzleFlashGroup);

  const ejectionPoint = new THREE.Vector3(g.bodyWidth * 0.62, g.bodyHeight * 0.24, -0.02);

  const modelHandle: BuiltWeaponModel = {
    root,
    muzzlePoint,
    muzzleFlashMesh: muzzleFlashGroup,
    ejectionPoint,
    dispose: () => {
      disposed = true;
      glbDispose?.();
      glbDispose = null;
      geometries.forEach((geo) => geo.dispose());
      materials.forEach((mat) => mat.dispose());
    },
  };

  // If a sculpted 3D weapon GLB exists in manifest (`public/assets/models/weapons/<id>.glb`),
  // mount it cleanly while preserving the muzzle flash and first-person gloved arms!
  let disposed = false;
  let glbDispose: (() => void) | null = null;
  if (typeof window !== 'undefined') {
    const targetLen = Math.max(0.32, g.bodyLength + g.barrelLength + 0.18);
    const camoHex = camo && camo.colorHex ? camo.colorHex : undefined;
    void loadWeaponModelTemplate(weapon.id).then((tpl) => {
      if (disposed || !tpl) return;
      const fitted = createFittedWeaponModelInstance(tpl, targetLen, camoHex, attachments.camo);
      glbDispose = fitted.dispose;
      // Hide procedural gun parts while keeping muzzle flash & arms visible
      for (const child of root.children) {
        if (child === muzzleFlashGroup) continue;
        // Keep arms group (last group added when showArms is true)
        if (options.showArms && child.children.length >= 4 && child.type === 'Group') continue;
        child.visible = false;
      }
      // Measure exact LOCAL bounds BEFORE parenting to root (avoids world-space playerPos.y offset!)
      fitted.group.updateMatrixWorld(true);
      const glbBox = new THREE.Box3().setFromObject(fitted.group);
      if (Number.isFinite(glbBox.max.y) && Number.isFinite(glbBox.max.z)) {
        const railY = glbBox.max.y;
        const frontZ = glbBox.min.z + 0.05;
        const rearZ = Math.min(glbBox.max.z - 0.14, 0.06);

        // Mount real 3D tactical iron sights (rear notch + glowing green tritium front post) onto the GLB top rail
        if (attachments.optic === 'iron') {
          const sightGroup = new THREE.Group();
          const postL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.005, 0.018, 0.014)), gunmetalMat);
          postL.position.set(-0.011, railY + 0.009, rearZ);
          const postR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.005, 0.018, 0.014)), gunmetalMat);
          postR.position.set(0.011, railY + 0.009, rearZ);
          const rearBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.005, 0.016)), gunmetalMat);
          rearBase.position.set(0, railY + 0.002, rearZ);
          const frontPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0036, 0.02, 0.008)), gunmetalMat);
          frontPost.position.set(0, railY + 0.01, frontZ);
          const frontDot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0024, 8, 8)), tritiumGreenMat);
          frontDot.position.set(0, railY + 0.019, frontZ + 0.003);
          const rearDotL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0018, 6, 6)), tritiumGreenMat);
          rearDotL.position.set(-0.011, railY + 0.014, rearZ + 0.007);
          const rearDotR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0018, 6, 6)), tritiumGreenMat);
          rearDotR.position.set(0.011, railY + 0.014, rearZ + 0.007);
          sightGroup.add(postL, postR, rearBase, frontPost, frontDot, rearDotL, rearDotR);
          fitted.group.add(sightGroup);
          // Align camera eye directly down the center of the 3D iron sights!
          modelHandle.adsOffsetY = -(railY + 0.019);
        } else {
          modelHandle.adsOffsetY = -(railY + 0.024);
        }
        modelHandle.adsOffsetZ = -Math.max(0.34, glbBox.max.z + 0.11);
      }

      root.add(fitted.group);
      options.onGlbMounted?.();
    });
  }

  return modelHandle;
}
