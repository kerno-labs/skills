# Stylized Three.js maps — recipes

Copy-paste recipes for illustrative / game-style maps. All snippets assume
`import * as THREE from 'three'` with the pinned importmap from `SKILL.md` (three@0.187.0).
Working references: `templates/lowpoly-isometric-island.html`, `templates/hex-game-map.html`.

Common gotchas for three r18x (applies to every section):
- `THREE.PCFSoftShadowMap` is **deprecated since r186** (console warning) → use `THREE.PCFShadowMap` + `light.shadow.radius`.
- `THREE.Clock` is **deprecated since r183** → use `performance.now()` deltas (or `THREE.Timer`).
- Lights are physically based: a theme's `directional: [color, 1.2]` looks dim on its own. Multiply (≈2–2.5× for the sun, ≈1× ambient/hemisphere) and use `renderer.toneMapping = THREE.NeutralToneMapping` to keep pastel colors from blowing out.
- `MeshToonMaterial` has no `flatShading` option (passing it logs a warning). Get facets by `geometry.toNonIndexed(); geometry.computeVertexNormals()`.
- Seed everything (`mulberry32(seed)`) so screenshots are stable; label demo content "示例数据".

```js
// Seeded RNG + 2D simplex noise (~[-1,1]) + fbm — used by every recipe below
function mulberry32(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function createNoise2D(rng){
  const p=new Uint8Array(256).map((_,i)=>i); for(let i=255;i>0;i--){const j=Math.floor(rng()*(i+1));[p[i],p[j]]=[p[j],p[i]];}
  const perm=new Uint8Array(512).map((_,i)=>p[i&255]), G=[[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
  const F2=0.5*(Math.sqrt(3)-1), G2=(3-Math.sqrt(3))/6;
  return (x,y)=>{const s=(x+y)*F2,i=Math.floor(x+s),j=Math.floor(y+s),t=(i+j)*G2,x0=x-(i-t),y0=y-(j-t),i1=x0>y0?1:0,j1=1-i1;
    const c=[[x0,y0,0,0],[x0-i1+G2,y0-j1+G2,i1,j1],[x0-1+2*G2,y0-1+2*G2,1,1]];let n=0;
    for(const [dx,dy,oi,oj] of c){let tt=0.5-dx*dx-dy*dy;if(tt>0){const g=G[perm[(i+oi&255)+perm[j+oj&255]]&7];tt*=tt;n+=tt*tt*(g[0]*dx+g[1]*dy);}}
    return 70*n;};
}
const fbm=(noise,x,y,oct=4)=>{let a=1,f=1,s=0,n=0;for(let i=0;i<oct;i++){s+=a*noise(x*f,y*f);n+=a;a*=.5;f*=2;}return s/n;};
const smoothstep=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
```

## Isometric camera

True isometric = orthographic camera looking down the (1,1,1) diagonal: elevation `35.264°`
(polar angle from +Y `acos(1/√3) = 54.7356°`), azimuth 45°. "Game isometric" (2:1 dimetric) uses
elevation `30°` (polar `60°`).

```js
const ISO_POLAR = Math.acos(1 / Math.sqrt(3));            // 54.7356°
const FRUSTUM = 110;                                        // world units visible vertically at zoom 1
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
const target = new THREE.Vector3(0, 0, 0);
camera.position.setFromSphericalCoords(400, ISO_POLAR, Math.PI / 4).add(target);   // far enough to avoid near-clipping
camera.lookAt(target);

function resize() {
  const a = innerWidth / innerHeight;
  Object.assign(camera, { left: -FRUSTUM * a / 2, right: FRUSTUM * a / 2, top: FRUSTUM / 2, bottom: -FRUSTUM / 2 });
  camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight);
}

// Orbit only around Y; zoom changes camera.zoom (not distance) for ortho cameras
const controls = new OrbitControls(camera, renderer.domElement);
controls.minPolarAngle = controls.maxPolarAngle = ISO_POLAR;
controls.minZoom = 0.6; controls.maxZoom = 5; controls.zoomToCursor = true;
controls.enableDamping = true;
```

