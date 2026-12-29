// Shared Zero-GC Damped Free-Look / Orbit Camera Controller (iOS 15 Safari & 120Hz ProMotion Safe)
// Works with any Three.js PerspectiveCamera without external addons or per-frame allocations.

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/**
 * Attaches smooth damped orbit/look-around controls + compact floating 🎥 / ↺ pill to a 3D container.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.container - Host stage element for pointer/wheel events & floating pill
 * @param {object} opts.camera - Three.js PerspectiveCamera
 * @param {HTMLElement} [opts.eventTarget] - Optional element to listen on (defaults to container)
 * @param {boolean} [opts.requireToggle=false] - If true, single-finger/mouse drag orbits only when 🎥 toggle is ON
 * @param {boolean} [opts.showToggle=true] - Show the compact floating 🎥 pill
 * @param {string} [opts.position='bottom-left'] - 'bottom-left' | 'bottom-right' | 'top-right'
 * @param {number} [opts.minPolar=0.22] - Minimum polar angle from +Y (radians)
 * @param {number} [opts.maxPolar=1.42] - Maximum polar angle from +Y (radians, prevents underground clipping)
 * @param {number} [opts.minAzimuth=-Infinity] - Optional minimum azimuth offset (radians)
 * @param {number} [opts.maxAzimuth=Infinity] - Optional maximum azimuth offset (radians)
 * @param {number} [opts.minDistScale=0.58] - Min zoom multiplier relative to base distance
 * @param {number} [opts.maxDistScale=1.75] - Max zoom multiplier relative to base distance
 * @param {number} [opts.damping=10.5] - Exponential damping factor (frame-rate independent)
 * @param {number} [opts.rotateSpeed=0.0068] - Radians per CSS pixel dragged
 * @param {function} [opts.shouldYield] - Return true to yield pointer down to gameplay controls
 * @param {function} [opts.onReset] - Optional callback when user resets view (e.g. for OrbitControls scenes)
 * @param {boolean} [opts.externalControl=false] - If true, only renders the floating pill & calls onReset (for OrbitControls scenes)
 */
