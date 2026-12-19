import { t } from './i18n.js?v=20261220bk';
// Real-Time 3D Rigid-Body & Elastic Paper Physics Simulation for Ddakji (딱지치기)
// Zero DOM/Three.js dependencies for deterministic unit testing and mobile performance.

export const TILE_W = 1.4;
export const TILE_H = 0.115;
export const TILE_D = 1.4;
export const HALF_W = TILE_W * 0.5;
export const HALF_H = TILE_H * 0.5;
export const HALF_D = TILE_D * 0.5;

export const GRAVITY = -28.0;
export const FIXED_DT = 1 / 240;
export const ARENA_RADIUS = 3.55;

export const OPPONENT_PROFILES = {
  sukjin: {
    get name() { return t('member.sukjin'); },
    mass: 0.78,
    friction: 0.44,
    staticFriction: 0.60,
    restitution: 0.12,
    flexibility: 1.25,
    get weightLabel() { return t('dd.wSukjin'); }
  },
  jaesuk: {
    get name() { return t('member.jaesuk'); },
    mass: 1.0,
    friction: 0.50,
    staticFriction: 0.66,
    restitution: 0.10,
    flexibility: 1.0,
    get weightLabel() { return t('dd.wJaesuk'); }
  },
  jongkook: {
    get name() { return t('member.jongkook'); },
    mass: 1.26,
    friction: 0.60,
    staticFriction: 0.76,
    restitution: 0.08,
    flexibility: 0.72,
    get weightLabel() { return t('dd.wJongkook'); }
  }
};

// Precomputed 8 slab corners + 4 mid-edge points for OBB-vs-OBB & floor contact detection
const LOCAL_CORNERS = [
  [-HALF_W, -HALF_H, -HALF_D],
  [HALF_W, -HALF_H, -HALF_D],
  [-HALF_W, -HALF_H, HALF_D],
  [HALF_W, -HALF_H, HALF_D],
  [-HALF_W, HALF_H, -HALF_D],
  [HALF_W, HALF_H, -HALF_D],
  [-HALF_W, HALF_H, HALF_D],
  [HALF_W, HALF_H, HALF_D]
];

const LOCAL_OBB_SAMPLES = [
  ...LOCAL_CORNERS,
  [HALF_W * 0.94, -HALF_H, 0],
  [-HALF_W * 0.94, -HALF_H, 0],
  [0, -HALF_H, HALF_D * 0.94],
  [0, -HALF_H, -HALF_D * 0.94],
  [0, -HALF_H, 0],
  [HALF_W * 0.94, HALF_H, 0],
  [-HALF_W * 0.94, HALF_H, 0],
  [0, HALF_H, HALF_D * 0.94],
  [0, HALF_H, -HALF_D * 0.94],
  [0, HALF_H, 0],
  [HALF_W, 0, 0],
  [-HALF_W, 0, 0],
  [0, 0, HALF_D],
  [0, 0, -HALF_D]
];

function computeInvInertia(mass) {
  const ix = (mass / 12) * (TILE_H * TILE_H + TILE_D * TILE_D);
  const iy = (mass / 12) * (TILE_W * TILE_W + TILE_D * TILE_D);
  const iz = (mass / 12) * (TILE_W * TILE_W + TILE_H * TILE_H);
  return { x: 1 / ix, y: 1 / iy, z: 1 / iz };
}

function normalizeQuat(q) {
  const len = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  q.x /= len;
  q.y /= len;
  q.z /= len;
  q.w /= len;
}

// Rotates vector (vx, vy, vz) by unit quaternion q -> writes into `out`
function rotateVecByQuat(vx, vy, vz, q, out) {
  const ix = q.w * vx + q.y * vz - q.z * vy;
  const iy = q.w * vy + q.z * vx - q.x * vz;
  const iz = q.w * vz + q.x * vy - q.y * vx;
  const iw = -q.x * vx - q.y * vy - q.z * vz;

  out.x = ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y;
  out.y = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z;
  out.z = iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x;
}

// Inverse rotation (world -> body local) using conjugate quaternion (-x, -y, -z, w)
function rotateVecByInvQuat(vx, vy, vz, q, out) {
  const qx = -q.x;
  const qy = -q.y;
  const qz = -q.z;
  const qw = q.w;
  const ix = qw * vx + qy * vz - qz * vy;
  const iy = qw * vy + qz * vx - qx * vz;
  const iz = qw * vz + qx * vy - qy * vx;
  const iw = -qx * vx - qy * vy - qz * vz;

  out.x = ix * qw + iw * -qx + iy * -qz - iz * -qy;
  out.y = iy * qw + iw * -qy + iz * -qx - ix * -qz;
  out.z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
}

function setQuatFromAxisAngle(ax, ay, az, angle, out) {
  const half = angle * 0.5;
  const s = Math.sin(half);
  out.x = ax * s;
  out.y = ay * s;
  out.z = az * s;
  out.w = Math.cos(half);
  normalizeQuat(out);
}