Animated focus (keep the iso offset, lerp target + zoom):
```js
function focusTo(p, zoom = 2.2, dur = 1.2) {
  tween = { t: 0, dur, from: controls.target.clone(), to: p.clone(), z0: camera.zoom, z1: zoom,
            offset: camera.position.clone().sub(controls.target) };
}
// in loop:
if (tween) { tween.t += dt; const k = Math.min(1, tween.t / tween.dur), e = k < .5 ? 4*k*k*k : 1 - Math.pow(-2*k + 2, 3) / 2;
  controls.target.lerpVectors(tween.from, tween.to, e); camera.position.copy(controls.target).add(tween.offset);
  camera.zoom = THREE.MathUtils.lerp(tween.z0, tween.z1, e); camera.updateProjectionMatrix(); if (k >= 1) tween = null; }
```

Gotchas:
- Ortho fog uses view depth, which is ~constant (camera is far) → theme `fog.near/far` are meaningless; skip fog or set it relative to the 400-unit camera distance.
- Shadow camera for a directional light must cover the whole diorama: `Object.assign(sun.shadow.camera, {left:-78,right:78,top:78,bottom:-78,near:1,far:420})`, `sun.shadow.normalBias = 0.05` to kill acne on flat-shaded facets.
- HTML labels: `v.copy(worldPos).project(camera)` → `x=(v.x+1)/2*w, y=(1-v.y)/2*h`; with ortho, `v.z` is always in range, so test `|v.x|,|v.y| < 1.1` for visibility.
- Use a gradient `CanvasTexture` as `scene.background` (with `colorSpace = SRGBColorSpace`) instead of a transparent canvas — post-processing passes drop alpha.

## Low poly terrain

Recipe: height grid → triangle soup (non-indexed) → **one color per face** from biome rules.
Flat shading comes from `flatShading: true` (Standard) or from face normals (non-indexed + `computeVertexNormals`).

```js
// Island height: radial coast mask (domain-warped) + fbm hills + a ridged massif
function islandHeight(x, z, noise, S = 96) {
  const R = S * 0.5;
  const wx = x + noise(x*.022 + 100, z*.022) * 10, wz = z + noise(x*.022, z*.022 + 100) * 10;  // domain warp → ragged coast
  const coast = 1 - smoothstep(0.5, 1.0, Math.hypot(wx, wz) / R);
  const e = fbm(noise, x*.05, z*.05, 4) * .5 + .5;
  const ridge = 1 - Math.abs(noise(x*.07 + 50, z*.07 - 30));                                  // ridged noise = sharp crests
  const dm = Math.hypot(wx + S*.11, wz + S*.1) / (R * .62);                                   // massif behind the view
  const mount = Math.pow(1 - smoothstep(0, 1, dm), 1.5) * (.5 + .5 * ridge) * 16;
  return -6.2 + coast * 7.3 + coast * e * e * 4.5 + mount * coast;                             // sea level = 0
}

function biomeOf(h, ny, x, z) {                    // ny = face normal.y (1 = flat)
  const j = noise(x*.12, z*.12), moist = fbm(noise, x*.045 + 200, z*.045, 3);
  if (h < -0.15) return 'seabed';
  if (h < 0.9 + j*.5) return 'sand';
  if (h > 14 + j) return 'snow';
  if (h > 9.5 + j*1.5 || (ny < .66 && h > 2.5)) return 'rock';   // steep → rock
  return moist > 0.1 - h * .025 ? 'forest' : 'grass';
}

// Build: N×N cells, alternate the diagonal per cell (breaks the grid look)
const pos = [], col = [], c = new THREE.Color();
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const P = (ii, jj) => [-half + ii*cs, H[jj*(N+1) + ii], -half + jj*cs];
  const a = P(i,j), b = P(i+1,j), cc = P(i,j+1), d = P(i+1,j+1);
  const tris = (i + j) % 2 ? [[a,b,cc],[b,d,cc]] : [[a,b,d],[a,d,cc]];
  for (const t of tris) { /* ensure CCW-from-above (swap if normal.y<0), pick color by biomeOf(avgH, ny, cx, cz),
                             c.multiplyScalar(0.9 + rng()*0.16) for facet variation, push 3 verts + same color */ }
}
geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
geo.computeVertexNormals();
new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .95 }));
```

