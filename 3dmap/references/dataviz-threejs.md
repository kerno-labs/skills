# Three.js data-viz recipes

Copy-paste building blocks for dashboard maps. Reference implementation: `templates/china-dashboard-extrude-flylines.html` (all of the below, working together). Coordinates convention used everywhere:

- Projected `[px, py] = projection([lng, lat])` → world `x = px`, `z = py`, `y = up`. North is `-z`, so a camera at `+z` above looks "north-up".
- Map width ≈ 100–110 world units; extrusion heights 1–6; camera distance ≈ 120–150.
- Shared uniforms object (`U.time`, `U.scanR`, …) referenced by every `ShaderMaterial` → one update per frame animates everything.

```js
import * as THREE from 'three';
import { geoMercator } from 'd3-geo';
const U = { time: { value: 0 }, flyAlpha: { value: 1 } };   // U.time.value += dt each frame
```

## Projection

```js
// National China view (required by the quality bar)
const proj = geoMercator().center([104, 36]).scale(92).translate([0, 0]);   // ≈100 units wide

// Province / city / custom data: fit by lon/lat bbox (robust to ring winding)
function fitProjection(fc, size = 110) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const walk = c => typeof c[0] === 'number'
    ? (x0 = Math.min(x0, c[0]), x1 = Math.max(x1, c[0]), y0 = Math.min(y0, c[1]), y1 = Math.max(y1, c[1]))
    : c.forEach(walk);
  fc.features.forEach(f => f.geometry && walk(f.geometry.coordinates));
  const p = geoMercator().center([(x0 + x1) / 2, (y0 + y1) / 2]).scale(1).translate([0, 0]);
  const a = p([x0, y1]), b = p([x1, y0]);
  return p.scale(Math.min(size / Math.abs(b[0] - a[0]), size * 0.82 / Math.abs(b[1] - a[1])));
}
const toV3 = ([lng, lat], y = 0) => { const [x, z] = proj([lng, lat]); return new THREE.Vector3(x, y, z); };
```

Gotchas:
- **Don't use `projection.fitExtent/fitSize` or `geoCentroid` on DataV GeoJSON** – DataV rings follow RFC 7946 (CCW exterior); d3's spherical code expects CW, so a polygon can be read as "the whole globe minus the province" and the fit explodes. Project points individually (above) or `turf.rewind` first.
- Use `properties.centroid || properties.center` (DataV provides both) for labels/markers; `center` = capital city.
- `100000_full.json` includes islands down to 4°N; frame the camera on the mainland box (or accept the southern offset).
- Never plot raw lon/lat as x/y at country scale (distorts, and 1° ≠ 1 unit at high latitudes).

## Extrude

```js
function ringToPts(ring) {                          // project + drop duplicate / closing points
  const out = [];
  for (const c of ring) { const p = proj(c); const l = out.at(-1);
    if (!l || Math.abs(l[0] - p[0]) > 1e-4 || Math.abs(l[1] - p[1]) > 1e-4) out.push(p); }
  if (out.length > 2 && Math.hypot(out[0][0] - out.at(-1)[0], out[0][1] - out.at(-1)[1]) < 1e-4) out.pop();
  return out;
}
function extrudeFeature(f, depth, topMat, sideMat) {
  const g = f.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  const shapes = [];
  for (const poly of polys) {
    const rings = poly.map(ringToPts);
    if (rings[0].length < 3) continue;
    const s = new THREE.Shape(rings[0].map(([x, y]) => new THREE.Vector2(x, -y)));        // note -y
    rings.slice(1).forEach(h => h.length > 2 && s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, -y)))));
    shapes.push(s);
  }
  const geo = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: false, curveSegments: 1 });
  geo.rotateX(-Math.PI / 2);          // (x,-y,z) → (x, z, y): extrusion now points +Y, z = projected y
  return new THREE.Mesh(geo, [topMat, sideMat]);   // group 0 = caps, group 1 = side walls
}

// value → height + ramp color (theme.ramp has 5 stops)
const t = (v - vmin) / (vmax - vmin);
const depth = 1.6 + t * 4.2;
function rampColor(t, ramp) {
  const x = t * (ramp.length - 1), i = Math.min(Math.floor(x), ramp.length - 2);
  return new THREE.Color(ramp[i]).lerp(new THREE.Color(ramp[i + 1]), x - i);
}
const topMat = new THREE.MeshStandardMaterial({ color: rampColor(t, THEME.ramp), emissive: rampColor(t, THEME.ramp).multiplyScalar(0.2),
  metalness: THEME.land.metalness ?? 0.2, roughness: THEME.land.roughness ?? 0.6 });
```

