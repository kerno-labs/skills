/**
 * lightwall.js — 3D 电子围栏 / 边界光墙 (Three.js r187, Metal-safe GLSL)
 *
 * Builds a vertical glowing curtain rising along any 2D/3D polyline or closed
 * polygon ring, with upward flowing wave bands, vertical scan lines, and a bright
 * base edge. Copy into any single-file HTML template or import as an ES module.
 *
 * Usage:
 *   const wall = createLightWall(THREE, points, { height: 6, color: THEME.highlight });
 *   scene.add(wall.mesh);
 *   // in animate(elapsed): wall.update(elapsed);
 *   // on theme switch:     wall.setColor(THEME.highlight, THEME.accent[0]);
 *   // on cleanup:          wall.dispose();
 */
export function createLightWall(THREE, points, opts = {}) {
  const {
    height = 6,
    baseY = 0,
    closed = true,
    color = '#00ffd5',
    accent = '#00e5ff',
    opacity = 0.78,
    speed = 0.7,
    additive = true,
  } = opts;

  const pts = closed ? [...points, points[0]] : [...points];
  const n = pts.length;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices = [];

  let totalLen = 0;
  const dists = [0];
  for (let i = 1; i < n; i++) {
    const a = pts[i - 1], b = pts[i];
    const ax = a.x ?? a[0], az = a.z ?? a[1];
    const bx = b.x ?? b[0], bz = b.z ?? b[1];
    totalLen += Math.hypot(bx - ax, bz - az);
    dists.push(totalLen);
  }
  const invLen = totalLen > 1e-5 ? 1 / totalLen : 1;

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const x = p.x ?? p[0];
    const y = (p.y !== undefined && !Array.isArray(p)) ? p.y : baseY;
    const z = p.z ?? p[1];
    const u = dists[i] * invLen;

    const vi = i * 2;
    positions.set([x, y, z], vi * 3);
    positions.set([x, y + height, z], (vi + 1) * 3);
    uvs.set([u, 0], vi * 2);
    uvs.set([u, 1], (vi + 1) * 2);

    if (i < n - 1) {
      const a = vi, b = vi + 1, c = vi + 2, d = vi + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const uniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(color) },
    uAccent: { value: new THREE.Color(accent) },
    uOpacity: { value: opacity },
    uSpeed: { value: speed },
    uRepeatU: { value: Math.max(4, Math.round(totalLen / 12)) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime, uOpacity, uSpeed, uRepeatU;
      uniform vec3 uColor, uAccent;
      varying vec2 vUv;
      void main() {
        float h = clamp(vUv.y, 0.0, 1.0);
        // Metal-safe fade (avoid pow(0, y))
        float invH = max(1.0 - h, 1e-4);
        float baseFade = pow(invH, 1.85) * step(1e-4, 1.0 - h);

        // Rising pulse wave
        float wave = fract(h * 1.6 - uTime * uSpeed);
        float band = smoothstep(0.0, 0.14, wave) * (1.0 - smoothstep(0.14, 0.42, wave));

        // Subtle horizontal flowing energy streaks along perimeter
        float flow = 0.5 + 0.5 * sin(vUv.x * uRepeatU * 6.2831853 - uTime * uSpeed * 3.2);
        float streak = flow * flow;

        // Bright bottom anchor edge
        float rim = smoothstep(0.12, 0.0, h) * 0.9;

        vec3 col = mix(uColor, uAccent, clamp(h * 0.7 + band * 0.4, 0.0, 1.0));
        col *= 1.0 + band * 0.85 + rim * 0.9;
        float alpha = (baseFade * (0.55 + 0.45 * streak) + band * 0.45 * invH + rim) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 4;

  return {
    mesh,
    uniforms,
    update(elapsed) { uniforms.uTime.value = elapsed; },
    setColor(c, ac) {
      uniforms.uColor.value.set(c);
      if (ac) uniforms.uAccent.value.set(ac);
    },
    setOpacity(v) { uniforms.uOpacity.value = v; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