Exact height on the triangulated surface (to drop props precisely):
```js
const heightAt = (x, z) => {
  const fx = (x + half) / cs, fz = (z + half) / cs, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const a = H[id(i,j)], b = H[id(i+1,j)], c = H[id(i,j+1)], d = H[id(i+1,j+1)];
  if ((i + j) % 2 === 0) return u >= v ? a + u*(b-a) + v*(d-b) : a + v*(c-a) + u*(d-c);
  return u + v <= 1 ? a + u*(b-a) + v*(c-a) : d + (1-u)*(c-d) + (1-v)*(b-d);
};
```

Water that reads well in low-poly:
- Separate grid at y=0, non-indexed, **vertex colors by depth** sampled from `heightAt`: foam (depth < 0.45) → shallow (water lightened 35%) → water → deep.
- Animate y on the CPU (`sum of 3 sines` of x/z/t; ~20k verts is fine), multiply by an edge factor so the diorama side walls stay sealed. `flatShading` recomputes facet normals in the shader, so no `computeVertexNormals()` per frame.
- `transparent: true, opacity: .84, depthWrite: false`, `renderOrder = 2` so the seabed shows through.
- Diorama sides: quads from the edge heights down to a base depth, vertex-color gradient soil → dark soil; translucent water walls 0.06 outside.

## Hex grid

Axial coordinates `(q, r)`, cube `s = -q-r`. **Pointy-top** layout (matches `CylinderGeometry(r, r, h, 6)`, whose first vertex points at +Z):

```js
const SQRT3 = Math.sqrt(3), size = 1;
const hexToWorld = (q, r) => [size * SQRT3 * (q + r/2), size * 1.5 * r];       // x, z
const DIRS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
const hexDist = (a, b) => (Math.abs(a.q-b.q) + Math.abs(a.q+a.r-b.q-b.r) + Math.abs(a.r-b.r)) / 2;
function worldToHex(x, z) {                                                     // + cube rounding
  const q = (SQRT3/3 * x - z/3) / size, r = (2/3 * z) / size, s = -q - r;
  let rq = Math.round(q), rr = Math.round(r), rs = Math.round(s);
  const dq = Math.abs(rq-q), dr = Math.abs(rr-r), ds = Math.abs(rs-s);
  if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
  return { q: rq, r: rr };
}
// hexagon of radius R: 3R(R+1)+1 tiles (R=14 → 631)
for (let q = -R; q <= R; q++) for (let r = Math.max(-R, -q-R); r <= Math.min(R, -q+R); r++) tiles.push({ q, r });
```
Flat-top instead: swap to `x = size*1.5*q, z = size*SQRT3*(r + q/2)` and `geometry.rotateY(Math.PI/6)`.

Instanced prisms (one draw call per material), height via scale.y, fake AO via vertex colors × instance color:
```js
const prism = new THREE.CylinderGeometry(0.95, 0.95, 1, 6, 1).translate(0, 0.5, 0);    // base at y=0, gap 0.05
const n = prism.attributes.normal, p = prism.attributes.position, col = [];
for (let i = 0; i < p.count; i++) { const v = n.getY(i) > .5 ? 1 : n.getY(i) < -.5 ? .3 : (p.getY(i) > .5 ? .85 : .42); col.push(v, v, v); }
prism.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
const mesh = new THREE.InstancedMesh(prism, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }), tiles.length);
const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
tiles.forEach((t, i) => { const [x, z] = hexToWorld(t.q, t.r);
  mesh.setMatrixAt(i, m4.compose(v.set(x, 0, z), q0, s.set(1, t.h, 1)));
  mesh.setColorAt(i, new THREE.Color(biomeColors[t.biome])); });
// vertexColors × instanceColor are multiplied in the shader → darker sides automatically
```
- Picking: `raycaster.intersectObject(mesh)[0].instanceId` → tile index.
- Outline / territory rings: `new THREE.RingGeometry(.86, .95, 6, 1, Math.PI/2).rotateX(-Math.PI/2)` as another InstancedMesh at `t.h + 0.012`, `depthWrite:false`; color per instance (faction or neon-per-biome).
- Hiding instances (fog, culling): set matrix to `new Matrix4().makeScale(0,0,0)`, then `instanceMatrix.needsUpdate = true`; changing colors needs `instanceColor.needsUpdate = true`.
- Board slab: `CylinderGeometry(√3·R·size + 1.7, …, 6).rotateY(Math.PI/6)` matches the outline of a pointy-top hex-of-hexes.

