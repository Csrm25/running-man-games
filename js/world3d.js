// Running Man 3D Theme Park World Hub (js/world3d.js)
// Lightweight procedural low-poly daytime island/park built with Three.js (zero external GLTF/textures).
// Features: Central R-Plaza, PD Loan/Store kiosk, 4 themed mini-game zones (all 11 games),
// roaming AI R-man NPCs, customized player R-man avatar, virtual thumbstick + tap-to-walk + WASD/Arrows,
// smooth 3D-to-2D projected nameplates with overlap avoidance, walk-up Liquid Glass action pill,
// clean pause/resume render loop so mini-games never compete for GPU, and full 4-language i18n.

import * as THREE from '../vendor/three.module.js?v=20261229d';
import { t, onLangChange } from './i18n.js?v=20261229d';
import { getEquippedCosmetics } from './cosmetics.js?v=20261229d';
import { getLadderState } from './rm-ladder.js?v=20261229d';
import { sound } from './audio.js?v=20261229d';
import { attachWebGLContextHandlers, disposeSceneResources, createPerfController } from './resilience3d.js?v=20261229d';
import {
  applyOutdoorLighting,
  createPBRMaterial,
  getCausticsTexture,
  getEffectiveDPR,
  getShadowMapSize,
  getMaxAnisotropy,
  onQualityChange,
  disposeSceneOnly
} from './textures3d.js?v=20261229d';

const ISLAND_RADIUS = 25.5;
const DEFAULT_SPAWN = { x: 0, z: 5.2, yaw: Math.PI };
const STORAGE_POS_KEY = 'rm_world3d_last_pos_v1';

// Landmark definitions across the 4 themed zones + Central PD Kiosk
const LANDMARKS = [
  {
    id: 'kiosk',
    kind: 'kiosk',
    zoneKey: 'world.zone.plaza',
    x: 0, z: -4.2,
    triggerX: 0, triggerZ: -2.0, triggerR: 2.8,
    collider: { x: 0, z: -4.4, r: 1.8 },
    spawnOffset: { x: 0, z: 2.2 },
    labelY: 3.3,
    emoji: '🛍️',
    accent: '#f59e0b'
  },
  // Poolside Deck (North-West)
  {
    id: 'flyingchair',
    kind: 'game',
    zoneKey: 'world.zone.poolside',
    x: -16.2, z: -10.8,
    triggerX: -13.4, triggerZ: -9.4, triggerR: 3.1,
    collider: { x: -16.2, z: -10.8, r: 2.1 },
    spawnOffset: { x: 2.8, z: 2.2 },
    labelY: 3.4,
    emoji: '🪑',
    accent: '#0ea5e9'
  },
  {
    id: 'waterbomb',
    kind: 'game',
    zoneKey: 'world.zone.poolside',
    x: -11.4, z: -15.6,
    triggerX: -10.6, triggerZ: -12.6, triggerR: 3.2,
    collider: { x: -11.4, z: -15.6, r: 2.1 },
    spawnOffset: { x: 0.9, z: 3.2 },
    labelY: 3.7,
    emoji: '💣',
    accent: '#06b6d4'
  },
  {
    id: 'watergun',
    kind: 'game',
    zoneKey: 'world.zone.poolside',
    x: -6.2, z: -14.8,
    triggerX: -6.0, triggerZ: -11.9, triggerR: 3.0,
    collider: { x: -6.2, z: -14.8, r: 1.9 },
    spawnOffset: { x: 0.5, z: 3.2 },
    labelY: 3.2,
    emoji: '🔫',
    accent: '#38bdf8'
  },
  // Battle Arena (North-East)
  {
    id: 'nametag',
    kind: 'game',
    zoneKey: 'world.zone.arena',
    x: 9.2, z: -14.0,
    triggerX: 8.6, triggerZ: -11.2, triggerR: 3.2,
    collider: { x: 9.2, z: -14.0, r: 2.1 },
    spawnOffset: { x: -0.8, z: 3.4 },
    labelY: 3.5,
    emoji: '🏷️',
    accent: '#ef4444'
  },
  {
    id: 'tugofwar',
    kind: 'game',
    zoneKey: 'world.zone.arena',
    x: 15.2, z: -9.8,
    triggerX: 12.4, triggerZ: -8.8, triggerR: 3.2,
    collider: { x: 15.2, z: -9.8, r: 2.0 },
    spawnOffset: { x: -3.2, z: 1.2 },
    labelY: 3.2,
    emoji: '🪢',
    accent: '#f97316'
  },
  // Variety Stage (South-West)
  {
    id: 'bokbulbok',
    kind: 'game',
    zoneKey: 'world.zone.variety',
    x: -9.6, z: 9.6,
    triggerX: -8.2, triggerZ: 7.4, triggerR: 3.0,
    collider: { x: -9.6, z: 9.6, r: 1.8 },
    spawnOffset: { x: 2.2, z: -2.6 },
    labelY: 3.1,
    emoji: '🥚',
    accent: '#eab308'
  },
  {
    id: 'chamchamcham',
    kind: 'game',
    zoneKey: 'world.zone.variety',
    x: -16.0, z: 6.2,
    triggerX: -13.0, triggerZ: 5.8, triggerR: 3.0,
    collider: { x: -16.0, z: 6.2, r: 1.8 },
    spawnOffset: { x: 3.2, z: -0.5 },
    labelY: 3.2,
    emoji: '🔨',
    accent: '#ec4899'
  },
  {
    id: 'nunchi',
    kind: 'game',
    zoneKey: 'world.zone.variety',
    x: -15.6, z: 13.0,
    triggerX: -12.8, triggerZ: 11.4, triggerR: 3.0,
    collider: { x: -15.6, z: 13.0, r: 1.8 },
    spawnOffset: { x: 3.0, z: -1.8 },
    labelY: 3.3,
    emoji: '👀',
    accent: '#8b5cf6'
  },
  {
    id: 'mouse',
    kind: 'game',
    zoneKey: 'world.zone.variety',
    x: -8.8, z: 16.0,
    triggerX: -7.8, triggerZ: 13.0, triggerR: 3.0,
    collider: { x: -8.8, z: 16.0, r: 1.8 },
    spawnOffset: { x: 1.2, z: -3.2 },
    labelY: 3.1,
    emoji: '🐭',
    accent: '#a855f7'
  },
  // Carnival Pier (South-East)
  {
    id: 'pirate',
    kind: 'game',
    zoneKey: 'world.zone.carnival',
    x: 9.8, z: 10.2,
    triggerX: 8.2, triggerZ: 7.8, triggerR: 3.2,
    collider: { x: 9.8, z: 10.2, r: 2.0 },
    spawnOffset: { x: -2.2, z: -2.6 },
    labelY: 3.6,
    emoji: '🏴‍☠️',
    accent: '#f59e0b'
  },
  {
    id: 'ddakji',
    kind: 'game',
    zoneKey: 'world.zone.carnival',
    x: 16.2, z: 6.4,
    triggerX: 13.2, triggerZ: 5.8, triggerR: 3.0,
    collider: { x: 16.2, z: 6.4, r: 1.7 },
    spawnOffset: { x: -3.2, z: -0.6 },
    labelY: 3.0,
    emoji: '🟦',
    accent: '#2563eb'
  },
  {
    id: 'dart',
    kind: 'game',
    zoneKey: 'world.zone.carnival',
    x: 14.8, z: 13.8,
    triggerX: 12.2, triggerZ: 11.8, triggerR: 3.1,
    collider: { x: 14.8, z: 13.8, r: 1.9 },
    spawnOffset: { x: -2.8, z: -2.2 },
    labelY: 3.5,
    emoji: '🎯',
    accent: '#10b981'
  }
];

const STATIC_COLLIDERS = [
  { x: 0, z: 0, r: 1.75 } // Central R monument
];
LANDMARKS.forEach((lm) => {
  if (lm.collider) STATIC_COLLIDERS.push(lm.collider);
});

