// Running Man 3D — Shared Procedural True-3D "R Man" Vinyl Mascot Factory
// Builds glossy soft-vinyl collectible 3D R-man characters with:
// - Oversized high-segment SphereGeometry head wrapped with crisp 1024x512 curved double-stripe "R" CanvasTexture
// - Plump smooth LatheGeometry vinyl torso + optional color-matched Velcro nametag on back (or front)
// - Hierarchical shoulder/elbow/hip/knee pivots, clenched vinyl fist/mitt hands, chunky flat-sole boots
// - MeshPhysicalMaterial clearcoat + shared vinylToy roughnessMap/bumpMap from js/textures3d.js
// - Optional cosmetic accessory hooks (crown / sport visor / star badge) wired to js/cosmetics.js
// - Zero-GC 120Hz delta-time animation controller (idle, run, sit, jump, launch, splash, stun, celebrate, point)

import * as THREE from '../vendor/three.module.js?v=20261230d';
import { getPBRSet, applyTextureSettings, createNametagTexture } from './textures3d.js?v=20261230d';
import { getEquippedCosmetics } from './cosmetics.js?v=20261230d';

export const RMAN_ROYAL_BLUE = 0x247bff;

// Shared lazy caches (tagged so scene-level disposers never wipe shared buffers)
let sharedGeos = null;
const headTexCache = new Map();

function tagSharedGeo(geo) {
  if (geo) {
    geo.userData = geo.userData || {};
    geo.userData.sharedGeometry = true;
  }
  return geo;
}

function tagSharedTex(tex) {
  if (tex) {
    tex.userData = tex.userData || {};
    tex.userData.sharedTexture = true;
  }
  return tex;
}

function toHexNumber(col, fallback = RMAN_ROYAL_BLUE) {
  if (typeof col === 'number' && Number.isFinite(col)) return col & 0xffffff;
  if (typeof col === 'string') {
    const clean = col.trim().replace(/^#/, '');
    const parsed = parseInt(clean, 16);
    if (Number.isFinite(parsed)) return parsed & 0xffffff;
  }
  return fallback;
}

function toHexString(num) {
  return '#' + (num & 0xffffff).toString(16).padStart(6, '0');
}

function darkenHex(hexNum, factor = 0.72) {
  const r = Math.max(0, Math.min(255, Math.round(((hexNum >> 16) & 0xff) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((hexNum >> 8) & 0xff) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((hexNum & 0xff) * factor)));
  return (r << 16) | (g << 8) | b;
}

function brightenHex(hexNum, mixWhite = 0.16) {
  const r = Math.min(255, Math.round(((hexNum >> 16) & 0xff) * (1 - mixWhite) + 255 * mixWhite));
  const g = Math.min(255, Math.round(((hexNum >> 8) & 0xff) * (1 - mixWhite) + 255 * mixWhite));
  const b = Math.min(255, Math.round((hexNum & 0xff) * (1 - mixWhite) + 255 * mixWhite));
  return (r << 16) | (g << 8) | b;
}

function calcLuminance(hexNum) {
  const r = ((hexNum >> 16) & 0xff) / 255;
  const g = ((hexNum >> 8) & 0xff) / 255;
  const b = (hexNum & 0xff) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Smooth plump vinyl bean/pear torso via LatheGeometry (y in [0, 0.56])
function buildTorsoGeometry() {
  const pts = [];
  const steps = 22;
  const h = 0.56;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = bottom hip base, 1 = top neck shoulder
    const y = t * h;
    // Smooth pear profile: plump rounded hips/belly, gently tapering toward shoulders
    let r;
    if (t === 0 || t === 1) {
      r = 0.001;
    } else {
      const cap = Math.sin(t * Math.PI);
      const belly = 0.215 + 0.055 * Math.sin(t * Math.PI * 0.85) + 0.032 * (1 - t);
      r = Math.pow(cap, 0.42) * belly;
    }
    pts.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.computeVertexNormals();
  return tagSharedGeo(geo);
}

// Chunky rounded flat-sole boot upper + separate sole pad (true 3D vinyl toy proportions)
function buildBootSoleGeometry() {
  const shape = new THREE.Shape();
  const w = 0.115;
  const lBack = -0.105;
  const lFront = 0.195;
  shape.moveTo(-w * 0.82, lBack + 0.05);
  shape.quadraticCurveTo(-w * 0.88, lBack, 0, lBack);
  shape.quadraticCurveTo(w * 0.88, lBack, w * 0.82, lBack + 0.05);
  shape.lineTo(w, lFront - 0.09);
  shape.quadraticCurveTo(w * 1.02, lFront, 0, lFront + 0.025);
  shape.quadraticCurveTo(-w * 1.02, lFront, -w, lFront - 0.09);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 4,
    curveSegments: 16
  });
  // Rotate so extrusion lies flat in XZ plane with bottom near y = 0 and toe along +Z
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return tagSharedGeo(geo);
}

function getSharedGeometries() {
  if (sharedGeos) return sharedGeos;

  sharedGeos = {
    // Oversized smooth spherical head (high segment count for crisp clearcoat highlights)
    head: tagSharedGeo(new THREE.SphereGeometry(0.47, 48, 36)),
    neck: tagSharedGeo(new THREE.CylinderGeometry(0.135, 0.175, 0.13, 24)),
    torso: buildTorsoGeometry(),

    // Hierarchical articulated arm pieces
    shoulderCap: tagSharedGeo(new THREE.SphereGeometry(0.088, 18, 14)),
    upperArm: tagSharedGeo(new THREE.CapsuleGeometry(0.082, 0.155, 10, 18)),
    elbowCap: tagSharedGeo(new THREE.SphereGeometry(0.078, 16, 12)),
    forearm: tagSharedGeo(new THREE.CapsuleGeometry(0.076, 0.135, 10, 18)),
    fistMain: tagSharedGeo(new THREE.SphereGeometry(0.108, 20, 16)),
    fistThumb: tagSharedGeo(new THREE.SphereGeometry(0.052, 14, 12)),
    fistKnuckle: tagSharedGeo(new THREE.CapsuleGeometry(0.032, 0.07, 6, 12)),
    pointFinger: tagSharedGeo(new THREE.CapsuleGeometry(0.034, 0.15, 8, 12)),

    // Hierarchical articulated leg & chunky boot pieces
    hipCap: tagSharedGeo(new THREE.SphereGeometry(0.096, 18, 14)),
    thigh: tagSharedGeo(new THREE.CapsuleGeometry(0.092, 0.165, 10, 18)),
    kneeCap: tagSharedGeo(new THREE.SphereGeometry(0.086, 16, 12)),
    shin: tagSharedGeo(new THREE.CapsuleGeometry(0.084, 0.135, 10, 18)),
    bootAnkle: tagSharedGeo(new THREE.CylinderGeometry(0.088, 0.108, 0.12, 20)),
    bootVamp: tagSharedGeo(new THREE.SphereGeometry(0.122, 22, 16)),
    bootToe: tagSharedGeo(new THREE.SphereGeometry(0.114, 22, 16)),
    bootSole: buildBootSoleGeometry(),

    // Nametag curved-look plate
    nametagPlate: tagSharedGeo(new THREE.BoxGeometry(0.32, 0.17, 0.022)),

    // Subtle cosmetic accessories (crown, sport visor cap, chest star badge)
    crownBand: tagSharedGeo(new THREE.CylinderGeometry(0.155, 0.135, 0.075, 20)),
    crownSpike: tagSharedGeo(new THREE.ConeGeometry(0.042, 0.11, 10)),
    crownGem: tagSharedGeo(new THREE.SphereGeometry(0.026, 10, 8)),
    visorBand: tagSharedGeo(new THREE.TorusGeometry(0.42, 0.032, 10, 32)),
    visorBrim: tagSharedGeo(new THREE.CylinderGeometry(0.46, 0.48, 0.026, 24, 1, false, -Math.PI * 0.34, Math.PI * 0.68)),
    badgeDisc: tagSharedGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.024, 18)),
    badgeStar: tagSharedGeo(new THREE.OctahedronGeometry(0.052, 0))
  };

  return sharedGeos;
}