Weighted A* (cost of entering a tile; water = `Infinity`). Open list as array is fine below ~5k tiles; use a binary heap above.
```js
function astar(start, goal) {
  const open = [start], came = new Map(), g = new Map([[start, 0]]), f = new Map([[start, hexDist(start, goal)]]), closed = new Set();
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (f.get(open[i]) < f.get(open[bi])) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (cur === goal) { const path = [cur]; let c = cur; while (came.has(c)) path.unshift(c = came.get(c)); return { path, cost: g.get(goal) }; }
    closed.add(cur);
    for (const nb of neighbors(cur)) {
      const cost = COST[nb.biome]; if (!isFinite(cost) || closed.has(nb)) continue;
      const ng = g.get(cur) + cost;
      if (ng < (g.get(nb) ?? Infinity)) { came.set(nb, cur); g.set(nb, ng); f.set(nb, ng + hexDist(nb, goal)); if (!open.includes(nb)) open.push(nb); }
    }
  }
  return null;   // unreachable
}
```
Heuristic must not overestimate: multiply `hexDist` by the minimum tile cost (1 here).

Glowing animated path: `CatmullRomCurve3(points, false, 'centripetal')` through tile tops (+0.3) → `TubeGeometry(curve, n*10, .075, 8)` with a dash shader on `uv.x`:
```glsl
// fragment; uniforms uTime, uLen (= curve.getLength()), uColor
float d = fract(vUv.x * uLen * 0.9 - uTime * 1.6);
float dash = smoothstep(0.0, 0.12, d) * smoothstep(0.62, 0.42, d);
gl_FragColor = vec4(mix(uColor, vec3(1.0), dash * 0.65), 0.6 + 0.4 * dash);
```
Add a wider (r=0.2) translucent tube (additive on dark themes, normal blending on light themes — additive vanishes on light backgrounds) and an orb moving with `curve.getPointAt(t % 1)`.

Fog of war: `visible = hexDist(tile, anyOwnUnit) <= sight`; hidden tiles → `color.lerp(fogTint, .72)`, props zero-scaled, plus 2 instanced icosahedron "cloud puffs" per hidden tile bobbing in the loop.

## Voxel

Data: `Uint8Array` block ids indexed `x + SX*(z + SZ*y)`, split into 16×16×H chunks.

Option A — InstancedMesh per block type, **surface blocks only** (skip blocks whose 6 neighbors are solid):
```js
const box = new THREE.BoxGeometry(1, 1, 1);
const byType = {};            // type → [x,y,z,...]
for (let y = 0; y < SY; y++) for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) {
  const b = get(x, y, z); if (!b) continue;
  if (get(x+1,y,z) && get(x-1,y,z) && get(x,y+1,z) && get(x,y-1,z) && get(x,y,z+1) && get(x,y,z-1)) continue;  // buried
  (byType[b] ??= []).push(x, y, z);
}
for (const [type, arr] of Object.entries(byType)) {
  const im = new THREE.InstancedMesh(box, mats[type], arr.length / 3), m = new THREE.Matrix4();
  for (let i = 0; i < arr.length; i += 3) im.setMatrixAt(i / 3, m.makeTranslation(arr[i] + .5, arr[i+1] + .5, arr[i+2] + .5));
  im.castShadow = im.receiveShadow = true; scene.add(im);
}
```
Good up to ~200k visible cubes. Heightmap terrain: `h = floor((fbm(x*.03,z*.03)*.5+.5) * maxH)`, top block by height (water < sea, sand, grass, stone, snow), fill below with dirt/stone, trees as wood column + leaf blob.

Option B — **chunk mesh with face culling** (one BufferGeometry per chunk, only faces adjacent to air; per-face vertex color + simple AO by counting solid corner neighbors). 5–10× fewer triangles than instancing.

Option C — **greedy meshing**: merge coplanar same-type faces into rectangles per slice (sweep each axis, build a 2D mask, grow rectangles width-first then height). Reduces triangles another 3–10× but needs tiling textures (or vertex colors) and breaks per-face AO; use when the world is > ~1M blocks or editable worlds rebuild per chunk.

