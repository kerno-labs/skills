# Effects recipes (Three.js r187)

Copy-paste snippets for decorative layers. All assume the importmap from `SKILL.md`, a
`renderer`, `scene`, `camera`, and an animation loop that advances `elapsed` (seconds).
Map conventions used by the templates: geo layers are built in the **XY plane with z = up**
inside `mapGroup`, then `mapGroup.rotation.x = -Math.PI/2` lays them on world XZ.

**Universal ShaderMaterial rule:** end every custom fragment shader with
`#include <colorspace_fragment>` so colors match built-in materials (THREE.Color uniforms are
linear; the chunk converts to sRGB when drawing to screen and is a no-op inside an
EffectComposer render target). Omitting it makes custom shaders look washed out or too dark
next to standard materials.

| Effect | Theme `effects` token | Cost |
|---|---|---|
| [Bloom](#bloom) | `postfx.bloom` | medium (full-screen passes) |
| [Scan light](#scan-light) | `scanline` | cheap |
| [Border flow](#border-flow) | `borderFlow` | cheap |
| [Particles](#particles) | `particles` | cheap (≤ 20k points) |
| [Stars](#stars) | `stars` | cheap |
| [Water](#water) | `water` | cheap–medium |
| [Grid floor](#grid-floor) | `gridFloor` | cheap |
| [Weather](#weather) | `clouds`, rain, snow | cheap–medium |
| [Day night](#day-night) | `dayNight`, `atmosphere` | cheap |

---

## Bloom

```js
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bp = THEME.postfx?.bloom ?? { strength: 1, radius: 0.4, threshold: 0.2 };
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), bp.strength, bp.radius, bp.threshold);
composer.addPass(bloom);
composer.addPass(new OutputPass());          // tone mapping + sRGB conversion — always last

// loop:  THEME.postfx?.bloom ? composer.render() : renderer.render(scene, camera);
// resize: composer.setPixelRatio(pr); composer.setSize(w, h);
```

Gotchas
- Theme `strength` values are tuned for small scenes. On dashboards with big additive layers (heatmaps, many fly lines) scale them down: `strength * 0.6`, `threshold ≥ 0.3`, otherwise everything blows out to white.
- Bloom ignores alpha: use `scene.background = CanvasTexture(gradient)` instead of a transparent canvas over a CSS gradient.
- Light themes (`minimal-light`) have no bloom — skip the composer entirely and call `renderer.render`.
- **Selective bloom** (glow only on lines/bars): render twice with layers.

```js
const BLOOM_LAYER = 1;           // obj.layers.enable(BLOOM_LAYER) on glowing objects
const darkMat = new THREE.MeshBasicMaterial({ color: 0x000000 }), saved = new Map();
const bloomComposer = new EffectComposer(renderer); bloomComposer.renderToScreen = false;
bloomComposer.addPass(new RenderPass(scene, camera)); bloomComposer.addPass(bloom);
// final composer: RenderPass + ShaderPass(mix base + bloomComposer.renderTarget2.texture) + OutputPass
function renderSelective() {
  scene.traverse(o => { if (o.isMesh && !o.layers.isEnabled(BLOOM_LAYER)) { saved.set(o, o.material); o.material = darkMat; } });
  bloomComposer.render();
  saved.forEach((m, o) => o.material = m); saved.clear();
  finalComposer.render();
}
```
Cheaper alternative: keep one composer and raise `threshold` so only bright (emissive/additive) pixels bloom.

## Scan light

Expanding ring sweep over the map (world XZ). Works as an extra transparent plane just above the land, or inline inside a floor shader.

```js
const scanMat = new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(THEME.highlight) }, uTime: { value: 0 }, uMax: { value: 200 } },
  vertexShader: `varying vec2 vPos; void main(){ vec4 w = modelMatrix*vec4(position,1.); vPos = w.xz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec3 uColor; uniform float uTime; uniform float uMax; varying vec2 vPos;
    void main(){
      float d = length(vPos), r = mod(uTime*40., uMax);
      float ring = smoothstep(r-14., r, d) * (1. - smoothstep(r, r+1.5, d));   // soft tail, hard front
      gl_FragColor = vec4(uColor, ring * (1. - r/uMax) * .8);
      #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const scan = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), scanMat);
scan.rotation.x = -Math.PI / 2; scan.position.y = landDepth + 0.15; scene.add(scan);
// loop: scanMat.uniforms.uTime.value = elapsed;
```

Variants
- **Linear sweep** (top→bottom): replace `d` with `vPos.y` (or `vPos.x`) and `r` with `mod(uTime*40., span) - span/2.`.
- **Radar sector**: `float a = atan(vPos.y, vPos.x); float s = fract((a/6.2832) - uTime*.15); alpha = pow(max(s, 1e-4), 6.) * step(1e-4, s) * step(d, R);`.
- **Clip to land** instead of a big plane: use a `ShapeGeometry(allLandShapes)` (same shapes as the extrusion) as the mesh — the sweep then only lights the land.
- **On extruded walls** (vertical scan): pass `position.z` (or world y) as a varying and use `float d = (h - fract(uTime*.3))*12.; exp(-d*d)` (avoid `pow(neg, 2.)` — undefined/NaN in GLSL/Metal).

## Border flow

Light segments running along an outline. Convert outline points into a `TubeGeometry` (arc-length UVs) or a line with a per-vertex `aDist` attribute.

```js
// pts: Vector3[] of one closed ring (e.g. country outline at z = landDepth + 0.1)
function flowLine(pts, color, { radius = 0.25, speed = 0.08, len = 0.12 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const geo = new THREE.TubeGeometry(curve, Math.min(2000, pts.length * 2), radius, 4, true);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uSpeed: { value: speed }, uLen: { value: len } },
    vertexShader: `varying float vU; void main(){ vU = uv.x; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uTime, uSpeed, uLen; varying float vU;
      void main(){
        float t = fract(vU - uTime*uSpeed);                       // 0..1 along the ring
        float seg = smoothstep(0., uLen, t) * step(t, uLen);      // one comet per ring; use fract(vU*3.) for 3 comets
        gl_FragColor = vec4(uColor*(1.+seg), .15 + seg*.85);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  return new THREE.Mesh(geo, mat);
}
```

Gotchas
- Use only the **outer outline** (e.g. `100000.json` China outline or a `topojson.merge`), not every province ring — hundreds of tubes are expensive and noisy.
- Simplify very dense rings first (keep every Nth point) — DataV outlines have thousands of points.
- `LineBasicMaterial.linewidth` is always 1px on WebGL. For thick crisp lines use `Line2` / `LineMaterial` from `three/addons/lines/` (set `material.resolution.set(w, h)` on resize), or tubes as above.
- Stacked outline copies at z = 0, −2, −4 with falling opacity give a cheap "layered glow" base (used in `bars-heatmap-province.html`).

## Particles

Floating dust rising above the map; additive round points with size attenuation.

```js
function makeParticles(n = 3000, area = 220, height = 60, color = THEME.accent[0]) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set([(Math.random() - .5) * area, Math.random() * height, (Math.random() - .5) * area], i * 3); seed[i] = Math.random(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uH: { value: height }, uColor: { value: new THREE.Color(color) }, uPR: { value: renderer.getPixelRatio() } },
    vertexShader: `attribute float aSeed; uniform float uTime, uH, uPR; varying float vA;
      void main(){ vec3 p = position; p.y = mod(p.y + uTime*(2. + aSeed*4.), uH);
        p.x += sin(uTime*.5 + aSeed*20.)*1.5;
        vA = sin(p.y/uH*3.1416);                          // fade in/out at bottom/top
        vec4 mv = modelViewMatrix*vec4(p,1.);
        gl_PointSize = (1.5 + aSeed*2.5) * uPR * (300. / -mv.z);
        gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uColor; varying float vA;
      void main(){ float d = length(gl_PointCoord-.5); if (d > .5) discard;
        gl_FragColor = vec4(uColor, smoothstep(.5, 0., d) * vA * .8);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  return new THREE.Points(g, m);
}
```
Animate on the GPU (uniform `uTime`) — never rewrite the position buffer every frame for thousands of points.

## Stars

```js
function makeStars(n = 2500, rMin = 1200, rMax = 3000) {
  const pos = new Float32Array(n * 3), size = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(rMin + Math.random() * (rMax - rMin));
    pos.set([v.x, v.y, v.z], i * 3); size[i] = 0.6 + Math.pow(Math.random(), 4) * 3.4;   // few big, many small
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  return new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() } },
    vertexShader: `attribute float aSize; uniform float uTime, uPR; varying float vA;
      void main(){ vA = .55 + .45*sin(uTime*1.5 + position.x*.05 + position.y*.03);   // twinkle
        gl_PointSize = aSize * uPR * 2.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord-.5); if (d > .5) discard;
        gl_FragColor = vec4(vec3(1.), smoothstep(.5, 0., d) * vA);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
}
```
- Keep the camera `far` > `rMax`. Stars are not size-attenuated on purpose (constant pixel size).
- Aurora sky (`auroraSky` token): a big BackSide sphere with a shader mixing `THEME.accent[0..1]` by `sin(dir.x*3. + uTime*.1) * smoothstep(.1,.6,dir.y)`.

## Water

**Stylized (dataviz)** — a large plane under the map with animated ripples/caustic noise:

```js
const waterMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uDeep: { value: new THREE.Color('#03203f') }, uShallow: { value: new THREE.Color('#1b9fe0') } },
  vertexShader: `varying vec2 vPos; void main(){ vec4 w = modelMatrix*vec4(position,1.); vPos = w.xz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform float uTime; uniform vec3 uDeep, uShallow; varying vec2 vPos;
    float n(vec2 p){ return sin(p.x)*sin(p.y); }
    void main(){
      vec2 p = vPos*.08;
      float w = n(p + uTime*.3) + .5*n(p*2.1 - uTime*.4) + .25*n(p*4.3 + uTime*.6);
      float aw = abs(w); float caustic = aw * aw * aw * .6;
      vec3 c = mix(uDeep, uShallow, .35 + .25*w) + caustic;
      float fade = 1. - smoothstep(120., 380., length(vPos));
      gl_FragColor = vec4(c, .9*fade);
      #include <colorspace_fragment>
    }`, transparent: true });
const water = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), waterMat);
water.rotation.x = -Math.PI / 2; water.position.y = -0.5;
```

**Realistic** — `three/addons/objects/Water.js` (needs a normal map image):
```js
import { Water } from 'three/addons/objects/Water.js';
const normals = new THREE.TextureLoader().load('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/textures/waternormals.jpg', t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
const ocean = new Water(new THREE.PlaneGeometry(2000, 2000), { textureWidth: 512, textureHeight: 512, waterNormals: normals,
  sunDirection: sunLight.position.clone().normalize(), sunColor: 0xffffff, waterColor: 0x001e0f, distortionScale: 3.7, fog: !!scene.fog });
ocean.rotation.x = -Math.PI / 2; scene.add(ocean);
// loop: ocean.material.uniforms.time.value += dt;
```
Water.js renders a reflection pass every frame (≈ 2× scene cost) — use it only for hero scenes, not dashboards.

**Rivers/lakes** from GeoJSON: build `ShapeGeometry` from water polygons (or tubes for river lines) at `z = landDepth + 0.02` with the stylized shader above (world-space coordinates keep the pattern continuous).

## Grid floor

Anti-aliased infinite-looking grid with radial fade (uses `fwidth`, available in WebGL2 — the only backend in r163+).

```js
const gridMat = new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(THEME.border.color) }, uOpacity: { value: 0.12 }, uTime: { value: 0 } },
  vertexShader: `varying vec2 vPos; void main(){ vec4 w = modelMatrix*vec4(position,1.); vPos = w.xz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec3 uColor; uniform float uOpacity; uniform float uTime; varying vec2 vPos;
    float grid(vec2 p, float s){ vec2 q = p/s; vec2 g = abs(fract(q-.5)-.5)/max(fwidth(q), vec2(1e-4)); return 1.-min(min(g.x,g.y),1.); }
    void main(){
      float d = length(vPos), fade = 1. - smoothstep(70., 330., d);
      float g = grid(vPos, 8.)*.45 + grid(vPos, 40.)*.8;           // minor + major lines
      float r = mod(uTime*38., 340.);
      float dr = (d-r)/2.5;
      float ring = exp(-dr*dr) * (1. - r/340.);                    // optional expanding pulse
      gl_FragColor = vec4(uColor, (g*uOpacity + ring*.3) * fade);
      #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), gridMat);
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.4; scene.add(floor);
```
- Keep `uOpacity` ≈ 0.1 on dark themes — a bright grid fights with the data.
- Light themes: replace with `THREE.ShadowMaterial({ opacity: .14 })` on a plane + `renderer.shadowMap.enabled = true` (`PCFShadowMap` — `PCFSoftShadowMap` was removed in r187 and logs a warning), `castShadow` on bars/land (`shadowFloor` token).
- Decorative rotating "radar ring": draw circles/ticks on a 1024² canvas → `CanvasTexture` on a plane, additive, `rotation.z += dt*.12`.

## Weather

### Rain
Line segments falling in a box around the camera target; GPU-animated.

```js
function makeRain(n = 8000, area = 300, h = 150) {
  const pos = new Float32Array(n * 6), seed = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = (Math.random() - .5) * area, y = Math.random() * h, z = (Math.random() - .5) * area, s = Math.random();
    pos.set([x, y, z, x, y - 2.5, z], i * 6); seed.set([s, s], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  return new THREE.LineSegments(g, new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uH: { value: h }, uColor: { value: new THREE.Color('#9fd8ff') } },
    vertexShader: `attribute float aSeed; uniform float uTime, uH; varying float vA;
      void main(){ vec3 p = position; p.y = mod(p.y - uTime*(60. + aSeed*40.), uH); p.x += p.y*.05;   // wind slant
        vA = .25 + .35*aSeed; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform vec3 uColor; varying float vA; void main(){ gl_FragColor = vec4(uColor, vA);
      #include <colorspace_fragment>
    }`,
    transparent: true, depthWrite: false }));
}
```
Both vertices of a segment share `aSeed` and fall at the same speed, so the streak keeps its length; `mod` can split a streak at the wrap point for one frame, which is invisible at rain speed.

### Snow
Reuse the [Particles](#particles) recipe with: falling `p.y = mod(p.y - uTime*(3.+aSeed*4.), uH)`, sideways drift `p.x += sin(uTime + aSeed*30.)*2.`, white color, larger soft points, normal blending (additive snow looks like sparks).

### Clouds
- **Globe**: a second sphere at `R * 1.01` with a cloud alpha texture, `transparent: true, depthWrite: false`, `rotation.y += dt*0.005`. A procedural alternative: fragment shader with fbm noise on the sphere normal, `alpha = smoothstep(.55, .8, fbm(n*3. + uTime*.01))`.
- **Flat map**: 20–40 billboard `Sprite`s with a radial-gradient canvas texture (soft white blob), random scale 20–60, drifting along x and wrapping; `opacity .35`, `depthWrite: false`. Cheap and reads well from an oblique camera.
- Cloud shadows on the map: multiply the land color by a moving noise term `1. - .25*smoothstep(.5,.8,fbm(vPos*.02 + uTime*.02))` inside `onBeforeCompile`.

```js
// fbm used above — paste into any fragment shader
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a*noise(p); p *= 2.; a *= .5; } return v; }
```

## Day night

Real terminator on a textured globe: blend day and night textures by `dot(normal, sunDir)`. Sun position from the current UTC time (sub-solar point). Implemented in `world-globe-flylines.html` (theme `satellite`).

```js
// lon/lat → xyz matching SphereGeometry UVs (equirect textures line up with no offset)
const ll2v = (lng, lat, r = 1) => { const la = lat*Math.PI/180, lo = lng*Math.PI/180;
  return new THREE.Vector3(r*Math.cos(la)*Math.cos(lo), r*Math.sin(la), -r*Math.cos(la)*Math.sin(lo)); };

function sunDirection(date = new Date()) {
  const doy = (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - Date.UTC(date.getUTCFullYear(), 0, 0)) / 864e5;
  const decl = -23.44 * Math.cos(2 * Math.PI * (doy + 10) / 365);           // solar declination (°)
  const lng = (12 - (date.getUTCHours() + date.getUTCMinutes() / 60)) * 15;  // sub-solar longitude (°)
  return ll2v(lng, decl);
}

const IMG = 'https://cdn.jsdelivr.net/npm/three-globe@2.45.0/example/img/';
const [day, night] = await Promise.all(['earth-blue-marble.jpg', 'earth-night.jpg'].map(f => new THREE.TextureLoader().loadAsync(IMG + f)));
day.colorSpace = night.colorSpace = THREE.SRGBColorSpace;

const earthMat = new THREE.ShaderMaterial({
  uniforms: { uDay: { value: day }, uNight: { value: night }, uSun: { value: sunDirection() } },
  vertexShader: `varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying vec3 vV;
    void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vW = normalize(mat3(modelMatrix)*position);
      vec4 mv = viewMatrix*w; vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform sampler2D uDay, uNight; uniform vec3 uSun; varying vec2 vUv; varying vec3 vW, vN, vV;
    void main(){
      float l = dot(vW, normalize(uSun));
      float k = smoothstep(-.12, .22, l);                                  // soft twilight band
      vec3 dayC = texture2D(uDay, vUv).rgb * (.25 + .95*max(l, 0.));
      vec3 nightC = texture2D(uNight, vUv).rgb * vec3(1.25, 1.05, .8) * 1.6;  // warm city lights
      float fr = 1. - max(dot(vN, vV), 0.);
      vec3 c = mix(nightC, dayC, k) + vec3(.35,.6,1.) * (fr * fr * fr) * (.25 + .75*k);
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }` });
const earth = new THREE.Mesh(new THREE.SphereGeometry(100, 96, 64), earthMat);
// rotate the earth? then transform uSun into the earth's local space, or compute vW in world space as above and keep uSun in world space.
```

**Atmosphere** (fresnel glow, BackSide shell):
```js
const atmo = new THREE.Mesh(new THREE.SphereGeometry(100 * 1.16, 96, 64), new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color('#5aaeff') } },
  vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.);
    vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform vec3 uColor; varying vec3 vN; varying vec3 vV;
    void main(){ float s = smoothstep(0., .52, -dot(vN, vV)); float a = pow(max(s, 1e-4), 2.2) * step(1e-4, s);   // 0 at shell edge → 1 at the globe limb
      gl_FragColor = vec4(uColor, a);
      #include <colorspace_fragment>
    }`,
  side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
```
The `.52` constant ≈ `sqrt(1 - (R/Rshell)^2)` — recompute if you change the shell radius.

**Flat-map day/night**: overlay a full-map plane whose alpha is `smoothstep(.1,-.1, dot(ll2v(lng,lat), sun))`, computing lng/lat from the plane's UV via the inverse projection (or bake the terminator into a CanvasTexture once per minute with d3 `geoCircle().center(antipode(sub-solar)).radius(90)`).

**MapLibre / Cesium**: see `geo-maplibre-deckgl.md#sky` and `globe-cesium.md#lighting` (`viewer.scene.globe.enableLighting = true`).

## Post-processing

- Order: `RenderPass` → effects (bloom, film/scanlines, FXAA/SMAA) → **`OutputPass` last**. OutputPass applies `renderer.toneMapping` and the sRGB conversion; without it the composited image is too dark.
- `renderer.toneMapping`: keep `NoToneMapping` for dashboards so theme hex colors render exactly; use `ACESFilmicToneMapping` for realistic/satellite scenes.
- **Shader NaN hazard with Bloom (macOS Metal / WebGL2)**: in GLSL, `pow(x, y)` is undefined for `x <= 0.0` (returns `NaN` on Apple Metal, even for `pow(neg, 2.0)` or `pow(1.0 - vUv.y, 1.6)` when interpolation overshoots `1.0`), and `x / fwidth(q)` produces `Inf/NaN` when `fwidth` is `0`. A single `NaN` pixel propagates through `UnrealBloomPass`'s mip blur and turns large rectangles (or the whole canvas) solid black. Always write `x * x` instead of `pow(x, 2.0)`, clamp bases with `pow(max(x, 1e-4), y)`, and guard divisors with `max(fwidth(q), vec2(1e-4))`.
- Antialiasing: `WebGLRenderer({ antialias: true })` does nothing for composer render targets. If edges look jagged with bloom, add `SMAAPass` (`three/addons/postprocessing/SMAAPass.js`) before `OutputPass` (and bypass `composer` via `renderer.render(scene, camera)` when bloom is disabled). Avoid passing a custom `{ samples: 4, type: THREE.HalfFloatType }` render target to `EffectComposer` — MSAA `RGBA16F` render targets can render completely black on macOS ANGLE Metal GPUs.
- Scanlines / hologram (`postfx.scanlines`): `ShaderPass` with `gl_FragColor = texel * (.92 + .08*sin(vUv.y*resolution.y*1.5))`.
- Chromatic aberration (`postfx.chromaticAberration`): `ShaderPass` sampling R/B at `vUv ± dir*amount`, where `dir = vUv - .5`.
- SSAO for light themes is expensive; a ShadowMaterial floor + hemisphere light gives 80 % of the look for 5 % of the cost.
- CSS2D labels (`CSS2DRenderer`) are DOM — they are not affected by bloom/post and are not occluded by geometry; hide back-facing ones manually (globe: `labelNormal.dot(cameraDir) < 0.15 → opacity 0`).

## Performance

- `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))` and the same for `composer.setPixelRatio`.
- Pause when hidden: `cancelAnimationFrame` on `document.hidden`, resume on `visibilitychange`. Use `THREE.Timer` (`timer.connect(document)`; `timer.update(); timer.getDelta()`) — `THREE.Clock` logs a deprecation warning in r187. Clamp `dt` (≤ 0.05 s) so animations don't jump after a pause.
- Animate in shaders via a `uTime` uniform; avoid per-frame buffer rewrites.
- Many identical objects (dots, bars, trees) → `InstancedMesh` + `setColorAt`. 20k instanced dots on a globe costs one draw call.
- Share geometries/materials between instances of the same look; a separate ShaderMaterial per object is fine up to a few hundred (needed for per-object uniforms), beyond that use instanced attributes.
- Merge static border lines into one `LineSegments` (pairs of points) instead of one `Line` per ring.
- Big extrusions: simplify GeoJSON first (`scripts/geojson_tools.py simplify`), `bevelEnabled: false`, and lower `curveSegments`.
- Raycast only on pointer move (set a dirty flag; pick once per frame), and only against visible pickable meshes — `Raycaster` does not skip invisible objects.
- Dispose on rebuild: geometry, material(s), textures (including `CanvasTexture`s in uniforms) — and **remove CSS2D label elements manually**: `CSS2DObject` only removes its DOM node when it is itself removed from its parent, not when an ancestor group is removed.
- Additive transparent layers: set `depthWrite: false` and an explicit `renderOrder` to avoid sorting flicker.
- Headless/CI screenshots: Chrome `--use-angle=swiftshader --enable-unsafe-swiftshader --virtual-time-budget=15000` renders WebGL without a GPU (slow but deterministic with seeded data).


## Light wall

Rising glowing perimeter curtain (电子围栏 / 光墙) along any closed or open 2D/3D point ring. Full Metal-safe implementation lives in `snippets/lightwall.js` (`createLightWall`) and is demonstrated in `templates/china-dashboard-extrude-flylines.html` and `templates/threejs-city-twin.html`.

- Extrude a ribbon strip with `uv.x` = normalized cumulative perimeter distance and `uv.y` = `0..1` height.
- Vertical falloff must use `pow(max(1.0 - h, 1e-4), 1.85) * step(1e-4, 1.0 - h)` (never raw `pow(1.0 - h, ...)` under bloom on Apple Metal).
- Combine a bright base edge (`smoothstep(0.12, 0.0, h)`), rising wave band (`fract(h * 1.6 - uTime * uSpeed)`), and perimeter streaks (`sin(vUv.x * uRepeatU * 6.283 - uTime * 3.0)`).
- On light themes, switch from `AdditiveBlending` to `NormalBlending` and lower `uOpacity` so the wall stays legible on bright backgrounds.

## City effects

Digital-twin urban shader & layer suite from `snippets/city-effects.js` (used in `templates/threejs-city-twin.html`):

- **Building night windows & scan waves** (`patchBuildingShader`): injects `vCityW` (world position, honoring `#ifdef USE_INSTANCING`) and `vCityN` into `MeshStandardMaterial.onBeforeCompile`. Side walls (`1 - smoothstep(0.55, 0.85, abs(vCityN.y))`) get hashed grid windows; add upward vertical scan `exp(-dy*dy)` and radial CBD pulse `exp(-dr*dr)` directly into `totalEmissiveRadiance`.
- **Building growth**: scale each building's `Y` from `0.001 → 1` with staggered radial delay (`delay = distFromCenter * 0.014`) and cubic ease-out, updating `InstancedMesh.instanceMatrix` only while `progress < 1`.
- **Road light flow** (`createRoadFlow`): merge all road polylines into one ribbon `BufferGeometry` with per-vertex cumulative distance (`uv.x`) and lane phase (`aPhase`) so hundreds of vehicles render in 1 draw call.
- **Radar sweep sector** (`createRadarSector`): ground-plane `ShaderMaterial` using `atan(p.y, p.x)` with Metal-safe `pow(max(s, 1e-4), 5.0) * step(1e-4, s)` trail and concentric range rings.

## Wind field

GPU/trail atmospheric & ocean-current visualization from `snippets/windfield.js` (used in `templates/wind-flow-map.html`):

- `createWindTrails` maintains a ring buffer of `(lng, lat, speed)` history per particle, advects via any `sample(lng, lat, t) => [u, v]` (analytical circulation + cyclones or bilinear `createGridSampler` over NOAA/GFS grids), and projects each trail segment onto either a 3D sphere or a flat Mercator map (`DynamicDrawUsage` `LineSegments`).
- Handle antimeridian wrap (`±180°`) by resetting all trail points on wrap so no line stretches across the globe.
- Color by speed ramp (`m/s` → Beaufort scale) multiplied by `(1 - k/N)^1.5 * lifeFade`.

## Transitions

Smooth view & theme transitions from `snippets/transitions.js` (used in `templates/china-dashboard-extrude-flylines.html`):

- **Drill-down explode / assemble**: call `explodeRegions(regions, center)` to scatter current region groups radially outward before swapping levels, then `initAssembleOffsets(newRegions, center)` so new regions converge inward while rising.
- **Theme-switch dissolve**: `createDissolvePass(THREE, ShaderPass)` runs a value-noise radial wipe with glowing theme-highlight front (`uProgress` 0→1 over ~0.7s). Keep `pass.enabled = false` once `uProgress >= 1` so normal frames incur zero overhead (and fall back to `renderer.render()` when neither bloom nor dissolve is active).

## Export

Client-side PNG screenshot & WebM video recording from `snippets/recorder.js` (`createMapRecorder`, integrated in 5 templates):

- **PNG**: pass `renderFrame: () => (useComposer ? composer.render() : renderer.render(scene, camera))` so `capturePNG()` renders synchronously right before `canvas.toBlob('image/png')` — works without `preserveDrawingBuffer: true`!
- **Video**: `canvas.captureStream(30)` + `MediaRecorder` picking the first supported MIME (`video/webm;codecs=vp9` → `vp8` → `video/webm` → `video/mp4`). Stop all stream tracks in `onstop` and revoke temporary blob URLs after download.
