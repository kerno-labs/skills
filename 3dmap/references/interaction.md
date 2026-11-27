# Interaction recipes (Three.js maps)

Hover, labels, tooltip, drill-down, camera fly and auto tour. All are implemented together in `templates/china-dashboard-extrude-flylines.html` (INTERACTION section). Assumes `renderer`, `camera`, `controls` (OrbitControls), an array `meshes` of pickable region meshes with `mesh.userData.region = { name, value, centroid, group, topMat, ... }`.

## Hover

Raycast once per frame at most (set a flag in `pointermove`, pick in the render loop).

```js
const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
let needsPick = false, hovered = null, mouse = { x: 0, y: 0 };
renderer.domElement.addEventListener('pointermove', e => {
  const r = renderer.domElement.getBoundingClientRect();
  pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  mouse = { x: e.clientX, y: e.clientY }; needsPick = true;
});
renderer.domElement.addEventListener('pointerleave', () => { hovered = null; hideTooltip(); });

function pick() {                                   // call inside loop() when needsPick
  needsPick = false;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(meshes, false)[0];   // recursive=false: only region meshes
  hovered = hit ? hit.object.userData.region : null;
  renderer.domElement.style.cursor = hovered ? 'pointer' : 'grab';
  hovered ? showTooltip(hovered, mouse.x, mouse.y) : hideTooltip();
}

// smooth highlight (in loop)
for (const r of regions) {
  r.k += ((r === hovered ? 1 : 0) - r.k) * Math.min(1, dt * 10);
  r.group.position.y = r.k * 1.2;                                   // lift
  r.topMat.emissive.copy(r.baseEmissive).lerp(hlColor, r.k * 0.55); // glow toward THEME.highlight
  r.borderMat.color.set(THEME.border.color).lerp(hlColor, r.k);
}
```

Gotchas:
- Keep the pick list small: only extruded meshes, never lines/sprites/flylines (fat-line raycasting is slow).
- Click vs drag: record `pointerdown` position; treat `pointerup` as a click only if moved < 5 px, otherwise OrbitControls dragging triggers drill-downs.
- Instanced bars: use `hit.instanceId`.
- Overlay DOM (CSS2D layer, panels) must not swallow events: `#labels { pointer-events: none }`.

## Labels

**CSS2DRenderer** (crisp text, CSS styling, Chinese fonts for free) — default for dashboards with ≤ ~100 labels.

```js
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
// <div id="labels" style="position:fixed;inset:0;pointer-events:none"></div>
const labelRenderer = new CSS2DRenderer({ element: document.getElementById('labels') });
labelRenderer.setSize(innerWidth, innerHeight);           // also in resize handler

function addLabel(parent, text, pos, cls = 'rlabel') {
  const el = document.createElement('div'); el.className = cls; el.textContent = text;
  const obj = new CSS2DObject(el); obj.position.copy(pos); parent.add(obj);
  return obj;
}
// loop: composer.render(); labelRenderer.render(scene, camera);
```
```css
.rlabel { font-size: 11px; color: var(--text); white-space: nowrap; text-shadow: 0 0 4px #000; transition: all .2s }
.rlabel.on { color: var(--hl); font-size: 14px; font-weight: 700 }
```

**Sprite labels** (in-scene, depth-tested, bloom-able, scale with distance) — for many labels or when exporting frames:

```js
function textSprite(text, { color = '#fff', size = 48, scale = 0.05 } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = `600 ${size}px 'PingFang SC','Microsoft YaHei',sans-serif`;
  c.width = Math.ceil(g.measureText(text).width) + 16; c.height = size + 16;
  g.font = `600 ${size}px 'PingFang SC','Microsoft YaHei',sans-serif`;   // reset after resize
  g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 8, c.height / 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(c.width * scale, c.height * scale, 1); s.center.set(0.5, 0);   // anchor bottom-center
  return s;
}
```

Gotchas:
- CSS2D DOM nodes are removed only when **that** object fires `removed`: before disposing a group, `group.traverse(o => o.isCSS2DObject && list.push(o)); list.forEach(o => o.removeFromParent())`.
- Hide labels with `obj.visible = false` (CSS2DRenderer sets `display:none`).
- Declutter: show labels for top-N values, or hide when `camera.position.distanceTo(obj.position) > X`.
- Sprite textures must be disposed on rebuild (`material.map.dispose()`).