/**
 * Generates and caches a crisp 1024x512 equirectangular CanvasTexture for the spherical head.
 * Draws the iconic double-stripe curved white Running Man "R" emblem centered on +Z (u = 0.25).
 */
function getHeadEmblemTexture(bodyHexNum, emblemColor = '#ffffff', renderer = null) {
  const bodyHexStr = toHexString(bodyHexNum);
  const cacheKey = `${bodyHexStr}|${emblemColor}`;
  if (headTexCache.has(cacheKey)) {
    return headTexCache.get(cacheKey);
  }

  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Rich soft-vinyl spherical color fill with gentle vertical tonal depth (matches reference sheen)
  const topHex = toHexString(brightenHex(bodyHexNum, 0.14));
  const botHex = toHexString(darkenHex(bodyHexNum, 0.82));
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0.0, topHex);
  bgGrad.addColorStop(0.46, bodyHexStr);
  bgGrad.addColorStop(1.0, botHex);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle front vinyl highlight glow behind the R
  const cx = W * 0.25; // u = 0.25 -> +Z front face of Three.js SphereGeometry
  const cy = H * 0.50;
  const frontGlow = ctx.createRadialGradient(cx - 22, cy - 38, 14, cx, cy, 165);
  frontGlow.addColorStop(0, 'rgba(255,255,255,0.16)');
  frontGlow.addColorStop(0.65, 'rgba(255,255,255,0.03)');
  frontGlow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = frontGlow;
  ctx.fillRect(0, 0, W, H);

  // Helper: map normalized emblem coords (nx in [-1, 1], ny in [-1, 1]) to equirectangular pixels
  // Sized compactly on the equator so top & bottom poles stay pure solid mascot color.
  const scaleX = 112;
  const scaleY = 116;
  const pt = (nx, ny) => {
    const py = cy + ny * scaleY;
    const theta = (py / H) * Math.PI;
    const latComp = 1 / Math.max(0.84, Math.sin(theta));
    const px = cx + nx * scaleX * Math.min(1.12, latComp);
    return [px, py];
  };

  // Offscreen layer for crisp double-stripe "R" with clean uniform blue channel gaps
  const rCanvas = document.createElement('canvas');
  rCanvas.width = W;
  rCanvas.height = H;
  const rCtx = rCanvas.getContext('2d');
  rCtx.lineCap = 'round';
  rCtx.lineJoin = 'round';

  // Draw the 4 iconic white curved stripes matching the glossy R-man mascot reference:
  // 1) Outer-left curved stem stripe
  // 2) Inner-left curved stem stripe (parallel, crisp blue gap)
  // 3) Outer-right bowl + kicking R leg
  // 4) Inner-right concentric bowl + parallel kicking R leg
  const drawStripePath = (ctx2d, points, width) => {
    ctx2d.beginPath();
    const p0 = pt(points[0][0], points[0][1]);
    ctx2d.moveTo(p0[0], p0[1]);
    for (let i = 1; i < points.length; i += 3) {
      if (i + 2 < points.length) {
        const c1 = pt(points[i][0], points[i][1]);
        const c2 = pt(points[i + 1][0], points[i + 1][1]);
        const ep = pt(points[i + 2][0], points[i + 2][1]);
        ctx2d.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], ep[0], ep[1]);
      }
    }
    ctx2d.lineWidth = width;
    ctx2d.stroke();
  };

  // Subtle dark hairline outline ONLY on bright yellow/light team colors for effortless readability
  const needsContrastEdge = calcLuminance(bodyHexNum) > 0.68;

  const paintAllStripes = (ctx2d, color, widthBoost) => {
    ctx2d.strokeStyle = color;

    // 1. Outer-left sweeping stem (curves upward toward top center)
    drawStripePath(ctx2d, [
      [-0.64, 0.42],
      [-0.66, 0.02], [-0.46, -0.52], [-0.14, -0.78]
    ], 31 + widthBoost);

    // 2. Inner-left sweeping stem (parallel curve to right of outer stem)
    drawStripePath(ctx2d, [
      [-0.31, 0.48],
      [-0.36, 0.05], [-0.21, -0.45], [0.02, -0.78]
    ], 31 + widthBoost);

    // 3. Outer-right bowl curving around to waist, then kicking down-right
    drawStripePath(ctx2d, [
      [0.14, -0.78],
      [0.64, -0.72], [0.76, -0.20], [0.27, 0.06],
      [0.42, 0.28], [0.54, 0.50], [0.64, 0.68]
    ], 31 + widthBoost);

    // 4. Inner-right concentric bowl curving inward to waist, then kicking down-right parallel to outer leg
    drawStripePath(ctx2d, [
      [0.09, -0.56],
      [0.44, -0.52], [0.47, -0.18], [0.02, -0.02],
      [0.17, 0.24], [0.28, 0.52], [0.36, 0.76]
    ], 30 + widthBoost);
  };

  if (needsContrastEdge) {
    paintAllStripes(rCtx, 'rgba(15, 23, 42, 0.26)', 10);
  }
  paintAllStripes(rCtx, emblemColor, 0);

  // Carve crisp rounded flat-cut ends at top & bottom of the parallel stripes (matches toy print precision)
  rCtx.globalCompositeOperation = 'destination-out';
  rCtx.strokeStyle = 'rgba(0,0,0,1)';
  rCtx.lineCap = 'round';
  // Clean channel between stem 1 & stem 2
  drawStripePath(rCtx, [
    [-0.475, 0.52],
    [-0.51, 0.04], [-0.34, -0.50], [-0.06, -0.86]
  ], 13);
  // Clean channel between outer R and inner R bowl+leg
  drawStripePath(rCtx, [
    [0.11, -0.67],
    [0.54, -0.63], [0.62, -0.19], [0.145, 0.02],
    [0.30, 0.26], [0.41, 0.52], [0.51, 0.80]
  ], 13);
  // Clean separation notch between left stems and right bowl top
  drawStripePath(rCtx, [
    [0.09, -0.92],
    [0.05, -0.78], [0.02, -0.68], [-0.02, -0.54]
  ], 11);

  rCtx.globalCompositeOperation = 'source-over';

  // Composite crisp emblem onto glossy vinyl sphere map
  ctx.drawImage(rCanvas, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  applyTextureSettings(tex, {
    renderer,
    repeatX: 1,
    repeatY: 1,
    srgb: true,
    wrap: THREE.ClampToEdgeWrapping
  });
  tagSharedTex(tex);
  headTexCache.set(cacheKey, tex);
  return tex;
}

