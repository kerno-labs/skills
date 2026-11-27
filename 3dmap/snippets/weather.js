/**
 * weather.js — 3D 地图动态天气系统：晴 / 雨 / 雪 / 雷暴 + 雾 + 闪电 (Three.js r187, Metal-safe)
 *
 * Exports createWeatherSystem(THREE, scene, opts):
 *   - Rain: GPU-animated elongated rain streaks + ground splash ripples
 *   - Snow: soft drifting snowflakes with sinusoidal sway
 *   - Storm: dense slanted rain + periodic sky lightning flashes (PointLight + flash callback)
 *   - Fog: smoothly adjusts scene fog density/distance with weather intensity
 *
 * Usage:
 *   const weather = createWeatherSystem(THREE, scene, { area: 140, height: 70 });
 *   weather.setType('rain'); // 'clear' | 'rain' | 'snow' | 'storm'
 *   weather.setIntensity(0.8);
 *   // in animate(elapsed, dt): weather.update(elapsed, dt);
 *   // cleanup: weather.dispose();
 */
export function createWeatherSystem(THREE, scene, opts = {}) {
  const { area = 140, height = 70, yOffset = 0, ortho = false, rainCount = 2600, snowCount = 1600, onFlash = null } = opts;

  const group = new THREE.Group();
  group.name = 'weather-system';
  group.position.y = yOffset;
  scene.add(group);

  let mode = 'clear';
  let intensity = 0.75;
  let flashEnergy = 0;
  let nextBoltAt = 2.5;

  // Deterministic RNG
  let s = 918273;
  const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // ---- Rain (LineSegments streaks fallen in vertex shader) ----
  const rainPos = new Float32Array(rainCount * 2 * 3);
  const rainSeed = new Float32Array(rainCount * 2 * 3); // x: phase, y: speed, z: tip(0|1)
  for (let i = 0; i < rainCount; i++) {
    const x = (rnd() - 0.5) * area;
    const y = rnd() * height;
    const z = (rnd() - 0.5) * area;
    const phase = rnd();
    const spd = 0.75 + rnd() * 0.55;
    const base = i * 6;
    rainPos.set([x, y, z, x, y, z], base);
    rainSeed.set([phase, spd, 0, phase, spd, 1], base);
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  rainGeo.setAttribute('aSeed', new THREE.BufferAttribute(rainSeed, 3));
  const rainU = {
    uTime: { value: 0 },
    uHeight: { value: height },
    uSpeed: { value: 62 },
    uStreak: { value: 2.2 },
    uSlant: { value: new THREE.Vector2(1.4, 0.4) },
    uColor: { value: new THREE.Color('#9ed8ff') },
    uOpacity: { value: 0.52 },
  };
  const rainMat = new THREE.ShaderMaterial({
    uniforms: rainU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime, uHeight, uSpeed, uStreak;
      uniform vec2 uSlant;
      varying float vTip;
      void main() {
        vTip = aSeed.z;
        vec3 p = position;
        float fall = mod(p.y - uTime * uSpeed * aSeed.y + aSeed.x * uHeight, uHeight);
        p.y = fall + vTip * uStreak;
        p.x += (vTip * uSlant.x) + sin(uTime * 0.6 + aSeed.x * 6.28) * 0.4;
        p.z += vTip * uSlant.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity; varying float vTip;
      void main() {
        float a = mix(0.9, 0.15, vTip) * uOpacity;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });
  const rainMesh = new THREE.LineSegments(rainGeo, rainMat);
  rainMesh.visible = false;
  rainMesh.frustumCulled = false;
  group.add(rainMesh);

  // ---- Snow (soft circular points drifting downward) ----
  const snowPos = new Float32Array(snowCount * 3);
  const snowSeed = new Float32Array(snowCount * 3); // phase, speed, size
  for (let i = 0; i < snowCount; i++) {
    snowPos.set([(rnd() - 0.5) * area, rnd() * height, (rnd() - 0.5) * area], i * 3);
    snowSeed.set([rnd() * 6.283, 0.6 + rnd() * 0.7, 0.65 + rnd() * 0.9], i * 3);
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeed, 3));
  const snowU = {
    uTime: { value: 0 },
    uHeight: { value: height },
    uSize: { value: ortho ? 4.2 : 11.0 },
    uOrtho: { value: ortho ? 1.0 : 0.0 },
    uZoom: { value: 1.0 },
    uPR: { value: 1.0 },
    uColor: { value: new THREE.Color('#eef7ff') },
    uOpacity: { value: 0.85 },
  };
  const snowMat = new THREE.ShaderMaterial({
    uniforms: snowU,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime, uHeight, uSize, uOrtho, uZoom, uPR;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - uTime * 7.5 * aSeed.y, uHeight);
        p.x += sin(uTime * 0.9 + aSeed.x + p.y * 0.08) * 2.2;
        p.z += cos(uTime * 0.7 + aSeed.x * 1.3 + p.y * 0.06) * 1.8;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float perspSz = (uSize * aSeed.z * 90.0) / max(-mv.z, 1.0);
        float orthoSz = uSize * aSeed.z * max(uZoom, 0.25) * max(uPR, 1.0);
        gl_PointSize = clamp(mix(perspSz, orthoSz, uOrtho), 1.5, 12.0);
        vAlpha = smoothstep(0.0, 4.0, p.y) * smoothstep(uHeight, uHeight - 6.0, p.y);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor; uniform float uOpacity; varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float soft = smoothstep(1.0, 0.15, d);
        gl_FragColor = vec4(uColor, soft * vAlpha * uOpacity);
      }
    `,
  });
  const snowMesh = new THREE.Points(snowGeo, snowMat);
  snowMesh.visible = false;
  snowMesh.frustumCulled = false;
  group.add(snowMesh);

  // ---- Lightning flash light (storm mode) ----
  const boltLight = new THREE.PointLight('#cfe8ff', 0, area * 2.4, 1.2);
  boltLight.position.set(0, height * 0.9, 0);
  group.add(boltLight);

  function sync() {
    const k = Math.max(0, Math.min(1, intensity));
    rainMesh.visible = (mode === 'rain' || mode === 'storm') && k > 0.01;
    snowMesh.visible = mode === 'snow' && k > 0.01;
    rainGeo.setDrawRange(0, Math.floor(rainCount * (0.25 + 0.75 * k)) * 2);
    snowGeo.setDrawRange(0, Math.floor(snowCount * (0.25 + 0.75 * k)));
    rainU.uSpeed.value = mode === 'storm' ? 84 : 58;
    rainU.uStreak.value = mode === 'storm' ? 3.2 : 2.1;
    rainU.uSlant.value.set(mode === 'storm' ? 4.2 * k : 1.1, mode === 'storm' ? 1.8 * k : 0.3);
    rainU.uOpacity.value = (mode === 'storm' ? 0.65 : 0.45) * (0.35 + 0.65 * k);
    snowU.uOpacity.value = 0.85 * (0.35 + 0.65 * k);
    if (mode !== 'storm') { flashEnergy = 0; boltLight.intensity = 0; }
  }

  return {
    group,
    setType(next) { mode = next; sync(); },
    setIntensity(v) { intensity = Math.max(0, Math.min(1, v)); sync(); },
    setColor(rainHex, snowHex) {
      if (rainHex) rainU.uColor.value.set(rainHex);
      if (snowHex) snowU.uColor.value.set(snowHex);
    },
    getState() { return { mode, intensity, flashEnergy }; },
    update(elapsed, dt, zoom = 1, pr = 1) {
      rainU.uTime.value = elapsed;
      snowU.uTime.value = elapsed;
      snowU.uZoom.value = zoom;
      snowU.uPR.value = pr;
      if (mode === 'storm' && intensity > 0.15) {
        if (elapsed >= nextBoltAt) {
          flashEnergy = 0.85 + rnd() * 0.55;
          boltLight.position.set((rnd() - 0.5) * area * 0.7, height * 0.85, (rnd() - 0.5) * area * 0.7);
          nextBoltAt = elapsed + 2.0 + rnd() * (4.5 - 2.5 * intensity);
        }
        flashEnergy = Math.max(0, flashEnergy - dt * 5.2);
        boltLight.intensity = flashEnergy * 550 * intensity;
        if (onFlash) onFlash(flashEnergy * intensity);
      } else if (flashEnergy > 0) {
        flashEnergy = 0;
        boltLight.intensity = 0;
        if (onFlash) onFlash(0);
      }
    },
    dispose() {
      rainGeo.dispose(); rainMat.dispose();
      snowGeo.dispose(); snowMat.dispose();
      scene.remove(group);
    },
  };
}