## Tooltip

Fixed-position glass div following the mouse; reuse innerHTML when the hovered region hasn't changed.

```html
<div id="tooltip"></div>
<style>
#tooltip{position:fixed;pointer-events:none;opacity:0;transform:translate(14px,14px);transition:opacity .15s;
  padding:10px 14px;border-radius:8px;background:var(--panel-bg);border:1px solid var(--hl);backdrop-filter:blur(10px)}
#tooltip.show{opacity:1}
#tooltip.anchored{transform:translate(-50%,calc(-100% - 18px))}   /* above a 3D point (tour mode) */
</style>
```
```js
function showTooltip(r, x, y) {
  if (tooltip.dataset.r !== r.name) {
    tooltip.innerHTML = `<b>${r.name}</b><div>数值 <b>${r.value.toLocaleString('zh-CN')}</b></div>
      <div>排名 第 ${r.rank} / ${count}</div>${r.drillable ? '<small>点击下钻</small>' : ''}`;
    tooltip.dataset.r = r.name;
  }
  tooltip.style.left = x + 'px'; tooltip.style.top = y + 'px'; tooltip.classList.add('show');
}
// anchor to a 3D point (auto tour / selected region), every frame:
const v = r.centroid.clone().setY(r.h).project(camera);
showTooltip(r, (v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight);
```
- Flip to the left/top when `x > innerWidth - 220` to stay on-screen.
- Format numbers with `toLocaleString('zh-CN')`; show unit + share (`value / total`).

## Drilldown

Level stack + cached fetch + full dispose/rebuild + camera fly.

