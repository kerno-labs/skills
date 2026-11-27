/**
 * city-effects.js — Three.js 城市数字孪生特效包 (Metal-safe GLSL)
 *
 * Exports:
 *   1. patchBuildingShader(mat, sharedU) — procedural lit night windows + vertical
 *      city-wide scan wave + height gradient tint on MeshStandardMaterial / InstancedMesh.
 *   2. createRoadFlow(THREE, polylines, opts) — flowing light trails along a road network
 *      (single merged BufferGeometry draw call with per-vertex distance + lane phase).
 *   3. createRadarSector(THREE, opts) — rotating glowing radar sweep disc on ground plane.
 *   4. animateBuildingGrowth(instancedMesh, specs, progress) — staggered elastic growth
 *      animation from ground up for procedural or OSM extruded buildings.
 */

/** Patch a Three.js MeshStandardMaterial with city scan wave + procedural night windows. */
export function patchBuildingShader(THREE, mat, sharedU) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = sharedU.time;
    sh.uniforms.uScanColor = sharedU.scanColor;
    sh.uniforms.uWinColor = sharedU.winColor;
    sh.uniforms.uWinIntensity = sharedU.winIntensity;
    sh.uniforms.uScanMaxY = sharedU.scanMaxY;
    sh.uniforms.uScanRadius = sharedU.scanRadius;

    sh.vertexShader = 'varying vec3 vCityW; varying vec3 vCityN;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvCityN = objectNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 cityWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          cityWp = instanceMatrix * cityWp;
        #endif
        vCityW = (modelMatrix * cityWp).xyz;`);

    sh.fragmentShader = `
      uniform float uTime, uWinIntensity, uScanMaxY, uScanRadius;
      uniform vec3 uScanColor, uWinColor;
      varying vec3 vCityW; varying vec3 vCityN;
      float cityHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    ` + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      // Procedural night windows on side facades only (not roofs)
      float isWall = 1.0 - smoothstep(0.55, 0.85, abs(vCityN.y));
      vec2 wCoord = vec2(vCityW.x + vCityW.z, vCityW.y) * vec2(0.75, 0.55);
      vec2 wCell = floor(wCoord);
      vec2 wF = fract(wCoord);
      float wBox = step(0.18, wF.x) * step(wF.x, 0.82) * step(0.24, wF.y) * step(wF.y, 0.72);
      float wLit = step(0.46, cityHash(wCell)) * (0.65 + 0.35 * sin(uTime * 0.6 + cityHash(wCell * 1.7) * 6.283));
      float hMask = smoothstep(0.6, 2.2, vCityW.y);
      totalEmissiveRadiance += uWinColor * wBox * wLit * isWall * hMask * uWinIntensity;

      // Vertical scan wave sweeping upward across all towers
      float sy = mod(uTime * 11.0, uScanMaxY);
      float dy = (vCityW.y - sy) / 1.4;
      float vBand = exp(-dy * dy);

      // Radial city pulse from CBD center
      float rd = length(vCityW.xz);
      float sr = mod(uTime * 28.0, uScanRadius);
      float dr = (rd - sr) / 2.6;
      float rBand = exp(-dr * dr) * (1.0 - smoothstep(uScanRadius * 0.7, uScanRadius, rd));

      totalEmissiveRadiance += uScanColor * (vBand * 0.55 + rBand * 0.45);
    `);
  };
  mat.customProgramCacheKey = () => 'city-twin-building-v1';
  return mat;
}