Side wall gradient (dark at the base, glowing rim at the top) — needs height per mesh:

```js
const sideMat = new THREE.ShaderMaterial({
  transparent: true,
  uniforms: { uBottom: { value: new THREE.Color(THEME.land.side) }, uTop: { value: new THREE.Color(THEME.border.glow ?? THEME.border.color) }, uH: { value: depth } },
  vertexShader: `varying float vH; uniform float uH;
    void main(){ vH = clamp(position.y / max(uH, 1e-4), 0., 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying float vH; uniform vec3 uBottom, uTop;
    void main(){ vec3 c = mix(uBottom, uTop, pow(max(vH, 1e-4), 2.2) * .65) + uTop * smoothstep(.82, 1., vH) * .9; gl_FragColor = vec4(c, 1.); }`,
});
```

Gotchas:
- Skip `adcode: "100000_JD"` (South China Sea box, empty `name`): draw as lines only ([Borders](#borders)).
- `curveSegments: 1` – shapes are already polylines; higher values only add vertices.
- Rise-in animation: put mesh + borders + markers in one `Group` and animate `group.scale.y` from `0.001` (not 0 → singular normal matrix).
- Hover lift: lerp `group.position.y` and `topMat.emissive` toward `THEME.highlight`.
- Rebuilding (drill-down/theme): dispose `geometry` + every material in the array.

## Borders

`THREE.Line` is always 1px. Use fat lines (`LineSegments2`) for pixel-width borders; one object per region (cheap, hover-colorable).

```js
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

const segs = [];                                // [x1,y,z1, x2,y,z2, ...]
for (const ring of rings) for (let i = 0; i < ring.length; i++) {
  const a = ring[i], b = ring[(i + 1) % ring.length];
  segs.push(a[0], depth + 0.03, a[1], b[0], depth + 0.03, b[1]);   // +0.03 avoids z-fighting with the cap
}
const lineGeo = new LineSegmentsGeometry().setPositions(segs);
const border = new LineSegments2(lineGeo, new LineMaterial({ color: THEME.border.color, linewidth: 1.6, transparent: true }));
// glow: same geometry, wide + faint + additive → bloom halo
const glow = new LineSegments2(lineGeo, new LineMaterial({ color: THEME.border.glow, linewidth: 5, transparent: true, opacity: 0.18,
  depthWrite: false, blending: THREE.AdditiveBlending }));
```

Gotchas:
- `linewidth` is in screen pixels (`worldUnits: false`). `LineSegments2.onBeforeRender` updates `resolution` from the viewport automatically in r187.
- Flowing border: `new LineMaterial({ dashed: true, dashSize: 2, gapSize: 6 })`, call `line.computeLineDistances()`, animate `material.dashOffset -= dt * 8`.
- Outer country outline only: fetch `100000.json` (outline) instead of merging provinces.

## Flylines

Quadratic Bézier lifted proportionally to distance, rendered as a thin tube whose shader draws a moving light head + fading trail; plus a bright head mesh/sprite for bloom.

```js
function flyline(start, end, color, speed = 0.35, offset = Math.random()) {
  const mid = start.clone().lerp(end, 0.5); mid.y += 3 + start.distanceTo(end) * 0.33;
  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,      // NormalBlending on light themes
    uniforms: { uTime: U.time, uAlpha: U.flyAlpha, uColor: { value: new THREE.Color(color) },
                uSpeed: { value: speed }, uOffset: { value: offset }, uLen: { value: 0.3 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uTime, uSpeed, uOffset, uLen, uAlpha;
      void main(){
        float head = fract(uTime * uSpeed + uOffset), d = head - vUv.x;          // uv.x runs 0→1 along the tube
        float trail = (d >= 0. && d < uLen) ? pow(max(1. - d / uLen, 1e-4), 2.5) : 0.;
        gl_FragColor = vec4(uColor * (.6 + trail * 2.4), (.16 + trail) * uAlpha);  // >1 → bloom
      }`,
  });
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 128, 0.14, 8, false), mat);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.5) }));
  return { tube, head, curve, speed, offset };
}
// per frame: keep the head in sync with the shader
f.curve.getPointAt((elapsed * f.speed + f.offset) % 1, f.head.position);
```

Gotchas:
- `TubeGeometry` samples the path with `getPointAt` (arc-length) → `uv.x` matches `curve.getPointAt(t)`.
- Endpoints sit on extruded tops: raycast straight down onto region meshes to get `y` (`raycaster.set(new Vector3(x,200,z), new Vector3(0,-1,0))`).
- Alternative without tubes: `Line2` + `LineMaterial({dashed:true})` animating `dashOffset`; or `Points` along the curve with per-point alpha (cheaper for 1000+ lines → use deck.gl `ArcLayer` beyond that).
- Fade all lines in after the map rises by animating the shared `U.flyAlpha`.

## Bars

```js
const barGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);      // pivot at the base
// many bars → one InstancedMesh
const bars = new THREE.InstancedMesh(barGeo, new THREE.MeshStandardMaterial({ emissiveIntensity: 0.4 }), data.length);
const m = new THREE.Matrix4();
data.forEach((d, i) => {
  const p = toV3([d.lng, d.lat], baseY(d));
  const h = 1 + (d.value / vmax) * 18;
  m.compose(p, new THREE.Quaternion(), new THREE.Vector3(0.8, h, 0.8));
  bars.setMatrixAt(i, m);
  bars.setColorAt(i, rampColor(d.value / vmax, THEME.ramp));
});
bars.instanceMatrix.needsUpdate = true; bars.instanceColor.needsUpdate = true;
```
- Grow animation: store target heights, recompose matrices with `h * ease(k)` for ~1 s.
- Cylinder/hex prisms: `new THREE.CylinderGeometry(0.5, 0.5, 1, 6)` (hex) translated `(0, .5, 0)`.
- Top glow cap: add a small additive `Sprite` at `p.y + h` per bar, or a gradient shader on `uv.y`.
- Value labels: CSS2D (see `interaction.md#labels`) only for the top N bars.
- Picking instanced bars: `raycaster.intersectObject(bars)[0].instanceId`.

