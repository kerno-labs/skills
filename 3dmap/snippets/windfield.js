/**
 * windfield.js — 3D 风场 / 洋流粒子流线系统 (Three.js r187)
 *
 * Simulates thousands of advected particles with fading multi-segment trails over
 * either a 3D globe (lon/lat → sphere) or a flat projected map (lon/lat → plane),
 * colored by wind/current speed using a customizable ramp.
 *
 * Works with any vector field sampler `sampleVelocity(lng, lat) => [u, v]` (m/s),
 * whether analytical (trade winds + cyclones) or a bilinearly interpolated NOAA/GFS grid.
 */

/** Bilinear sampler for a regular [lon, lat] wind grid (e.g. GFS 1° u/v Float32Arrays). */
export function createGridSampler({ width, height, uData, vData, minLng = -180, maxLng = 180, minLat = -90, maxLat = 90 }) {
  return (lng, lat) => {
    const fx = ((lng - minLng) / (maxLng - minLng)) * (width - 1);
    const fy = ((maxLat - lat) / (maxLat - minLat)) * (height - 1);
    const x0 = Math.max(0, Math.min(width - 2, Math.floor(fx)));
    const y0 = Math.max(0, Math.min(height - 2, Math.floor(fy)));
    const tx = Math.max(0, Math.min(1, fx - x0));
    const ty = Math.max(0, Math.min(1, fy - y0));
    const i00 = y0 * width + x0, i10 = i00 + 1, i01 = i00 + width, i11 = i01 + 1;
    const bilerp = (arr) => (arr[i00] * (1 - tx) + arr[i10] * tx) * (1 - ty) + (arr[i01] * (1 - tx) + arr[i11] * tx) * ty;
    return [bilerp(uData), bilerp(vData)];
  };
}

/**
 * Create a ribbon/segment wind-trail mesh updated every frame.
 * @param {object} THREE
 * @param {object} opts
 *   count:      number of particles (default 1800)
 *   trailLen:   vertices per trail (default 14)
 *   bounds:     [minLng, minLat, maxLng, maxLat]
 *   sample:     (lng, lat, time) => [u, v] in m/s
 *   project:    (lng, lat, speed, outVec3) => void
 *   ramp:       array of CSS hex colors for speed 0..maxSpeed
 *   maxSpeed:   normalization cap (m/s, default 32)
 *   speedScale: advection degrees per second per (m/s)
 */
