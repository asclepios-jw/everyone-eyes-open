// 사진에서 얼굴을 찾고 눈 뜬 정도를 잰다. 모델은 이 폴더 안의 파일에서 읽고, 사진은 어디로도 보내지 않는다
var Face = (() => {
  const script = s => new Promise((ok, no) => { const e = document.createElement('script'); e.src = s; e.onload = ok; e.onerror = () => no(Error(s + '를 읽지 못했습니다')); document.head.append(e); });
  const unzip = async b64 => { const b = atob(b64), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); };
  let L = null, ready = null;
  const load = say => ready ||= (async () => {
    say?.('얼굴 모델을 읽는 중입니다 (1/3)'); await script('vendor/vision.js'); await script('vendor/wasm.js'); say?.('얼굴 모델을 읽는 중입니다 (2/3)'); await script('vendor/model.js'); const wasm = await unzip(GZ.wasm), model = await unzip(GZ.model); GZ = {};
    // file://이나 아티팩트에서는 fetch로 wasm을 읽을 수 없어, 이미 읽어 둔 것을 건넨다
    const of = window.fetch; window.fetch = (u, o) => String(u).endsWith('mp-local.wasm') ? Promise.resolve(new Response(wasm, { headers: { 'Content-Type': 'application/wasm' } })) : of(u, o); say?.('얼굴 모델을 읽는 중입니다 (3/3)');
    try { L = await MPV.FaceLandmarker.createFromOptions({ wasmLoaderPath: 'vendor/vision_wasm_internal.js', wasmBinaryPath: 'mp-local.wasm' }, { baseOptions: { modelAssetBuffer: model, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 30, outputFaceBlendshapes: true, minFaceDetectionConfidence: .4, minFacePresenceConfidence: .4 }); } finally { window.fetch = of; }
  })().catch(e => { ready = null; throw e; });
  const box = p => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of p) { a = Math.min(a, q.x); b = Math.max(b, q.x); c = Math.min(c, q.y); d = Math.max(d, q.y); } return { x: a, y: c, w: b - a, h: d - c }; };
  const iou = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && h > 0 ? w * h / Math.min(a.w * a.h, b.w * b.h) : 0; };
  const cv = document.createElement('canvas'), crop = (im, x, y, w, h, S) => { cv.width = S; cv.height = Math.round(S * h / w); const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#888'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, x, y, w, h, 0, 0, cv.width, cv.height); return cv; };
  // 눈꺼풀 사이 높이 ÷ 눈 너비. 좌우 눈의 (위 둘, 아래 둘, 양 끝)
  const EYE = [[159, 158, 145, 153, 33, 133], [386, 385, 374, 380, 263, 362]], ear = (p, r) => EYE.map(([a, b, c, d, e, f]) => { const D = (i, j) => Math.hypot((p[i].x - p[j].x), (p[i].y - p[j].y) * r); return (D(a, c) + D(b, d)) / 2 / D(e, f); });
  const run = (im, x, y, w, h, S) => { const c = crop(im, x, y, w, h, S), r = L.detect(c), k = c.height / c.width; return r.faceLandmarks.map((p, i) => { const b = box(p), s = Object.fromEntries((r.faceBlendshapes[i]?.categories || []).map(q => [q.categoryName, q.score])), e = ear(p, k); return { x: x + b.x * w, y: y + b.y * h, w: b.w * w, h: b.h * h, blink: [s.eyeBlinkLeft ?? 0, s.eyeBlinkRight ?? 0], ear: e, smile: ((s.mouthSmileLeft || 0) + (s.mouthSmileRight || 0)) / 2, rel: p }; }); };
  // 작은 얼굴을 놓치지 않게 사진을 겹치는 조각으로도 나눠 본 뒤, 찾은 얼굴마다 확대해 다시 잰다
  async function find(im, W, H, deep = true) {
    await load(); let F = []; const add = l => { for (const f of l) { const o = F.findIndex(g => iou(f, g) > .45); if (o < 0) F.push(f); else if (f.w > F[o].w * 1.25) F[o] = f; } };
add(run(im, 0, 0, W, H, 960));
    // 찾는 모형은 조각 너비의 1/8쯤 되는 얼굴까지만 본다. 그래서 조각을 점점 잘게 나눈다. 얼굴을 찾은 뒤 두 단계를 더 가도 새 얼굴이 없으면 그만둔다
    let dry = 0; const M = Math.max(W, H); if (deep) for (const n of [2, 3.5, 6, 10, 15]) { const s = Math.min(W, H, M / n); if (s < 110) break; const nx = Math.max(1, Math.ceil((W - s) / (s * .7)) + 1), ny = Math.max(1, Math.ceil((H - s) / (s * .7)) + 1), before = F.length; let t0 = performance.now(); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { add(run(im, nx > 1 ? (W - s) * i / (nx - 1) : 0, ny > 1 ? (H - s) * j / (ny - 1) : 0, s, s, 320)); if (performance.now() - t0 > 60) { await new Promise(r => setTimeout(r)); t0 = performance.now(); } } dry = F.length > before ? 0 : dry + 1; if (F.length && dry >= 2) break; }
    const out = []; for (const f of F) { const s = Math.max(f.w, f.h) * 2, x = f.x + f.w / 2 - s / 2, y = f.y + f.h / 2 - s / 2, g = run(im, x, y, s, s, 512).filter(q => iou(q, f) > .4).sort((a, b) => b.w - a.w)[0]; if (g) { const r = s * 1.45, h = run(im, g.x + g.w / 2 - r * .46, g.y + g.h / 2 - r * .54, r, r, 384).filter(q => iou(q, g) > .6).sort((a, b) => b.w - a.w)[0], same = h && Math.max(h.w / g.w, g.w / h.w) < 1.22 && Math.max(h.h / g.h, g.h / h.h) < 1.22; if (same) out.push({ ...g, px: f.w }); } await new Promise(r => setTimeout(r)); }
    const U = out.filter((f, i) => !out.some((g, j) => j < i && iou(f, g) > .45)), mid = U.map(f => f.w).sort((a, b) => b - a)[Math.floor(U.length * .4)] || 0;  // 벽의 그림이나 무늬처럼, 다른 얼굴의 0.4배도 안 되는 것은 뺀다
    return U.filter(f => f.w > mid * .4).map(({ rel, ...f }) => ({ ...f, tiny: f.px < 40 }));
  }
  return { load, find, iou };
})();