## Ripples

Shader on a unit plane: three expanding rings + solid core. One shared geometry, per-marker material only for color/offset.

```js
const rippleGeo = new THREE.PlaneGeometry(1, 1);
function ripple(pos, color, scale = 4, offset = 0) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: U.time, uColor: { value: new THREE.Color(color) }, uOffset: { value: offset } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uTime, uOffset;
      void main(){
        float r = length(vUv - .5) * 2.; if (r > 1.) discard; float a = 0.;
        for (int i = 0; i < 3; i++) { float t = fract(uTime * .55 + uOffset + float(i) / 3.);
          a += smoothstep(t - .08, t, r) * (1. - smoothstep(t, t + .025, r)) * (1. - t); }
        a += 1. - smoothstep(0., .14, r);
        gl_FragColor = vec4(uColor * 1.6, a);
      }`,
  });
  const m = new THREE.Mesh(rippleGeo, mat);
  m.rotation.x = -Math.PI / 2; m.position.copy(pos).add(new THREE.Vector3(0, 0.05, 0)); m.scale.setScalar(scale);
  return m;
}
// light pillar to pair with a ripple
const pillarGeo = new THREE.CylinderGeometry(0.16, 0.16, 1, 16, 1, true).translate(0, 0.5, 0);
// fragment: float f = clamp(1. - vUv.y, 0., 1.); gl_FragColor = vec4(uColor * 1.5, pow(max(f, 1e-4), 1.6) * step(1e-4, f));   pillar.scale.y = height
```
- Don't dispose a shared geometry while other markers still use it (or recreate it on rebuild).
- Parent markers to the region group so they follow hover lift / rise-in.

## Heatmap

Two good options:

1. **Canvas texture on a plane** (fast, looks smooth). Draw radial gradients in grayscale with `globalCompositeOperation='lighter'`, then colorize through the ramp:
```js
function heatTexture(points, proj, extent = 120, size = 1024, radius = 40) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  g.globalCompositeOperation = 'lighter';
  for (const p of points) {
    const [x, z] = proj([p.lng, p.lat]);
    const u = (x / extent + .5) * size, v = (z / extent + .5) * size;
    const grd = g.createRadialGradient(u, v, 0, u, v, radius);
    grd.addColorStop(0, `rgba(255,255,255,${0.15 + 0.85 * p.w})`); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(u - radius, v - radius, radius * 2, radius * 2);
  }
  const img = g.getImageData(0, 0, size, size), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i] / 255; if (!a) continue;
    const col = rampColor(a, THEME.ramp); col.convertLinearToSRGB();
    d[i] = col.r * 255; d[i + 1] = col.g * 255; d[i + 2] = col.b * 255; d[i + 3] = Math.min(255, a * 400);
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
const heat = new THREE.Mesh(new THREE.PlaneGeometry(120, 120),
  new THREE.MeshBasicMaterial({ map: heatTexture(pts, proj), transparent: true, depthWrite: false }));