// Converts world torque/impulse cross product into angular velocity change using rotated inertia tensor I^-1 = R * I_local^-1 * R^T
function applyAngularImpulse(body, tx, ty, tz) {
  const tmpLocal = _vA;
  rotateVecByInvQuat(tx, ty, tz, body.quat, tmpLocal);
  tmpLocal.x *= body.invInertiaLocal.x;
  tmpLocal.y *= body.invInertiaLocal.y;
  tmpLocal.z *= body.invInertiaLocal.z;
  const tmpWorld = _vB;
  rotateVecByQuat(tmpLocal.x, tmpLocal.y, tmpLocal.z, body.quat, tmpWorld);
  body.angVel.x += tmpWorld.x;
  body.angVel.y += tmpWorld.y;
  body.angVel.z += tmpWorld.z;
}

function applyPointImpulse(body, jx, jy, jz, rx, ry, rz) {
  body.vel.x += jx * body.invMass;
  body.vel.y += jy * body.invMass;
  body.vel.z += jz * body.invMass;

  // Torque impulse τ = r × J
  const tx = ry * jz - rz * jy;
  const ty = rz * jx - rx * jz;
  const tz = rx * jy - ry * jx;
  applyAngularImpulse(body, tx, ty, tz);
}

function getEffectivePointInvMass(body, rx, ry, rz, nx, ny, nz) {
  // Effective inverse mass along direction n: invM + (I^-1 (r × n)) · (r × n)
  const cx = ry * nz - rz * ny;
  const cy = rz * nx - rx * nz;
  const cz = rx * ny - ry * nx;

  const localC = _vA;
  rotateVecByInvQuat(cx, cy, cz, body.quat, localC);
  const wSq =
    localC.x * localC.x * body.invInertiaLocal.x +
    localC.y * localC.y * body.invInertiaLocal.y +
    localC.z * localC.z * body.invInertiaLocal.z;
  return body.invMass + wSq;
}

export function getBodyUpY(body) {
  // Local (0, 1, 0) rotated by unit quaternion -> Y component = 1 - 2*(qx^2 + qz^2)
  const q = body.quat;
  return 1 - 2 * (q.x * q.x + q.z * q.z);
}

export function classifyAimZone(aimX, aimZ, enemyPos) {
  const dx = aimX - (enemyPos?.x || 0);
  const dz = aimZ - (enemyPos?.z || 0);
  const dist = Math.hypot(dx, dz);
  if (dist < 0.30) {
    return { dist, zone: 'center', label: t('dd.zoneCenter'), colorHex: 0xf59e0b };
  }
  if (dist <= 0.96) {
    return { dist, zone: 'sweet', label: t('dd.zoneSweet'), colorHex: 0x20c078 };
  }
  if (dist <= 1.30) {
    return { dist, zone: 'outer', label: t('dd.zoneOuter'), colorHex: 0xfcc419 };
  }
  return { dist, zone: 'miss', label: t('dd.zoneMiss'), colorHex: 0xef3b42 };
}

// Reusable scratch vectors for zero-GC mobile stepping
const _vA = { x: 0, y: 0, z: 0 };
const _vB = { x: 0, y: 0, z: 0 };
const _vC = { x: 0, y: 0, z: 0 };
const _vD = { x: 0, y: 0, z: 0 };
const _qTmp = { x: 0, y: 0, z: 0, w: 1 };

export function createTileBody(opts = {}) {
  const mass = opts.mass ?? 1.0;
  return {
    id: opts.id || 'tile',
    active: opts.active ?? true,
    pos: { x: opts.x ?? 0, y: opts.y ?? HALF_H, z: opts.z ?? 0 },
    vel: { x: 0, y: 0, z: 0 },
    quat: { x: 0, y: 0, z: 0, w: 1 },
    angVel: { x: 0, y: 0, z: 0 },
    mass,
    invMass: 1 / mass,
    invInertiaLocal: computeInvInertia(mass),
    restitution: opts.restitution ?? 0.22,
    friction: opts.friction ?? 0.48,
    staticFriction: opts.staticFriction ?? 0.64,
    flexibility: opts.flexibility ?? 1.0,
    bend: 0,
    bendVel: 0,
    bendAxisX: 1,
    bendAxisZ: 0,
    flapFlutter: 0
  };
}

