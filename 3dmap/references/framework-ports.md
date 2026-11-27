# Framework ports (React / Vue 3 / Vite)

Default deliverable of this skill is a single HTML file. Only port when the user asks for React, Vue, Next, Nuxt or an existing Vite app. The fastest, lowest-risk port is the **engine pattern**: keep the template's Three.js / MapLibre / Cesium code imperative, wrap it in `createMap(el, opts) → { setTheme, setData, dispose }`, and mount it from a thin component. Use idiomatic R3F/TresJS only when the user's app is already built that way or wants declarative scene composition.

## Packages

Versions checked on npm in Nov 2026. Use `^` ranges in `package.json`.

| Purpose | Package | Version | Notes |
|---|---|---|---|
| Three.js | `three` / `@types/three` | 0.187.0 | Same version the HTML templates pin. `three/addons/*` maps to `examples/jsm/*` |
| React | `react`, `react-dom` | 19.3.x | R3F 9 peer: `>=19 <19.4` |
| R3F | `@react-three/fiber` | 9.8.x | Needs React 19 (R3F 8 = React 18) |
| R3F helpers | `@react-three/drei` | 10.7.x | `OrbitControls`, `Html`, `Line`, `Instances`, `Stars`, `Environment` |
| R3F post-fx | `@react-three/postprocessing` (+ `postprocessing`) | 3.2.x | `<EffectComposer><Bloom/></EffectComposer>` |
| MapLibre | `maplibre-gl` | 6.19.0 | Import `maplibre-gl/dist/maplibre-gl.css` |
| React MapLibre | `react-map-gl` | 8.1.x | Import from `react-map-gl/maplibre` |
| deck.gl | `@deck.gl/core` `@deck.gl/layers` `@deck.gl/geo-layers` `@deck.gl/aggregation-layers` `@deck.gl/mapbox` `@deck.gl/react` | 9.4.x | Keep every `@deck.gl/*` package on the same minor version |
| Cesium | `cesium` | 1.147.0 | Needs static assets copied (see below) |
| React Cesium | `resium` | 1.28.x | Peer `cesium 1.x` |
| Cesium + Vite | `vite-plugin-cesium` | 1.2.x | Copies assets and sets `CESIUM_BASE_URL` |
| Vue | `vue` | 3.5.x | |
| Vue Three | `@tresjs/core`, `@tresjs/cientos` | 5.12 / 5.13 | Optional, declarative |
| Projection | `d3-geo` | 3.1.2 | Same as templates |
| Build | `vite` 8.x, `@vitejs/plugin-react` 6.x, `@vitejs/plugin-vue` 6.x | | |

> `vue-maplibre-gl` 5.x expects `maplibre-gl ^5`. With MapLibre 6, use the plain composable shown below instead.

## Vite setup

```bash
npm create vite@latest my-map -- --template react-ts   # or vue-ts
cd my-map
npm i three d3-geo && npm i -D @types/three @types/d3-geo
# React + R3F:      npm i @react-three/fiber @react-three/drei @react-three/postprocessing postprocessing
# MapLibre+deck:    npm i maplibre-gl react-map-gl @deck.gl/core @deck.gl/layers @deck.gl/mapbox @deck.gl/react
# Cesium:           npm i cesium resium && npm i -D vite-plugin-cesium
# Vue TresJS:       npm i @tresjs/core @tresjs/cientos
```

Mapping from the template:
- Importmap entries become npm imports: `import * as THREE from 'three'` and `import { OrbitControls } from 'three/addons/controls/OrbitControls.js'`.
- Move inline `<style>` into a CSS module or a global CSS file. The container needs an explicit size (`position:fixed; inset:0` or `height:100%`). A 0-height div gives a blank canvas.
- `THEMES`: import `themes.json` directly (`import themes from './themes.json'`; Vite supports JSON imports) or copy the subset into `themes.ts`.
- Local GeoJSON goes in `public/geo/` and is fetched as `/geo/100000_full.json`. DataV URLs work the same way.
- Next.js: `const Map = dynamic(() => import('./Map'), { ssr: false })`. Nuxt: wrap the component in `<ClientOnly>`. WebGL, `window` and Cesium must never run on the server.

## Engine pattern

