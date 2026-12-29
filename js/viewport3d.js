// Adaptive 3D Viewport & Aspect-Ratio Frustum Framing Engine
// Ensures Three.js 3D models stay dead-center and never clip or drift across
// portrait phones (9:16), tablets (3:4), split panes (1:1), 16:9 laptops, Ultrawide (21:9), and Retina/HiDPI displays.

import * as THREE from '../vendor/three.module.js?v=20261230g';

/**
 * Computes the minimum camera distance from `target` so a 3D bounding volume
 * of `worldWidth` x `worldHeight` fits completely inside both vertical and horizontal frustum planes.
 */
export function computeAspectFitDistance(camera, aspect, worldWidth, worldHeight) {
  const safeAspect = Math.max(0.32, aspect || 1);
  const halfFovRad = THREE.MathUtils.degToRad(camera.fov * 0.5);
  const tanHalfV = Math.tan(halfFovRad);
  const tanHalfH = tanHalfV * safeAspect;

  const distForHeight = (worldHeight * 0.5) / tanHalfV;
  const distForWidth = (worldWidth * 0.5) / tanHalfH;
  return Math.max(distForHeight, distForWidth);
}

/**
 * Fits an OrbitControls-driven PerspectiveCamera to a 3D bounding box while preserving
 * the user's current horizontal orbit azimuth (`theta`).
 */
export function fitOrbitCamera(camera, controls, aspect, bounds, resetAngles = false) {
  const {
    centerY = 0,
    worldWidth = 4.5,
    worldHeight = 4.5,
    defaultPhi = 1.24, // polar angle from +Y
    defaultTheta = 0
  } = bounds;

  const idealDist = computeAspectFitDistance(camera, aspect, worldWidth, worldHeight);

  const prevTarget = controls.target.clone();
  const offset = camera.position.clone().sub(prevTarget);
  const sph = new THREE.Spherical().setFromVector3(offset);

  if (resetAngles || !Number.isFinite(sph.theta) || sph.radius < 0.01) {
    sph.theta = defaultTheta;
    sph.phi = defaultPhi;
  }

  sph.radius = idealDist;
  controls.target.set(0, centerY, 0);
  controls.minDistance = idealDist * 0.68;
  controls.maxDistance = idealDist * 1.65;

  offset.setFromSpherical(sph);
  camera.position.copy(controls.target).add(offset);
  camera.updateProjectionMatrix();
  controls.update();

  return idealDist;
}

/**
 * Fits a fixed-angle PerspectiveCamera (no OrbitControls) so `(0, centerY, 0)` is dead-center
 * and `worldWidth` x `worldHeight` fits 100% inside the viewport at any aspect ratio.
 */
export function fitFixedCamera(camera, aspect, bounds) {
  const {
    centerY = 0,
    worldWidth = 4.8,
    worldHeight = 4.2,
    elevationRad = 0.25 // angle above horizontal plane
  } = bounds;

  const dist = computeAspectFitDistance(camera, aspect, worldWidth, worldHeight);
  const y = centerY + Math.sin(elevationRad) * dist;
  const z = Math.cos(elevationRad) * dist;

  camera.position.set(0, y, z);
  camera.lookAt(0, centerY, 0);
  camera.updateProjectionMatrix();
  return dist;
}

/**
 * Attaches a HiDPI-safe ResizeObserver to a Three.js container element.
 * Always updates BOTH WebGL buffer size and CSS pixel dimensions (`setSize(w, h, true)`)
 * so `devicePixelRatio > 1` (Retina mobile/desktop) never shifts or misaligns the 3D canvas!
 */
export function observeViewport3D(container, renderer, camera, onResizeFrame) {
  function syncSize() {
    if (!container) return;
    const w = Math.max(1, Math.round(container.clientWidth));
    const h = Math.max(1, Math.round(container.clientHeight));
    if (w <= 2 || h <= 2) return; // Hidden tab; will fire again immediately when shown

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    // CRITICAL: pass `true` so CSS style width/height matches container CSS pixels on Retina/HiDPI screens!
    renderer.setSize(w, h, true);
    // Belt & braces for iOS/iPadOS Safari: the canvas must always fill exactly the container box.
    const cv = renderer.domElement;
    cv.style.position = 'absolute';
    cv.style.left = '0';
    cv.style.top = '0';
    cv.style.width = '100%';
    cv.style.height = '100%';

    const aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    if (renderer.shadowMap?.enabled) {
      renderer.shadowMap.needsUpdate = true;
    }

    onResizeFrame?.(w, h, aspect);
  }

  const ro = new ResizeObserver(() => {
    syncSize();
  });
  let orientTimer = null;
  let initTimer = null;
  const onOrientation = () => {
    if (orientTimer) clearTimeout(orientTimer);
    orientTimer = setTimeout(syncSize, 60);
  };
  ro.observe(container);
  window.addEventListener('resize', syncSize);
  window.addEventListener('orientationchange', onOrientation);
  window.visualViewport?.addEventListener('resize', syncSize);
  const initRaf = requestAnimationFrame(() => { syncSize(); requestAnimationFrame(syncSize); });
  initTimer = setTimeout(syncSize, 300);

  return {
    syncSize,
    disconnect: () => {
      ro.disconnect();
      cancelAnimationFrame(initRaf);
      if (orientTimer) { clearTimeout(orientTimer); orientTimer = null; }
      if (initTimer) { clearTimeout(initTimer); initTimer = null; }
      window.removeEventListener('resize', syncSize);
      window.removeEventListener('orientationchange', onOrientation);
      window.visualViewport?.removeEventListener('resize', syncSize);
    }
  };
}