const NPC_CONFIGS = [
  {
    id: 'jaesuk',
    nameKey: 'member.jaesuk',
    bubbleKey: 'world.npc.jaesuk',
    color: 0x22c55e,
    capColor: 0x16a34a,
    orbitR: 6.2,
    speed: 0.24,
    phase: 0.2
  },
  {
    id: 'kwangsoo',
    nameKey: 'member.kwangsoo',
    bubbleKey: 'world.npc.kwangsoo',
    color: 0xf59e0b,
    capColor: 0xd97706,
    orbitR: 7.4,
    speed: -0.19,
    phase: 2.4
  },
  {
    id: 'jihyo',
    nameKey: 'member.jihyo',
    bubbleKey: 'world.npc.jihyo',
    color: 0xf43f5e,
    capColor: 0xe11d48,
    orbitR: 5.5,
    speed: 0.21,
    phase: 4.3
  }
];

function prefersReducedMotion() {
  try {
    return typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function saveLastPos(x, z, yaw, lastGameId) {
  try {
    localStorage.setItem(STORAGE_POS_KEY, JSON.stringify({ x, z, yaw, lastGameId: lastGameId || null }));
  } catch {
    // ignore storage errors
  }
}

function loadLastPos() {
  try {
    const raw = localStorage.getItem(STORAGE_POS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return null;
    return p;
  } catch {
    return null;
  }
}

function makeToonMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness !== undefined ? opts.roughness : 0.62,
    metalness: opts.metalness !== undefined ? opts.metalness : 0.06,
    flatShading: true,
    ...opts
  });
}

function createSkyDome() {
  const geo = new THREE.SphereGeometry(120, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x38bdf8) },
      midColor: { value: new THREE.Color(0xbae6fd) },
      bottomColor: { value: new THREE.Color(0xfef3c7) }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.28, h));
        col = mix(col, topColor, smoothstep(0.28, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  return new THREE.Mesh(geo, mat);
}

function createRManAvatar({ bodyColor = 0x3b82f6, accentColor = 0xfacc15, frameColor = 0x38bdf8, isPlayer = false } = {}) {
  const root = new THREE.Group();

  // Floor aura ring (matches cosmetic frame color!)
  const ringGeo = new THREE.RingGeometry(0.46, 0.62, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: frameColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: isPlayer ? 0.85 : 0.35
  });
  const auraRing = new THREE.Mesh(ringGeo, ringMat);
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.04;
  root.add(auraRing);

  // Soft shadow disc under feet
  const shadowMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.52, 16),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.22 })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = makeToonMat(0xfde6c4, { roughness: 0.7 });
  const shirtMat = createPBRMaterial('jerseyFabric', { color: bodyColor, roughness: 0.65, metalness: 0.04 }, { repeatX: 2, repeatY: 2 });
  const shortsMat = makeToonMat(0x1e293b, { roughness: 0.7 });
  const shoeMat = makeToonMat(accentColor, { roughness: 0.48 });

  // Legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.22), shortsMat);
  leftLeg.position.set(-0.15, 0.26, 0);
  const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.32), shoeMat);
  leftShoe.position.set(0, -0.2, 0.05);
  leftLeg.add(leftShoe);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.22), shortsMat);
  rightLeg.position.set(0.15, 0.26, 0);
  const rightShoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.32), shoeMat);
  rightShoe.position.set(0, -0.2, 0.05);
  rightLeg.add(rightShoe);

  bodyGroup.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.36), shirtMat);
  torso.position.y = 0.76;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Iconic back Name Tag with Velcro weave texture!
  const tagBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.28, 0.04),
    createPBRMaterial('velcroNametag', { roughness: 0.78, emissive: frameColor, emissiveIntensity: 0.1 })
  );
  tagBack.position.set(0, 0.78, -0.2);
  bodyGroup.add(tagBack);

  // Front "R" chest badge
  const badgeFront = new THREE.Mesh(
    new THREE.CircleGeometry(0.12, 12),
    new THREE.MeshBasicMaterial({ color: accentColor })
  );
  badgeFront.position.set(0, 0.8, 0.19);
  bodyGroup.add(badgeFront);

  // Arms
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.18), shirtMat);
  leftArm.position.set(-0.42, 0.78, 0);
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), skinMat);
  leftHand.position.set(0, -0.25, 0);
  leftArm.add(leftHand);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.18), shirtMat);
  rightArm.position.set(0.42, 0.78, 0);
  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), skinMat);
  rightHand.position.set(0, -0.25, 0);
  rightArm.add(rightHand);

  bodyGroup.add(leftArm, rightArm);

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.5), skinMat);
  head.position.y = 1.38;
  head.castShadow = true;
  bodyGroup.add(head);

  // Eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.04), eyeMat);
  leftEye.position.set(-0.12, 1.4, 0.25);
  const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.04), eyeMat);
  rightEye.position.set(0.12, 1.4, 0.25);
  bodyGroup.add(leftEye, rightEye);

  // Cheerful rosy cheeks
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.65 });
  const lc = new THREE.Mesh(new THREE.CircleGeometry(0.055, 8), cheekMat);
  lc.position.set(-0.19, 1.3, 0.26);
  const rc = new THREE.Mesh(new THREE.CircleGeometry(0.055, 8), cheekMat);
  rc.position.set(0.19, 1.3, 0.26);
  bodyGroup.add(lc, rc);

  // Sporty cap
  const capMat = makeToonMat(accentColor, { roughness: 0.45 });
  const capTop = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.54), capMat);
  capTop.position.y = 1.71;
  capTop.castShadow = true;
  const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.26), capMat);
  capVisor.position.set(0, 1.64, 0.34);
  bodyGroup.add(capTop, capVisor);

  // Player crown/star marker above cap
  let crownMesh = null;
  if (isPlayer) {
    crownMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      makeToonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.45, roughness: 0.25 })
    );
    crownMesh.position.y = 2.08;
    bodyGroup.add(crownMesh);
  }

  return {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    shirtMat,
    shoeMat,
    capMat,
    ringMat,
    crownMesh,
    setColors(nextBody, nextAccent, nextFrame) {
      if (nextBody != null) shirtMat.color.setHex(nextBody);
      if (nextAccent != null) {
        shoeMat.color.setHex(nextAccent);
        capMat.color.setHex(nextAccent);
      }
      if (nextFrame != null) ringMat.color.setHex(nextFrame);
    }
  };
}

function createRMonument() {
  const group = new THREE.Group();

  // Stepped circular pedestal
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.95, 0.45, 18), makeToonMat(0xe2e8f0));
  base1.position.y = 0.22;
  base1.receiveShadow = true;
  base1.castShadow = true;
  group.add(base1);

  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 0.45, 18), makeToonMat(0xfef9c3));
  base2.position.y = 0.65;
  base2.castShadow = true;
  group.add(base2);

  // Glowing rainbow ring around pedestal
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.58, 0.08, 8, 28),
    makeToonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.5 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.46;
  group.add(ring);

  // Spinning iconic 3D "R"
  const rGroup = new THREE.Group();
  rGroup.position.y = 2.65;

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, 0.45), makeToonMat(0xef4444, { emissive: 0xef4444, emissiveIntensity: 0.15 }));
  spine.position.set(-0.55, 0, 0);
  spine.castShadow = true;

  const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.45), makeToonMat(0xf59e0b, { emissive: 0xf59e0b, emissiveIntensity: 0.15 }));
  topBar.position.set(-0.1, 0.89, 0);
  topBar.castShadow = true;

  const rightLoop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, 0.45), makeToonMat(0x22c55e, { emissive: 0x22c55e, emissiveIntensity: 0.15 }));
  rightLoop.position.set(0.45, 0.45, 0);
  rightLoop.castShadow = true;

  const midBar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.38, 0.45), makeToonMat(0x38bdf8, { emissive: 0x38bdf8, emissiveIntensity: 0.15 }));
  midBar.position.set(-0.1, 0.02, 0);
  midBar.castShadow = true;

  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.32, 0.45), makeToonMat(0x8b5cf6, { emissive: 0x8b5cf6, emissiveIntensity: 0.15 }));
  leg.position.set(0.28, -0.52, 0);
  leg.rotation.z = 0.5;
  leg.castShadow = true;

  rGroup.add(spine, topBar, rightLoop, midBar, leg);
  group.add(rGroup);

  return { group, rGroup, ring };
}