Pixel look: `renderer.setPixelRatio(1)` and render to a small `WebGLRenderTarget` (e.g. 1/3 size, `NearestFilter`) blitted full-screen; MeshLambert/Standard with `flatShading`; `voxel` theme has `biomes.wood/leaf/dirt/stone`.

## Toon

```js
// 3–4 band gradient; NearestFilter is what makes the bands hard
const grad = new THREE.DataTexture(new Uint8Array([70, 140, 210, 255]), 4, 1, THREE.RedFormat);
grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
const mat = new THREE.MeshToonMaterial({ color: '#ffd27a', gradientMap: grad });   // no flatShading option
```

Outlines — pick one:
1. **OutlineEffect** (`three/addons/effects/OutlineEffect.js`): inverted-hull in the vertex shader for every mesh; works with ortho and perspective.
   ```js
   const effect = new OutlineEffect(renderer, { defaultThickness: 0.005, defaultColor: new THREE.Color('#3a2a1a').toArray(), defaultAlpha: 1 });
   effect.render(scene, camera);                                              // instead of renderer.render
   mat.userData.outlineParameters = { visible: false };                       // opt out (water, glows, beams, labels)
   mat.userData.outlineParameters = { thickness: 0.01, color: [0,0,0] };      // per-material override
   ```
   It extrudes along vertex normals → on flat-shaded/non-indexed meshes the hull cracks at hard edges (thin gaps). Acceptable for props; for terrain keep thickness small.
2. **Manual inverted hull** for a few hero objects: clone the mesh, `MeshBasicMaterial({ color: outline, side: THREE.BackSide })`, scale 1.03–1.06 (only good for convex-ish shapes).
3. **EdgesGeometry** lines (`new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), lineMat)`) for crisp crease lines on boxes/buildings (lines are always 1px in WebGL; use `Line2`/`LineMaterial` from addons for thick lines).
4. Post-process: `OutlinePass` (addons) for selection highlights only — it is expensive for whole scenes.

Toon themes look best without tone mapping drift: keep `NeutralToneMapping` and slightly higher ambient (`0.7`).

## Paper and ink

Cheap path (no shaders): paper texture on `scene.background` (canvas noise + stains), `canvas.style.filter = 'sepia(.25) contrast(1.03)'`, a CSS overlay with `mix-blend-mode: multiply` for grain + vignette, an SVG compass rose. Used by `hex-game-map.html` vintage-paper theme.

Paper texture (CanvasTexture):
```js
function paperTexture(base = '#efe2c4', seed = 7) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), rng = mulberry32(seed);
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(90,60,30,${rng()*.06})`; g.fillRect(rng()*512, rng()*512, 1 + rng()*2, 1); }   // fibres
  for (let i = 0; i < 14; i++) { const x = rng()*512, y = rng()*512, r = 20 + rng()*60, s = g.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(0, 'rgba(150,110,60,.08)'); s.addColorStop(1, 'rgba(150,110,60,0)'); g.fillStyle = s; g.fillRect(x-r, y-r, 2*r, 2*r); }  // stains
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
```

Hatching on lit surfaces (inject into any built-in material, keeps lights/shadows):
```js
mat.onBeforeCompile = (sh) => {
  sh.uniforms.uInk = { value: new THREE.Color('#4a3320') };
  sh.fragmentShader = 'uniform vec3 uInk;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `
    #include <dithering_fragment>
    float lum = dot(gl_FragColor.rgb, vec3(.299,.587,.114));
    vec2 p = gl_FragCoord.xy;
    float h1 = step(.5, fract((p.x + p.y) * .18));          // 45° lines
    float h2 = step(.5, fract((p.x - p.y) * .18));          // cross lines
    float ink = (lum < .55 ? 1. - h1 : 0.) * .35 + (lum < .35 ? 1. - h2 : 0.) * .35;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uInk, ink);`);
};
```