Refactor the template's top-level code into one module. This module stays identical for React and Vue:

```ts
// src/map/createMap.ts
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export interface MapHandle { setTheme(k: string): void; setData(d: unknown): void; dispose(): void; }

export function createMap(el: HTMLElement, opts: { theme: string; data?: unknown }): MapHandle {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2000);
  const controls = new OrbitControls(camera, renderer.domElement);
  const abort = new AbortController();                       // cancel in-flight fetches on dispose
  // ... paste SCENE / LAYERS / THEME sections from the template here ...

  const ro = new ResizeObserver(() => {                       // container-based, not window-based
    const { clientWidth: w, clientHeight: h } = el;
    if (!w || !h) return;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  });
  ro.observe(el);

  let raf = 0;
  const loop = () => { raf = requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); };
  const onVis = () => { cancelAnimationFrame(raf); raf = 0; if (!document.hidden) loop(); };
  document.addEventListener('visibilitychange', onVis);
  loop();

  return {
    setTheme(k) { /* call template applyTheme(k) */ },
    setData(d) { /* rebuild layers; dispose old geometries first */ },
    dispose() {
      abort.abort(); cancelAnimationFrame(raf); ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      controls.dispose();
      scene.traverse((o: any) => {
        o.geometry?.dispose();
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        mats.forEach((m: any) => { Object.values(m).forEach((v: any) => v?.isTexture && v.dispose()); m.dispose(); });
      });
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    },
  };
}
```

## React

### React + Three.js engine

```tsx
import { useEffect, useRef } from 'react';
import { createMap, type MapHandle } from './map/createMap';

export default function Map3D({ theme, data }: { theme: string; data?: unknown }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MapHandle | null>(null);
  useEffect(() => {                                  // mount once
    const m = createMap(el.current!, { theme, data });
    map.current = m;
    return () => { m.dispose(); map.current = null; };   // must fully undo, see StrictMode
  }, []);
  useEffect(() => { map.current?.setTheme(theme); }, [theme]);
  useEffect(() => { if (data) map.current?.setData(data); }, [data]);
  return <div ref={el} style={{ position: 'absolute', inset: 0 }} />;
}
```

### React Three Fiber (react-three-fiber + drei)

Use this when building declaratively. Map the template sections like this: SCENE becomes `<Canvas>`, LAYERS become components, ANIMATE becomes `useFrame`, INTERACTION becomes pointer events on meshes.

```tsx
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html, Line } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

function Province({ shape, depth, theme, name }: any) {
  const geo = useMemo(() => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), [shape, depth]);
  const [hover, setHover] = useState(false);
  // R3F auto-disposes geometries/materials created via JSX; one created in useMemo and passed
  // as a prop is disposed too when the mesh unmounts (dispose={null} opts out).
  return (
    <mesh geometry={geo} rotation-x={-Math.PI / 2}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true); }} onPointerOut={() => setHover(false)}>
      <meshStandardMaterial color={hover ? theme.highlight : theme.land.top} />
      {hover && <Html center distanceFactor={80}><div className="tip">{name}</div></Html>}
    </mesh>
  );
}

// InstancedMesh (voxel / bars / hex tiles): fill matrices in useLayoutEffect
function Blocks({ positions, color }: { positions: number[][]; color: string }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    positions.forEach((p, i) => ref.current.setMatrixAt(i, m.makeTranslation(p[0], p[1], p[2])));
    ref.current.instanceMatrix.needsUpdate = true;
  }, [positions]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, positions.length]} key={positions.length} castShadow receiveShadow>
      <boxGeometry /><meshLambertMaterial color={color} />
    </instancedMesh>
  );
}

function FlowShader() {                           // animate uniforms, never React state, per frame
  const mat = useRef<THREE.ShaderMaterial>(null!);
  useFrame((_, dt) => { mat.current.uniforms.uTime.value += dt; });
  return null;
}

export default function App({ theme }: any) {
  return (
    <Canvas dpr={[1, 2]} shadows camera={{ position: [0, 80, 90], fov: 40 }}
      gl={{ antialias: true }} onCreated={({ gl }) => gl.setClearColor(theme.background)}>
      <ambientLight color={theme.lights.ambient[0]} intensity={theme.lights.ambient[1]} />
      <directionalLight color={theme.lights.directional[0]} intensity={theme.lights.directional[1]} position={[50, 100, 30]} castShadow />
      {/* ...layers... */}
      <OrbitControls makeDefault enableDamping maxPolarAngle={1.4} />
      {theme.postfx.bloom && (
        <EffectComposer>
          <Bloom intensity={theme.postfx.bloom.strength} luminanceThreshold={theme.postfx.bloom.threshold} mipmapBlur />
        </EffectComposer>
      )}
    </Canvas>
  );
}
```