function createTree(x, z, scale = 1, leafColor = 0x22c55e) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, 1.3 * scale, 7), makeToonMat(0x92400e));
  trunk.position.y = 0.65 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95 * scale, 0), makeToonMat(leafColor));
  c1.position.y = 1.65 * scale;
  c1.castShadow = true;
  g.add(c1);

  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68 * scale, 0), makeToonMat(0x4ade80));
  c2.position.set(0.32 * scale, 2.25 * scale, 0.1 * scale);
  g.add(c2);
  return g;
}

function createBalloon(x, y, z, color) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 10), makeToonMat(color, { roughness: 0.3, emissive: color, emissiveIntensity: 0.12 }));
  bulb.scale.set(1, 1.18, 1);
  g.add(bulb);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.9, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  string.position.y = -1.2;
  g.add(string);
  return g;
}

function createFlagPole(x, z, color) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.2, 6), makeToonMat(0xf8fafc));
  pole.position.y = 1.6;
  pole.castShadow = true;
  g.add(pole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.56, 0.06), makeToonMat(color, { roughness: 0.5 }));
  flag.position.set(0.58, 2.82, 0);
  g.add(flag);
  return { group: g, flag };
}

function createLandmarkProp(lm) {
  const g = new THREE.Group();
  g.position.set(lm.x, 0, lm.z);

  if (lm.id === 'kiosk') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.1, 1.8), createPBRMaterial('woodDeck', { color: 0xfef3c7, roughness: 0.78 }, { repeatX: 2, repeatY: 1 }));
    base.position.y = 0.55;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.16, 2.0), createPBRMaterial('woodDeck', { color: 0xf59e0b, roughness: 0.62 }));
    counter.position.y = 1.12;
    g.add(counter);
    [-1.25, 1.25].forEach((px) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 8), createPBRMaterial('brushedMetal', { color: 0xe2e8f0, metalness: 0.75, roughness: 0.3 }));
      p.position.set(px, 1.85, 0.72);
      g.add(p);
    });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.42, 2.3), createPBRMaterial('umbrellaCanvas', { color: 0xfca5a5, roughness: 0.85 }, { repeatX: 2, repeatY: 1 }));
    roof.position.y = 2.62;
    roof.castShadow = true;
    g.add(roof);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.34, 0.16, 2.34), createPBRMaterial('hazardStripe', { roughness: 0.55 }, { repeatX: 3, repeatY: 1 }));
    stripe.position.y = 2.52;
    g.add(stripe);
  } else if (lm.id === 'flyingchair') {
    const pool = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.3, 2.5), createPBRMaterial('poolTile', { roughness: 0.16, metalness: 0.15, emissive: 0x0284c7, emissiveIntensity: 0.22 }, { repeatX: 2, repeatY: 2 }));
    pool.position.set(0, 0.16, -0.4);
    g.add(pool);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.26, 2.8), createPBRMaterial('stonePlaza', { color: 0xf8fafc, roughness: 0.65 }, { repeatX: 2, repeatY: 2 }));
    rim.position.set(0, 0.12, -0.4);
    g.add(rim);
    [-0.9, 0.9].forEach((cx, i) => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.7), makeToonMat(i === 0 ? 0xf43f5e : 0x22c55e));
      seat.position.set(cx, 0.65, 1.05);
      seat.castShadow = true;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.14), makeToonMat(i === 0 ? 0xf43f5e : 0x22c55e));
      back.position.set(cx, 1.0, 1.33);
      g.add(seat, back);
    });
    const duck = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), createPBRMaterial('rubberDuck', { roughness: 0.22 }));
    duck.position.set(0, 0.42, -0.4);
    duck.name = 'anim-bob';
    g.add(duck);
  } else if (lm.id === 'waterbomb') {
    const basin = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.26, 3.0), createPBRMaterial('poolTile', { roughness: 0.14, metalness: 0.18, emissive: 0x0284c7, emissiveIntensity: 0.2 }, { repeatX: 2, repeatY: 2 }));
    basin.position.set(0, 0.13, 0);
    basin.receiveShadow = true;
    g.add(basin);
    const waterTop = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.6), new THREE.MeshStandardMaterial({ map: getCausticsTexture(), transparent: true, opacity: 0.85, roughness: 0.08, metalness: 0.22 }));
    waterTop.rotation.x = -Math.PI / 2;
    waterTop.position.set(0, 0.275, 0);
    g.add(waterTop);
    const metalMat = createPBRMaterial('brushedMetal', { color: 0xe2e8f0, metalness: 0.8, roughness: 0.26 });
    const hazMat = createPBRMaterial('hazardStripe', { roughness: 0.45 }, { repeatX: 3, repeatY: 1 });
    [-1.4, 1.4].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.1, 0.24), metalMat);
      post.position.set(px, 1.55, -0.1);
      post.castShadow = true;
      g.add(post);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.26, 0.34), hazMat);
    beam.position.set(0, 3.0, -0.1);
    beam.castShadow = true;
    g.add(beam);
    const bomb = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 20, 16),
      createPBRMaterial('waterBombLatex', { color: 0x38bdf8, roughness: 0.14, metalness: 0.12, emissive: 0x0ea5e9, emissiveIntensity: 0.22, transparent: true, opacity: 0.94 })
    );
    bomb.position.set(0, 1.95, 0.15);
    bomb.scale.set(1, 1.12, 1);
    bomb.castShadow = true;
    bomb.name = 'anim-bob';
    g.add(bomb);
  } else if (lm.id === 'watergun') {
    const archL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.4, 0.45), makeToonMat(0x0284c7));
    archL.position.set(-1.1, 1.2, 0);
    const archR = archL.clone();
    archR.position.x = 1.1;
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.45, 0.5), makeToonMat(0x38bdf8));
    archTop.position.set(0, 2.35, 0);
    const gun = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 0.35), makeToonMat(0xfacc15));
    gun.position.set(0, 1.25, 0.2);
    gun.rotation.z = 0.28;
    gun.name = 'anim-bob';
    g.add(archL, archR, archTop, gun);
  } else if (lm.id === 'nametag') {
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.95, 0.25, 8), makeToonMat(0x1e293b));
    floor.position.y = 0.12;
    g.add(floor);
    const tag = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.95, 0.22), makeToonMat(0xffffff, { emissive: 0xef4444, emissiveIntensity: 0.15 }));
    tag.position.y = 1.7;
    tag.castShadow = true;
    tag.name = 'anim-spin';
    const border = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.06, 0.14), makeToonMat(0xef4444));
    tag.add(border);
    g.add(tag);
  } else if (lm.id === 'tugofwar') {
    const mat = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.6), makeToonMat(0xfed7aa));
    mat.position.y = 0.07;
    g.add(mat);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.0, 8), makeToonMat(0xb45309));
    rope.rotation.z = Math.PI / 2;
    rope.position.y = 0.72;
    g.add(rope);
    const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.0, 6), makeToonMat(0xef4444));
    pL.position.set(-1.35, 0.5, 0);
    const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.0, 6), makeToonMat(0x2563eb));
    pR.position.set(1.35, 0.5, 0);
    const ribbon = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 4), makeToonMat(0xef4444));
    ribbon.position.set(0, 0.48, 0);
    ribbon.rotation.z = Math.PI;
    ribbon.name = 'anim-bob';
    g.add(pL, pR, ribbon);
  } else if (lm.id === 'bokbulbok') {
    const table = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.15, 0.85, 12), makeToonMat(0xfef08a));
    table.position.y = 0.42;
    table.castShadow = true;
    g.add(table);
    [[-0.5, -0.35], [0.5, -0.35], [0, 0.45]].forEach(([ex, ez], idx) => {
      const egg = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 10),
        makeToonMat(idx === 2 ? 0xfacc15 : 0xfffbeb, { roughness: 0.25 })
      );
      egg.scale.set(0.85, 1.25, 0.85);
      egg.position.set(ex, 1.15, ez);
      egg.name = idx === 2 ? 'anim-bob' : '';
      g.add(egg);
    });
  } else if (lm.id === 'chamchamcham') {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.22, 14), makeToonMat(0xfbcfe8));
    pad.position.y = 0.11;
    g.add(pad);
    const hammer = new THREE.Group();
    hammer.position.y = 1.3;
    hammer.name = 'anim-bob';
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.3, 6), makeToonMat(0xf59e0b));
    handle.position.y = -0.3;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.0, 10), makeToonMat(0xec4899));
    head.rotation.z = Math.PI / 2;
    head.position.y = 0.35;
    hammer.add(handle, head);
    g.add(hammer);
  } else if (lm.id === 'nunchi') {
    const podium = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.85, 1.3), makeToonMat(0x8b5cf6));
    podium.position.y = 0.42;
    podium.castShadow = true;
    g.add(podium);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 12), makeToonMat(0xffffff));
    eye.position.y = 1.55;
    eye.name = 'anim-spin';
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), makeToonMat(0x0f172a));
    pupil.position.z = 0.34;
    eye.add(pupil);
    g.add(eye);
  } else if (lm.id === 'mouse') {
    const cheese = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.4, 0.35, 12), makeToonMat(0xfde047));
    cheese.position.y = 0.18;
    g.add(cheese);
    const mHead = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 12), makeToonMat(0xc084fc));
    mHead.position.y = 1.0;
    mHead.name = 'anim-bob';
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), makeToonMat(0xf9a8d4));
    earL.position.set(-0.55, 0.48, 0);
    const earR = earL.clone();
    earR.position.x = 0.55;
    mHead.add(earL, earR);
    g.add(mHead);
  } else if (lm.id === 'pirate') {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.86, 1.65, 12), makeToonMat(0x92400e));
    barrel.position.y = 0.82;
    barrel.castShadow = true;
    g.add(barrel);
    [0.42, 1.25].forEach((hy) => {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 6, 16), makeToonMat(0x334155));
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = hy;
      g.add(hoop);
    });
    const pirateHead = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), makeToonMat(0xfde6c4));
    pirateHead.position.y = 1.95;
    pirateHead.name = 'anim-bob';
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.65, 4), makeToonMat(0x1e293b));
    hat.position.y = 0.52;
    pirateHead.add(hat);
    g.add(pirateHead);
    // Crossed swords sticking out
    const sw1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 0.08), makeToonMat(0xef4444));
    sw1.position.set(0.95, 1.0, 0);
    sw1.rotation.z = -1.1;
    const sw2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 0.08), makeToonMat(0x38bdf8));
    sw2.position.set(-0.95, 1.0, 0);
    sw2.rotation.z = 1.1;
    g.add(sw1, sw2);
  } else if (lm.id === 'ddakji') {
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 1.5), makeToonMat(0x2563eb));
    t1.position.set(-0.45, 0.22, 0.2);
    t1.rotation.y = 0.35;
    t1.castShadow = true;
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 1.5), makeToonMat(0xef4444));
    t2.position.set(0.42, 0.56, -0.2);
    t2.rotation.set(0.18, -0.25, 0.14);
    t2.name = 'anim-bob';
    t2.castShadow = true;
    g.add(t1, t2);
  } else if (lm.id === 'dart') {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.3, 0.32), makeToonMat(0x78350f));
    stand.position.set(0, 1.15, -0.25);
    g.add(stand);
    const wheel = new THREE.Group();
    wheel.position.set(0, 1.9, 0.05);
    wheel.name = 'anim-wheel';
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.18, 16), makeToonMat(0xf8fafc));
    disc.rotation.x = Math.PI / 2;
    const bull = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), makeToonMat(0xef4444));
    bull.rotation.x = Math.PI / 2;
    const mid = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.14, 6, 16), makeToonMat(0x10b981));
    wheel.add(disc, mid, bull);
    g.add(wheel);
  }

  return g;
}