export function createWindTrails(THREE, opts = {}) {
  const {
    count = 1800,
    trailLen = 14,
    bounds = [-180, -78, 180, 78],
    sample,
    project,
    ramp = ['#1b6ca8', '#00e5ff', '#00ffa3', '#ffd23f', '#ff4d6d'],
    maxSpeed = 32,
    speedScale = 0.085,
    additive = true,
    maxJumpSq = Infinity,
  } = opts;

  const segsPerTrail = trailLen - 1;
  const totalVerts = count * segsPerTrail * 2;
  const positions = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  const histLng = new Float32Array(count * trailLen);
  const histLat = new Float32Array(count * trailLen);
  const histSpd = new Float32Array(count * trailLen);
  const age = new Float32Array(count);
  const maxAge = new Float32Array(count);

  let rngS = 20261127;
  const rnd = () => { rngS = (rngS + 0x6D2B79F5) | 0; let t = Math.imul(rngS ^ (rngS >>> 15), 1 | rngS); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  let rampColors = ramp.map(h => new THREE.Color(h));
  const tmpC = new THREE.Color();
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();

  function colorForSpeed(spd) {
    const t = Math.max(0, Math.min(1, spd / maxSpeed)) * (rampColors.length - 1);
    const i = Math.min(rampColors.length - 2, Math.floor(t));
    return tmpC.copy(rampColors[i]).lerp(rampColors[i + 1], t - i);
  }

  function respawn(i, initRandomAge = false) {
    const lng = bounds[0] + rnd() * (bounds[2] - bounds[0]);
    const lat = bounds[1] + rnd() * (bounds[3] - bounds[1]);
    const base = i * trailLen;
    for (let k = 0; k < trailLen; k++) {
      histLng[base + k] = lng;
      histLat[base + k] = lat;
      histSpd[base + k] = 0;
    }
    maxAge[i] = 2.4 + rnd() * 4.2;
    age[i] = initRandomAge ? rnd() * maxAge[i] : 0;
  }

  for (let i = 0; i < count; i++) respawn(i, true);

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const colAttr = new THREE.BufferAttribute(colors, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('color', colAttr);

  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const mesh = new THREE.LineSegments(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;

  let activeCount = count;
  let flowMult = 1.0;

  function update(elapsed, dt) {
    const step = Math.max(0, Math.min(dt, 0.05)) * speedScale * flowMult;
    const wrapLng = (bounds[2] - bounds[0]) >= 359;
    let vi = 0;

    for (let i = 0; i < activeCount; i++) {
      age[i] += dt;
      const base = i * trailLen;
      let lng = histLng[base];
      let lat = histLat[base];

      const [u, v] = sample(lng, lat, elapsed);
      const spd = Math.hypot(u, v);
      const cosLat = Math.max(0.22, Math.cos((lat * Math.PI) / 180));
      let nLng = lng + (u / cosLat) * step;
      let nLat = lat + v * step;

      let wrapped = false;
      if (wrapLng) {
        if (nLng > 180) { nLng -= 360; wrapped = true; }
        else if (nLng < -180) { nLng += 360; wrapped = true; }
      }

      const outOfBounds = (!wrapLng && (nLng < bounds[0] || nLng > bounds[2])) || nLat < bounds[1] || nLat > bounds[3];
      if (age[i] > maxAge[i] || outOfBounds || spd < 0.08) {
        respawn(i, false);
      } else if (wrapped) {
        for (let k = 0; k < trailLen; k++) { histLng[base + k] = nLng; histLat[base + k] = nLat; histSpd[base + k] = spd; }
      } else {
        for (let k = trailLen - 1; k > 0; k--) {
          histLng[base + k] = histLng[base + k - 1];
          histLat[base + k] = histLat[base + k - 1];
          histSpd[base + k] = histSpd[base + k - 1];
        }
        histLng[base] = nLng;
        histLat[base] = nLat;
        histSpd[base] = spd;
      }

      const lifeFade = Math.min(1, age[i] * 2.5) * Math.min(1, (maxAge[i] - age[i]) * 1.8);
      for (let k = 0; k < segsPerTrail; k++) {
        const s0 = histSpd[base + k], s1 = histSpd[base + k + 1];
        project(histLng[base + k], histLat[base + k], s0, tmpA);
        project(histLng[base + k + 1], histLat[base + k + 1], s1, tmpB);

        const jumpSkip = Number.isFinite(maxJumpSq) && tmpA.distanceToSquared(tmpB) > maxJumpSq;
        const f0 = jumpSkip ? 0 : Math.pow(1 - k / segsPerTrail, 1.5) * lifeFade;
        const f1 = jumpSkip ? 0 : Math.pow(1 - (k + 1) / segsPerTrail, 1.5) * lifeFade;
        if (jumpSkip) tmpB.copy(tmpA);
        const c0 = colorForSpeed(s0);
        positions[vi * 3] = tmpA.x; positions[vi * 3 + 1] = tmpA.y; positions[vi * 3 + 2] = tmpA.z;
        colors[vi * 3] = c0.r * f0; colors[vi * 3 + 1] = c0.g * f0; colors[vi * 3 + 2] = c0.b * f0;
        vi++;
        const c1 = colorForSpeed(s1);
        positions[vi * 3] = tmpB.x; positions[vi * 3 + 1] = tmpB.y; positions[vi * 3 + 2] = tmpB.z;
        colors[vi * 3] = c1.r * f1; colors[vi * 3 + 1] = c1.g * f1; colors[vi * 3 + 2] = c1.b * f1;
        vi++;
      }
    }

    geo.setDrawRange(0, activeCount * segsPerTrail * 2);
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  return {
    mesh,
    update,
    setActiveCount(n) { activeCount = Math.max(100, Math.min(count, Math.round(n))); },
    setSpeedMultiplier(m) { flowMult = Math.max(0.1, +m || 1); },
    setRamp(hexArr, isAdditive) {
      rampColors = hexArr.map(h => new THREE.Color(h));
      if (isAdditive !== undefined) mat.blending = isAdditive ? THREE.AdditiveBlending : THREE.NormalBlending;
    },
    reset() { for (let i = 0; i < count; i++) respawn(i, true); },
    prewarm(steps = 28, startTime = 0, stepDt = 0.04) {
      for (let s = 0; s < steps; s++) update(startTime + s * stepDt, stepDt);
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