R3F gotchas:
- `instancedMesh` count is fixed at construction. Change `key` when the count changes, otherwise you get stale or missing instances.
- Do not `setState` inside `useFrame`. Mutate refs and uniforms instead.
- Hidden-tab pause: browsers already throttle rAF. For a hard stop, keep `frameloop` in state and set `frameloop={hidden ? 'never' : 'always'}` on `visibilitychange`.
- Tooltips: drei `<Html>` is fine for a few labels. For more than ~100 labels, use one DOM tooltip driven by pointer events, or `CSS2DRenderer` in the engine pattern.
- Custom shaders: `<shaderMaterial args={[{ uniforms, vertexShader, fragmentShader }]} />`. Memoize `uniforms` with `useMemo` so they are not recreated on every render.
- `UnrealBloomPass` from the HTML templates maps to `@react-three/postprocessing` `<Bloom>`. Values differ: start with `intensity ≈ strength`, `luminanceThreshold ≈ threshold`.

### React + MapLibre + deck.gl (react-map-gl)

```tsx
import Map, { NavigationControl, useControl } from 'react-map-gl/maplibre';
import { MapboxOverlay, type MapboxOverlayProps } from '@deck.gl/mapbox';
import { HexagonLayer } from '@deck.gl/aggregation-layers';
import { TripsLayer } from '@deck.gl/geo-layers';
import 'maplibre-gl/dist/maplibre-gl.css';

function DeckOverlay(props: MapboxOverlayProps) {
  const overlay = useControl<MapboxOverlay>(() => new MapboxOverlay(props));
  overlay.setProps(props);
  return null;
}

export default function GeoMap({ points, trips, time }: any) {
  const layers = [
    new HexagonLayer({ id: 'hex', data: points, getPosition: (d: any) => [d.lng, d.lat], radius: 800, extruded: true, elevationScale: 30 }),
    new TripsLayer({ id: 'trips', data: trips, getPath: (d: any) => d.path, getTimestamps: (d: any) => d.timestamps, currentTime: time, trailLength: 300 }),
  ];
  return (
    <Map initialViewState={{ longitude: 114.06, latitude: 22.54, zoom: 11, pitch: 55, bearing: -20 }}
      mapStyle="https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json" style={{ position: 'absolute', inset: 0 }}>
      <DeckOverlay interleaved layers={layers} />
      <NavigationControl position="top-right" />
    </Map>
  );
}
```

- To animate `TripsLayer`, keep `time` in state driven by rAF in a `useEffect`, and cancel the rAF in cleanup. Creating new layer instances every frame is the normal deck.gl pattern. Keep the same `id`.
- 3D buildings and terrain: add them in `onLoad={(e) => e.target.addLayer({...fill-extrusion...})}`. Guard with `if (!map.getLayer(id))` because StrictMode or style reloads can call it twice.
- If deck.gl should own the canvas instead: use `<DeckGL initialViewState controller layers>` from `@deck.gl/react` with `<Map>` as its child (non-interleaved).

### React + Cesium (resium)

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import cesium from 'vite-plugin-cesium';
export default defineConfig({ plugins: [react(), cesium()] });
```

```tsx
import { Viewer, Entity, CameraFlyTo, ImageryLayer } from 'resium';
import { Cartesian3, OpenStreetMapImageryProvider, Color, Ion } from 'cesium';

Ion.defaultAccessToken = '';                      // token-free: never call ion defaults
const osm = new OpenStreetMapImageryProvider({ url: 'https://tile.openstreetmap.org/' });