function getPointDirCode(dir) {
  if (dir === 'left') return 1;
  if (dir === 'right') return 2;
  if (dir === 'up') return 3;
  if (dir === 'down') return 4;
  return 0;
}

/**
 * Builds a complete true-3D procedural glossy vinyl "R Man" character.
 *
 * @param {object} [opts]
 * @param {number|string} [opts.color=0x247bff] Main glossy vinyl body/head color (default iconic royal blue)
 * @param {string} [opts.emblemColor='#ffffff'] Head "R" emblem color
 * @param {number|string} [opts.accentColor=0xfacc15] Accent color for accessories / trim
 * @param {string} [opts.nametagText=''] Optional Velcro nametag text (e.g., player or member name)
 * @param {string} [opts.nametagColor] Optional border accent hex for Velcro nametag
 * @param {'back'|'front'|'both'|'none'} [opts.nametagSide='back'] Where to mount optional Velcro nametag
 * @param {boolean} [opts.useCosmetics=false] Auto-apply equipped cosmetics from js/cosmetics.js (crown/visor/badge)
 * @param {object|null} [opts.cosmetics=null] Explicit cosmetics object ({ title, frame, tint })
 * @param {number} [opts.scale=1] Uniform character scale (canonical height ~1.92 units at scale=1)
 * @param {boolean} [opts.castShadow=true] Enable castShadow on character meshes
 * @param {boolean} [opts.receiveShadow=false] Enable receiveShadow on character meshes
 * @param {boolean} [opts.lockHead=false] If true, update() skips headGroup.rotation so caller can drive it
 * @param {THREE.WebGLRenderer|null} [opts.renderer=null] Optional renderer for max texture anisotropy
 */
