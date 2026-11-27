/**
 * transitions.js — 3D 地图转场动画：板块炸开/聚合 + 主题切换噪点溶解 (Three.js r187, Metal-safe)
 *
 * Exports:
 *   1. createDissolvePass(THREE, ShaderPass) — post-processing pass that captures the
 *      previous frame (or blends a glowing noise burn edge) when switching themes.
 *   2. explodeRegions(regions, center, { duration, spread, lift }) — Promise that
 *      scatters extruded region groups radially outward before drill-down / drill-up.
 *   3. setupAssembleIntro(regions, center, { spread, lift }) — places newly built
 *      regions slightly scattered/elevated so they smoothly converge into place.
 */

/** Radial value-noise dissolve ShaderPass for theme switching (no NaN, Metal-safe). */
export function createDissolvePass(THREE, ShaderPass) {
  const pass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uProgress: { value: 1.0 }, // 0 -> start reveal, 1 -> done (pass bypassed)
      uEdgeColor: { value: new THREE.Color('#00ffd5') },
      uAspect: { value: 1.6 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uProgress, uAspect;
      uniform vec3 uEdgeColor;
      varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec4 cur = texture2D(tDiffuse, vUv);
        if (uProgress >= 0.999) { gl_FragColor = cur; return; }
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
        float d = length(p) * 0.85;
        float n = noise(vUv * 12.0) * 0.28 + noise(vUv * 28.0) * 0.12;
        float mask = d + n;
        float front = uProgress * 1.65;
        float revealed = smoothstep(front - 0.16, front - 0.02, mask);
        float edge = smoothstep(0.14, 0.0, abs(mask - front));
        vec3 col = mix(cur.rgb, cur.rgb * 0.12, revealed) + uEdgeColor * edge * 1.45;
        gl_FragColor = vec4(col, cur.a);
      }
    `,
  });
  pass.enabled = false;
  let t = 1;
  let dur = 0.72;

  return {
    pass,
    trigger(edgeHex = '#00ffd5', duration = 0.72, aspect = innerWidth / Math.max(1, innerHeight)) {
      pass.uniforms.uEdgeColor.value.set(edgeHex);
      pass.uniforms.uAspect.value = aspect;
      pass.uniforms.uProgress.value = 0;
      t = 0;
      dur = Math.max(0.15, duration);
      pass.enabled = true;
    },
    update(dt) {
      if (!pass.enabled) return;
      t = Math.min(1, t + dt / dur);
      pass.uniforms.uProgress.value = 1 - Math.pow(1 - t, 2);
      if (t >= 1) pass.enabled = false;
    },
  };
}

/** Scatter region groups radially outward with fade-out before replacing the map level. */
export function explodeRegions(regions, center, { duration = 360, spread = 26, lift = 14 } = {}) {
  if (!regions || !regions.length) return Promise.resolve();
  const dirs = regions.map(r => {
    const dx = (r.centroid?.x ?? 0) - center.x;
    const dz = (r.centroid?.z ?? 0) - center.z;
    const len = Math.hypot(dx, dz) || 1;
    return { x: dx / len, z: dz / len, y0: r.group.position.y, sx0: r.group.scale.y };
  });
  const t0 = performance.now();
  return new Promise(resolve => {
    function step(now) {
      const k = Math.min(1, Math.max(0, (now - t0) / duration));
      const e = k * k;
      for (let i = 0; i < regions.length; i++) {
        const g = regions[i].group, d = dirs[i];
        g.position.set(d.x * spread * e, d.y0 + lift * e, d.z * spread * e);
        g.scale.y = Math.max(0.01, d.sx0 * (1 - 0.65 * e));
      }
      if (k < 1) requestAnimationFrame(step);
      else resolve();
    }
    requestAnimationFrame(step);
  });
}

/** Prepare newly constructed regions for an inward converge / assemble entrance. */
export function initAssembleOffsets(regions, center, { spread = 20, lift = 10 } = {}) {
  for (const r of regions) {
    const dx = (r.centroid?.x ?? 0) - center.x;
    const dz = (r.centroid?.z ?? 0) - center.z;
    const len = Math.hypot(dx, dz) || 1;
    r.assembleFrom = { x: (dx / len) * spread, y: lift, z: (dz / len) * spread };
  }
}