export default function Globe() {
  return (
    <Viewer full baseLayer={false} baseLayerPicker={false} geocoder={false} timeline={false} animation={false}
      homeButton={false} sceneModePicker={false} navigationHelpButton={false} infoBox={false}>
      <ImageryLayer imageryProvider={osm} />
      <Entity position={Cartesian3.fromDegrees(116.39, 39.9, 0)} point={{ pixelSize: 12, color: Color.CYAN }} name="北京" />
      <CameraFlyTo destination={Cartesian3.fromDegrees(104, 30, 6_000_000)} duration={0} once />
    </Viewer>
  );
}
```

- Most `<Viewer>` props are **read-only after mount** (`baseLayer`, `terrainProvider` options, widget flags). To change them, remount with a `key`.
- Create imagery and terrain providers outside render, or in `useMemo`. Recreating them on every render reloads tiles.
- Without the plugin, copy `node_modules/cesium/Build/Cesium/{Workers,Assets,Widgets,ThirdParty}` to `public/cesium` (`vite-plugin-static-copy`), set `window.CESIUM_BASE_URL = '/cesium'` before importing Cesium, and import `cesium/Build/Cesium/Widgets/widgets.css`.
- Access the raw viewer: `const ref = useRef<CesiumComponentRef<CesiumViewer>>(null); ref.current?.cesiumElement`.

## Vue 3

### Vue 3 + Three.js engine (composition API)

```vue
<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { createMap, type MapHandle } from './map/createMap';

const props = defineProps<{ theme: string; data?: unknown }>();
const el = ref<HTMLDivElement>();
const map = shallowRef<MapHandle | null>(null);           // NEVER ref()/reactive() a Three object

onMounted(() => { map.value = createMap(el.value!, { theme: props.theme, data: props.data }); });
onBeforeUnmount(() => { map.value?.dispose(); map.value = null; });
watch(() => props.theme, (t) => map.value?.setTheme(t));
watch(() => props.data, (d) => d && map.value?.setData(d));
</script>

<template><div ref="el" class="map3d" /></template>
<style scoped>.map3d { position: absolute; inset: 0; }</style>
```

**Biggest Vue gotcha:** `ref(scene)`, `reactive({ mesh })` or putting a Three, MapLibre or Cesium object into Pinia wraps it in a deep Proxy. Symptoms: huge slowdowns, `Cannot read private member`, broken `instanceof` and `matrixWorld` checks, Cesium `DeveloperError`. Use `shallowRef`, `markRaw(obj)`, or plain `let` variables in `setup`. Keep only plain data (theme key, numbers, selected region name) reactive.

Components with `<KeepAlive>`: pause in `onDeactivated` and resume in `onActivated`. Do not dispose there.

### TresJS

Declarative Three.js for Vue. It is the Vue counterpart of R3F.

```vue
<script setup lang="ts">
import { TresCanvas, useLoop } from '@tresjs/core';
import { OrbitControls } from '@tresjs/cientos';
import { shallowRef } from 'vue';
const water = shallowRef();
const { onBeforeRender } = useLoop();           // must be called inside a child of TresCanvas
onBeforeRender(({ elapsed }) => { if (water.value) water.value.material.uniforms.uTime.value = elapsed; });
</script>

<template>
  <TresCanvas :dpr="[1, 2]" clear-color="#87ceeb" shadows window-size>
    <TresPerspectiveCamera :position="[60, 50, 68]" :fov="38" />
    <OrbitControls enable-damping :max-polar-angle="1.4" />
    <TresHemisphereLight :intensity="1" />
    <TresDirectionalLight :position="[50, 100, 30]" :intensity="2" cast-shadow />
    <TresMesh ref="water" :rotation-x="-Math.PI / 2"><TresPlaneGeometry :args="[96, 96]" /><TresMeshPhongMaterial color="#3b7dd8" transparent :opacity="0.7" /></TresMesh>
  </TresCanvas>
</template>
```

- `useLoop` / `useTres` work only in components *inside* `<TresCanvas>`. Put animated layers in child components.
- For InstancedMesh-heavy templates (voxel, hex), build the mesh imperatively in a child (`const mesh = new THREE.InstancedMesh(...)`) and render it with `<primitive :object="mesh" />`. Dispose it in `onBeforeUnmount`.

### Vue 3 + MapLibre / deck.gl

```ts
// useMapLibre.ts
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { onMounted, onBeforeUnmount, shallowRef, type Ref } from 'vue';