export function createDdakjiWorld() {
  let currentProfile = OPPONENT_PROFILES.jaesuk;
  const enemy = createTileBody({ id: 'enemy', ...currentProfile });
  const attacker = createTileBody({
    id: 'attacker',
    mass: 1.02,
    restitution: 0.24,
    friction: 0.46,
    staticFriction: 0.60,
    flexibility: 1.0,
    active: false
  });

  let accumulator = 0;
  let throwActive = false;
  let elapsedThrowTime = 0;
  let settleTimer = 0;
  let maxTiltDeg = 0;
  let tileCollided = false;
  let airWedgeApplied = false;
  let enemyCrease = 0; // accumulates subtle fold softening across hard hits in a round

  let activeThrow = {
    aimX: 0.65,
    aimZ: 0.12,
    effectiveForce: 0.85,
    throwAngleDeg: 12,
    timingMult: 1.0
  };

  function resetBodyPhysics(body, profile, x = 0, y = HALF_H, z = 0, active = true) {
    body.active = active;
    body.mass = profile.mass;
    body.invMass = 1 / profile.mass;
    body.invInertiaLocal = computeInvInertia(profile.mass);
    body.restitution = profile.restitution;
    body.friction = profile.friction;
    body.staticFriction = profile.staticFriction;
    body.flexibility = profile.flexibility;
    body.pos.x = x;
    body.pos.y = y;
    body.pos.z = z;
    body.vel.x = 0;
    body.vel.y = 0;
    body.vel.z = 0;
    body.quat.x = 0;
    body.quat.y = 0;
    body.quat.z = 0;
    body.quat.w = 1;
    body.angVel.x = 0;
    body.angVel.y = 0;
    body.angVel.z = 0;
    body.bend = 0;
    body.bendVel = 0;
    body.bendAxisX = 1;
    body.bendAxisZ = 0;
    body.flapFlutter = 0;
  }

  function resetRound(opponentKey = 'jaesuk') {
    currentProfile = OPPONENT_PROFILES[opponentKey] || OPPONENT_PROFILES.jaesuk;
    resetBodyPhysics(enemy, currentProfile, 0, HALF_H, 0, true);
    resetBodyPhysics(
      attacker,
      {
        mass: 1.02,
        restitution: 0.24,
        friction: 0.46,
        staticFriction: 0.60,
        flexibility: 1.0
      },
      0,
      2.6,
      0,
      false
    );
    accumulator = 0;
    throwActive = false;
    elapsedThrowTime = 0;
    settleTimer = 0;
    maxTiltDeg = 0;
    tileCollided = false;
    airWedgeApplied = false;
    airWedgePendingSpeed = 0;
    enemyCrease = 0;
  }

  function launchThrow({
    aimX = 0.65,
    aimZ = 0.12,
    throwPower = 0.85,
    chargePct = 82,
    throwAngleDeg = 12
  } = {}) {
    const pSlider = Math.max(0.4, Math.min(1.0, Number(throwPower) || 0.85));
    const cPct = Math.max(0, Math.min(100, Number(chargePct) || 0));
    const angDeg = Math.max(-20, Math.min(25, Number(throwAngleDeg) || 0));

    // Wrist-snap timing window: peaking cleanly around 74..90%
    let timingMult = 0.72 + (cPct / 100) * 0.30;
    if (cPct >= 74 && cPct <= 90) {
      timingMult = 1.18;
    } else if (cPct >= 62 && cPct < 74) {
      timingMult = 1.02 + ((cPct - 62) / 12) * 0.12;
    } else if (cPct > 90) {
      timingMult = 1.14 - ((cPct - 90) / 10) * 0.14;
    }

    const effectiveForce = pSlider * (0.40 + 0.60 * (cPct / 100)) * timingMult;

    // Direction from enemy center toward target aim point (or default +X if aimed dead center)
    let dirX = aimX - enemy.pos.x;
    let dirZ = aimZ - enemy.pos.z;
    const rawDist = Math.hypot(dirX, dirZ);
    if (rawDist < 0.001) {
      dirX = 1;
      dirZ = 0;
    } else {
      dirX /= rawDist;
      dirZ /= rawDist;
    }

    const angRad = (angDeg * Math.PI) / 180;
    const dropHeight = 2.25;
    const horizSpeed = Math.sin(angRad) * (1.8 + effectiveForce * 2.4);
    const downSpeed = 4.5 + effectiveForce * 18.5;
    const flightTimeEst =
      (Math.sqrt(downSpeed * downSpeed + 2 * Math.abs(GRAVITY) * (dropHeight - HALF_H)) - downSpeed) /
      Math.abs(GRAVITY);

    resetBodyPhysics(
      attacker,
      {
        mass: 1.02,
        restitution: 0.26,
        friction: 0.44,
        staticFriction: 0.58,
        flexibility: 1.0
      },
      aimX - dirX * horizSpeed * flightTimeEst,
      dropHeight,
      aimZ - dirZ * horizSpeed * flightTimeEst,
      true
    );

    attacker.vel.x = dirX * horizSpeed;
    attacker.vel.y = -downSpeed;
    attacker.vel.z = dirZ * horizSpeed;

    // Orient attacker slab cleanly at +throwAngleDeg so forward bevel dips inner leading edge toward target rim
    const perpX = -dirZ;
    const perpZ = dirX;
    setQuatFromAxisAngle(perpX, 0, perpZ, angRad * 0.42, attacker.quat);

    // Subtle natural wrist follow-through rather than excessive mid-air tumble
    attacker.angVel.x = perpX * 0.25;
    attacker.angVel.y = 0.15;
    attacker.angVel.z = perpZ * 0.25;

    attacker.bendAxisX = dirX;
    attacker.bendAxisZ = dirZ;
    attacker.bendVel = 1.4 * effectiveForce;

    throwActive = true;
    elapsedThrowTime = 0;
    settleTimer = 0;
    maxTiltDeg = 0;
    tileCollided = false;
    airWedgeApplied = false;
    airWedgePendingSpeed = 0;

    activeThrow = {
      aimX,
      aimZ,
      effectiveForce,
      throwAngleDeg: angDeg,
      timingMult
    };
  }

  function resolveTileCollision(onEvent) {
    if (!attacker.active || !enemy.active) return;
    const dx = attacker.pos.x - enemy.pos.x;
    const dy = attacker.pos.y - enemy.pos.y;
    const dz = attacker.pos.z - enemy.pos.z;
    if (dx * dx + dy * dy + dz * dz > 4.2) return;

    let deepestPen = 0;
    let bestNx = 0;
    let bestNy = 1;
    let bestNz = 0;
    let bestPx = 0;
    let bestPy = 0;
    let bestPz = 0;

    // Test attacker sample points against enemy OBB
    for (let i = 0; i < LOCAL_OBB_SAMPLES.length; i++) {
      const s = LOCAL_OBB_SAMPLES[i];
      rotateVecByQuat(s[0], s[1], s[2], attacker.quat, _vA);
      const wx = attacker.pos.x + _vA.x;
      const wy = attacker.pos.y + _vA.y;
      const wz = attacker.pos.z + _vA.z;

      rotateVecByInvQuat(wx - enemy.pos.x, wy - enemy.pos.y, wz - enemy.pos.z, enemy.quat, _vB);
      const px = HALF_W - Math.abs(_vB.x);
      const py = HALF_H - Math.abs(_vB.y);
      const pz = HALF_D - Math.abs(_vB.z);

      if (px > 0 && py > 0 && pz > 0) {
        let pen = py;
        let lnx = 0;
        let lny = _vB.y >= 0 ? 1 : -1;
        let lnz = 0;
        if (px < pen) {
          pen = px;
          lnx = _vB.x >= 0 ? 1 : -1;
          lny = 0;
          lnz = 0;
        }
        if (pz < pen) {
          pen = pz;
          lnx = 0;
          lny = 0;
          lnz = _vB.z >= 0 ? 1 : -1;
        }
        if (pen > deepestPen) {
          deepestPen = pen;
          rotateVecByQuat(lnx, lny, lnz, enemy.quat, _vC);
          bestNx = _vC.x;
          bestNy = _vC.y;
          bestNz = _vC.z;
          bestPx = wx;
          bestPy = wy;
          bestPz = wz;
        }
      }
    }

    // Test enemy sample points against attacker OBB
    for (let i = 0; i < LOCAL_OBB_SAMPLES.length; i++) {
      const s = LOCAL_OBB_SAMPLES[i];
      rotateVecByQuat(s[0], s[1], s[2], enemy.quat, _vA);
      const wx = enemy.pos.x + _vA.x;
      const wy = enemy.pos.y + _vA.y;
      const wz = enemy.pos.z + _vA.z;

      rotateVecByInvQuat(wx - attacker.pos.x, wy - attacker.pos.y, wz - attacker.pos.z, attacker.quat, _vB);
      const px = HALF_W - Math.abs(_vB.x);
      const py = HALF_H - Math.abs(_vB.y);
      const pz = HALF_D - Math.abs(_vB.z);

      if (px > 0 && py > 0 && pz > 0) {
        let pen = py;
        let lnx = 0;
        let lny = _vB.y >= 0 ? -1 : 1;
        let lnz = 0;
        if (px < pen) {
          pen = px;
          lnx = _vB.x >= 0 ? -1 : 1;
          lny = 0;
          lnz = 0;
        }
        if (pz < pen) {
          pen = pz;
          lnx = 0;
          lny = 0;
          lnz = _vB.z >= 0 ? -1 : 1;
        }
        if (pen > deepestPen) {
          deepestPen = pen;
          rotateVecByQuat(lnx, lny, lnz, attacker.quat, _vC);
          bestNx = _vC.x;
          bestNy = _vC.y;
          bestNz = _vC.z;
          bestPx = wx;
          bestPy = wy;
          bestPz = wz;
        }
      }
    }

    if (deepestPen <= 0) return;

    const totalInvM = attacker.invMass + enemy.invMass;
    const corr = (deepestPen * 0.86) / totalInvM;
    attacker.pos.x += bestNx * corr * attacker.invMass;
    attacker.pos.y += bestNy * corr * attacker.invMass;
    attacker.pos.z += bestNz * corr * attacker.invMass;
    enemy.pos.x -= bestNx * corr * enemy.invMass;
    enemy.pos.y = Math.max(HALF_H * 0.85, enemy.pos.y - bestNy * corr * enemy.invMass);
    enemy.pos.z -= bestNz * corr * enemy.invMass;

    const rAx = bestPx - attacker.pos.x;
    const rAy = bestPy - attacker.pos.y;
    const rAz = bestPz - attacker.pos.z;
    const rEx = bestPx - enemy.pos.x;
    const rEy = bestPy - enemy.pos.y;
    const rEz = bestPz - enemy.pos.z;

    const vAx = attacker.vel.x + (attacker.angVel.y * rAz - attacker.angVel.z * rAy);
    const vAy = attacker.vel.y + (attacker.angVel.z * rAx - attacker.angVel.x * rAz);
    const vAz = attacker.vel.z + (attacker.angVel.x * rAy - attacker.angVel.y * rAx);

    const vEx = enemy.vel.x + (enemy.angVel.y * rEz - enemy.angVel.z * rEy);
    const vEy = enemy.vel.y + (enemy.angVel.z * rEx - enemy.angVel.x * rEz);
    const vEz = enemy.vel.z + (enemy.angVel.x * rEy - enemy.angVel.y * rEx);

    const rvx = vAx - vEx;
    const rvy = vAy - vEy;
    const rvz = vAz - vEz;
    const velAlongN = rvx * bestNx + rvy * bestNy + rvz * bestNz;

    if (velAlongN >= 0) return;
    const preDownSpeed = Math.max(0, -attacker.vel.y);

    const e = Math.min(attacker.restitution, enemy.restitution);
    const effA = getEffectivePointInvMass(attacker, rAx, rAy, rAz, bestNx, bestNy, bestNz);
    const effE = getEffectivePointInvMass(enemy, rEx, rEy, rEz, bestNx, bestNy, bestNz);
    const jn = (-(1 + e) * velAlongN) / (effA + effE);

    applyPointImpulse(attacker, jn * bestNx, jn * bestNy, jn * bestNz, rAx, rAy, rAz);
    applyPointImpulse(enemy, -jn * bestNx, -jn * bestNy, -jn * bestNz, rEx, rEy, rEz);

    const tx = rvx - velAlongN * bestNx;
    const ty = rvy - velAlongN * bestNy;
    const tz = rvz - velAlongN * bestNz;
    const tLen = Math.hypot(tx, ty, tz);
    if (tLen > 0.001) {
      const utx = tx / tLen;
      const uty = ty / tLen;
      const utz = tz / tLen;
      const effTA = getEffectivePointInvMass(attacker, rAx, rAy, rAz, utx, uty, utz);
      const effTE = getEffectivePointInvMass(enemy, rEx, rEy, rEz, utx, uty, utz);
      let jt = -tLen / (effTA + effTE);
      const muPaper = 0.44;
      if (Math.abs(jt) > jn * muPaper) {
        jt = -jn * muPaper;
      }
      applyPointImpulse(attacker, jt * utx, jt * uty, jt * utz, rAx, rAy, rAz);
      applyPointImpulse(enemy, -jt * utx, -jt * uty, -jt * utz, rEx, rEy, rEz);
    }

    const impactSpeed = -velAlongN;
    if (impactSpeed > 1.2) {
      tileCollided = true;
      const edgeDist = Math.hypot(attacker.pos.x - enemy.pos.x, attacker.pos.z - enemy.pos.z);
      const edgeRatio = Math.min(1, edgeDist / 0.9);
      attacker.bendVel -= Math.min(7, impactSpeed * 0.4) * attacker.flexibility;
      enemy.bendVel -= Math.min(8, impactSpeed * 0.42) * enemy.flexibility;
      enemy.flapFlutter = Math.min(1, enemy.flapFlutter + Math.min(0.6, impactSpeed * 0.04));

      onEvent?.({
        type: 'tile_hit',
        speed: impactSpeed,
        edgeRatio,
        point: { x: bestPx, y: bestPy, z: bestPz }
      });

      // Schedule compressed air-cushion & bevel-wedge impulse after floor resolves rigid support
      if (!airWedgeApplied && throwActive && impactSpeed > 4.0) {
        airWedgePendingSpeed = Math.max(airWedgePendingSpeed, preDownSpeed);
      }
    }
  }

  let airWedgePendingSpeed = 0;

  function maybeApplyAirWedge(closingSpeed, onEvent) {
    if (airWedgeApplied || !throwActive) return;
    airWedgeApplied = true;
    airWedgePendingSpeed = 0;

    // Pressure center offset uses striker's true COM vs enemy COM so dead-center slaps don't fake-flip via tilted corner noise
    const rx = attacker.pos.x - enemy.pos.x;
    const rz = attacker.pos.z - enemy.pos.z;
    const dist = Math.hypot(rx, rz);

    // 1. Impact position profile: dead center (<0.28) traps air symmetrically & fails to lift; rim (0.50..0.96) maximizes lever + edge wedge!
    let edgeFactor = 0.04;
    if (dist < 0.28) {
      edgeFactor = 0.04 + (dist / 0.28) * 0.12;
    } else if (dist < 0.50) {
      const t = (dist - 0.28) / 0.22;
      edgeFactor = 0.16 + t * t * 0.78;
    } else if (dist <= 0.96) {
      edgeFactor = 1.0 - Math.abs(dist - 0.72) * 0.22;
    } else if (dist <= 1.32) {
      const t = (dist - 0.96) / 0.36;
      edgeFactor = Math.max(0.0, 0.94 * (1 - t * t));
    } else {
      edgeFactor = 0.0;
    }

    // 2. Attack angle curve: forward bevel cut (+6°..+18°, peak +12°) compresses floor air pocket; back-tilt (<0°) leaks air!
    const a = activeThrow.throwAngleDeg;
    let angleFactor = 1.0;
    if (a < 0) {
      angleFactor = Math.max(0.28, 0.65 + a * 0.02);
    } else if (a <= 18) {
      angleFactor = 0.90 + 0.14 * (1 - Math.abs(a - 12) / 12);
    } else {
      angleFactor = Math.max(0.62, 1.0 - (a - 18) * 0.04);
    }

    const attackerFlat = Math.max(0.45, Math.abs(getBodyUpY(attacker)));
    const creaseBoost = 1 + enemyCrease * 0.22;
    enemyCrease = Math.min(0.65, enemyCrease + Math.min(0.24, (closingSpeed / 22) * edgeFactor * 0.22));

    const dirX = dist > 0.001 ? rx / dist : 1;
    const dirZ = dist > 0.001 ? rz / dist : 0;

    // Physical aerodynamic air-wedge energy scales quadratically with closing speed (0.5 * rho * v^2)
    const rawEnergy = Math.max(0, (closingSpeed - 4.0) * 0.05 + (closingSpeed * closingSpeed) / 108);
    const wedgeMag = rawEnergy * edgeFactor * angleFactor * attackerFlat * creaseBoost;

    if (wedgeMag > 0.2) {
      // Hinge moment of inertia about opposite floor-resting edge (Parallel Axis Theorem: I_edge = I_cm + m * r^2)
      const iAxis = 1 / enemy.invInertiaLocal.z;
      const iHinge = iAxis + enemy.mass * HALF_W * HALF_W;
      const leverR = Math.min(0.70, Math.max(0.32, dist));
      const deltaOmega = (wedgeMag * (leverR + HALF_W)) / iHinge;

      enemy.angVel.x += -dirZ * deltaOmega;
      enemy.angVel.z += dirX * deltaOmega;
      enemy.vel.y = Math.max(enemy.vel.y, deltaOmega * HALF_W * 1.05);

      // Realistic horizontal kick away from impact
      const slideJ = wedgeMag * 0.32 * enemy.invMass;
      enemy.vel.x -= dirX * slideJ;
      enemy.vel.z -= dirZ * slideJ;

      // Diagonal upward+outward rebound clears rising target edge promptly while staying cleanly in view
      const enemyRimUp = Math.max(0, enemy.vel.y) + Math.hypot(enemy.angVel.x, enemy.angVel.z) * HALF_W;
      attacker.vel.x = dirX * (7.6 + wedgeMag * 0.85);
      attacker.vel.z = dirZ * (7.6 + wedgeMag * 0.85);
      attacker.vel.y = Math.max(4.8, Math.min(12.2, enemyRimUp * 0.85 + 2.2));
      attacker.angVel.x += -dirZ * Math.min(7.5, wedgeMag * 0.85);
      attacker.angVel.z += dirX * Math.min(7.5, wedgeMag * 0.85);

      enemy.bendAxisX = dirX;
      enemy.bendAxisZ = dirZ;
      enemy.bendVel += Math.min(20, wedgeMag * 2.3 * enemy.flexibility);
      enemy.flapFlutter = Math.min(1, wedgeMag * 0.14);
    }

    onEvent?.({
      type: 'air_slap',
      power: Math.min(1, wedgeMag / 6.0),
      isSweetEdge: dist >= 0.45 && dist <= 0.96,
      flatness: attackerFlat,
      point: { x: attacker.pos.x, y: 0.04, z: attacker.pos.z }
    });
  }

  function solveFloorContacts(body, isAttacker, dt, onEvent) {
    if (!body.active) return;

    for (let iter = 0; iter < 2; iter++) {
      let lowestY = Infinity;
      let hitCount = 0;

      for (let i = 0; i < LOCAL_CORNERS.length; i++) {
        const lc = LOCAL_CORNERS[i];
        rotateVecByQuat(lc[0], lc[1], lc[2], body.quat, _vA);
        const wx = body.pos.x + _vA.x;
        const wy = body.pos.y + _vA.y;
        const wz = body.pos.z + _vA.z;

        if (wy < lowestY) lowestY = wy;

        if (wy < 0) {
          hitCount += 1;
          const rx = _vA.x;
          const ry = _vA.y;
          const rz = _vA.z;

          const vx = body.vel.x + (body.angVel.y * rz - body.angVel.z * ry);
          const vy = body.vel.y + (body.angVel.z * rx - body.angVel.x * rz);
          const vz = body.vel.z + (body.angVel.x * ry - body.angVel.y * rx);

          // Fast ground slap beside enemy triggers air-wedge blast
          if (isAttacker && !airWedgeApplied && throwActive && -vy > 5.0 && iter === 0) {
            const dEnemy = Math.hypot(body.pos.x - enemy.pos.x, body.pos.z - enemy.pos.z);
            if (dEnemy <= 1.38) {
              airWedgePendingSpeed = Math.max(airWedgePendingSpeed, -vy);
            }
          }

          if (vy < 0) {
            const restit = -vy > 2.4 ? body.restitution : 0.0;
            const effN = getEffectivePointInvMass(body, rx, ry, rz, 0, 1, 0);
            const jn = (-(1 + restit) * vy) / effN;
            applyPointImpulse(body, 0, jn, 0, rx, ry, rz);

            const tSpeed = Math.hypot(vx, vz);
            if (tSpeed > 0.001) {
              const utx = vx / tSpeed;
              const utz = vz / tSpeed;
              const effT = getEffectivePointInvMass(body, rx, ry, rz, utx, 0, utz);
              const mu = tSpeed < 0.75 ? body.staticFriction : body.friction;
              let jt = -tSpeed / effT;
              const maxFrictionJ = jn * mu;
              if (Math.abs(jt) > maxFrictionJ) {
                jt = -maxFrictionJ;
              }
              applyPointImpulse(body, jt * utx, 0, jt * utz, rx, ry, rz);

              if (iter === 0 && tSpeed > 1.35) {
                onEvent?.({
                  type: 'floor_slide',
                  body: body.id,
                  speed: tSpeed,
                  point: { x: wx, y: 0.01, z: wz }
                });
              }
            }

            if (iter === 0 && -vy > 2.2) {
              body.bendVel -= Math.min(7, -vy * 0.35) * body.flexibility;
              onEvent?.({
                type: 'floor_bounce',
                body: body.id,
                speed: -vy,
                point: { x: wx, y: 0.01, z: wz }
              });
            }
          }
        }
      }

      if (lowestY < 0) {
        body.pos.y -= lowestY * (hitCount >= 3 ? 0.92 : 0.60);
      } else {
        break;
      }
    }

    // Keep tiles inside circular gym floor rim
    const rCenter = Math.hypot(body.pos.x, body.pos.z);
    if (rCenter > ARENA_RADIUS) {
      const nx = body.pos.x / rCenter;
      const nz = body.pos.z / rCenter;
      body.pos.x = nx * ARENA_RADIUS;
      body.pos.z = nz * ARENA_RADIUS;
      const radialV = body.vel.x * nx + body.vel.z * nz;
      if (radialV > 0) {
        body.vel.x -= 1.35 * radialV * nx;
        body.vel.z -= 1.35 * radialV * nz;
      }
    }

    // Resting contact friction stabilization
    if (body.pos.y < HALF_H * 1.8 && Math.abs(body.vel.y) < 0.15) {
      const damp = Math.exp(-7.5 * dt);
      body.angVel.y *= damp;
    }
  }

  function integrateBody(body, dt) {
    if (!body.active) return;

    // 1. Gravity
    body.vel.y += GRAVITY * dt;

    // 2. Anisotropic aerodynamic air drag on flat square paper slab (a = F/m scales with invMass)
    rotateVecByQuat(0, 1, 0, body.quat, _vA);
    const vDotN = body.vel.x * _vA.x + body.vel.y * _vA.y + body.vel.z * _vA.z;
    const perpDrag = 1.65 * body.invMass;
    const edgeDrag = 0.22 * body.invMass;
    body.vel.x -= (perpDrag * vDotN * _vA.x + edgeDrag * body.vel.x) * dt;
    body.vel.y -= (perpDrag * vDotN * _vA.y + edgeDrag * body.vel.y) * dt;
    body.vel.z -= (perpDrag * vDotN * _vA.z + edgeDrag * body.vel.z) * dt;

    // Linear + quadratic aerodynamic rotational drag on spinning square cardboard plate
    const wXZ = Math.hypot(body.angVel.x, body.angVel.z);
    const rotDragRate = (1.10 + 0.13 * wXZ) * body.invMass;
    const angDampXZ = Math.exp(-rotDragRate * dt);
    const angDampY = Math.exp(-1.1 * body.invMass * dt);
    body.angVel.x *= angDampXZ;
    body.angVel.y *= angDampY;
    body.angVel.z *= angDampXZ;

    // 3. Semi-implicit Euler position & quaternion integration
    body.pos.x += body.vel.x * dt;
    body.pos.y += body.vel.y * dt;
    body.pos.z += body.vel.z * dt;

    const wx = body.angVel.x;
    const wy = body.angVel.y;
    const wz = body.angVel.z;
    const q = body.quat;
    const dqX = 0.5 * (wx * q.w + wy * q.z - wz * q.y);
    const dqY = 0.5 * (wy * q.w + wz * q.x - wx * q.z);
    const dqZ = 0.5 * (wz * q.w + wx * q.y - wy * q.x);
    const dqW = 0.5 * (-wx * q.x - wy * q.y - wz * q.z);

    q.x += dqX * dt;
    q.y += dqY * dt;
    q.z += dqZ * dt;
    q.w += dqW * dt;
    normalizeQuat(q);

    // 4. Elastic folded-paper bending spring
    const springK = 310;
    const springC = 17;
    const bendAcc = -springK * body.bend - springC * body.bendVel;
    body.bendVel += bendAcc * dt;
    body.bend = Math.max(-0.42, Math.min(0.42, body.bend + body.bendVel * dt));
    body.flapFlutter *= Math.exp(-6.5 * dt);
  }

  function stepSubstep(dt, onEvent) {
    integrateBody(enemy, dt);
    integrateBody(attacker, dt);

    resolveTileCollision(onEvent);

    solveFloorContacts(enemy, false, dt, onEvent);
    solveFloorContacts(attacker, true, dt, onEvent);

    if (airWedgePendingSpeed > 0 && !airWedgeApplied && throwActive) {
      maybeApplyAirWedge(airWedgePendingSpeed, onEvent);
    }

    if (throwActive) {
      elapsedThrowTime += dt;
      const upY = getBodyUpY(enemy);
      const tiltRad = Math.acos(Math.max(-1, Math.min(1, upY)));
      const tiltDeg = (tiltRad * 180) / Math.PI;
      if (tiltDeg > maxTiltDeg) maxTiltDeg = tiltDeg;

      const eQuiet =
        Math.hypot(enemy.vel.x, enemy.vel.y, enemy.vel.z) < 0.14 &&
        Math.hypot(enemy.angVel.x, enemy.angVel.y, enemy.angVel.z) < 0.45 &&
        enemy.pos.y < 0.25;
      const aQuiet =
        !attacker.active ||
        (Math.hypot(attacker.vel.x, attacker.vel.y, attacker.vel.z) < 0.16 &&
          Math.hypot(attacker.angVel.x, attacker.angVel.y, attacker.angVel.z) < 0.5 &&
          attacker.pos.y < 0.26);

      if (eQuiet && aQuiet) {
        settleTimer += dt;
      } else {
        settleTimer = 0;
      }

      if (settleTimer >= 0.26 || elapsedThrowTime >= 3.2) {
        throwActive = false;
        const flipped = getBodyUpY(enemy) < -0.55;
        onEvent?.({
          type: 'settled',
          flipped,
          maxTiltDeg: Math.round(maxTiltDeg),
          tileCollided,
          airWedgeApplied,
          enemyCrease,
          enemyPos: { x: enemy.pos.x, y: enemy.pos.y, z: enemy.pos.z },
          enemyUpY: getBodyUpY(enemy)
        });
      }
    }
  }

  function step(frameDt, onEvent) {
    const dt = Math.min(0.05, Math.max(0, Number(frameDt) || 0));
    accumulator += dt;
    let substeps = 0;
    while (accumulator >= FIXED_DT && substeps < 12) {
      stepSubstep(FIXED_DT, onEvent);
      accumulator -= FIXED_DT;
      substeps += 1;
    }
    if (substeps === 12) accumulator = 0;
  }

  function clampEnemyToPlayZone() {
    const r = Math.hypot(enemy.pos.x, enemy.pos.z);
    if (r > 1.75) {
      enemy.pos.x *= 1.75 / r;
      enemy.pos.z *= 1.75 / r;
    }
  }

  return {
    enemy,
    attacker,
    resetRound,
    launchThrow,
    step,
    clampEnemyToPlayZone,
    isThrowActive: () => throwActive,
    getProfile: () => currentProfile,
    getToughnessPct: () => Math.max(15, Math.round((1 - enemyCrease) * 100))
  };
}