export function initWorld3D({
  mountEl,
  onEnterGame,
  onOpenStore,
  onOpenLoan,
  onOpenFastTravel
}) {
  if (!mountEl) return null;

  const reducedMotion = prefersReducedMotion();
  const canvasHost = mountEl.querySelector('.world3d-canvas-host') || mountEl;
  const labelLayer = mountEl.querySelector('.world3d-label-layer');
  const actionPill = mountEl.querySelector('.world3d-action-pill');
  const actionTitle = mountEl.querySelector('.world3d-action-title');
  const actionSub = mountEl.querySelector('.world3d-action-sub');
  const actionButtons = mountEl.querySelector('.world3d-action-buttons');
  const joystickEl = mountEl.querySelector('.world3d-joystick');
  const joystickKnob = mountEl.querySelector('.world3d-joystick-knob');
  const hintEl = mountEl.querySelector('.world3d-hint');

  // Renderer (WebGL1/2 safe for iOS 15 Safari)
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    console.error('[world3d] WebGL init failed:', err);
    return null;
  }
  renderer.setPixelRatio(getEffectiveDPR());
  canvasHost.appendChild(renderer.domElement);
  const perfCtrl = createPerfController(renderer, { label: 'Hub' });
  let contextLost = false;
  const detachContext = attachWebGLContextHandlers(renderer, {
    container: canvasHost,
    lostMessage: t('webgl.restoring'),
    onLost: () => { contextLost = true; pause(); },
    onRestored: () => { contextLost = false; syncSize(); try { renderer.render(scene, camera); } catch {} start(); }
  });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 1.6, 0.5, 180);
  camera.position.set(0, 12, 18);

  // Bright sunlit outdoor lighting + PMREM sky reflections + PCFShadowMap (no black sky or deprecation warnings)
  const lightRig = applyOutdoorLighting(scene, renderer, {
    skyRadius: 120,
    fogColor: 0xdbeafe,
    fogNear: 36,
    fogFar: 92,
    sunPos: [18, 28, 16],
    shadowBounds: 26,
    sunIntensity: 1.55,
    hemiIntensity: 1.15,
    rimIntensity: 0.65
  });
  const sun = lightRig.sun;
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 75;
  sun.shadow.bias = -0.0008;

  // Surrounding bright turquoise ocean
  const ocean = new THREE.Mesh(
    new THREE.CircleGeometry(110, 40),
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.22,
      metalness: 0.14,
      emissive: 0x0369a1,
      emissiveIntensity: 0.14,
      map: getCausticsTexture(renderer)
    })
  );
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.55;
  scene.add(ocean);

  // Main island base + sandy beach rim (PBR textures!)
  const beach = new THREE.Mesh(
    new THREE.CylinderGeometry(ISLAND_RADIUS + 2.2, ISLAND_RADIUS + 3.2, 1.0, 36),
    createPBRMaterial('sandBeach', { roughness: 0.9, metalness: 0.02 }, { renderer, repeatX: 6, repeatY: 6 })
  );
  beach.position.y = -0.6;
  beach.receiveShadow = true;
  scene.add(beach);

  const islandGround = new THREE.Mesh(
    new THREE.CylinderGeometry(ISLAND_RADIUS + 0.6, ISLAND_RADIUS + 1.0, 0.5, 36),
    createPBRMaterial('grassPark', { roughness: 0.88, metalness: 0.02 }, { renderer, repeatX: 7, repeatY: 7 })
  );
  islandGround.position.y = -0.25;
  islandGround.receiveShadow = true;
  islandGround.name = 'ground';
  scene.add(islandGround);

  // Central R-Plaza stone disc (PBR pavers!)
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(6.0, 6.2, 0.08, 32),
    createPBRMaterial('stonePlaza', { roughness: 0.72, metalness: 0.04 }, { renderer, repeatX: 4, repeatY: 4 })
  );
  plaza.position.y = 0.02;
  plaza.receiveShadow = true;
  scene.add(plaza);

  const plazaBorder = new THREE.Mesh(
    new THREE.RingGeometry(5.55, 5.92, 32),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
  );
  plazaBorder.rotation.x = -Math.PI / 2;
  plazaBorder.position.y = 0.065;
  scene.add(plazaBorder);

  // Zone decorative floor slabs (high-texture per zone theme!)
  const zonePads = [
    { x: -11.4, z: -13.2, rx: 7.4, rz: 5.4, tex: 'poolTile', color: 0xe0f2fe, rough: 0.28 }, // Poolside
    { x: 12.2, z: -12.0, rx: 6.6, rz: 4.6, tex: 'wetConcrete', color: 0xfecaca, rough: 0.65 },  // Battle Arena
    { x: -12.5, z: 11.4, rx: 6.8, rz: 6.2, tex: 'woodDeck', color: 0xede9fe, rough: 0.75 },  // Variety Stage
    { x: 13.0, z: 10.6, rx: 6.4, rz: 5.8, tex: 'woodDeck', color: 0xfef3c7, rough: 0.72 }    // Carnival Pier
  ];
  zonePads.forEach((zp) => {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1.04, 0.06, 20),
      createPBRMaterial(zp.tex, { color: zp.color, roughness: zp.rough }, { renderer, repeatX: 3, repeatY: 3 })
    );
    pad.scale.set(zp.rx, 1, zp.rz);
    pad.position.set(zp.x, 0.02, zp.z);
    pad.receiveShadow = true;
    scene.add(pad);
  });

  // Radiating stone paths from Central Plaza to the 4 zones
  const pathTargets = [
    [-11.4, -13.2], [12.2, -12.0], [-12.5, 11.4], [13.0, 10.6]
  ];
  pathTargets.forEach(([tx, tz]) => {
    const len = Math.hypot(tx, tz) - 3.0;
    const ang = Math.atan2(tx, tz);
    const path = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.05, len),
      createPBRMaterial('stonePlaza', { color: 0xf1f5f9, roughness: 0.75 }, { renderer, repeatX: 1, repeatY: 4 })
    );
    path.position.set(tx * 0.45, 0.025, tz * 0.45);
    path.rotation.y = ang;
    path.receiveShadow = true;
    scene.add(path);
  });

  // Central spinning rainbow R monument
  const monument = createRMonument();
  scene.add(monument.group);

  // Landmarks, glowing trigger rings & floating 3D props
  const animatedProps = [];
  const triggerRings = new Map();
  LANDMARKS.forEach((lm) => {
    const prop = createLandmarkProp(lm);
    scene.add(prop);
    prop.traverse((child) => {
      if (child.name === 'anim-bob' || child.name === 'anim-spin' || child.name === 'anim-wheel') {
        animatedProps.push({ mesh: child, kind: child.name, baseY: child.position.y, phase: Math.random() * 6.28 });
      }
    });

    const ringColor = new THREE.Color(lm.accent);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(lm.triggerR * 0.56, lm.triggerR * 0.68, 28),
      new THREE.MeshBasicMaterial({
        color: ringColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.62
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(lm.triggerX, 0.06, lm.triggerZ);
    scene.add(ring);
    triggerRings.set(lm.id, ring);
  });

  // Low-poly trees around island perimeter
  const treeCoords = [
    [-21, -2, 1.15, 0x22c55e], [-22, -14, 1.0, 0x16a34a], [-4, -21, 1.2, 0x22c55e],
    [4, -21, 0.95, 0x15803d], [21, -16, 1.1, 0x22c55e], [22, -1, 1.25, 0x16a34a],
    [22, 16, 1.0, 0x22c55e], [3, 21.5, 1.1, 0x16a34a], [-3, 21.5, 0.95, 0x22c55e],
    [-21, 18, 1.15, 0x15803d], [-22, 2, 0.9, 0x4ade80]
  ];
  treeCoords.forEach(([x, z, s, c]) => scene.add(createTree(x, z, s, c)));

  // Floating colorful balloons & waving flags
  const balloons = [
    createBalloon(-5.2, 4.4, -3.5, 0xef4444),
    createBalloon(5.3, 4.9, -3.2, 0x38bdf8),
    createBalloon(-5.4, 4.6, 4.2, 0xfacc15),
    createBalloon(5.6, 4.3, 4.0, 0xec4899)
  ];
  balloons.forEach((b, i) => {
    b.userData.baseY = b.position.y;
    b.userData.phase = i * 1.6;
    scene.add(b);
  });

  const flags = [
    createFlagPole(-6.2, -9.2, 0x0ea5e9),
    createFlagPole(6.2, -9.0, 0xef4444),
    createFlagPole(-6.5, 8.2, 0xa855f7),
    createFlagPole(6.4, 8.5, 0xf59e0b)
  ];
  flags.forEach((f) => scene.add(f.group));

  // Soft drifting clouds
  const clouds = [];
  for (let i = 0; i < 6; i++) {
    const cg = new THREE.Group();
    const cMat = makeToonMat(0xffffff, { roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.25 });
    for (let j = 0; j < 3; j++) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5 + (j === 1 ? 0.6 : 0), 0), cMat);
      puff.position.set((j - 1) * 1.6, j === 1 ? 0.45 : 0, 0);
      puff.scale.set(1.25, 0.72, 0.9);
      cg.add(puff);
    }
    cg.position.set(-34 + i * 14, 15 + (i % 3) * 2.5, -24 + (i % 2) * 32);
    clouds.push(cg);
    scene.add(cg);
  }

  // Player R-man Avatar (reads equipped cosmetics!)
  const playerAvatar = createRManAvatar({ isPlayer: true });
  scene.add(playerAvatar.root);

  function syncAvatarCosmetics() {
    try {
      const eq = getEquippedCosmetics();
      const tintHex = eq?.tint?.hex != null ? eq.tint.hex : 0x2563eb;
      const frameColorStr = eq?.frame?.color || '#38bdf8';
      const frameHex = new THREE.Color(frameColorStr).getHex();
      const accentHex = eq?.tint?.id === 'tint_gold_limited' ? 0xfef08a : 0xfacc15;
      playerAvatar.setColors(tintHex, accentHex, frameHex);
    } catch {
      playerAvatar.setColors(0x2563eb, 0xfacc15, 0x38bdf8);
    }
  }
  syncAvatarCosmetics();

  // Roaming AI R-man NPCs
  const npcs = NPC_CONFIGS.map((cfg) => {
    const av = createRManAvatar({ bodyColor: cfg.color, accentColor: cfg.capColor, frameColor: cfg.color, isPlayer: false });
    scene.add(av.root);
    return { ...cfg, avatar: av, angle: cfg.phase, bubbleTimer: 2 + Math.random() * 4, showBubble: true };
  });

  // Tap-to-walk ground ripple ring
  const rippleMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.46, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0 })
  );
  rippleMesh.rotation.x = -Math.PI / 2;
  rippleMesh.position.y = 0.09;
  scene.add(rippleMesh);
  let rippleAlpha = 0;

  // Lightweight walking dust puff pool
  const dustPool = [];
  for (let i = 0; i < 10; i++) {
    const dm = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.16, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })
    );
    dm.visible = false;
    scene.add(dm);
    dustPool.push({ mesh: dm, life: 0, vy: 0, vx: 0, vz: 0 });
  }
  let dustSpawnTimer = 0;
  let dustCursor = 0;

  function spawnDust(x, z) {
    if (reducedMotion) return;
    const d = dustPool[dustCursor % dustPool.length];
    dustCursor += 1;
    d.life = 0.42;
    d.mesh.visible = true;
    d.mesh.position.set(x + (Math.random() - 0.5) * 0.3, 0.12, z + (Math.random() - 0.5) * 0.3);
    d.mesh.scale.setScalar(0.6);
    d.vy = 0.8 + Math.random() * 0.5;
    d.vx = (Math.random() - 0.5) * 0.5;
    d.vz = (Math.random() - 0.5) * 0.5;
  }

  // Player state
  const savedPos = loadLastPos();
  const player = {
    x: savedPos ? savedPos.x : DEFAULT_SPAWN.x,
    z: savedPos ? savedPos.z : DEFAULT_SPAWN.z,
    yaw: savedPos && Number.isFinite(savedPos.yaw) ? savedPos.yaw : DEFAULT_SPAWN.yaw,
    targetX: null,
    targetZ: null,
    walkCycle: 0,
    moving: false
  };
  playerAvatar.root.position.set(player.x, 0, player.z);
  playerAvatar.root.rotation.y = player.yaw;

  // Controls: Keyboard + Virtual Thumbstick + Tap/Click-to-Walk
  const keys = Object.create(null);
  const stick = { active: false, pointerId: null, dx: 0, dy: 0 };

  function isTypingInInput(target) {
    if (!target) return false;
    const tag = String(target.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
  }

  const onKeyDown = (e) => {
    if (!running || isTypingInInput(e.target)) return;
    const k = e.key.toLowerCase();
    if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k.startsWith('arrow')) {
      keys[k] = true;
      player.targetX = null;
      player.targetZ = null;
    } else if (k === 'enter' || k === ' ') {
      if (activeLandmark && activeLandmark.kind === 'game') {
        e.preventDefault();
        launchLandmarkGame(activeLandmark.id);
      }
    }
  };
  const onKeyUp = (e) => {
    keys[e.key.toLowerCase()] = false;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // Virtual thumbstick handlers
  const STICK_RADIUS = 38;
  function updateStick(clientX, clientY) {
    if (!joystickEl || !joystickKnob) return;
    const rect = joystickEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }
    stick.dx = dx / STICK_RADIUS;
    stick.dy = dy / STICK_RADIUS;
    joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    if (dist > 4) {
      player.targetX = null;
      player.targetZ = null;
    }
  }
  function resetStick() {
    stick.active = false;
    stick.pointerId = null;
    stick.dx = 0;
    stick.dy = 0;
    if (joystickKnob) joystickKnob.style.transform = 'translate(0px, 0px)';
  }
  if (joystickEl) {
    joystickEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      sound.unlockAudio();
      stick.active = true;
      stick.pointerId = e.pointerId;
      joystickEl.setPointerCapture?.(e.pointerId);
      updateStick(e.clientX, e.clientY);
    });
    joystickEl.addEventListener('pointermove', (e) => {
      if (!stick.active || e.pointerId !== stick.pointerId) return;
      updateStick(e.clientX, e.clientY);
    });
    joystickEl.addEventListener('pointerup', resetStick);
    joystickEl.addEventListener('pointercancel', resetStick);
  }

  // Tap/click-to-walk on the ground
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();

  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (!running || e.button > 0) return;
    sound.unlockAudio();
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
      const dist = Math.hypot(hitPoint.x, hitPoint.z);
      const clampedR = Math.min(dist, ISLAND_RADIUS - 1.2);
      const scale = dist > 0.001 ? clampedR / dist : 0;
      player.targetX = hitPoint.x * scale;
      player.targetZ = hitPoint.z * scale;
      rippleMesh.position.set(player.targetX, 0.09, player.targetZ);
      rippleMesh.scale.setScalar(0.6);
      rippleAlpha = 0.95;
    }
  });

  // 3D-to-2D projected floating HTML pills (Landmarks + NPC bubbles)
  const labelEls = new Map();
  const npcBubbleEls = new Map();

  function buildLabels() {
    if (!labelLayer) return;
    labelLayer.innerHTML = '';
    labelEls.clear();
    npcBubbleEls.clear();

    LANDMARKS.forEach((lm) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `world3d-pill${lm.kind === 'kiosk' ? ' is-kiosk' : ''}`;
      btn.style.setProperty('--pill-accent', lm.accent);
      btn.dataset.landmarkId = lm.id;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        sound.unlockAudio();
        sound.playTick();
        // Walk up to the landmark or enter immediately if already close
        const d = Math.hypot(player.x - lm.triggerX, player.z - lm.triggerZ);
        if (d <= lm.triggerR + 1.2) {
          if (lm.kind === 'kiosk') onOpenStore?.();
          else launchLandmarkGame(lm.id);
        } else {
          player.targetX = lm.triggerX;
          player.targetZ = lm.triggerZ;
          rippleMesh.position.set(lm.triggerX, 0.09, lm.triggerZ);
          rippleMesh.scale.setScalar(0.7);
          rippleAlpha = 0.95;
        }
      });
      labelLayer.appendChild(btn);
      labelEls.set(lm.id, btn);
    });

    npcs.forEach((npc) => {
      const b = document.createElement('div');
      b.className = 'world3d-npc-bubble';
      b.setAttribute('aria-hidden', 'true');
      labelLayer.appendChild(b);
      npcBubbleEls.set(npc.id, b);
    });
    refreshLabelTexts();
  }

  function refreshLabelTexts() {
    LANDMARKS.forEach((lm) => {
      const el = labelEls.get(lm.id);
      if (!el) return;
      if (lm.kind === 'kiosk') {
        el.innerHTML = `<span class="w3d-pill-ico">${lm.emoji}</span><span class="w3d-pill-txt">${t('world.kioskTitle')}</span>`;
      } else {
        let bestLevel = 0;
        try { bestLevel = Number(getLadderState(lm.id)?.bestLevel) || 0; } catch { bestLevel = 0; }
        const title = t(`hub.title.${lm.id}`) || lm.id;
        const badge = bestLevel > 0 ? `<span class="w3d-pill-lv">Lv.${bestLevel}</span>` : '';
        el.innerHTML = `<span class="w3d-pill-ico">${lm.emoji}</span><span class="w3d-pill-txt">${title}</span>${badge}`;
      }
    });
    npcs.forEach((npc) => {
      const b = npcBubbleEls.get(npc.id);
      if (!b) return;
      b.textContent = t(npc.bubbleKey);
    });
    if (hintEl) {
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      hintEl.textContent = isTouch ? t('world.hintTouch') : t('world.hintDesktop');
    }
    if (activeLandmark) renderActionPill(activeLandmark, true);
  }

  // Active walk-up Liquid Glass action pill
  let activeLandmark = null;
  function renderActionPill(lm, force = false) {
    if (!actionPill || !actionTitle || !actionSub || !actionButtons) return;
    if (!lm) {
      actionPill.hidden = true;
      return;
    }
    if (!force && actionPill.dataset.landmarkId === lm.id && !actionPill.hidden) return;
    actionPill.dataset.landmarkId = lm.id;
    actionButtons.innerHTML = '';

    if (lm.kind === 'kiosk') {
      actionTitle.textContent = `${lm.emoji} ${t('world.kioskTitle')}`;
      actionSub.textContent = t('world.kioskSub');

      const storeBtn = document.createElement('button');
      storeBtn.type = 'button';
      storeBtn.className = 'world3d-action-btn is-primary';
      storeBtn.textContent = `🛍️ ${t('world.openStoreBtn')}`;
      storeBtn.addEventListener('click', () => {
        sound.unlockAudio();
        sound.playTick();
        onOpenStore?.();
      });

      const loanBtn = document.createElement('button');
      loanBtn.type = 'button';
      loanBtn.className = 'world3d-action-btn is-secondary';
      loanBtn.textContent = `💸 ${t('world.openLoanBtn')}`;
      loanBtn.addEventListener('click', () => {
        sound.unlockAudio();
        sound.playTick();
        onOpenLoan?.();
      });

      actionButtons.appendChild(storeBtn);
      actionButtons.appendChild(loanBtn);
    } else {
      const title = t(`hub.title.${lm.id}`) || lm.id;
      const zone = t(lm.zoneKey);
      actionTitle.textContent = `${lm.emoji} ${title}`;
      actionSub.textContent = zone;

      const enterBtn = document.createElement('button');
      enterBtn.type = 'button';
      enterBtn.className = 'world3d-action-btn is-primary';
      enterBtn.textContent = `▶ ${t('world.enterBtn')}`;
      enterBtn.addEventListener('click', () => {
        sound.unlockAudio();
        sound.playTick();
        launchLandmarkGame(lm.id);
      });
      actionButtons.appendChild(enterBtn);
    }

    actionPill.hidden = false;
  }

  function launchLandmarkGame(gameId) {
    const lm = LANDMARKS.find((l) => l.id === gameId);
    if (lm && lm.spawnOffset) {
      const rx = lm.x + lm.spawnOffset.x;
      const rz = lm.z + lm.spawnOffset.z;
      const ry = Math.atan2(-lm.spawnOffset.x, -lm.spawnOffset.z);
      saveLastPos(rx, rz, ry, gameId);
    } else {
      saveLastPos(player.x, player.z, player.yaw, gameId);
    }
    onEnterGame?.(gameId);
  }

  function resolveCollisions(nx, nz) {
    let x = nx;
    let z = nz;
    // Soft circle collisions against monument, kiosk, and game props
    for (let i = 0; i < STATIC_COLLIDERS.length; i++) {
      const c = STATIC_COLLIDERS[i];
      const dx = x - c.x;
      const dz = z - c.z;
      const minD = c.r + 0.55;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = minD - d;
        x += (dx / d) * push;
        z += (dz / d) * push;
      }
    }
    // Keep inside island boundary
    const r = Math.hypot(x, z);
    const maxR = ISLAND_RADIUS - 0.9;
    if (r > maxR) {
      const s = maxR / r;
      x *= s;
      z *= s;
    }
    return { x, z };
  }

  // Projection helper with simple overlap avoidance
  const projVec = new THREE.Vector3();
  function projectLabels(w, h) {
    const placed = [];
    const items = [];
    LANDMARKS.forEach((lm) => {
      projVec.set(lm.x, lm.labelY, lm.z);
      const dist = projVec.distanceTo(camera.position);
      projVec.project(camera);
      if (projVec.z < -1 || projVec.z > 1) {
        items.push({ id: lm.id, visible: false, dist });
        return;
      }
      const sx = (projVec.x * 0.5 + 0.5) * w;
      const sy = (-projVec.y * 0.5 + 0.5) * h;
      const offscreen = sx < -30 || sx > w + 30 || sy < -20 || sy > h + 20;
      items.push({ id: lm.id, visible: !offscreen && dist < 38, sx, sy, dist });
    });

    items.sort((a, b) => a.dist - b.dist);
    items.forEach((it) => {
      const el = labelEls.get(it.id);
      if (!el) return;
      if (!it.visible) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        return;
      }
      const boxW = w < 520 ? 110 : 138;
      const boxH = 30;
      let sy = it.sy;
      let overlaps = false;
      for (let i = 0; i < placed.length; i++) {
        const p = placed[i];
        if (Math.abs(it.sx - p.x) < (boxW * 0.84) && Math.abs(sy - p.y) < boxH) {
          // Try nudging upward once
          sy = p.y - boxH - 4;
          if (sy < 12) { overlaps = true; break; }
        }
      }
      if (overlaps || sy < 8) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        return;
      }
      placed.push({ x: it.sx, y: sy });
      const clampedX = Math.max(56, Math.min(w - 56, it.sx));
      el.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = it.dist > 28 ? '0.68' : '1';
      el.style.pointerEvents = 'auto';
      el.classList.toggle('is-active', activeLandmark && activeLandmark.id === it.id);
    });

    // NPC tiny speech bubbles (max 2 visible at once to stay clean)
    let shownBubbles = 0;
    npcs.forEach((npc) => {
      const b = npcBubbleEls.get(npc.id);
      if (!b) return;
      if (!npc.showBubble || shownBubbles >= 2) {
        b.style.opacity = '0';
        return;
      }
      projVec.set(npc.avatar.root.position.x, 2.55, npc.avatar.root.position.z);
      const dist = projVec.distanceTo(camera.position);
      projVec.project(camera);
      const sx = (projVec.x * 0.5 + 0.5) * w;
      const sy = (-projVec.y * 0.5 + 0.5) * h;
      if (projVec.z < -1 || projVec.z > 1 || dist > 22 || sx < 40 || sx > w - 40 || sy < 30 || sy > h - 80) {
        b.style.opacity = '0';
        return;
      }
      shownBubbles += 1;
      b.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
      b.style.opacity = '1';
    });
  }

  // HiDPI resize observer
  let viewW = 800;
  let viewH = 500;
  function syncSize() {
    const w = Math.max(1, Math.round(canvasHost.clientWidth || mountEl.clientWidth));
    const h = Math.max(1, Math.round(canvasHost.clientHeight || mountEl.clientHeight));
    if (w <= 2 || h <= 2) return;
    viewW = w;
    viewH = h;
    renderer.setPixelRatio(getEffectiveDPR());
    renderer.setSize(w, h, true);
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.left = '0';
    renderer.domElement.style.top = '0';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
  if (ro) ro.observe(canvasHost);
  window.addEventListener('resize', syncSize);
  const unsubQuality = onQualityChange(() => {
    renderer.setPixelRatio(getEffectiveDPR());
    const s = getShadowMapSize();
    sun.shadow.mapSize.set(s, s);
    sun.shadow.map?.dispose?.();
    sun.shadow.map = null;
    const aniso = getMaxAnisotropy(renderer);
    scene.traverse((obj) => {
      if (obj.material?.map) obj.material.map.anisotropy = aniso;
    });
  });

  // Camera follow helpers
  const camTarget = new THREE.Vector3(player.x, 1.0, player.z);
  const camDesired = new THREE.Vector3();
  const camLookAt = new THREE.Vector3();

  // Render loop with clean pause/resume
  let rafId = null;
  let running = false;
  let lastTime = 0;
  let elapsed = 0;

  function stepFrame(now) {
    if (!running) return;
    rafId = requestAnimationFrame(stepFrame);
    const dt = perfCtrl.tick(now);
    lastTime = now;
    elapsed += dt;

    // 1. Player movement vector
    let mx = 0;
    let mz = 0;
    if (keys.w || keys.arrowup) mz -= 1;
    if (keys.s || keys.arrowdown) mz += 1;
    if (keys.a || keys.arrowleft) mx -= 1;
    if (keys.d || keys.arrowright) mx += 1;
    if (stick.active) {
      mx += stick.dx;
      mz += stick.dy;
    }

    if (mx === 0 && mz === 0 && player.targetX !== null && player.targetZ !== null) {
      const dx = player.targetX - player.x;
      const dz = player.targetZ - player.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.25) {
        player.targetX = null;
        player.targetZ = null;
      } else {
        mx = dx / d;
        mz = dz / d;
      }
    }

    const mag = Math.hypot(mx, mz);
    const speed = 7.4;
    if (mag > 0.06) {
      const clampedMag = Math.min(1, mag);
      const vx = (mx / mag) * speed * clampedMag;
      const vz = (mz / mag) * speed * clampedMag;
      const next = resolveCollisions(player.x + vx * dt, player.z + vz * dt);
      player.x = next.x;
      player.z = next.z;
      const desiredYaw = Math.atan2(vx, vz);
      let diff = desiredYaw - player.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.yaw += diff * (1 - Math.exp(-11 * dt));
      player.moving = true;
      player.walkCycle += dt * (reducedMotion ? 5 : 13) * clampedMag;

      dustSpawnTimer -= dt;
      if (dustSpawnTimer <= 0) {
        spawnDust(player.x, player.z);
        dustSpawnTimer = 0.14;
      }
    } else {
      player.moving = false;
    }

    // Apply avatar transform & walk bounce
    playerAvatar.root.position.set(player.x, 0, player.z);
    playerAvatar.root.rotation.y = player.yaw;
    if (player.moving) {
      const swing = Math.sin(player.walkCycle) * (reducedMotion ? 0.25 : 0.65);
      playerAvatar.leftLeg.rotation.x = swing;
      playerAvatar.rightLeg.rotation.x = -swing;
      playerAvatar.leftArm.rotation.x = -swing * 0.85;
      playerAvatar.rightArm.rotation.x = swing * 0.85;
      playerAvatar.bodyGroup.position.y = reducedMotion ? 0 : Math.abs(Math.sin(player.walkCycle)) * 0.12;
    } else {
      const limbDecay = Math.exp(-12 * dt);
      playerAvatar.leftLeg.rotation.x *= limbDecay;
      playerAvatar.rightLeg.rotation.x *= limbDecay;
      playerAvatar.leftArm.rotation.x *= limbDecay;
      playerAvatar.rightArm.rotation.x *= limbDecay;
      playerAvatar.bodyGroup.position.y = reducedMotion ? 0 : Math.sin(elapsed * 2.6) * 0.03;
    }
    if (playerAvatar.crownMesh) {
      playerAvatar.crownMesh.rotation.y = elapsed * (reducedMotion ? 0.4 : 1.8);
      playerAvatar.crownMesh.position.y = 2.08 + (reducedMotion ? 0 : Math.sin(elapsed * 3.2) * 0.07);
    }

    // 2. Central R monument + ambient animations
    monument.rGroup.rotation.y += dt * (reducedMotion ? 0.22 : 0.85);
    monument.ring.rotation.z = elapsed * (reducedMotion ? 0.1 : 0.5);

    animatedProps.forEach((ap) => {
      if (ap.kind === 'anim-bob') {
        ap.mesh.position.y = ap.baseY + (reducedMotion ? 0 : Math.sin(elapsed * 2.4 + ap.phase) * 0.14);
      } else if (ap.kind === 'anim-spin') {
        ap.mesh.rotation.y += dt * (reducedMotion ? 0.25 : 1.0);
      } else if (ap.kind === 'anim-wheel') {
        ap.mesh.rotation.z += dt * (reducedMotion ? 0.2 : 1.15);
      }
    });

    balloons.forEach((b) => {
      b.position.y = b.userData.baseY + (reducedMotion ? 0 : Math.sin(elapsed * 1.4 + b.userData.phase) * 0.35);
    });
    flags.forEach((f, idx) => {
      f.flag.rotation.y = reducedMotion ? 0 : Math.sin(elapsed * 3.0 + idx) * 0.22;
    });
    clouds.forEach((c, idx) => {
      c.position.x += dt * (reducedMotion ? 0.12 : 0.45 + (idx % 2) * 0.15);
      if (c.position.x > 46) c.position.x = -46;
    });

    // 3. Roaming AI NPCs
    npcs.forEach((npc) => {
      npc.angle += dt * npc.speed;
      const nx = Math.cos(npc.angle) * npc.orbitR;
      const nz = Math.sin(npc.angle) * npc.orbitR;
      const dx = nx - npc.avatar.root.position.x;
      const dz = nz - npc.avatar.root.position.z;
      npc.avatar.root.position.set(nx, 0, nz);
      npc.avatar.root.rotation.y = Math.atan2(dx, dz);
      const ns = Math.sin(elapsed * 6.5 + npc.phase) * (reducedMotion ? 0.15 : 0.42);
      npc.avatar.leftLeg.rotation.x = ns;
      npc.avatar.rightLeg.rotation.x = -ns;
      npc.avatar.leftArm.rotation.x = -ns * 0.7;
      npc.avatar.rightArm.rotation.x = ns * 0.7;
      npc.bubbleTimer -= dt;
      if (npc.bubbleTimer <= 0) {
        npc.showBubble = !npc.showBubble;
        npc.bubbleTimer = npc.showBubble ? 4.2 : 3.4;
      }
    });

    // 4. Ripple & dust FX
    if (rippleAlpha > 0) {
      rippleAlpha = Math.max(0, rippleAlpha - dt * 1.8);
      rippleMesh.material.opacity = rippleAlpha;
      rippleMesh.scale.setScalar(0.6 + (1 - rippleAlpha) * 1.6);
    }
    dustPool.forEach((d) => {
      if (d.life <= 0) return;
      d.life -= dt;
      if (d.life <= 0) {
        d.mesh.visible = false;
        return;
      }
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.material.opacity = Math.max(0, d.life * 1.6);
      d.mesh.scale.setScalar(0.6 + (0.42 - d.life) * 1.8);
    });

    // 5. Walk-up zone detection
    let nearest = null;
    let bestD = Infinity;
    for (let i = 0; i < LANDMARKS.length; i++) {
      const lm = LANDMARKS[i];
      const d = Math.hypot(player.x - lm.triggerX, player.z - lm.triggerZ);
      const ring = triggerRings.get(lm.id);
      if (ring) {
        const inside = d <= lm.triggerR;
        ring.material.opacity = inside ? 0.95 : (0.48 + Math.sin(elapsed * 2.8 + i) * 0.14);
        ring.scale.setScalar(inside ? (1.06 + Math.sin(elapsed * 5) * 0.04) : 1.0);
      }
      if (d <= lm.triggerR && d < bestD) {
        bestD = d;
        nearest = lm;
      }
    }
    if (nearest !== activeLandmark) {
      activeLandmark = nearest;
      renderActionPill(activeLandmark);
    }

    // 6. Smooth third-person follow camera (angled comfortably behind/above)
    const isPortrait = viewW < 640;
    const camHeight = isPortrait ? 13.5 : 11.4;
    const camBack = isPortrait ? 14.8 : 13.0;
    camDesired.set(player.x * 0.92, camHeight, player.z + camBack);
    camTarget.lerp(camDesired, 1 - Math.exp(-4.5 * dt));
    camera.position.copy(camTarget);
    camLookAt.set(player.x * 0.96, 1.15, player.z - 2.2);
    camera.lookAt(camLookAt);

    // 7. Render & project floating nameplates
    renderer.render(scene, camera);
    projectLabels(viewW, viewH);
  }

  function start() {
    if (running || contextLost) return;
    running = true;
    perfCtrl.reset();
    syncSize();
    lastTime = performance.now();
    rafId = requestAnimationFrame(stepFrame);
  }

  function pause() {
    running = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    resetStick();
    Object.keys(keys).forEach((k) => { keys[k] = false; });
  }

  function resume(returnFromGameId = null) {
    if (returnFromGameId) {
      const lm = LANDMARKS.find((l) => l.id === returnFromGameId);
      if (lm && lm.spawnOffset) {
        player.x = lm.x + lm.spawnOffset.x;
        player.z = lm.z + lm.spawnOffset.z;
        player.yaw = Math.atan2(-lm.spawnOffset.x, -lm.spawnOffset.z);
        player.targetX = null;
        player.targetZ = null;
        playerAvatar.root.position.set(player.x, 0, player.z);
        playerAvatar.root.rotation.y = player.yaw;
      }
    }
    syncAvatarCosmetics();
    refreshLabelTexts();
    start();
  }

  function recenter() {
    player.x = DEFAULT_SPAWN.x;
    player.z = DEFAULT_SPAWN.z;
    player.yaw = DEFAULT_SPAWN.yaw;
    player.targetX = null;
    player.targetZ = null;
    saveLastPos(player.x, player.z, player.yaw, null);
    rippleMesh.position.set(player.x, 0.09, player.z);
    rippleAlpha = 0.8;
  }

  function dispose() {
    pause();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('resize', syncSize);
    if (ro) ro.disconnect();
    unsubQuality?.();
    disposeSceneOnly(scene);
    detachContext?.();
    disposeSceneResources(scene, renderer);
  }

  // Expose debug helper only when ?debug=1 is present (matching index.html guard)
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('debug') === '1') {
    window.__rmWorld3D = {
      isRunning: () => running,
      getPlayerPos: () => ({ x: player.x, z: player.z, yaw: player.yaw }),
      getActiveLandmark: () => activeLandmark ? activeLandmark.id : null,
      teleportToLandmark: (id) => {
        const lm = LANDMARKS.find((l) => l.id === id);
        if (!lm) return false;
        player.x = lm.triggerX;
        player.z = lm.triggerZ;
        player.targetX = null;
        player.targetZ = null;
        return true;
      },
      getLandmarkIds: () => LANDMARKS.map((l) => l.id)
    };
  }

  buildLabels();
  onLangChange(refreshLabelTexts);
  start();

  return {
    start,
    pause,
    resume,
    recenter,
    syncAvatarCosmetics,
    refreshLabelTexts,
    dispose,
    isRunning: () => running
  };
}
