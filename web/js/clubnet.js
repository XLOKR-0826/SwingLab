// 클럽 검출 모델 (SwingTrace YOLO11m, AGPL-3.0) — 브라우저에서 onnxruntime-web으로 실행
// 출처: github.com/nishsm/golf-club-detection-swingtrace / 학습 데이터: Roboflow golf-club-tracking (CC BY 4.0)
// 가중치만 int8로 줄인 파일(약 20MB)을 받아서 실행 시 실수로 풀어 씀 → 원본과 같은 결과
(function (SL) {
  const ORT = '1.31.1';
  const C = SL.clubnet = {
    base: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT}/dist/`,
    model: 'models/swingtrace-w8.onnx', modelVer: '1',
    CLS: ['shaft', 'head', 'hands'],
  };
  let sess = null, loading = null, cv = null;

  const script = src => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('스크립트를 불러오지 못했어요')); document.head.appendChild(s);
  });

  // 모델 파일: 한 번 받으면 브라우저 저장소(Cache Storage)에 보관 → 다음부터 바로 시작
  async function modelBytes(onProgress) {
    const key = `${C.model}?mv=${C.modelVer}`;
    let cache = null;
    try { cache = await caches.open('swinglab-models'); const hit = await cache.match(key); if (hit) return new Uint8Array(await hit.arrayBuffer()); } catch (e) { cache = null; }
    const res = await fetch(key); if (!res.ok) throw new Error('모델 파일이 없어요 (' + res.status + ')');
    const total = +res.headers.get('content-length') || 20.4e6, rd = res.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onProgress && onProgress(Math.min(1, got / total)); }
    const buf = new Uint8Array(got); let o = 0; parts.forEach(p => { buf.set(p, o); o += p.length; });
    if (cache) { try { await cache.put(key, new Response(buf.slice())); } catch (e) {} }
    return buf;
  }

  C.load = (onProgress) => loading || (loading = (async () => {
    if (!window.ort) await script(C.base + 'ort.min.js');
    ort.env.wasm.wasmPaths = C.base;
    ort.env.wasm.numThreads = window.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
    const bytes = await modelBytes(onProgress);
    sess = await ort.InferenceSession.create(bytes, {
      executionProviders: ['wasm'], graphOptimizationLevel: 'all',
      extra: { session: { disable_quant_qdq: '1' } },   // int8 가중치를 미리 실수로 풀어 둠
    });
    return sess;
  })().catch(e => { loading = null; throw e; }));

  const nms = (list, th = 0.5) => {
    list.sort((a, b) => b[1] - a[1]); const keep = [];
    for (const b of list) {
      if (keep.every(k => {
        const ix = Math.max(0, Math.min(k[4], b[4]) - Math.max(k[2], b[2])), iy = Math.max(0, Math.min(k[5], b[5]) - Math.max(k[3], b[3]));
        const inter = ix * iy, u = (k[4] - k[2]) * (k[5] - k[3]) + (b[4] - b[2]) * (b[5] - b[3]) - inter;
        return inter / (u + 1e-9) < th;
      })) keep.push(b);
    }
    return keep;
  };

  // 한 장 검출 → [[클래스, 점수, x1, y1, x2, y2], ...] (좌표는 0~1 정규화)
  C.detect = async (src, sw, sh, conf = 0.25) => {
    if (!sess) await C.load();
    const S = 640, r = Math.min(S / sw, S / sh), nw = Math.round(sw * r), nh = Math.round(sh * r);
    const W = Math.ceil(nw / 32) * 32, H = Math.ceil(nh / 32) * 32, px = (W - nw) >> 1, py = (H - nh) >> 1;
    cv = cv || document.createElement('canvas');
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = 'rgb(114,114,114)'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(src, px, py, nw, nh);
    const d = ctx.getImageData(0, 0, W, H).data, n = W * H, x = new Float32Array(3 * n);
    for (let p = 0, q = 0; p < n; p++, q += 4) { x[p] = d[q] / 255; x[n + p] = d[q + 1] / 255; x[2 * n + p] = d[q + 2] / 255; }
    const out = await sess.run({ [sess.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, H, W]) });
    const y = out[sess.outputNames[0]], N = y.dims[2], v = y.data, per = [[], [], []];
    for (let i = 0; i < N; i++) {
      let c = 0, s = v[4 * N + i];
      for (let k = 1; k < 3; k++) if (v[(4 + k) * N + i] > s) { s = v[(4 + k) * N + i]; c = k; }
      if (s < conf) continue;
      const cx = v[i], cy = v[N + i], bw = v[2 * N + i], bh = v[3 * N + i];
      per[c].push([c, s, ((cx - bw / 2) - px) / r / sw, ((cy - bh / 2) - py) / r / sh, ((cx + bw / 2) - px) / r / sw, ((cy + bh / 2) - py) / r / sh]);
    }
    return per.flatMap(l => nms(l)).map(b => b.map((t, k) => (k < 1 ? t : +t.toFixed(4))));
  };
})(window.SL);
