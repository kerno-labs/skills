/**
 * recorder.js — 3D 地图 PNG 截图导出 & WebM 视频录制 (Zero dependencies)
 *
 * Works with any Three.js / MapLibre / deck.gl / Cesium canvas.
 * Note: for WebGL canvases without `preserveDrawingBuffer: true`, pass a
 * `renderFrame` callback so capturePNG() renders immediately before `toBlob()`.
 *
 * Usage:
 *   const rec = createMapRecorder(renderer.domElement, {
 *     filename: 'china-3dmap',
 *     renderFrame: () => { composer.render(); },
 *     onStateChange: (recording, sec) => { ... }
 *   });
 *   rec.capturePNG();
 *   rec.toggleRecording();
 */
export function createMapRecorder(canvas, opts = {}) {
  const { filename = '3dmap', fps = 30, bitrate = 6_000_000, renderFrame = null, onStateChange = null } = opts;

  let mediaRecorder = null;
  let chunks = [];
  let startMs = 0;
  let timer = null;

  const stamp = () => {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  };

  function downloadBlob(blob, ext) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}-${stamp()}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function capturePNG() {
    if (renderFrame) renderFrame();
    return new Promise((resolve, reject) => {
      if (!canvas.toBlob) {
        try {
          const url = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = url; a.download = `${filename}-${stamp()}.png`; a.click();
          resolve(true);
        } catch (e) { reject(e); }
        return;
      }
      canvas.toBlob(blob => {
        if (!blob) return reject(new Error('画布导出失败（可能受跨域图片污染）'));
        downloadBlob(blob, 'png');
        resolve(true);
      }, 'image/png');
    });
  }

  function pickMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    for (const m of ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']) {
      if (MediaRecorder.isTypeSupported(m)) return m;
    }
    return '';
  }

  function startRecording() {
    if (mediaRecorder && mediaRecorder.state === 'recording') return false;
    if (!canvas.captureStream || typeof MediaRecorder === 'undefined') {
      throw new Error('当前浏览器不支持 canvas.captureStream / MediaRecorder 录屏');
    }
    const stream = canvas.captureStream(fps);
    const mimeType = pickMime();
    chunks = [];
    mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: bitrate } : { videoBitsPerSecond: bitrate });
    mediaRecorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    mediaRecorder.onstop = () => {
      clearInterval(timer); timer = null;
      stream.getTracks().forEach(t => t.stop());
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      if (chunks.length) downloadBlob(new Blob(chunks, { type: mimeType || 'video/webm' }), ext);
      chunks = [];
      if (onStateChange) onStateChange(false, 0);
    };
    mediaRecorder.start(250);
    startMs = performance.now();
    if (onStateChange) onStateChange(true, 0);
    timer = setInterval(() => {
      if (onStateChange) onStateChange(true, Math.floor((performance.now() - startMs) / 1000));
    }, 500);
    return true;
  }

  function stopRecording() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
      return true;
    }
    return false;
  }

  return {
    capturePNG,
    startRecording,
    stopRecording,
    toggleRecording() { return this.isRecording() ? (stopRecording(), false) : startRecording(); },
    isRecording() { return !!(mediaRecorder && mediaRecorder.state === 'recording'); },
  };
}
