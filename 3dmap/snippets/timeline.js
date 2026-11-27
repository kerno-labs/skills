/**
 * timeline.js — 3D 地图通用时间轴控制器与帧间平滑插值器
 *
 * Drives time-series choropleth, extruded heights, 3D bars, and heatmaps smoothly
 * across discrete keyframes (years, months, hours) with play/pause/speed/loop/scrub.
 *
 * Usage:
 *   const tl = createTimeline({
 *     frames: ['2018','2019','2020','2021','2022','2023','2024','2025','2026'],
 *     secondsPerFrame: 1.4,
 *     onUpdate: ({ index, nextIndex, t, label }) => { ... }
 *   });
 *   // in rAF: tl.tick(dt);
 */
export function createTimeline({ frames, secondsPerFrame = 1.4, loop = true, playing = true, speed = 1, initialCursor = 0, endHold = 0, onUpdate }) {
  const maxIdx = Math.max(0, frames.length - 1);
  let cursor = Math.max(0, Math.min(maxIdx, initialCursor)); // continuous [0, frames.length - 1]
  let isPlaying = playing;
  let rate = speed;
  let holdLeft = 0;

  function state() {
    const clamped = Math.max(0, Math.min(maxIdx, cursor));
    const index = Math.min(maxIdx, Math.floor(clamped));
    const nextIndex = Math.min(maxIdx, index + 1);
    const rawT = clamped - index;
    // Smoothstep ease between keyframes
    const t = rawT * rawT * (3 - 2 * rawT);
    const displayIndex = rawT >= 0.5 ? nextIndex : index;
    return {
      cursor: clamped,
      progress: maxIdx > 0 ? clamped / maxIdx : 0,
      index,
      nextIndex,
      t,
      rawT,
      label: frames[displayIndex],
      playing: isPlaying,
      speed: rate,
    };
  }

  function emit() { if (onUpdate) onUpdate(state()); }

  return {
    tick(dt) {
      if (!isPlaying || maxIdx === 0 || dt <= 0) return;
      if (holdLeft > 0) {
        holdLeft -= dt;
        if (holdLeft <= 0) {
          cursor = 0;
          emit();
        }
        return;
      }
      cursor += (dt * rate) / secondsPerFrame;
      if (cursor >= maxIdx) {
        if (loop) {
          if (endHold > 0) { cursor = maxIdx; holdLeft = endHold; }
          else cursor = cursor % maxIdx;
        } else {
          cursor = maxIdx; isPlaying = false;
        }
      }
      emit();
    },
    seek(val) { holdLeft = 0; cursor = Math.max(0, Math.min(maxIdx, val)); emit(); },
    seekProgress(p) { this.seek(p * maxIdx); },
    play() { if (cursor >= maxIdx && !loop) cursor = 0; isPlaying = true; emit(); },
    pause() { isPlaying = false; emit(); },
    toggle() { isPlaying ? this.pause() : this.play(); return isPlaying; },
    setSpeed(s) { rate = Math.max(0.1, +s || 1); emit(); },
    getState: state,
  };
}

/** Linearly interpolate numeric arrays or Maps between two keyframes. */
export function lerpValues(a, b, t) {
  if (Array.isArray(a)) return a.map((v, i) => v + ((b[i] ?? v) - v) * t);
  const out = {};
  for (const k of Object.keys(a)) out[k] = a[k] + ((b[k] ?? a[k]) - a[k]) * t;
  return out;
}