/** Merge road polylines into a single glowing ribbon mesh with animated light pulses. */
export function createRoadFlow(THREE, polylines, opts = {}) {
  const { width = 0.55, y = 0.14, color = '#00e5ff', headColor = '#ffffff', speed = 18, dashLen = 14, gapLen = 38 } = opts;
  const positions = [], uvs = [], phases = [], indices = [];
  let vBase = 0;

  polylines.forEach((line, li) => {
    if (line.length < 2) return;
    const phase = ((li * 0.371) % 1);
    let dist = 0;
    for (let i = 0; i < line.length; i++) {
      const p = line[i];
      const prev = line[Math.max(0, i - 1)];
      const next = line[Math.min(line.length - 1, i + 1)];
      if (i > 0) dist += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      let tx = next[0] - prev[0], tz = next[1] - prev[1];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl; tz /= tl;
      const nx = -tz * width * 0.5, nz = tx * width * 0.5;
      positions.push(p[0] - nx, y, p[1] - nz, p[0] + nx, y, p[1] + nz);
      uvs.push(dist, 0, dist, 1);
      phases.push(phase, phase);
      if (i > 0) {
        const a = vBase + (i - 1) * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    vBase += line.length * 2;
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geo.setIndex(indices);

  const uniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(color) },
    uHead: { value: new THREE.Color(headColor) },
    uSpeed: { value: speed },
    uDash: { value: dashLen },
    uPeriod: { value: dashLen + gapLen },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aPhase;
      varying vec2 vUv; varying float vPhase;
      void main() { vUv = uv; vPhase = aPhase; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float uTime, uSpeed, uDash, uPeriod;
      uniform vec3 uColor, uHead;
      varying vec2 vUv; varying float vPhase;
      void main() {
        float pos = mod(vUv.x - uTime * uSpeed + vPhase * uPeriod, uPeriod);
        float inDash = step(pos, uDash);
        float t = clamp(pos / max(uDash, 1e-4), 0.0, 1.0);
        // Metal-safe trail falloff (bright head at t -> 1, fading tail at t -> 0)
        float trail = pow(max(t, 1e-4), 2.4) * step(1e-4, t) * inDash;
        float core = 1.0 - abs(vUv.y - 0.5) * 2.0;
        float edge = smoothstep(0.0, 0.45, core);
        vec3 col = mix(uColor, uHead, trail * trail * 0.75) * (0.45 + trail * 1.9);
        float alpha = (0.14 + trail * 0.9) * edge;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;
  return {
    mesh,
    uniforms,
    update(elapsed) { uniforms.uTime.value = elapsed; },
    setColor(c, h) { uniforms.uColor.value.set(c); if (h) uniforms.uHead.value.set(h); },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

/** Rotating glowing radar sweep sector with concentric range rings. */
export function createRadarSector(THREE, opts = {}) {
  const { radius = 26, y = 0.22, color = '#00ffd5', speed = 0.55, opacity = 0.75 } = opts;
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2);
  const uniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(color) },
    uSpeed: { value: speed },
    uOpacity: { value: opacity },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime, uSpeed, uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = (r > 1e-4) ? (atan(p.y, p.x) / 6.2831853 + 0.5) : 0.0;
        float s = fract(ang - uTime * uSpeed);
        // Metal-safe sector trail
        float sector = pow(max(s, 1e-4), 5.0) * step(1e-4, s);
        float lead = smoothstep(0.985, 1.0, s) * 1.4;
        float rings = smoothstep(0.025, 0.0, abs(fract(r * 4.0) - 0.5) * 0.5) * 0.35;
        float outer = smoothstep(0.96, 1.0, r) * 0.8;
        float a = (sector * 0.65 + lead + rings + outer) * (1.0 - smoothstep(0.99, 1.0, r)) * uOpacity;
        gl_FragColor = vec4(uColor * (1.0 + lead * 0.8), clamp(a, 0.0, 1.0));
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y;
  mesh.renderOrder = 2;
  return {
    mesh,
    uniforms,
    update(elapsed) { uniforms.uTime.value = elapsed; },
    setColor(c) { uniforms.uColor.value.set(c); },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

/**
 * Staggered building growth animation for an InstancedMesh of unit-height boxes.
 * @param {object} THREE
 * @param {THREE.InstancedMesh} instancedMesh
 * @param {Array<{x:number,z:number,w:number,d:number,h:number,delay?:number,rotY?:number}>} specs
 * @param {number} progress overall animation progress in [0, 1]
 */
export function animateBuildingGrowth(THREE, instancedMesh, specs, progress) {
  const p = Math.max(0, Math.min(1, progress));
  const dummy = new THREE.Object3D();
  for (let i = 0; i < specs.length; i++) {
    const b = specs[i];
    const delay = b.delay ?? 0;
    const local = Math.max(0, Math.min(1, (p - delay) / Math.max(1e-4, 1 - delay)));
    const ease = 1 - Math.pow(1 - local, 3);
    const curH = Math.max(0.001, b.h * ease);
    dummy.position.set(b.x, curH * 0.5, b.z);
    dummy.rotation.set(0, b.rotY || 0, 0);
    dummy.scale.set(b.w, curH, b.d);
    dummy.updateMatrix();
    instancedMesh.setMatrixAt(i, dummy.matrix);
  }
  instancedMesh.instanceMatrix.needsUpdate = true;
}
