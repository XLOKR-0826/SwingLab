// 클럽 검출 모델 실행 전용 워커 — 분석이 끝나면 통째로 종료해서 메모리를 돌려받음
let sess = null;
self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      importScripts(m.base + 'ort.min.js');
      ort.env.wasm.wasmPaths = m.base;
      ort.env.wasm.numThreads = 1;
      sess = await ort.InferenceSession.create(new Uint8Array(m.bytes), m.opts);
      self.postMessage({ id: m.id, ok: true });
    } else if (m.type === 'run') {
      const out = await sess.run({ [sess.inputNames[0]]: new ort.Tensor('float32', m.x, m.dims) });
      const y = out[sess.outputNames[0]], data = y.data.slice();
      y.dispose && y.dispose();
      self.postMessage({ id: m.id, data, dims: y.dims }, [data.buffer]);
    }
  } catch (err) { self.postMessage({ id: m.id, err: String((err && err.message) || err) }); }
};
