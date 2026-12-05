// 클럽 검출 모델 (SwingTrace YOLO11m, AGPL-3.0) — 브라우저에서 onnxruntime-web으로 실행
// 출처: github.com/nishsm/golf-club-detection-swingtrace / 학습 데이터: Roboflow golf-club-tracking (CC BY 4.0)
// 가중치만 int8로 줄인 파일(약 20MB). 입력은 긴 변 512px (640과 검출 위치 차이 1px 이내)
(function (SL) {
  const ORT = '1.31.1';
  const C = SL.clubnet = {
    base: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT}/dist/`,
    model: 'models/swingtrace-w8.onnx', modelVer: '1',
    CLS: ['shaft', 'head', 'hands'],
  };
  let worker = null, loading = null, cv = null, seq = 0;
  const waits = {};
  const call = (msg, transfer = []) => new Promise((ok, no) => {
    const id = ++seq; waits[id] = { ok, no }; worker.postMessage({ ...msg, id }, transfer);
  });

  // 모델 파일: 한 번 받으면 브라우저 저장소(Cache Storage)에 보관 → 다음부터 바로 시작
  async function modelBytes(onProgress) {
    const key = `${C.model}?mv=${C.modelVer}`;
    let cache = null;
    try { cache = await caches.open('swinglab-models'); const hit = await cache.match(key); if (hit) return await hit.arrayBuffer(); } catch (e) { cache = null; }
    const res = await fetch(key); if (!res.ok) throw new Error('모델 파일이 없어요 (' + res.status + ')');
    const total = +res.headers.get('content-length') || 20.4e6, rd = res.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onProgress && onProgress(Math.min(1, got / total)); }
    const buf = new Uint8Array(got); let o = 0; parts.forEach(p => { buf.set(p, o); o += p.length; }); parts.length = 0;
    if (cache) { try { await cache.put(key, new Response(buf)); } catch (e) {} }
    return buf.buffer;
  }

  // 메모리 절약: 모델은 별도 워커에서 실행, int8 가중치는 그대로 두고(실수로 풀지 않음) 메모리 미리 잡기 끔
  C.load = (onProgress) => loading || (loading = (async () => {
    const url = C.workerUrl || `js/clubnet-worker.js?v=${SL.VERSION || ''}`;
    worker = new Worker(url);
    worker.onmessage = e => { const w = waits[e.data.id]; if (!w) return; delete waits[e.data.id]; e.data.err ? w.no(new Error(e.data.err)) : w.ok(e.data); };
    worker.onerror = e => { Object.values(waits).forEach(w => w.no(new Error(e.message || '워커 오류'))); };
    const bytes = await modelBytes(onProgress);
    await call({ type: 'init', base: C.base, bytes, opts: Object.assign({
      executionProviders: ['wasm'], graphOptimizationLevel: 'basic', enableCpuMemArena: false, enableMemPattern: false,
    }, C.opts || {}) }, [bytes]);
    return true;
  })().catch(e => { C.release(); throw e; }));

  // 분석이 끝나면 워커를 종료해서 모델이 쓰던 메모리를 모두 반환
  C.release = () => {
    if (worker) worker.terminate();
    worker = null; loading = null;
    Object.values(waits).forEach(w => w.no(new Error('released'))); for (const k in waits) delete waits[k];
    if (cv) { cv.width = cv.height = 1; cv = null; }
  };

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
    await C.load();
    const S = C.size || 512, r = Math.min(S / sw, S / sh), nw = Math.round(sw * r), nh = Math.round(sh * r);
    const W = Math.ceil(nw / 32) * 32, H = Math.ceil(nh / 32) * 32, px = (W - nw) >> 1, py = (H - nh) >> 1;
    cv = cv || document.createElement('canvas');
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = 'rgb(114,114,114)'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(src, px, py, nw, nh);
    const d = ctx.getImageData(0, 0, W, H).data, n = W * H, x = new Float32Array(3 * n);
    for (let p = 0, q = 0; p < n; p++, q += 4) { x[p] = d[q] / 255; x[n + p] = d[q + 1] / 255; x[2 * n + p] = d[q + 2] / 255; }
    const y = await call({ type: 'run', x, dims: [1, 3, H, W] }, [x.buffer]);
    const N = y.dims[2], v = y.data, per = [[], [], []];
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