```js
const levelStack = [];             // [{ fc, adcode, name, isChina, parent }]
const cache = new Map();
async function fetchJSON(url) {
  if (cache.has(url)) return cache.get(url);
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
  try { const r = await fetch(url, { signal: ctrl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json(); cache.set(url, j); return j; }
  finally { clearTimeout(t); }
}
async function drillDown(region) {
  const p = region.feature.properties;
  if (busy || !(p.childrenNum > 0) || p.level === 'district') return;   // leaf → stop (maybe just focus)
  busy = true; showMini(`正在加载 ${p.name}…`);
  try {
    const fc = await fetchJSON(`https://geo.datav.aliyun.com/areas_v3/bound/${p.adcode}_full.json`);
    levelStack.push({ fc, adcode: p.adcode, name: p.name, isChina: false, parent: region.feature });
    enterLevel(levelStack.at(-1));
  } catch (e) { toast(`${p.name} 加载失败：${e.message}`); }
  finally { busy = false; hideMini(); }
}
function drillUp() { if (levelStack.length > 1) { levelStack.pop(); enterLevel(levelStack.at(-1)); } }
function enterLevel(level) {
  disposeObject(mapRoot);            // geometries + materials + CSS2D labels
  buildMap(level);                   // new projection (fit to level), regions, flylines (capital → children)
  updatePanels(level);               // title, KPIs, ranking, breadcrumb, back button visibility
  const v = homeView(level); camera.position.copy(v.pos).multiplyScalar(1.35); flyTo(v.pos, v.target, 2);
}
backBtn.onclick = drillUp; addEventListener('keydown', e => e.key === 'Escape' && drillUp());
```
Gotchas:
- Each level gets its own projection fitted to its bbox (keep the same world size so heights/camera logic stay valid).
- Province flylines: hub = `parent.properties.center` (capital), destinations = children `properties.center`.
- `710000` (Taiwan) has `childrenNum: 0`; districts have no `_full` file → guard on `childrenNum`.
- Clear hover/tour state (`hovered = tourFocus = null`) before rebuilding, or the loop touches disposed materials.

## Camera fly

Minimal tween (no library): interpolate camera position and OrbitControls target together.

```js
const tweens = new Set(); let camTween = null;
const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;    // easeInOutCubic
function flyTo(pos, target, dur = 1.6) {
  if (camTween) tweens.delete(camTween);                                          // cancel previous
  const p0 = camera.position.clone(), t0 = controls.target.clone();
  camTween = { t: 0, dur, update: k => { camera.position.lerpVectors(p0, pos, k); controls.target.lerpVectors(t0, target, k); } };
  tweens.add(camTween);
}
function updateTweens(dt) {                          // in loop, before controls.update()
  for (const tw of tweens) { tw.t = Math.min(tw.t + dt / tw.dur, 1); tw.update(ease(tw.t)); if (tw.t >= 1) tweens.delete(tw); }
}
function homeView(level) {                           // frame the map box at ~48° elevation
  const c = level.box.getCenter(new THREE.Vector3()), s = level.box.getSize(new THREE.Vector3());
  const D = Math.max(s.x / Math.min(innerWidth / innerHeight, 1.8) * 1.75, s.z * 1.25);
  return { pos: new THREE.Vector3(c.x, D * 0.74, c.z + D * 0.68), target: new THREE.Vector3(c.x, 0, c.z) };
}
const focusRegion = r => flyTo(r.centroid.clone().add(new THREE.Vector3(0, 46, 44)), r.centroid.clone().setY(0));
```
- Path arcs: lerp a third control point (`mid.y += dist * 0.3`) with a quadratic Bézier for a "swoop".
- Use `controls.enableDamping = true` and call `controls.update(dt)` every frame, otherwise the fly ends with a jump.
- Use `performance.now()` deltas (cap `dt` at 0.05 s); `THREE.Clock` is deprecated since r183 (use `THREE.Timer` or manual deltas).

## Auto tour

Cycle through the top-N regions: focus camera, highlight, anchored tooltip; stop on demand.

```js
let tourOn = false, tourIdx = 0, tourClock = 0, tourFocus = null;
function setTour(on) {
  tourOn = on; tourClock = INTERVAL; tourIdx = 0;
  if (!on) { tourFocus = null; hideTooltip(); flyTo(home.pos, home.target, 1.4); }
}
// in loop
if (tourOn) {
  tourClock += dt;
  if (tourClock >= INTERVAL) {           // e.g. 4 s
    tourClock = 0;
    const top = [...regions].sort((a, b) => b.value - a.value).slice(0, 10);
    tourFocus = top[tourIdx++ % top.length];
    focusRegion(tourFocus);              // highlight uses (r === hovered || r === tourFocus)
  }
}
if (tourFocus && !hovered) anchorTooltipTo(tourFocus);
```
- Auto-rotate is separate: `controls.autoRotate = true; controls.autoRotateSpeed = 0.5;` (pass `dt` to `controls.update(dt)`).
- Pause the tour when the user drags (`controls.addEventListener('start', () => setTour(false))`) if the dashboard is interactive; keep it running for unattended 大屏.
- Sync the ranking list: add `.on` to the list item of `tourFocus`.
- Pause everything on `document.hidden` (cancel rAF; reset `last = performance.now()` on resume so `dt` doesn't spike).


## Timeline

Smooth time-series animation across discrete keyframes (years, months, hours) using `snippets/timeline.js` (`createTimeline`, `lerpValues`), demonstrated in `templates/bars-heatmap-province.html`.

```js
const tl = createTimeline({
  frames: ['2016','2017','2018','2019','2020','2021','2022','2023','2024','2025','2026'],
  secondsPerFrame: 1.4,
  playing: true,
  onUpdate: ({ index, nextIndex, t, label, cursor }) => {
    for (const item of items) {
      const v = item.series[index] + (item.series[nextIndex] - item.series[index]) * t;
      item.bar.scale.z = heightFor(v);
      item.topUniform.value.copy(rampColor(v / globalMax));
    }
    yearEl.textContent = label;
    slider.value = cursor.toFixed(2);
  },
});
// inside rAF loop: tl.tick(dt);
```

Performance tips:
- Normalize bar heights and color ramps against a fixed `globalMax` across all keyframes (so bars visibly grow/shrink over time instead of rescaling every frame).
- Throttle expensive 2D canvas redraws (like heatmaps) and DOM ranking list re-sorts to ~5–6 Hz during playback (`elapsed - lastHeatAt > 0.16`) while updating GPU bar heights/colors every frame at 60 fps.
- Bind `Space` to `tl.toggle()` and pause `tl` automatically when `document.hidden`.