export function createCameraOrbit(opts = {}) {
  const {
    container,
    camera,
    eventTarget = container,
    requireToggle = false,
    showToggle = true,
    position = 'bottom-left',
    minPolar = 0.22,
    maxPolar = 1.42,
    minAzimuth = -Infinity,
    maxAzimuth = Infinity,
    minDistScale = 0.58,
    maxDistScale = 1.75,
    damping = 10.5,
    rotateSpeed = 0.0068,
    shouldYield = null,
    onReset = null,
    externalControl = false
  } = opts;

  if (!container || !camera) {
    return {
      setBasePose() {},
      update() { return false; },
      reset() {},
      isFreeLook() { return false; },
      isModified() { return false; },
      setFreeLook() {},
      destroy() {}
    };
  }

  // Spherical state (pure scalars: zero GC allocations per frame)
  let hasBase = false;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  let baseTheta = 0;
  let basePhi = 1.15;
  let baseRadius = 6;

  let curTheta = 0;
  let curPhi = 1.15;
  let curRadius = 6;
  let tgtTheta = 0;
  let tgtPhi = 1.15;
  let tgtRadius = 6;

  let freeLook = !requireToggle;
  let userMoved = false;
  let lastTapMs = 0;
  let pinchDist = 0;
  let dragging = false;
  let dragPointerId = -1;
  let lastX = 0;
  let lastY = 0;
  const activePointers = new Map();

  function captureCameraToBase() {
    const dx = camera.position.x - cx;
    const dy = camera.position.y - cy;
    const dz = camera.position.z - cz;
    const r = Math.hypot(dx, dy, dz);
    if (!Number.isFinite(r) || r < 0.01) return;
    baseRadius = r;
    basePhi = clamp(Math.acos(clamp(dy / r, -1, 1)), minPolar, maxPolar);
    baseTheta = Math.atan2(dx, dz);
    hasBase = true;
  }

  function applyPose() {
    if (!hasBase) return;
    const sinPhi = Math.sin(curPhi);
    camera.position.set(
      cx + sinPhi * Math.sin(curTheta) * curRadius,
      cy + Math.cos(curPhi) * curRadius,
      cz + sinPhi * Math.cos(curTheta) * curRadius
    );
    camera.lookAt(cx, cy, cz);
  }

  function syncResetVisibility() {
    if (!resetBtn) return;
    const show = externalControl ? true : userMoved;
    resetBtn.hidden = !show;
  }

  function setBasePose(targetX = 0, targetY = 0, targetZ = 0, snap = false) {
    cx = targetX;
    cy = targetY;
    cz = targetZ;
    captureCameraToBase();
    if (!hasBase) return;
    if (snap || !userMoved) {
      curTheta = tgtTheta = baseTheta;
      curPhi = tgtPhi = basePhi;
      curRadius = tgtRadius = baseRadius;
      userMoved = false;
      syncResetVisibility();
    } else {
      const minR = baseRadius * minDistScale;
      const maxR = baseRadius * maxDistScale;
      tgtRadius = clamp(tgtRadius, minR, maxR);
      curRadius = clamp(curRadius, minR, maxR);
    }
  }

  function reset() {
    if (externalControl) {
      onReset?.();
      return;
    }
    if (!hasBase) return;
    tgtTheta = baseTheta;
    tgtPhi = basePhi;
    tgtRadius = baseRadius;
    userMoved = false;
    syncResetVisibility();
    onReset?.();
  }

  function setFreeLook(next) {
    freeLook = Boolean(next);
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-pressed', String(freeLook));
      toggleBtn.classList.toggle('is-active', freeLook);
    }
  }

  // ==================== Compact Floating Camera Pill ====================
  let pill = null;
  let toggleBtn = null;
  let resetBtn = null;

  if (showToggle && typeof document !== 'undefined') {
    pill = document.createElement('div');
    pill.className = `rm-cam-orbit-pill is-${position}`;

    if (!externalControl && requireToggle) {
      toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'rm-cam-orbit-btn';
      toggleBtn.textContent = '🎥';
      toggleBtn.setAttribute('aria-label', 'Free-Look Camera');
      toggleBtn.setAttribute('aria-pressed', String(freeLook));
      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setFreeLook(!freeLook);
      });
      pill.appendChild(toggleBtn);
    }

    resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'rm-cam-orbit-btn rm-cam-reset-btn';
    resetBtn.textContent = '↺';
    resetBtn.setAttribute('aria-label', 'Reset Camera View');
    resetBtn.hidden = !externalControl;
    resetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      reset();
    });
    pill.appendChild(resetBtn);

    container.appendChild(pill);
  }

  // ==================== Pointer / Pinch / Wheel / Double-Tap Listeners ====================
  function onPointerDown(e) {
    if (externalControl) return;
    if (pill && pill.contains(e.target)) return;
    if (typeof e.button === 'number' && e.button !== 0 && e.pointerType === 'mouse') return;

    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Two-finger pinch always allowed regardless of toggle!
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      dragging = false;
      dragPointerId = -1;
      return;
    }

    if (!freeLook) return;
    if (typeof shouldYield === 'function' && shouldYield(e)) return;

    // Double-tap / double-click quick reset
    const now = performance.now();
    if (userMoved && now - lastTapMs < 300) {
      lastTapMs = 0;
      reset();
      return;
    }
    lastTapMs = now;

    if (!hasBase) captureCameraToBase();
    dragging = true;
    dragPointerId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
  }

  function onPointerMove(e) {
    if (externalControl) return;
    if (!activePointers.has(e.pointerId)) return;
    const prev = activePointers.get(e.pointerId);
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchDist > 4 && hasBase) {
        const ratio = pinchDist / Math.max(4, dist);
        const minR = baseRadius * minDistScale;
        const maxR = baseRadius * maxDistScale;
        tgtRadius = clamp(tgtRadius * ratio, minR, maxR);
        userMoved = true;
        syncResetVisibility();
      }
      pinchDist = dist;
      return;
    }

    if (!dragging || e.pointerId !== dragPointerId || !hasBase) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    if (Math.abs(dx) + Math.abs(dy) < 0.5) return;
    tgtTheta -= dx * rotateSpeed;
    if (Number.isFinite(minAzimuth) || Number.isFinite(maxAzimuth)) {
      tgtTheta = clamp(tgtTheta, baseTheta + minAzimuth, baseTheta + maxAzimuth);
    }
    tgtPhi = clamp(tgtPhi - dy * rotateSpeed, minPolar, maxPolar);
    userMoved = true;
    syncResetVisibility();
  }

  function onPointerUp(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) pinchDist = 0;
    if (e.pointerId === dragPointerId) {
      dragging = false;
      dragPointerId = -1;
    }
  }

  function onWheel(e) {
    if (externalControl || !hasBase) return;
    if (pill && pill.contains(e.target)) return;
    if (typeof shouldYield === 'function' && shouldYield(e)) return;
    const dy = e.deltaY;
    if (!Number.isFinite(dy) || Math.abs(dy) < 0.5) return;
    e.preventDefault();
    const minR = baseRadius * minDistScale;
    const maxR = baseRadius * maxDistScale;
    const scale = 1 + clamp(dy, -120, 120) * 0.0014;
    tgtRadius = clamp(tgtRadius * scale, minR, maxR);
    userMoved = true;
    syncResetVisibility();
  }

  function onDblClick(e) {
    if (externalControl || !userMoved) return;
    if (pill && pill.contains(e.target)) return;
    reset();
  }

  if (!externalControl && eventTarget) {
    eventTarget.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    eventTarget.addEventListener('wheel', onWheel, { passive: false });
    eventTarget.addEventListener('dblclick', onDblClick, { passive: true });
  }

  return {
    setBasePose,
    reset,
    setFreeLook,
    isFreeLook() {
      return freeLook;
    },
    isModified() {
      return userMoved;
    },
    /**
     * Advances damped camera interpolation (frame-rate independent for 60/120/144Hz).
     * Returns true when camera position was updated.
     */
    update(dt) {
      if (externalControl || !hasBase) return false;
      const dTheta = tgtTheta - curTheta;
      const dPhi = tgtPhi - curPhi;
      const dRadius = tgtRadius - curRadius;
      const dist = Math.abs(dTheta) + Math.abs(dPhi) + Math.abs(dRadius);
      if (!userMoved && dist < 0.0005) {
        return false;
      }
      const alpha = 1 - Math.exp(-damping * Math.min(0.05, Math.max(0.001, dt || 0.016)));
      curTheta += dTheta * alpha;
      curPhi += dPhi * alpha;
      curRadius += dRadius * alpha;
      applyPose();
      return true;
    },
    destroy() {
      if (!externalControl && eventTarget) {
        eventTarget.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        eventTarget.removeEventListener('wheel', onWheel);
        eventTarget.removeEventListener('dblclick', onDblClick);
      }
      activePointers.clear();
      if (pill && pill.parentNode) pill.parentNode.removeChild(pill);
      pill = null;
      toggleBtn = null;
      resetBtn = null;
    }
  };
}