export function useMapLibre(el: Ref<HTMLElement | undefined>, style: string) {
  const map = shallowRef<maplibregl.Map>();
  const deck = new MapboxOverlay({ interleaved: true, layers: [] });
  onMounted(() => {
    map.value = new maplibregl.Map({ container: el.value!, style, center: [114.06, 22.54], zoom: 11, pitch: 55 });
    map.value.addControl(deck);
  });
  onBeforeUnmount(() => { map.value?.removeControl(deck); deck.finalize(); map.value?.remove(); });
  return { map, setLayers: (layers: any[]) => deck.setProps({ layers }) };
}
```

### Vue 3 + Cesium

```ts
import { Viewer, OpenStreetMapImageryProvider, ImageryLayer } from 'cesium';
import 'cesium/Build/Cesium/Widgets/widgets.css';
let viewer: Viewer | undefined;                          // plain variable, not reactive
onMounted(() => {
  viewer = new Viewer(el.value!, {
    baseLayer: new ImageryLayer(new OpenStreetMapImageryProvider({ url: 'https://tile.openstreetmap.org/' })),
    baseLayerPicker: false, geocoder: false, timeline: false, animation: false,
  });
});
onBeforeUnmount(() => { if (viewer && !viewer.isDestroyed()) viewer.destroy(); viewer = undefined; });
```
Add `vite-plugin-cesium` to `vite.config.ts` (`plugins: [vue(), cesium()]`).

## StrictMode

In development, React 18 and 19 StrictMode **mounts, unmounts and re-mounts** every effect. Typical failures:

| Symptom | Cause | Fix |
|---|---|---|
| Two canvases stacked, double-speed animation | cleanup didn't remove canvas / cancel rAF | `dispose()` must `cancelAnimationFrame`, `renderer.domElement.remove()` |
| "Too many active WebGL contexts" after HMR | renderer not disposed | `renderer.dispose(); renderer.forceContextLoss()` |
| Tooltip fires twice, resize handled twice | listeners not removed | remove every `addEventListener`, `ro.disconnect()` |
| GeoJSON fetched twice / older response overwrites newer | no abort | `AbortController`, ignore `AbortError`, check a `disposed` flag before using results |
| MapLibre `Layer with id already exists` | `addLayer` in effect without guard | `if (!map.getLayer(id))`, remove in cleanup |
| Cesium `This object was destroyed` | using viewer after cleanup | check `viewer.isDestroyed()` |

Do **not** "fix" this with `const inited = useRef(false); if (inited.current) return;`. It skips the second mount but the first cleanup has already destroyed the scene, so you get a dead canvas. Make init and dispose fully symmetric instead. Vue has no double-mount, but HMR and `v-if` toggles expose the same leaks.

## Cleanup checklist

On unmount, route change or drill-down rebuild:

- [ ] `cancelAnimationFrame(raf)`; stop any `setInterval` (auto tour, clock)
- [ ] `removeEventListener` for `resize`, `pointermove`, `click`, `visibilitychange`, `keydown`; `ResizeObserver.disconnect()`
- [ ] `controls.dispose()` (OrbitControls attaches DOM listeners)
- [ ] Traverse the scene: `geometry.dispose()`, `material.dispose()`, and dispose every texture (maps, `CanvasTexture`, render targets)
- [ ] `InstancedMesh.dispose()` (frees instance attributes); `composer.dispose()` / passes `.dispose()`; `pmremGenerator.dispose()`
- [ ] `renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove()`
- [ ] CSS2D/CSS3D renderer: remove `renderer.domElement` and label elements
- [ ] `AbortController.abort()` for fetches; ignore late responses
- [ ] MapLibre: `map.remove()` (also removes controls/overlays); deck: `overlay.finalize()` / `deck.finalize()`
- [ ] Cesium: `viewer.destroy()` (or `!viewer.isDestroyed()` guard); remove `ScreenSpaceEventHandler` with `.destroy()`
- [ ] Vue: no Three/Map/Cesium instance left in reactive state or Pinia; React: no instance in state (use `useRef`)
- [ ] Drill-down in the same scene: dispose the old region group before adding the new one (`renderer.info.memory.geometries` should stay flat when you drill in and out)