export function createRManCharacter(opts = {}) {
  const {
    color = RMAN_ROYAL_BLUE,
    emblemColor = '#ffffff',
    accentColor = 0xfacc15,
    nametagText = '',
    nametagColor = null,
    nametagSide = 'back',
    useCosmetics = false,
    cosmetics = null,
    scale = 1,
    castShadow = true,
    receiveShadow = false,
    lockHead = false,
    renderer = null
  } = opts;

  const geos = getSharedGeometries();
  const vinylPBR = getPBRSet('vinylToy', { renderer, repeatX: 2, repeatY: 2 });
  if (vinylPBR) {
    tagSharedTex(vinylPBR.map);
    tagSharedTex(vinylPBR.roughnessMap);
    tagSharedTex(vinylPBR.bumpMap);
    tagSharedTex(vinylPBR.normalMap);
  }

  let curBodyHex = toHexNumber(color, RMAN_ROYAL_BLUE);
  let curEmblemColor = emblemColor || '#ffffff';
  let curAccentHex = toHexNumber(accentColor, 0xfacc15);

  // Glossy soft-vinyl MeshPhysicalMaterial (crisp clearcoat + micro-sheen roughnessMap)
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: curBodyHex,
    roughness: 0.92,
    roughnessMap: vinylPBR ? vinylPBR.roughnessMap : null,
    bumpMap: vinylPBR ? vinylPBR.bumpMap : null,
    bumpScale: 0.003,
    metalness: 0.03,
    clearcoat: 0.94,
    clearcoatRoughness: 0.09,
    reflectivity: 0.82,
    envMapIntensity: 1.18
  });

  const headTex = getHeadEmblemTexture(curBodyHex, curEmblemColor, renderer);
  const headMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: headTex,
    roughness: 0.88,
    roughnessMap: vinylPBR ? vinylPBR.roughnessMap : null,
    bumpMap: vinylPBR ? vinylPBR.bumpMap : null,
    bumpScale: 0.0025,
    metalness: 0.03,
    clearcoat: 0.96,
    clearcoatRoughness: 0.08,
    reflectivity: 0.85,
    envMapIntensity: 1.22
  });

  const soleMat = new THREE.MeshPhysicalMaterial({
    color: darkenHex(curBodyHex, 0.7),
    roughness: 0.42,
    metalness: 0.04,
    clearcoat: 0.48,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.9
  });

  const applyShadowFlags = (mesh) => {
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  };

  // ==================== Root & Body Hierarchy ====================
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  // bodyGroup moves vertically for bounce/breathing and leans during run/stun
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // pelvis/torso pivot sits at hip height (~0.52 above ground so boots rest flat at y = 0)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.46, 0);
  bodyGroup.add(torsoGroup);

  const torsoMesh = applyShadowFlags(new THREE.Mesh(geos.torso, bodyMat));
  torsoMesh.position.set(0, 0, 0);
  torsoGroup.add(torsoMesh);

  // Optional Velcro Nametag(s)
  let nametagTex = null;
  let nametagMat = null;
  let backNametagMesh = null;
  let frontNametagMesh = null;

  function updateNametag(label, accentHexStr) {
    if (!label || nametagSide === 'none') {
      if (backNametagMesh) backNametagMesh.visible = false;
      if (frontNametagMesh) frontNametagMesh.visible = false;
      return;
    }
    const borderHex = accentHexStr || nametagColor || toHexString(curBodyHex);
    const nextTex = createNametagTexture(label, borderHex, renderer);
    if (!nametagMat) {
      nametagMat = new THREE.MeshStandardMaterial({
        map: nextTex,
        roughness: 0.74,
        metalness: 0.02
      });
    } else {
      const prev = nametagTex;
      nametagMat.map = nextTex;
      nametagMat.needsUpdate = true;
      if (prev && prev !== nextTex && !prev.userData?.sharedTexture) {
        prev.dispose();
      }
    }
    nametagTex = nextTex;

    if ((nametagSide === 'back' || nametagSide === 'both') && !backNametagMesh) {
      backNametagMesh = applyShadowFlags(new THREE.Mesh(geos.nametagPlate, nametagMat));
      backNametagMesh.position.set(0, 0.30, -0.232);
      backNametagMesh.rotation.y = Math.PI;
      torsoGroup.add(backNametagMesh);
    }
    if ((nametagSide === 'front' || nametagSide === 'both') && !frontNametagMesh) {
      frontNametagMesh = applyShadowFlags(new THREE.Mesh(geos.nametagPlate, nametagMat));
      frontNametagMesh.position.set(0, 0.30, 0.236);
      torsoGroup.add(frontNametagMesh);
    }
    if (backNametagMesh) backNametagMesh.visible = (nametagSide === 'back' || nametagSide === 'both');
    if (frontNametagMesh) frontNametagMesh.visible = (nametagSide === 'front' || nametagSide === 'both');
  }

  if (nametagText && nametagSide !== 'none') {
    updateNametag(nametagText, nametagColor || toHexString(curBodyHex));
  }

  // ==================== Neck & Oversized Spherical Head ====================
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 0.54, 0);
  torsoGroup.add(neckGroup);

  const neckMesh = applyShadowFlags(new THREE.Mesh(geos.neck, bodyMat));
  neckMesh.position.set(0, 0.02, 0);
  neckGroup.add(neckMesh);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.44, 0.01);
  neckGroup.add(headGroup);

  const headMesh = applyShadowFlags(new THREE.Mesh(geos.head, headMat));
  // Subtle vinyl toy plumpness (slightly wider horizontally, true sphere look)
  headMesh.scale.set(1.03, 0.99, 1.0);
  headGroup.add(headMesh);

  // ==================== Optional Cosmetic Accessories ====================
  const accessoryMat = new THREE.MeshPhysicalMaterial({
    color: curAccentHex,
    emissive: darkenHex(curAccentHex, 0.28),
    emissiveIntensity: 0.24,
    roughness: 0.22,
    metalness: 0.65,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1
  });
  const accessoryGemMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.4,
    roughness: 0.12,
    metalness: 0.15,
    clearcoat: 1.0
  });

  // 1) Glossy mini Crown on top of head
  const crownGroup = new THREE.Group();
  crownGroup.position.set(0, 0.46, 0.01);
  crownGroup.rotation.z = -0.10;
  crownGroup.visible = false;
  const crownBand = applyShadowFlags(new THREE.Mesh(geos.crownBand, accessoryMat));
  crownGroup.add(crownBand);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spike = applyShadowFlags(new THREE.Mesh(geos.crownSpike, accessoryMat));
    spike.position.set(Math.cos(a) * 0.132, 0.072, Math.sin(a) * 0.132);
    crownGroup.add(spike);
    const gem = new THREE.Mesh(geos.crownGem, accessoryGemMat);
    gem.position.set(Math.cos(a) * 0.132, 0.132, Math.sin(a) * 0.132);
    crownGroup.add(gem);
  }
  headGroup.add(crownGroup);

  // 2) Sleek Sport Visor Cap
  const visorGroup = new THREE.Group();
  visorGroup.position.set(0, 0.25, 0.02);
  visorGroup.rotation.x = -0.16;
  visorGroup.visible = false;
  const visorBand = applyShadowFlags(new THREE.Mesh(geos.visorBand, accessoryMat));
  visorBand.rotation.x = Math.PI / 2;
  const visorBrim = applyShadowFlags(new THREE.Mesh(geos.visorBrim, accessoryMat));
  visorBrim.position.set(0, -0.02, 0.09);
  visorBrim.rotation.y = Math.PI;
  visorGroup.add(visorBand, visorBrim);
  headGroup.add(visorGroup);

  // 3) Subtle Chest Emblem Star Badge
  const badgeGroup = new THREE.Group();
  badgeGroup.position.set(0.11, 0.37, 0.22);
  badgeGroup.rotation.y = 0.28;
  badgeGroup.visible = false;
  const badgeDisc = applyShadowFlags(new THREE.Mesh(geos.badgeDisc, accessoryMat));
  badgeDisc.rotation.x = Math.PI / 2;
  const badgeStar = new THREE.Mesh(geos.badgeStar, accessoryGemMat);
  badgeStar.position.set(0, 0, 0.022);
  badgeGroup.add(badgeDisc, badgeStar);
  torsoGroup.add(badgeGroup);

  function applyCosmetics(eqOverride) {
    let eq = eqOverride;
    if (!eq) {
      try {
        eq = getEquippedCosmetics();
      } catch {
        eq = null;
      }
    }
    if (!eq) {
      crownGroup.visible = false;
      visorGroup.visible = false;
      badgeGroup.visible = false;
      return;
    }

    const frameId = eq.frame?.id || '';
    const tintId = eq.tint?.id || '';
    const frameHex = eq.frame?.color ? toHexNumber(eq.frame.color, 0x38bdf8) : 0x38bdf8;
    const tintHex = eq.tint?.hex != null ? toHexNumber(eq.tint.hex, curAccentHex) : null;

    // Show mini crown for gold crown / pool gold frames or gold limited tint
    const showCrown = frameId === 'frame_gold_crown' || frameId === 'frame_pool_gold' || tintId === 'tint_gold_limited';
    // Show sleek visor for neon/aqua/splash frames when crown isn't active
    const showVisor = !showCrown && (frameId === 'frame_neon_purple' || frameId === 'frame_splash_cyan' || frameId === 'frame_aqua_splash');
    // Show star badge whenever any non-default tint or non-rookie title is equipped
    const showBadge = Boolean(tintHex != null || (eq.title?.id && eq.title.id !== 'title_rookie'));

    const accColor = showCrown ? (frameId === 'frame_pool_gold' ? 0xfbbf24 : 0xfacc15) : (tintHex != null ? tintHex : frameHex);
    curAccentHex = accColor;
    accessoryMat.color.setHex(accColor);
    accessoryMat.emissive.setHex(darkenHex(accColor, 0.28));
    accessoryGemMat.color.setHex(tintHex != null ? tintHex : frameHex);
    accessoryGemMat.emissive.setHex(darkenHex(tintHex != null ? tintHex : frameHex, 0.35));

    crownGroup.visible = showCrown;
    visorGroup.visible = showVisor;
    badgeGroup.visible = showBadge;
  }

  // ==================== Hierarchical Articulated Arms ====================
  let rightPointFinger = null;

  function buildArm(side) {
    // side: -1 = left, +1 = right
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.225, 0.43, 0);
    torsoGroup.add(shoulder);

    const sCap = applyShadowFlags(new THREE.Mesh(geos.shoulderCap, bodyMat));
    shoulder.add(sCap);

    const upper = applyShadowFlags(new THREE.Mesh(geos.upperArm, bodyMat));
    upper.position.set(0, -0.105, 0);
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.21, 0);
    shoulder.add(elbow);

    const eCap = applyShadowFlags(new THREE.Mesh(geos.elbowCap, bodyMat));
    elbow.add(eCap);

    const forearm = applyShadowFlags(new THREE.Mesh(geos.forearm, bodyMat));
    forearm.position.set(0, -0.095, 0);
    elbow.add(forearm);

    // Chunky rounded clenched-fist / mitt hand (matches vinyl mascot silhouette)
    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.205, 0.015);
    elbow.add(handGroup);

    const fist = applyShadowFlags(new THREE.Mesh(geos.fistMain, bodyMat));
    fist.scale.set(1.06, 0.96, 1.04);
    handGroup.add(fist);

    const thumb = applyShadowFlags(new THREE.Mesh(geos.fistThumb, bodyMat));
    thumb.position.set(-side * 0.072, 0.042, 0.056);
    thumb.scale.set(0.95, 1.12, 0.95);
    handGroup.add(thumb);

    const knuckle = applyShadowFlags(new THREE.Mesh(geos.fistKnuckle, bodyMat));
    knuckle.rotation.z = Math.PI / 2;
    knuckle.position.set(0, -0.042, 0.068);
    handGroup.add(knuckle);

    if (side > 0) {
      rightPointFinger = applyShadowFlags(new THREE.Mesh(geos.pointFinger, bodyMat));
      rightPointFinger.position.set(0, -0.11, 0.02);
      rightPointFinger.visible = false;
      handGroup.add(rightPointFinger);
    }

    return { shoulder, elbow, handGroup };
  }

  const leftArmRig = buildArm(-1);
  const rightArmRig = buildArm(1);

  // ==================== Hierarchical Articulated Legs & Chunky Boots ====================
  function buildLeg(side) {
    // side: -1 = left, +1 = right
    const hip = new THREE.Group();
    hip.position.set(side * 0.135, 0.47, 0);
    bodyGroup.add(hip);

    const hCap = applyShadowFlags(new THREE.Mesh(geos.hipCap, bodyMat));
    hip.add(hCap);

    const thigh = applyShadowFlags(new THREE.Mesh(geos.thigh, bodyMat));
    thigh.position.set(0, -0.115, 0);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.225, 0);
    hip.add(knee);

    const kCap = applyShadowFlags(new THREE.Mesh(geos.kneeCap, bodyMat));
    knee.add(kCap);

    const shin = applyShadowFlags(new THREE.Mesh(geos.shin, bodyMat));
    shin.position.set(0, -0.095, 0);
    knee.add(shin);

    // Chunky rounded flat-sole vinyl boot (sole bottom aligns cleanly to y = 0 in standing pose)
    const bootGroup = new THREE.Group();
    bootGroup.position.set(0, -0.195, 0.02);
    knee.add(bootGroup);

    const ankle = applyShadowFlags(new THREE.Mesh(geos.bootAnkle, bodyMat));
    ankle.position.set(0, 0.02, -0.015);
    bootGroup.add(ankle);

    const vamp = applyShadowFlags(new THREE.Mesh(geos.bootVamp, bodyMat));
    vamp.scale.set(0.98, 0.72, 1.32);
    vamp.position.set(0, -0.015, 0.045);
    bootGroup.add(vamp);

    const toe = applyShadowFlags(new THREE.Mesh(geos.bootToe, bodyMat));
    toe.scale.set(1.02, 0.72, 1.08);
    toe.position.set(0, -0.018, 0.118);
    bootGroup.add(toe);

    const sole = applyShadowFlags(new THREE.Mesh(geos.bootSole, soleMat));
    sole.position.set(0, -0.036, 0.012);
    bootGroup.add(sole);

    return { hip, knee, bootGroup };
  }

  const leftLegRig = buildLeg(-1);
  const rightLegRig = buildLeg(1);

  if (useCosmetics || cosmetics) {
    applyCosmetics(cosmetics);
  }

  // ==================== Zero-GC 120Hz Delta-Time Animation Controller ====================
  let phase = 0;
  let stateElapsed = 0;
  let lastState = 'idle';
  let moveSpeed = 1.0;
  let jitterAmount = 0;
  let pointDirCode = 0; // 0:center, 1:left, 2:right, 3:up, 4:down
  let reducedMotion = false;
  let headLocked = Boolean(lockHead);

  // Scalar helper: smooth exponential approach (zero allocations, 60/120/240Hz invariant)
  function damp(cur, target, rate, dt) {
    return cur + (target - cur) * (1 - Math.exp(-rate * dt));
  }

  function update(dt, animState = 'idle') {
    const stepDt = Math.min(0.05, Math.max(0.0001, Number(dt) || 0.016));
    const st = animState || 'idle';
    if (st !== lastState) {
      lastState = st;
      stateElapsed = 0;
    }
    stateElapsed += stepDt;
    const motionMul = reducedMotion ? 0.32 : 1.0;

    // Target pose scalars (zero objects allocated!)
    let bodyY = 0;
    let bodyRotX = 0;
    let bodyRotY = 0;
    let bodyRotZ = 0;
    let torsoScaleY = 1;

    let headRotX = 0;
    let headRotY = 0;
    let headRotZ = 0;

    let lShX = 0;
    let lShZ = 0.24;
    let lElX = -0.22;

    let rShX = 0;
    let rShZ = -0.24;
    let rElX = -0.22;

    let lHipX = 0;
    let lHipZ = 0;
    let lKneeX = 0;

    let rHipX = 0;
    let rHipZ = 0;
    let rKneeX = 0;

    let rate = 14;
    let showPointFinger = false;

    if (st === 'run') {
      phase += stepDt * (8.6 * moveSpeed);
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      const bounce = Math.abs(s);

      bodyY = bounce * 0.13 * motionMul;
      bodyRotX = 0.22 * motionMul;
      bodyRotY = s * 0.14 * motionMul;
      bodyRotZ = -s * 0.05 * motionMul;
      headRotX = -0.15 * motionMul;
      headRotY = -s * 0.08 * motionMul;

      // Heroic Running Man sprint stride (opposite arms & legs + bent elbows/knees)
      lHipX = s * 0.88 * motionMul;
      rHipX = -s * 0.88 * motionMul;
      lKneeX = Math.max(0.08, (c * 0.62 + 0.45)) * motionMul;
      rKneeX = Math.max(0.08, (-c * 0.62 + 0.45)) * motionMul;

      lShX = -s * 0.96 * motionMul;
      rShX = s * 0.96 * motionMul;
      lShZ = -0.24;
      rShZ = 0.24;
      lElX = (-0.98 - Math.max(0, -s) * 0.45) * motionMul;
      rElX = (-0.98 - Math.max(0, s) * 0.45) * motionMul;
      rate = 20;
    } else if (st === 'sit') {
      phase += stepDt * 2.5;
      const breath = Math.sin(phase) * motionMul;
      bodyY = -0.22 + breath * 0.018;
      torsoScaleY = 1 + breath * 0.018;
      bodyRotX = -0.06;
      headRotX = breath * 0.03;

      // Legs bent cleanly forward over chair seat
      lHipX = -1.32;
      rHipX = -1.32;
      lHipZ = -0.08;
      rHipZ = 0.08;
      lKneeX = 1.28;
      rKneeX = 1.28;

      // Arms resting comfortably forward near armrests
      lShX = -0.52;
      rShX = -0.52;
      lShZ = -0.22;
      rShZ = 0.22;
      lElX = -0.68;
      rElX = -0.68;
      rate = 14;
    } else if (st === 'jump' || st === 'launch') {
      phase += stepDt * 18.5;
      const flail = Math.sin(phase) * motionMul;
      const flailB = Math.cos(phase * 1.17) * motionMul;

      bodyY = 0.08 * motionMul;
      bodyRotX = -0.24 * motionMul;
      bodyRotZ = flail * 0.14;
      headRotX = -0.22 * motionMul;
      headRotZ = flailB * 0.18;

      // Ragdoll-ish airborne panic flail!
      lShX = -2.35 + flail * 0.45;
      rShX = -2.35 - flail * 0.45;
      lShZ = -0.58 - flailB * 0.24;
      rShZ = 0.58 + flailB * 0.24;
      lElX = -0.45 + Math.abs(flail) * 0.35;
      rElX = -0.45 + Math.abs(flailB) * 0.35;

      lHipX = -0.58 + flail * 0.62;
      rHipX = -0.58 - flail * 0.62;
      lHipZ = -0.22;
      rHipZ = 0.22;
      lKneeX = 0.72 + flailB * 0.42;
      rKneeX = 0.72 - flailB * 0.42;
      rate = 24;
    } else if (st === 'splash' || st === 'stun') {
      phase += stepDt * 26.0;
      const shiver = Math.sin(phase) * motionMul;
      const shiver2 = Math.cos(phase * 0.75) * motionMul;

      bodyY = -0.04 + Math.abs(shiver2) * 0.05;
      torsoScaleY = 0.94 + Math.abs(shiver) * 0.08;
      bodyRotX = -0.14 * motionMul;
      bodyRotZ = shiver * 0.13;
      headRotX = -0.18 * motionMul;
      headRotZ = -shiver * 0.20;

      // Flailing arms & shivering knees on water bomb / raw egg hit!
      lShX = -1.72 + shiver * 0.48;
      rShX = -1.72 - shiver * 0.48;
      lShZ = -0.68 - shiver2 * 0.24;
      rShZ = 0.68 + shiver2 * 0.24;
      lElX = -0.95 + shiver * 0.35;
      rElX = -0.95 - shiver * 0.35;

      lHipX = -0.22 + shiver * 0.08;
      rHipX = -0.22 - shiver * 0.08;
      lKneeX = 0.44;
      rKneeX = 0.44;
      rate = 26;
    } else if (st === 'celebrate') {
      phase += stepDt * 8.2;
      const hop = Math.abs(Math.sin(phase)) * motionMul;
      const sway = Math.sin(phase * 0.5) * motionMul;

      bodyY = hop * 0.24;
      torsoScaleY = 1 + hop * 0.05;
      bodyRotZ = sway * 0.09;
      headRotZ = -sway * 0.14;
      headRotX = -0.08 * motionMul;

      // Both arms raised high in celebratory V cheer
      lShX = -2.62 + hop * 0.28;
      rShX = -2.62 + hop * 0.28;
      lShZ = -0.45 - sway * 0.10;
      rShZ = 0.45 + sway * 0.10;
      lElX = -0.32 - hop * 0.26;
      rElX = -0.32 - hop * 0.26;

      lHipX = -hop * 0.25;
      rHipX = -hop * 0.25;
      lKneeX = hop * 0.42;
      rKneeX = hop * 0.42;
      rate = 18;
    } else if (st === 'point') {
      phase += stepDt * 3.8;
      const pulse = Math.sin(phase) * motionMul;
      showPointFinger = true;

      bodyY = pulse * 0.025;
      bodyRotX = 0.06;
      // Aim right arm dynamically according to pointDirCode
      if (pointDirCode === 1) {
        // left
        bodyRotY = 0.22;
        rShX = -1.45;
        rShZ = -0.32;
        rElX = -0.18;
      } else if (pointDirCode === 2) {
        // right
        bodyRotY = -0.22;
        rShX = -1.45;
        rShZ = 0.68;
        rElX = -0.18;
      } else if (pointDirCode === 3) {
        // up
        bodyRotX = -0.06;
        rShX = -2.42;
        rShZ = 0.20;
        rElX = -0.15;
      } else if (pointDirCode === 4) {
        // down
        bodyRotX = 0.14;
        rShX = -0.68;
        rShZ = 0.18;
        rElX = -0.18;
      } else {
        // center forward
        rShX = -1.48;
        rShZ = 0.12;
        rElX = -0.16;
      }

      // Left arm poised outward on hip
      lShX = 0.16;
      lShZ = -0.34;
      lElX = -0.85;
      rate = 20;
    } else {
      // 'idle' — gentle vinyl toy breathing & lively subtle sway (arms clear of torso)
      phase += stepDt * 2.6;
      const breath = Math.sin(phase) * motionMul;
      bodyY = breath * 0.024;
      torsoScaleY = 1 + breath * 0.022;
      headRotX = breath * 0.032;
      headRotZ = Math.sin(phase * 0.5) * 0.028 * motionMul;

      lShX = -breath * 0.06;
      rShX = breath * 0.06;
      lShZ = -0.20 - breath * 0.03;
      rShZ = 0.20 + breath * 0.03;
      lElX = -0.22;
      rElX = -0.22;
      rate = 12;
    }

    // Optional nervous bluffer / suspense jitter overlay (zero allocation)
    if (jitterAmount > 0.001) {
      const j = Math.sin((phase + stateElapsed * 16) * 2.4) * jitterAmount * motionMul;
      bodyRotZ += j * 0.14;
      headRotZ -= j * 0.10;
    }

    // Apply smooth damped transforms
    bodyGroup.position.y = damp(bodyGroup.position.y, bodyY, rate, stepDt);
    torsoGroup.rotation.x = damp(torsoGroup.rotation.x, bodyRotX, rate, stepDt);
    torsoGroup.rotation.y = damp(torsoGroup.rotation.y, bodyRotY, rate, stepDt);
    torsoGroup.rotation.z = damp(torsoGroup.rotation.z, bodyRotZ, rate, stepDt);
    torsoGroup.scale.y = damp(torsoGroup.scale.y, torsoScaleY, rate, stepDt);

    if (!headLocked) {
      headGroup.rotation.x = damp(headGroup.rotation.x, headRotX, rate, stepDt);
      headGroup.rotation.y = damp(headGroup.rotation.y, headRotY, rate, stepDt);
      headGroup.rotation.z = damp(headGroup.rotation.z, headRotZ, rate, stepDt);
    }

    leftArmRig.shoulder.rotation.x = damp(leftArmRig.shoulder.rotation.x, lShX, rate, stepDt);
    leftArmRig.shoulder.rotation.z = damp(leftArmRig.shoulder.rotation.z, lShZ, rate, stepDt);
    leftArmRig.elbow.rotation.x = damp(leftArmRig.elbow.rotation.x, lElX, rate, stepDt);

    rightArmRig.shoulder.rotation.x = damp(rightArmRig.shoulder.rotation.x, rShX, rate, stepDt);
    rightArmRig.shoulder.rotation.z = damp(rightArmRig.shoulder.rotation.z, rShZ, rate, stepDt);
    rightArmRig.elbow.rotation.x = damp(rightArmRig.elbow.rotation.x, rElX, rate, stepDt);

    if (rightPointFinger) {
      rightPointFinger.visible = showPointFinger;
    }

    leftLegRig.hip.rotation.x = damp(leftLegRig.hip.rotation.x, lHipX, rate, stepDt);
    leftLegRig.hip.rotation.z = damp(leftLegRig.hip.rotation.z, lHipZ, rate, stepDt);
    leftLegRig.knee.rotation.x = damp(leftLegRig.knee.rotation.x, lKneeX, rate, stepDt);

    rightLegRig.hip.rotation.x = damp(rightLegRig.hip.rotation.x, rHipX, rate, stepDt);
    rightLegRig.hip.rotation.z = damp(rightLegRig.hip.rotation.z, rHipZ, rate, stepDt);
    rightLegRig.knee.rotation.x = damp(rightLegRig.knee.rotation.x, rKneeX, rate, stepDt);

    // Gentle sparkle rotate on crown if visible
    if (crownGroup.visible && !reducedMotion) {
      crownGroup.rotation.y += stepDt * 0.65;
    }
  }

  function setColors(nextBodyColor, nextAccentColor, nextEmblemColor) {
    if (nextBodyColor != null) {
      const hex = toHexNumber(nextBodyColor, curBodyHex);
      if (hex !== curBodyHex || (nextEmblemColor && nextEmblemColor !== curEmblemColor)) {
        curBodyHex = hex;
        if (nextEmblemColor) curEmblemColor = nextEmblemColor;
        bodyMat.color.setHex(curBodyHex);
        soleMat.color.setHex(darkenHex(curBodyHex, 0.7));
        const nextHeadTex = getHeadEmblemTexture(curBodyHex, curEmblemColor, renderer);
        headMat.map = nextHeadTex;
        headMat.needsUpdate = true;
      }
    }
    if (nextAccentColor != null) {
      curAccentHex = toHexNumber(nextAccentColor, curAccentHex);
      accessoryMat.color.setHex(curAccentHex);
      accessoryMat.emissive.setHex(darkenHex(curAccentHex, 0.28));
    }
  }

  function dispose() {
    // Only dispose per-instance materials and dynamic nametag texture; preserve shared geometries & cached head/vinyl textures
    bodyMat.dispose();
    headMat.dispose();
    soleMat.dispose();
    accessoryMat.dispose();
    accessoryGemMat.dispose();
    if (nametagMat) nametagMat.dispose();
    if (nametagTex && !nametagTex.userData?.sharedTexture) {
      nametagTex.dispose();
      nametagTex = null;
    }
  }

  return {
    root,
    bodyGroup,
    torsoGroup,
    neckGroup,
    headGroup,
    headMesh,
    leftShoulder: leftArmRig.shoulder,
    rightShoulder: rightArmRig.shoulder,
    leftElbow: leftArmRig.elbow,
    rightElbow: rightArmRig.elbow,
    leftHand: leftArmRig.handGroup,
    rightHand: rightArmRig.handGroup,
    leftHip: leftLegRig.hip,
    rightHip: rightLegRig.hip,
    leftKnee: leftLegRig.knee,
    rightKnee: rightLegRig.knee,
    materials: {
      body: bodyMat,
      head: headMat,
      sole: soleMat,
      accessory: accessoryMat
    },
    accessories: {
      crown: crownGroup,
      visor: visorGroup,
      badge: badgeGroup
    },
    update,
    setColors,
    setNametag: updateNametag,
    applyCosmetics,
    setSpeed(s) {
      moveSpeed = Math.max(0.2, Math.min(2.5, Number(s) || 1.0));
    },
    setJitter(amt) {
      jitterAmount = Math.max(0, Number(amt) || 0);
    },
    setPointDirection(dir) {
      pointDirCode = getPointDirCode(dir);
    },
    setReducedMotion(flag) {
      reducedMotion = Boolean(flag);
    },
    setHeadLocked(flag) {
      headLocked = Boolean(flag);
    },
    dispose
  };
}

/**
 * Optional full-app teardown to free shared procedural geometries & head emblem textures.
 */
export function disposeSharedRManCache() {
  if (sharedGeos) {
    Object.keys(sharedGeos).forEach((k) => {
      const g = sharedGeos[k];
      if (g && typeof g.dispose === 'function') g.dispose();
    });
    sharedGeos = null;
  }
  headTexCache.forEach((tex) => {
    if (tex && typeof tex.dispose === 'function') tex.dispose();
  });
  headTexCache.clear();
}