Full-screen sepia + vignette + grain pass (EffectComposer `ShaderPass`, place before `OutputPass`):
```js
const VintageShader = {
  uniforms: { tDiffuse: { value: null }, uSepia: { value: .25 }, uVignette: { value: .45 }, uGrain: { value: .06 }, uTime: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSepia, uVignette, uGrain, uTime; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      vec3 s = vec3(dot(c.rgb, vec3(.393,.769,.189)), dot(c.rgb, vec3(.349,.686,.168)), dot(c.rgb, vec3(.272,.534,.131)));
      c.rgb = mix(c.rgb, s, uSepia);
      c.rgb *= 1. - uVignette * smoothstep(.35, .85, length(vUv - .5));
      c.rgb += (hash(vUv * 1000. + uTime) - .5) * uGrain;
      gl_FragColor = c; }`,
};
composer.addPass(new ShaderPass(VintageShader));   // import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
```
Theme tokens map 1:1: `vintage-paper.postfx = { vignette, sepia, grain }`.

Ink-wash (水墨) edge: darken by Fresnel (silhouettes) + noise-broken threshold so edges look brushed:
```js
mat.onBeforeCompile = (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `
    #include <dithering_fragment>
    float fres = 1. - abs(dot(normalize(vViewPosition), normal));                   // vViewPosition/normal exist in lit materials
    float n = fract(sin(dot(floor(gl_FragCoord.xy / 3.), vec2(12.98, 78.23))) * 43758.5);
    float edge = smoothstep(.55, .85, fres + n * .15);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.13), edge * .85);`);
};
```
Pair with `ink-wash` theme: light `fog` (mist), desaturated `ramp`, a red seal stamp (`highlight #b22c2c`) as an HTML element, and `EdgesGeometry` borders in `#222`.

Region borders on paper: `LineDashedMaterial({ color: '#6b4a2b', dashSize: .6, gapSize: .3 })` + `line.computeLineDistances()`.

## City

Procedural block city (no data needed) — grid of blocks separated by roads, buildings as one InstancedMesh:
```js
const BLOCK = 10, ROAD = 3, N = 12, rng = mulberry32(42), noise = createNoise2D(rng);
const box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);                                  // base at y=0
const im = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: .7 }), N * N * 9);
let k = 0; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
for (let bx = 0; bx < N; bx++) for (let bz = 0; bz < N; bz++) {
  const ox = (bx - N/2) * (BLOCK + ROAD), oz = (bz - N/2) * (BLOCK + ROAD);
  const centre = 1 - Math.hypot(bx - N/2, bz - N/2) / (N * .7);                                 // tall downtown
  if (noise(bx * .3, bz * .3) > .55) continue;                                                     // parks / plazas
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {                                        // 3×3 lots per block
    const w = BLOCK/3 - .6, h = 2 + Math.pow(rng(), 3) * 40 * Math.max(.1, centre);
    im.setMatrixAt(k, m.compose(p.set(ox + (i - 1) * BLOCK/3, 0, oz + (j - 1) * BLOCK/3), q, s.set(w, h, w)));
    im.setColorAt(k++, new THREE.Color().setHSL(.58, .1, .55 + rng() * .3));
  }
}
im.count = k;
```
- Roads: one `PlaneGeometry` ground in road color + blocks as slightly raised `BoxGeometry` sidewalks; lane markings with a repeating `CanvasTexture` (dashed line) on thin planes (`texture.repeat.set(len/4, 1)`).
- Water: a river as a `ShapeGeometry` / extruded spline (`ExtrudeGeometry` of a 2D path with depth .2) with the water shader from `effects-recipes.md#water`; or simply exclude blocks where `noise(x*.05) < -.4` and fill with a water plane at y = -0.3.
- Windows at night: in `onBeforeCompile` use world position: `step(.5, fract(vWorldPos.y * .6)) * step(.4, fract(vWorldPos.x * .8 + vWorldPos.z * .8))` × hash per building → emissive; then bloom.
- "城市白模" (white model) look: all buildings `#e8edf3`, `roughness .9`, soft shadows, AO-like vertex gradient darkening the bottom (`color *= mix(.6, 1., uv.y)` on side faces), light blue `fog`; scan-line effect from `effects-recipes.md`.
- Real footprints: prefer MapLibre `fill-extrusion` (`geo-maplibre-deckgl.md#buildings`). For Three.js, project GeoJSON polygons with `d3-geo` Mercator and `ExtrudeGeometry({ depth: height, bevelEnabled: false })`, then `mergeGeometries` per material.

## Props