heat.rotation.x = -Math.PI / 2; heat.position.y = topY + 0.05;
```
2. **3D heat surface**: use the same grayscale canvas as a `displacementMap` on a subdivided `PlaneGeometry(120,120,256,256)` with `MeshStandardMaterial({ map, displacementMap, displacementScale: 8 })`.

- Clip the heat plane to land: render it with `stencil` against extruded tops, or simply `discard` where a land mask texture is 0.
- For >50k points prefer deck.gl `HeatmapLayer`/`HexagonLayer`.

## Trails

Animated trajectories (vehicle/flight tracks) – a polyline whose shader reveals a moving segment by normalized arc length.

```js
function trail(lnglats, color, speed = 0.12, y = 0.3) {
  const pts = lnglats.map(c => toV3(c, y));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const geo = new THREE.TubeGeometry(curve, Math.max(64, pts.length * 4), 0.08, 6, false);
  const mat = flylineMaterial(color, speed);      // same shader as Flylines (uLen ~0.15 for comet tails)
  return new THREE.Mesh(geo, mat);
}
```
- Thousands of trips: one `LineSegments` with per-vertex attribute `aT` (0..1 timestamp) and fragment `alpha = smoothstep(uTime - tail, uTime, aT) * step(aT, uTime)`; all trips in one draw call.
- Real timestamps: normalize each vertex timestamp into `aT = (t - tMin) / (tMax - tMin)` and drive `uTime` from a clock/slider.
- At street scale with basemap → deck.gl `TripsLayer` instead.

## Labels

Brief – full details in `interaction.md#labels`.

```js
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
const labelRenderer = new CSS2DRenderer({ element: document.getElementById('labels') }); // pointer-events:none overlay
const el = Object.assign(document.createElement('div'), { className: 'rlabel', textContent: '广东' });
const label = new CSS2DObject(el); label.position.set(x, depth + 0.4, z); regionGroup.add(label);
// per frame: labelRenderer.render(scene, camera)
```
- Remove CSS2D objects explicitly (`obj.removeFromParent()`) before disposing a group – removing an ancestor does not remove their DOM nodes.
- Show only top-N or hovered labels when there are > ~40 regions.