All props: low segment counts, `flat()` facets, `castShadow = true`, instancing when > ~20 copies.
```js
const flat = g => { const n = g.toNonIndexed(); n.computeVertexNormals(); return n; };
// Pine: two stacked cones (merge with BufferGeometryUtils.mergeGeometries)
const pine = mergeGeometries([flat(new THREE.ConeGeometry(1, 1.9, 6).translate(0, 1.6, 0)), flat(new THREE.ConeGeometry(.75, 1.5, 6).translate(0, 2.6, 0))]);
const round = flat(new THREE.IcosahedronGeometry(1, 0).translate(0, 1.75, 0));                // deciduous
const trunk = flat(new THREE.CylinderGeometry(.13, .2, 1.2, 5).translate(0, .6, 0));
// House: box + 4-sided cone roof (rotate 45° so eaves align) + emissive window box
const body = new THREE.BoxGeometry(1.7, 1.3, 1.7).translate(0, .65, 0);
const roof = new THREE.ConeGeometry(1.55, 1.15, 4).rotateY(Math.PI / 4).translate(0, 1.875, 0);
// Mountain peak + snow cap: same cone, cap = top 38% (radius & height × .38, raised to the tip)
const peak = new THREE.ConeGeometry(.62, 1.4, 5).translate(0, .7, 0);
const cap  = new THREE.ConeGeometry(.62 * .38 + .015, 1.4 * .38 + .01, 5).translate(0, 1.4 * (1 - .38/2), 0);
// Cloud: 3–5 icosahedrons (detail 0) scaled (1.3, .8, 1), white, castShadow → moving cloud shadows
// Lighthouse: stacked tapered cylinders alternating red/white + emissive lamp + rotating additive cone beam
const beam = new THREE.ConeGeometry(2.4, 22, 20, 1, true).translate(0, -11, 0).rotateZ(Math.PI / 2);   // tip at origin, opens to +X
// beam shader: float f = clamp(1.0 - length(position)/22.0, 0.0, 1.0); alpha = pow(max(f, 1e-4), 1.6) * step(1e-4, f) * opacity; AdditiveBlending, depthWrite:false, DoubleSide
```
Placement: sample random (x,z), reject by biome / slope (`normalYAt`) / exclusion circles around POIs, set y = `heightAt(x,z) - 0.1` (sink slightly so bases never float), random Y rotation and 0.7–1.3 scale, per-instance color jitter (`setColorAt`).

Waving flag: `PlaneGeometry(.34, .2, 8, 1).translate(.17, 0, 0)` (hinge at x=0); per frame `z = sin(x*14 - t*7) * .035 * (x / .34)` on a stored copy of base positions.

Pins: icosahedron head + downward cone + pulsing `RingGeometry` on the ground (scale 1→3, opacity →0 over 1.6s). Pair with an HTML label (glass pill) that expands into a card on hover (CSS `max-height` + `transform: scale` with a springy cubic-bezier).

## Performance

- One `InstancedMesh` per (geometry, material) pair: 631 hex tiles + ~1500 props ≈ 12 draw calls. Set `im.count` to the used length; allocate `Math.max(1, n)`.
- Static scenes: `im.instanceMatrix.setUsage(THREE.StaticDrawUsage)` (default) and never touch `needsUpdate` per frame. Animated instances (water tiles, fog puffs) → update only that mesh.
- CPU wave animation of ~20k vertices is fine; beyond ~100k move it to the vertex shader (`onBeforeCompile` replacing `#include <begin_vertex>`).
- Shadows: one directional light, `mapSize` 2048, a tight shadow camera around the board; disable `castShadow` on water, rings, labels, glow meshes.
- `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`; pause the RAF loop on `document.hidden`; raycast at most once per frame (flag pointermove as dirty, resolve in the loop).
- Raycasting InstancedMesh tests every instance's bounding sphere first, so 1k instances is cheap; for a 10k-triangle terrain mesh it's fine per frame, for larger terrains raycast a low-res proxy or use `heightAt` with a ray-march.
- Rebuild (theme switch / new seed): traverse the group, collect unique geometries/materials into Sets, `dispose()` each, `instancedMesh.dispose()`, remove HTML labels.
- Merge static, non-instanced decoration with `BufferGeometryUtils.mergeGeometries` (same attribute set required: all indexed or all non-indexed).
- Bloom in lit stylized scenes: raise the threshold (≥ .7) so only emissive bits (windows, lamps, beams) glow; with dark neon themes .3 is fine.
