// 스윙 분석: 프레임 추출 → 관절/클럽헤드 추정 → 구간 검출 → 템포 → 진단
(function (SL) {
  const A = {};
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.min(a[2] ?? 1, b[2] ?? 1)];
  const deg = (r) => r * 180 / Math.PI;
  const angleAt = (a, b, c) => { // b에서의 각도
    const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]];
    const d = Math.hypot(...v1) * Math.hypot(...v2); if (!d) return null;
    return deg(Math.acos(SL.clamp((v1[0] * v2[0] + v1[1] * v2[1]) / d, -1, 1)));
  };
  const median = (arr) => { const s = arr.filter(v => v != null && isFinite(v)).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
  A.util = { dist, mid, angleAt, median };

  // 정규화 좌표를 (x*가로세로비, y)로 바꿔 거리 계산을 등방성으로
  const P = (lm, k, ar) => lm && lm[k] ? [lm[k][0] * ar, lm[k][1], lm[k][2]] : null;
  const handsOf = (lm, ar) => lm ? mid(P(lm, 15, ar), P(lm, 16, ar)) : null;
  const torsoOf = (lm, ar) => lm ? dist(mid(P(lm, 11, ar), P(lm, 12, ar)), mid(P(lm, 23, ar), P(lm, 24, ar))) : null;
  A.handsOf = handsOf; A.torsoOf = torsoOf; A.P = P;

  // ---------------- 1. 프레임 추출 ----------------
  // 프레임 한 장: 회색조(클럽 추정용) + 관절
  const grabber = (video, ar) => {
    const W = 192, H = Math.round(192 / ar);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    return { W, H, gray() {
      ctx.drawImage(video, 0, 0, W, H);
      const d = ctx.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H);
      for (let p = 0, q = 0; p < g.length; p++, q += 4) g[p] = (d[q] * 77 + d[q + 1] * 150 + d[q + 2] * 29) >> 8;
      return g;
    } };
  };

  // 긴 영상(슬로모션 등)에서 실제 스윙이 있는 구간 찾기: 손이 가장 크게 오르내린 움직임 덩어리
  A.findSwingWindow = (frames, ar) => {
    const T = median(frames.map(f => torsoOf(f.lm, ar))) || 0.2;
    const raw = frames.map(f => (f.lm ? handsOf(f.lm, ar) : null));
    // 한 장만 튀는 오검출은 앞뒤와 비교해 걸러냄
    const md = (a, b, c) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
    const pts = raw.map((p, i) => { const a = raw[i - 1], c = raw[i + 1]; return p && a && c ? [md(a[0], p[0], c[0]), md(a[1], p[1], c[1])] : p; });
    const mv = pts.map((p, i) => { const q = pts[i - 1]; return p && q ? dist(p, q) / T : 0; });
    const peak = Math.max(...mv);
    if (!(peak > 0)) return null;
    const on = mv.map(v => v > Math.max(0.05, peak * 0.12));
    // 움직임이 있는 프레임을 1초 이내 공백은 이어서 덩어리로
    const gap = Math.max(2, Math.round(1 / Math.max(1e-3, (frames[1] ? frames[1].t - frames[0].t : 0.2))));
    const runs = []; let cur = null, last = -1e9;
    on.forEach((v, i) => { if (!v) return; if (cur && i - last <= gap) cur[1] = i; else { cur = [i, i]; runs.push(cur); } last = i; });
    if (!runs.length) return null;
    const travel = ([a, b]) => { const ys = pts.slice(Math.max(0, a - 1), b + 2).filter(Boolean).map(p => p[1]); return ys.length ? Math.max(...ys) - Math.min(...ys) : 0; };
    const best = runs.reduce((x, y) => (travel(y) > travel(x) ? y : x));
    // 느린 테이크어웨이는 움직임 기준에 안 걸리므로, 손이 어드레스 높이로 내려올 때까지 앞으로 넓힘
    const ys = pts.slice(best[0], best[1] + 1).filter(Boolean).map(p => p[1]);
    const low = Math.max(...ys), tr = low - Math.min(...ys);
    while (best[0] > 0 && pts[best[0] - 1] && pts[best[0] - 1][1] < low - 0.08 * tr) best[0]--;
    return { t0: frames[Math.max(0, best[0] - 1)].t, t1: frames[Math.min(frames.length - 1, best[1] + 1)].t };
  };

  A.extract = async (video, { fps = 30, onProgress = () => {} } = {}) => {
    const lm = await SL.pose.get('full');
    const vw = video.videoWidth, vh = video.videoHeight, ar = vw / vh, dur = video.duration;
    const gr = grabber(video, ar);
    // ① 6초보다 길면 초당 6장으로 훑어서 스윙 구간을 먼저 찾음
    let t0 = 0, t1 = dur, scanned = false;
    if (dur > 6) {
      const sf = 6, n = Math.floor(dur * sf), scan = [];
      for (let i = 0; i < n; i++) {
        const t = i / sf;
        await SL.seek(video, Math.min(t + 0.001, dur - 0.01));
        let pose = null; try { pose = SL.pose.detect(lm, video); } catch (e) {}
        scan.push({ t, lm: pose });
        onProgress(0.25 * (i + 1) / n, '스윙 구간 찾는 중');
      }
      const w = A.findSwingWindow(scan, ar);
      if (w) { t0 = Math.max(0, w.t0 - 1.2); t1 = Math.min(dur, w.t1 + 1.5); scanned = true; }
      if (t1 - t0 > 24) t1 = t0 + 24;                       // 너무 길면 앞쪽 24초까지만
    }
    // ② 스윙 구간만 촘촘하게 (슬로모션이면 실제 시간 기준으로 훨씬 촘촘해짐)
    const n = Math.max(2, Math.floor((t1 - t0) * fps)), frames = [], grays = [], base = scanned ? 0.25 : 0;
    for (let i = 0; i < n; i++) {
      const t = t0 + i / fps;
      await SL.seek(video, Math.min(t + 0.001, dur - 0.01));
      grays.push(i < 900 ? gr.gray() : null);
      let pose = null;
      try { pose = SL.pose.detect(lm, video); } catch (e) { console.warn(e); }
      frames.push({ t: +t.toFixed(3), lm: pose, club: null });
      onProgress(base + (1 - base) * (i + 1) / n, '프레임 분석');
    }
    return { frames, fps, ar, width: vw, height: vh, t0: +t0.toFixed(3), grays, gw: gr.W, gh: gr.H };
  };

  // 클럽헤드 찾기: 앞뒤 k프레임과 모두 달라진 픽셀(지금 프레임에만 있는 움직임) 중
  // 손에서 뻗어 나간 '선'이 가장 뚜렷한 방향을 샤프트로 보고 그 끝을 헤드로 잡음
  A.findClubs = (frames, grays, W, H, ar, k = 1) => {
    const T = median(frames.map(f => torsoOf(f.lm, ar))) || 0.2;
    const m = new Uint8Array(W * H);
    frames.forEach((f, i) => {
      f.club = null;
      const a = grays[i - k], b = grays[i], c = grays[i + k];
      if (!a || !b || !c || !f.lm) return;
      for (let p = 0; p < m.length; p++) m[p] = Math.abs(b[p] - a[p]) > 25 && Math.abs(b[p] - c[p]) > 25 ? 1 : 0;
      const h = handsOf(f.lm, ar), maxS = Math.round(3.2 * T * H);
      const hit = (x, y) => {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && m[yy * W + xx]) return true;
        }
        return false;
      };
      let best = null;
      for (let deg = 0; deg < 360; deg += 3) {
        const th = deg * Math.PI / 180, cx = Math.cos(th), cy = Math.sin(th);
        let cnt = 0, far = 0, miss = 0;
        for (let st = 6; st < maxS; st++) {
          const r = st / H, x = Math.floor((h[0] + r * cx) / ar * W), y = Math.floor((h[1] + r * cy) * H);
          if (x < 0 || y < 0 || x >= W || y >= H) break;
          if (hit(x, y)) { cnt++; far = r; miss = 0; } else if (++miss > 6 && far) break;
        }
        if (far > 0.8 * T && (!best || cnt > best[0])) best = [cnt, th, far];
      }
      if (!best || best[0] < 8) return;
      const x = (h[0] + best[2] * Math.cos(best[1])) / ar, y = h[1] + best[2] * Math.sin(best[1]);
      // 화면 가장자리(헤드가 화면 밖)·몸통 위(정지한 몸의 오검출)는 버림
      if (x < 0.04 || x > 0.96 || y < 0.03 || y > 0.97) return;
      const sh = mid(P(f.lm, 11, ar), P(f.lm, 12, ar)), hp = mid(P(f.lm, 23, ar), P(f.lm, 24, ar)), q = [x * ar, y];
      const ab = [hp[0] - sh[0], hp[1] - sh[1]], tt = SL.clamp(((q[0] - sh[0]) * ab[0] + (q[1] - sh[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2), 0, 1);
      if (dist(q, [sh[0] + ab[0] * tt, sh[1] + ab[1] * tt]) < 0.38 * T) return;
      f.club = [+x.toFixed(4), +y.toFixed(4)];
    });
  };

  // ---------------- 궤적: 구간별 3차 베지어 곡선 ----------------
  // 프레임마다 찍힌 점을 그대로 잇지 않고, 백스윙/다운스윙/팔로스루를 각각 매끈한 곡선 하나로 맞춤
  const bern = s => [(1 - s) ** 3, 3 * (1 - s) ** 2 * s, 3 * (1 - s) * s * s, s ** 3];
  const solve = (M, v) => {           // 작은 연립방정식 (가우스 소거)
    const n = v.length, A = M.map((r, i) => [...r, v[i]]);
    for (let c = 0; c < n; c++) {
      let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      [A[c], A[piv]] = [A[piv], A[c]];
      if (Math.abs(A[c][c]) < 1e-9) return null;
      for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; }
    }
    return A.map((r, i) => r[n] / r[i]);
  };
  // pts: [[s, x, y]], P0 고정, P3는 주면 고정·안 주면 함께 맞춤. 튀는 점은 반복 가중치로 무시
  A.fitBezier = (pts, P0, P3, ar = 1) => {
    if (pts.length < 4) return null;
    const free = P3 ? [1, 2] : [1, 2, 3];
    let w = pts.map(() => 1), ctrl = null;
    for (let it = 0; it < 10; it++) {
      const n = free.length, M = Array.from({ length: n }, () => new Array(n).fill(0)), vx = new Array(n).fill(0), vy = new Array(n).fill(0);
      pts.forEach(([s, x, y], j) => {
        const B = bern(s);
        let rx = x - B[0] * P0[0], ry = y - B[0] * P0[1];
        if (P3) { rx -= B[3] * P3[0]; ry -= B[3] * P3[1]; }
        free.forEach((a, r) => { vx[r] += w[j] * B[a] * rx; vy[r] += w[j] * B[a] * ry; free.forEach((b, c) => { M[r][c] += w[j] * B[a] * B[b]; }); });
      });
      for (let r = 0; r < n; r++) M[r][r] += 1e-6;
      const cx = solve(M, vx), cy = solve(M, vy); if (!cx || !cy) return ctrl;
      ctrl = [P0, [cx[0], cy[0]], [cx[1], cy[1]], P3 || [cx[2], cy[2]]];
      const res = pts.map(([s, x, y]) => { const B = bern(s); return Math.hypot((B.reduce((a, b, k) => a + b * ctrl[k][0], 0) - x) * ar, B.reduce((a, b, k) => a + b * ctrl[k][1], 0) - y); });
      const c = Math.max(0.05, 3 * median(res));
      w = res.map(r => (r < c ? (1 - (r / c) ** 2) ** 2 : 0));
    }
    return ctrl;
  };
  A.bezierAt = (c, s) => { const B = bern(s); return [B[0] * c[0][0] + B[1] * c[1][0] + B[2] * c[2][0] + B[3] * c[3][0], B[0] * c[0][1] + B[1] * c[1][1] + B[2] * c[2][1] + B[3] * c[3][1]]; };

  A.fitTrace = (rec, src) => {
    const fr = rec.frames, ph = rec.phases, ar = rec.ar || 9 / 16;
    if (!fr || !ph) return null;
    const I = ph.idx, ptOf = f => (src === 'club' ? f.club : f.lm ? [(f.lm[15][0] + f.lm[16][0]) / 2, (f.lm[15][1] + f.lm[16][1]) / 2] : null);
    const pts = fr.map((f, i) => { const p = ptOf(f); return p ? [i, p[0], p[1]] : null; }).filter(Boolean);
    const near = (a, b) => { const q = pts.filter(p => p[0] >= a && p[0] <= b); return q.length ? [median(q.map(p => p[1])), median(q.map(p => p[2]))] : null; };
    const backF = I.top - I.address, downF = I.impact - I.top;
    let start, top, hit;
    if (src === 'club') {
      hit = near(I.impact - Math.max(2, 0.15 * downF), I.impact + Math.max(2, 0.1 * downF));
      start = hit;
      top = near(I.top - 0.15 * backF, I.top + 0.35 * downF);
    } else {
      start = near(I.address - 2, I.address + 1); top = near(I.top - 2, I.top + 2); hit = near(I.impact - 1, I.impact + 1);
    }
    if (!start || !top || !hit) return null;
    const segOf = (a, b, P0, P3) => {
      const q = pts.filter(p => p[0] >= a && p[0] <= b).map(p => [(p[0] - a) / Math.max(1, b - a), p[1], p[2]]);
      const c = A.fitBezier(q, P0, P3, ar) || (P3 ? [P0, [P0[0] + (P3[0] - P0[0]) / 3, P0[1] + (P3[1] - P0[1]) / 3], [P0[0] + 2 * (P3[0] - P0[0]) / 3, P0[1] + 2 * (P3[1] - P0[1]) / 3], P3] : null);
      if (!c || c.some(p => !isFinite(p[0]) || Math.abs(p[0] - 0.5) > 1.5 || Math.abs(p[1] - 0.5) > 1.5)) return null;
      return { a, b, c: c.map(p => [+p[0].toFixed(4), +p[1].toFixed(4)]) };
    };
    // 팔로스루: 클럽은 피니쉬에서 멈춰 잘 안 잡히므로 '팔로스루' 지점까지만, 끝점은 그 근처 검출값으로 고정
    const folF = I.follow - I.impact, fol = src === 'club' ? near(I.follow - 0.3 * folF, I.follow + 0.3 * folF) : near(I.finish - 1, I.finish + 1);
    const endI = src === 'club' ? I.follow : I.finish;
    const segs = [segOf(I.address, I.top, start, top), segOf(I.top, I.impact, top, hit), fol ? segOf(I.impact, endI, hit, fol) : null];
    return segs[0] && segs[1] ? segs.filter(Boolean) : null;
  };

  // ---------------- 2. 구간(포지션) 검출 ----------------
  A.series = (frames, ar) => {
    let H = frames.map(f => handsOf(f.lm, ar));
    const valid = H.filter(Boolean).length;
    if (valid < Math.max(8, frames.length * 0.4)) return null;
    // 결측 보간
    for (let i = 0; i < H.length; i++) if (!H[i]) {
      let a = i - 1; while (a >= 0 && !H[a]) a--;
      let b = i + 1; while (b < H.length && !H[b]) b++;
      if (a < 0) H[i] = H[b]; else if (b >= H.length) H[i] = H[a];
      else { const r = (i - a) / (b - a); H[i] = [H[a][0] + (H[b][0] - H[a][0]) * r, H[a][1] + (H[b][1] - H[a][1]) * r, 0]; }
    }
    // 한 프레임만 튀는 값(관절 오검출)은 중앙값으로 먼저 걸러냄
    const md = (a, b, c) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
    const M = H.map((p, i) => { const a = H[i - 1] || p, c = H[i + 1] || p; return [md(a[0], p[0], c[0]), md(a[1], p[1], c[1])]; });
    const S = M.map((_, i) => { // 3프레임 이동평균
      const w = [M[i - 1], M[i], M[i + 1]].filter(Boolean);
      return [w.reduce((s, p) => s + p[0], 0) / w.length, w.reduce((s, p) => s + p[1], 0) / w.length];
    });
    const T = median(frames.map(f => torsoOf(f.lm, ar))) || 0.2;
    const sp = S.map((p, i) => i ? dist(p, S[i - 1]) / T : 0);
    return { H: S, sp, T };
  };

  A.detectPhases = (frames, fps, ar) => {
    const s = A.series(frames, ar); if (!s) return null;
    const { H, sp } = s, n = H.length, y = H.map(p => p[1]);
    const spS = sp.map((_, i) => (sp[Math.max(0, i - 1)] + sp[i] + sp[Math.min(n - 1, i + 1)]) / 3);
    let peak = 0; for (let i = 1; i < n; i++) if (spS[i] > spS[peak]) peak = i;
    // '멈춤' 기준: 프레임당 이동이 최고 속도의 6% 미만 (슬로모션은 프레임당 움직임이 작아서 고정값이면 안 됨)
    const thr = Math.min(0.02 * (30 / fps), 0.06 * spS[peak]);
    const slowK = Math.max(1, (0.02 * (30 / fps)) / Math.max(thr, 1e-6));   // 슬로모션 배율 추정
    // 탑: 가장 빠른 순간 이전에서 손이 가장 높은 곳
    let top = 0; for (let i = 1; i <= peak; i++) if (y[i] < y[top]) top = i;
    // 임팩트: 탑 이후 손이 가장 낮아지는 곳 (다시 올라가기 시작하면 멈춤)
    let impact = top + 1, yMax = -1;
    for (let i = top + 1; i < n; i++) {
      if (y[i] > yMax) { yMax = y[i]; impact = i; }
      if (i > peak && y[i] < yMax - 0.3 * (yMax - y[top])) break;
    }
    if (top >= impact - 1) return null;
    // 어드레스: 탑에서 거꾸로 가며, 손이 어드레스 높이 근처에서 멈춰 있던 마지막 지점
    let base = y[top]; for (let i = 0; i < top; i++) base = Math.max(base, y[i]);
    const still = (i) => i >= 2 && spS[i] < thr && spS[i - 1] < thr && spS[i - 2] < thr;
    let start = top;
    while (start > 0 && !(still(start) && y[start] >= y[top] + 0.8 * (base - y[top]))) start--;
    const address = start;
    const travel = y[address] - y[top];
    if (travel < 0.4 * s.T) return null; // 백스윙으로 보기 어려움
    const first = (a, b, cond, def) => { for (let i = a; i <= b; i++) if (cond(i)) return i; return def; };
    const takeaway = first(address + 1, top, i => y[i] <= y[address] - 0.2 * travel, Math.round((address + top) / 2));
    const backswing = first(takeaway, top, i => y[i] <= y[address] - 0.65 * travel, Math.round((takeaway + top) / 2));
    const downswing = first(top + 1, impact, i => y[i] >= y[top] + 0.5 * (y[impact] - y[top]), Math.round((top + impact) / 2));
    const follow = first(impact + 1, n - 1, i => y[i] <= y[impact] - 0.6 * (y[impact] - y[top]), Math.min(n - 1, impact + Math.round(0.25 * fps * slowK)));
    let finish = first(follow + 2, n - 1, i => i + 2 < n && spS[i] < thr * 1.5 && spS[i + 1] < thr * 1.5 && spS[i + 2] < thr * 1.5, n - 1);
    const idx = { address, takeaway, backswing, top, downswing, impact, follow, finish };
    const t = {}; for (const k in idx) t[k] = +((frames[idx[k]] && frames[idx[k]].t != null ? frames[idx[k]].t : idx[k] / fps)).toFixed(3);
    return { idx, t, finishStable: finish < n - 1 };
  };

  A.tempo = (ph, fps, slow = 1) => {
    if (!ph) return null;
    const back = (ph.idx.top - ph.idx.address) / fps / slow;
    const down = (ph.idx.impact - ph.idx.top) / fps / slow;
    return { back: +back.toFixed(2), down: +down.toFixed(2), ratio: down > 0 ? +(back / down).toFixed(1) : null };
  };

  // ---------------- 3. 진단 (규칙 기반) ----------------
  const MISS_MSG = {
    slice: '우측으로 밀리는 슬라이스가 발생할 수 있어요',
    hook: '왼쪽으로 감기는 훅이 발생할 수 있어요',
    push: '공이 오른쪽으로 곧게 밀리는 푸시가 나올 수 있어요',
    pull: '왼쪽으로 당겨지는 풀 샷이 나올 수 있어요',
    fat: '뒷땅(두꺼운 샷)이 나올 수 있어요',
    thin: '탑볼(얇은 샷)이 나올 수 있어요',
    shank: '생크가 나올 수 있어요',
  };
  A.MISS = { slice: '슬라이스', hook: '훅', push: '푸시', pull: '풀', fat: '뒷땅', thin: '탑볼', shank: '생크' };
  A.missMessage = (k, hand = 'right') => {
    let m = MISS_MSG[k] || '';
    if (hand === 'left') m = m.replace('우측', '#L#').replace('오른쪽', '#R#').replace('왼쪽', '오른쪽').replace('#L#', '좌측').replace('#R#', '왼쪽');
    return m;
  };

  A.diagnose = (rec) => {
    const { frames, phases: ph, ar = 9 / 16, view = 'side', hand = 'right', tempo } = rec;
    const issues = [], notes = {};
    SL.PHASES.forEach(p => notes[p.key] = { status: 'good', text: '' });
    if (!ph) return { issues, notes, headline: '스윙 구간을 찾지 못했어요', sub: '전신이 다 보이도록 촬영하고, 어드레스부터 피니시까지 담아 주세요.', miss: null, measured: {} };
    const lead = hand === 'right' ? { sh: 11, el: 13, wr: 15, hip: 23, an: 27 } : { sh: 12, el: 14, wr: 16, hip: 24, an: 28 };
    const at = (key, k) => { // 해당 구간 ±1프레임 평균 좌표
      const i = ph.idx[key], pts = [];
      for (let d = -1; d <= 1; d++) { const f = frames[i + d]; if (f && f.lm && f.lm[k]) pts.push(P(f.lm, k, ar)); }
      if (!pts.length) return null;
      return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length, Math.min(...pts.map(p => p[2]))];
    };
    const hipMid = (key) => { const a = at(key, 23), b = at(key, 24); return a && b ? mid(a, b) : null; };
    const shMid = (key) => { const a = at(key, 11), b = at(key, 12); return a && b ? mid(a, b) : null; };
    const hands = (key) => { const a = at(key, 15), b = at(key, 16); return a && b ? mid(a, b) : null; };
    const T = torsoOf(frames[ph.idx.address].lm, ar) || median(frames.map(f => torsoOf(f.lm, ar))) || 0.2;
    const shW = (key) => { const a = at(key, 11), b = at(key, 12); return a && b ? dist(a, b) : null; };
    const measured = {};
    const add = (o) => {
      issues.push(o);
      const n = notes[o.phase]; const st = o.severity >= 2 ? 'bad' : 'warn';
      if (n.status === 'good' || (n.status === 'warn' && st === 'bad')) n.status = st;
      n.text = n.text ? n.text + ' · ' + o.short : o.short;
    };

    // 1) 머리(축) 움직임
    const n0 = at('address', 0), n1 = at('impact', 0);
    if (n0 && n1) {
      const d = dist(n0, n1) / T; measured.headMove = +d.toFixed(2);
      if (d > 0.3) add({ id: 'head_move', phase: 'impact', severity: d > 0.45 ? 2 : 1, short: '머리 이동 큼',
        title: '임팩트까지 머리(축)가 많이 움직여요', detail: `어드레스 대비 머리 이동량이 몸통 길이의 ${Math.round(d * 100)}%예요. 축이 흔들리면 컨택이 불안정해져요.`, miss: ['fat', 'thin'] });
    }
    // 2) 템포
    if (tempo && tempo.ratio) {
      measured.tempo = tempo.ratio;
      if (tempo.ratio < 2.2) add({ id: 'tempo_fast', phase: 'backswing', severity: 1, short: '백스윙 빠름',
        title: '백스윙 템포가 빨라요', detail: `백스윙:다운스윙 = ${tempo.ratio}:1 이에요. 투어 평균은 약 3:1이에요. 서두르면 전환이 급해져요.`, miss: ['slice', 'pull'] });
      else if (tempo.ratio > 4.2) add({ id: 'tempo_slow', phase: 'top', severity: 1, short: '전환 늘어짐',
        title: '백스윙이 느리거나 탑에서 멈춰요', detail: `템포 ${tempo.ratio}:1 — 탑에서 리듬이 끊기면 다운스윙에서 손으로 치기 쉬워요.`, miss: ['push', 'slice'] });
    }
    // 3) 탑에서 리드 팔
    const sh = at('top', lead.sh), el = at('top', lead.el), wr = at('top', lead.wr);
    if (sh && el && wr && Math.min(sh[2], el[2], wr[2]) > 0.4) {
      const a = angleAt(sh, el, wr); measured.leadArmTop = Math.round(a);
      if (a < 160) add({ id: 'lead_arm_bent', phase: 'top', severity: a < 145 ? 2 : 1, short: `왼팔 ${Math.round(a)}°`,
        title: '탑에서 리드 팔(왼팔)이 많이 굽어요', detail: `탑에서 왼팔 각도가 ${Math.round(a)}°예요. 스윙 아크가 작아지고 타점이 흔들릴 수 있어요.`, miss: ['slice', 'thin'] });
      else notes.top.text = `왼팔 ${Math.round(a)}° 유지`;
    }
    // 4) 임팩트 손 높이
    const h0 = hands('address'), h1 = hands('impact');
    if (h0 && h1) {
      const up = (h0[1] - h1[1]) / T; measured.handsUp = +up.toFixed(2);
      if (up > 0.2) add({ id: 'hands_high', phase: 'impact', severity: up > 0.32 ? 2 : 1, short: '손 들림',
        title: '임팩트 때 손이 어드레스보다 높아요', detail: '몸이 일어나면서 손이 들리면 페이스가 열리고 얇게 맞기 쉬워요.', miss: ['thin', 'slice'] });
    }

    if (view === 'side') {
      const f0 = frames[ph.idx.address].lm;
      let facing = 1;
      if (f0) { const dx = ((f0[31][0] - f0[29][0]) + (f0[32][0] - f0[30][0])); facing = dx >= 0 ? 1 : -1; }
      // 5) 얼리 익스텐션
      const p0 = hipMid('address'), p1 = hipMid('impact');
      if (p0 && p1) {
        const dx = (p1[0] - p0[0]) * facing / T; measured.hipToBall = +dx.toFixed(2);
        if (dx > 0.1) add({ id: 'early_ext', phase: 'impact', severity: dx > 0.18 ? 2 : 1, short: '배치기',
          title: '골반이 공 쪽으로 밀려요 (얼리 익스텐션)', detail: '다운스윙에서 골반이 앞으로 나오면 공간이 없어져 블록·훅·생크가 나올 수 있어요.', miss: ['push', 'shank', 'hook'] });
      }
      // 6) 척추각 유지
      const sp = (key) => { const s = shMid(key), h = hipMid(key); return s && h ? deg(Math.atan2(Math.abs(s[0] - h[0]), h[1] - s[1])) : null; };
      const a0 = sp('address'), a1 = sp('impact');
      // 어드레스 자세: 척추 기울기(수직 기준)와 무릎 각도
      if (a0 != null) {
        measured.spineAddr = Math.round(a0);
        if (a0 > 55) add({ id: 'spine_too_bent', phase: 'address', severity: a0 > 62 ? 2 : 1, short: `척추 ${Math.round(a0)}° 숙임`,
          title: '어드레스 때 상체를 너무 많이 숙였어요', detail: `척추 기울기가 수직 기준 약 ${Math.round(a0)}°예요(보통 25~45°). 팔이 매달리듯 늘어지고 회전이 막히기 쉬워요.`, miss: ['fat', 'shank'] });
        else if (a0 < 22) add({ id: 'spine_upright', phase: 'address', severity: a0 < 15 ? 2 : 1, short: `척추 ${Math.round(a0)}° 세움`,
          title: '어드레스 때 상체가 너무 서 있어요', detail: `척추 기울기가 수직 기준 약 ${Math.round(a0)}°예요(보통 25~45°). 스윙이 평평해지고 공과의 거리가 불안정해져요.`, miss: ['thin', 'hook'] });
      }
      const knee = (hp, kn, an) => { const a = at('address', hp), b = at('address', kn), c = at('address', an); return a && b && c && Math.min(a[2], b[2], c[2]) > 0.4 ? angleAt(a, b, c) : null; };
      const kk = [knee(23, 25, 27), knee(24, 26, 28)].filter(v => v != null);
      if (kk.length) {
        const ka = kk.reduce((p, q) => p + q, 0) / kk.length; measured.kneeAddr = Math.round(ka);
        if (ka < 138) add({ id: 'knee_bend', phase: 'address', severity: ka < 125 ? 2 : 1, short: `무릎 ${Math.round(ka)}°`,
          title: '어드레스 때 무릎을 너무 많이 굽혔어요', detail: `무릎 각도가 약 ${Math.round(ka)}°예요(보통 150~165°). 앉은 자세가 되어 상체가 세워지고 하체 회전이 둔해져요.`, miss: ['thin', 'push'] });
      }
      if (a0 != null && a1 != null) {
        const ch = a0 - a1; measured.spineChange = Math.round(ch);
        if (ch > 8) add({ id: 'posture_loss', phase: 'downswing', severity: ch > 14 ? 2 : 1, short: `척추각 -${Math.round(ch)}°`,
          title: '다운스윙에서 상체가 일어나요', detail: `척추 기울기가 어드레스 ${Math.round(a0)}° → 임팩트 ${Math.round(a1)}°로 줄었어요.`, miss: ['thin', 'push'] });
        else notes.address.text = `척추 기울기 ${Math.round(a0)}°`;
      }
      // 테이크백 때 손·클럽헤드가 안쪽(몸 쪽)으로 빠지는지
      {
        const fa = frames[ph.idx.address].lm, ft = frames[ph.idx.takeaway];
        if (fa && ft && ft.lm) {
          const ha = handsOf(fa, ar), ht = handsOf(ft.lm, ar);
          let v = (ha[0] - ht[0]) * facing / T * 0.6;                       // 손이 몸 쪽으로 들어온 정도
          if (ft.club) v = Math.max(v, (ht[0] - ft.club[0] * ar) * facing / T);  // 클럽헤드가 손보다 안쪽(β)
          measured.takeawayInside = +v.toFixed(2);
          if (v > 0.15) add({ id: 'inside_takeaway', phase: 'takeaway', severity: v > 0.35 ? 2 : 1, short: '테이크백 안으로',
            title: '테이크백 때 클럽이 안쪽으로 빠져요', detail: '테이크백 초반에 손과 클럽이 몸 쪽으로 감기듯 들어갔어요(추정). 백스윙이 평평해지고 탑에서 팔꿈치가 벌어지기 쉬워요.', miss: ['hook', 'push'] });
        }
      }
      // 7) 다운스윙 경로 (오버더탑 / 과한 인-아웃)
      const hd = hands('downswing');
      if (hd) {
        let best = null, bd = 9;
        for (let i = ph.idx.address; i <= ph.idx.top; i++) {
          const f = frames[i]; if (!f.lm) continue; const h = handsOf(f.lm, ar);
          const d = Math.abs(h[1] - hd[1]); if (d < bd) { bd = d; best = h; }
        }
        if (best) {
          const dx = (hd[0] - best[0]) * facing / T; measured.pathShift = +dx.toFixed(2);
          if (dx > 0.15) add({ id: 'over_top', phase: 'downswing', severity: dx > 0.28 ? 2 : 1, short: '아웃-인 궤도',
            title: '다운스윙이 바깥에서 들어와요 (오버 더 탑)', detail: '손이 백스윙 때보다 공 쪽(바깥)으로 내려와 아웃-인 궤도가 만들어져요.', miss: ['slice', 'pull'] });
          else if (dx < -0.3) add({ id: 'inside_out', phase: 'downswing', severity: 1, short: '과한 인-아웃',
            title: '다운스윙이 너무 안쪽에서 들어와요', detail: '인-아웃이 과하면 푸시나 훅이 나올 수 있어요.', miss: ['hook', 'push'] });
        }
      }
    } else {
      // 정면(Face-on)
      const sw0 = shW('address');
      // 8) 스웨이
      const p0 = hipMid('address'), pt = hipMid('top');
      if (p0 && pt && sw0) {
        const d = Math.abs(pt[0] - p0[0]) / sw0; measured.sway = +d.toFixed(2);
        if (d > 0.25) add({ id: 'sway', phase: 'backswing', severity: d > 0.4 ? 2 : 1, short: '스웨이',
          title: '백스윙 때 골반이 옆으로 밀려요 (스웨이)', detail: '회전 대신 옆으로 이동하면 다운스윙에서 되돌아오기 어려워 뒷땅·슬라이스가 생겨요.', miss: ['fat', 'slice'] });
      }
      // 9) 어깨 회전
      const swT = shW('top');
      if (sw0 && swT) {
        const r = swT / sw0; measured.shoulderTurn = +r.toFixed(2);
        if (r > 0.8) add({ id: 'short_turn', phase: 'top', severity: r > 0.9 ? 2 : 1, short: '회전 부족',
          title: '탑에서 어깨 회전이 부족해요', detail: '정면에서 어깨 폭이 거의 줄지 않았어요. 팔로만 들어 올리면 아웃-인 궤도가 되기 쉬워요.', miss: ['slice', 'pull'] });
      }
      // 10) 피니시 체중이동
      const pf = hipMid('finish'), la = at('finish', lead.an);
      if (pf && la && sw0) {
        const d = Math.abs(pf[0] - la[0]) / sw0; measured.finishWeight = +d.toFixed(2);
        if (d > 0.45) add({ id: 'hang_back', phase: 'finish', severity: 1, short: '체중 뒤에 남음',
          title: '피니시에서 체중이 뒤에 남아요', detail: '피니시에서 골반이 왼발 위로 오지 않았어요. 체중 이동이 부족하면 뒷땅·탑볼·훅이 생겨요.', miss: ['fat', 'thin', 'hook'] });
      }
    }
    // 11) 캐스팅 (클럽헤드 추정값이 있을 때만, 베타)
    const fd = frames[ph.idx.downswing];
    if (fd && fd.club && fd.lm) {
      const e = P(fd.lm, lead.el, ar), w = P(fd.lm, lead.wr, ar), c = [fd.club[0] * ar, fd.club[1]];
      const a = angleAt(e, w, c);
      if (a != null) {
        measured.lagAngle = Math.round(a);
        if (a > 155) add({ id: 'casting', phase: 'downswing', severity: 1, short: '손목 일찍 풀림',
          title: '다운스윙 초반에 손목 각이 빨리 풀려요 (캐스팅)', detail: `다운스윙 중간 손목-샤프트 각이 ${Math.round(a)}°예요(추정). 래깅이 빨리 풀리면 힘이 새고 뒷땅·슬라이스가 생겨요.`, miss: ['fat', 'slice'] });
      }
    }
    // 12) 탑 플라잉 엘보 (측면): 탑에서 뒷팔 팔꿈치가 어깨보다 뒤·위로 들림
    if (view === 'side') {
      const trail = hand === 'right' ? { sh: 12, el: 14 } : { sh: 11, el: 13 };
      const f0 = frames[ph.idx.address].lm;
      const fc = f0 ? (((f0[31][0] - f0[29][0]) + (f0[32][0] - f0[30][0])) >= 0 ? 1 : -1) : 1;
      const ts = at('top', trail.sh), te = at('top', trail.el);
      if (ts && te && Math.min(ts[2], te[2]) > 0.4) {
        const out = Math.max(0, (ts[0] - te[0]) * fc / T) + 0.5 * Math.max(0, (ts[1] - te[1]) / T);
        measured.trailElbowOut = +out.toFixed(2);
        if (out > 0.3) add({ id: 'flying_elbow', phase: 'top', severity: out > 0.5 ? 2 : 1, short: '플라잉 엘보',
          title: '탑에서 오른 팔꿈치가 들려요 (플라잉 엘보)', detail: '탑에서 뒷팔 팔꿈치가 몸에서 멀어지며 위로 들렸어요. 다운스윙 궤도가 가팔라지고 클럽이 바깥에서 들어오기 쉬워요.', miss: ['slice', 'pull'] });
      }
    }
    // 13) 오버스윙 (클럽헤드 추정값이 탑에서 잡힐 때만, 베타)
    const ftop = frames[ph.idx.top];
    if (ftop && ftop.club && ftop.lm) {
      const hnd = handsOf(ftop.lm, ar), c = [ftop.club[0] * ar, ftop.club[1]];
      const deg = Math.atan2(c[1] - hnd[1], Math.abs(c[0] - hnd[0]) || 1e-6) * 180 / Math.PI;   // +면 헤드가 손보다 아래 = 평행을 넘음
      measured.overSwing = Math.round(deg);
      if (deg > 12) add({ id: 'over_swing', phase: 'top', severity: deg > 30 ? 2 : 1, short: '오버스윙',
        title: '탑에서 클럽이 지면과 평행을 넘어가요 (오버스윙)', detail: `탑에서 클럽헤드가 손보다 약 ${Math.round(deg)}° 아래로 처졌어요(추정). 전환이 늦어지고 손으로 끌어내리기 쉬워요.`, miss: ['slice', 'hook'] });
    }
    // 14) 피니시 유지
    if (!ph.finishStable) { notes.finish.status = notes.finish.status === 'good' ? 'na' : notes.finish.status; notes.finish.text = notes.finish.text || '피니시 자세가 끝까지 촬영되지 않았어요'; }

    const DEF = { address: '셋업 자세 확인됨', takeaway: '테이크백 확인됨', backswing: '백스윙 확인됨', top: '탑 포지션 확인됨', downswing: '전환 확인됨', impact: '임팩트 확인됨', follow: '팔로우스루 확인됨', finish: '피니시 확인됨' };
    for (const k in notes) if (!notes[k].text) notes[k].text = DEF[k];

    // 문제별 점수(0~100)·강조할 관절·보여줄 구간
    const L = hand === 'right' ? { sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27 } : { sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28 };
    const R = hand === 'right' ? { sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28 } : { sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27 };
    const SEG = {
      leadArm: [[L.sh, L.el], [L.el, L.wr]], trailArm: [[R.sh, R.el], [R.el, R.wr]],
      leadForearm: [[L.el, L.wr]], trailForearm: [[R.el, R.wr]], shoulders: [[11, 12]], pelvis: [[23, 24]],
      spine: [[11, 23], [12, 24]], leadLeg: [[L.hip, L.kn], [L.kn, L.an]], trailLeg: [[R.hip, R.kn], [R.kn, R.an]],
    };
    const META = {
      head_move: ['headMove', 0.3, 0.45, [], [0], ['top', 'finish']],
      tempo_fast: ['tempo', 2.2, 1.5, ['leadArm', 'trailArm'], [], ['address', 'top']],
      tempo_slow: ['tempo', 4.2, 5.5, ['leadArm', 'trailArm'], [], ['backswing', 'downswing']],
      lead_arm_bent: ['leadArmTop', 160, 140, ['leadArm'], [L.el], ['backswing', 'downswing']],
      hands_high: ['handsUp', 0.2, 0.32, ['leadArm', 'trailArm'], [L.wr, R.wr], ['downswing', 'follow']],
      early_ext: ['hipToBall', 0.1, 0.18, ['pelvis', 'leadLeg', 'trailLeg'], [L.hip, R.hip], ['downswing', 'follow']],
      posture_loss: ['spineChange', 8, 14, ['spine'], [], ['downswing', 'follow']],
      over_top: ['pathShift', 0.15, 0.28, ['trailArm', 'leadArm'], [R.el], ['top', 'impact']],
      inside_out: ['pathShift', -0.3, -0.45, ['trailArm', 'leadArm'], [R.el], ['top', 'impact']],
      sway: ['sway', 0.25, 0.4, ['pelvis', 'trailLeg'], [R.hip], ['takeaway', 'top']],
      short_turn: ['shoulderTurn', 0.8, 0.9, ['shoulders'], [11, 12], ['backswing', 'downswing']],
      hang_back: ['finishWeight', 0.45, 0.7, ['pelvis', 'leadLeg'], [L.hip], ['follow', 'finish']],
      casting: ['lagAngle', 155, 170, ['leadForearm', 'trailForearm'], [L.wr], ['top', 'impact']],
      flying_elbow: ['trailElbowOut', 0.3, 0.5, ['trailArm'], [R.el], ['backswing', 'downswing']],
      over_swing: ['overSwing', 12, 30, ['leadArm', 'trailArm'], [L.wr], ['backswing', 'downswing']],
      spine_too_bent: ['spineAddr', 55, 62, ['spine'], [], ['address', 'takeaway']],
      spine_upright: ['spineAddr', 22, 15, ['spine'], [], ['address', 'takeaway']],
      knee_bend: ['kneeAddr', 138, 125, ['leadLeg', 'trailLeg'], [L.kn, R.kn], ['address', 'takeaway']],
      inside_takeaway: ['takeawayInside', 0.15, 0.35, ['leadArm', 'trailArm'], [L.wr], ['address', 'backswing']],
    };
    issues.forEach(i => {
      const m = META[i.id]; if (!m) return;
      const [key, warn, bad, segs, joints, win] = m, v = measured[key];
      i.metric = key; i.value = v;
      // 기준선(warn)에서 70점, 심한 기준(bad)에서 20점 — 그 사이를 직선으로
      if (v != null) i.score = A.scoreOf(i.id, v);
      else i.score = i.severity >= 2 ? 30 : 60;
      i.hl = segs.flatMap(k => SEG[k]); i.hlJ = joints;
      i.win = [ph.idx[win[0]], ph.idx[win[1]]];
    });
    issues.sort((a, b) => b.severity - a.severity || a.score - b.score);
    const score = {};
    issues.forEach(i => (i.miss || []).forEach((m, j) => score[m] = (score[m] || 0) + i.severity * (j === 0 ? 1.5 : 1)));
    const miss = Object.keys(score).sort((a, b) => score[b] - score[a])[0] || null;
    const headline = miss ? A.missMessage(miss, hand) : '큰 문제 없이 안정적인 스윙이에요';
    const sub = issues.length ? `${issues.length}가지 체크 포인트를 찾았어요` : '지금 리듬을 유지하는 드릴을 추천해 드릴게요';
    const good = 100 - issues.reduce((s, i) => s + (i.severity === 2 ? 12 : 6), 0);
    return { issues, notes, headline, sub, miss, measured, score: SL.clamp(good, 40, 100) };
  };

  // 문제별 기준값: [측정 키, 경고 기준, 심한 기준]
  A.ISSUE_META = {
    head_move: ['headMove', 0.3, 0.45], tempo_fast: ['tempo', 2.2, 1.5], tempo_slow: ['tempo', 4.2, 5.5],
    lead_arm_bent: ['leadArmTop', 160, 140], hands_high: ['handsUp', 0.2, 0.32], early_ext: ['hipToBall', 0.1, 0.18],
    posture_loss: ['spineChange', 8, 14], over_top: ['pathShift', 0.15, 0.28], inside_out: ['pathShift', -0.3, -0.45],
    sway: ['sway', 0.25, 0.4], short_turn: ['shoulderTurn', 0.8, 0.9], hang_back: ['finishWeight', 0.45, 0.7],
    casting: ['lagAngle', 155, 170], flying_elbow: ['trailElbowOut', 0.3, 0.5], over_swing: ['overSwing', 12, 30],
    spine_too_bent: ['spineAddr', 55, 62], spine_upright: ['spineAddr', 22, 15], knee_bend: ['kneeAddr', 138, 125], inside_takeaway: ['takeawayInside', 0.15, 0.35],
  };
  // 점수: 경고 기준 = 70점, 심한 기준 = 20점. 기준보다 좋으면 80~100점
  A.scoreOf = (id, v) => {
    const m = A.ISSUE_META[id]; if (!m || v == null || !isFinite(v)) return null;
    const t = (v - m[1]) / (m[2] - m[1]);
    if (t < 0) return Math.round(SL.clamp(80 - t * 40, 80, 100));
    return Math.round(SL.clamp(70 - 50 * t, 3, 79));
  };

  // ---------------- 4. 한 번에 분석 ----------------
  A.analyzeRecord = async (rec, video, onProgress) => {
    const fps = SL.settings.analysisFps || 30;
    const r = await A.extract(video, { fps, onProgress });
    Object.assign(rec, { frames: r.frames, fps: r.fps, ar: r.ar, width: r.width, height: r.height, t0: r.t0 || 0 });
    rec.phases = A.detectPhases(rec.frames, rec.fps, rec.ar);
    // '일반 속도'로 올렸는데 백스윙이 2.2초 넘게 걸리면 슬로모션 영상으로 보고 자동 보정
    if ((rec.slow || 1) === 1 && rec.phases) {
      const back = (rec.phases.idx.top - rec.phases.idx.address) / rec.fps;
      if (back > 2.2) { rec.slow = back > 4.5 ? 8 : 4; rec.slowAuto = true; }
    }
    rec.tempo = A.tempo(rec.phases, rec.fps, rec.slow || 1);
    // 슬로모션은 프레임 사이 움직임이 작아서 몇 프레임 떨어진 장면과 비교
    const k = (rec.slow || 1) >= 8 ? 4 : (rec.slow || 1) >= 4 ? 3 : (rec.slow || 1) >= 2 ? 2 : 1;
    A.findClubs(rec.frames, r.grays, r.gw, r.gh, rec.ar, k);
    rec.trace = rec.phases ? { club: A.fitTrace(rec, 'club'), hands: A.fitTrace(rec, 'hands') } : null;
    rec.diagnosis = A.diagnose(rec); rec.diagVer = 2;
    delete rec.guides;   // 다시 분석하면 보조선도 새로 계산
    rec.analyzed = true;
    return rec;
  };

  // 예전 버전으로 분석한 기록: 저장된 관절 데이터로 진단만 다시 계산 (영상 재분석 불필요)
  A.ensureDiag = async (rec) => {
    if (!rec || !rec.frames || !rec.phases || !rec.diagnosis) return rec;
    if (rec.diagVer === 2) return rec;
    const keep = rec.userMiss;
    rec.diagnosis = A.diagnose(rec); rec.diagVer = 2; if (keep) rec.userMiss = keep;
    try { await SL.db.put(rec); } catch (e) {}
    return rec;
  };

  // ---------------- 5. 연습모드 일관성 ----------------
  A.consistency = (swings) => {
    const xs = swings.filter(s => s.tempo && s.tempo.ratio);
    if (xs.length < 2) return null;
    const stat = (arr) => { const m = arr.reduce((a, b) => a + b, 0) / arr.length; const sd = Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / arr.length); return { mean: m, sd, cv: m ? sd / Math.abs(m) : 0 }; };
    const ratio = stat(xs.map(s => s.tempo.ratio)), back = stat(xs.map(s => s.tempo.back)), down = stat(xs.map(s => s.tempo.down));
    const tops = xs.map(s => s.topHeight).filter(v => v != null);
    const top = tops.length >= 2 ? stat(tops) : null;
    let score = 100 - ratio.cv * 250 - back.cv * 120 - down.cv * 120 - (top ? top.sd * 60 : 0);
    score = Math.round(SL.clamp(score, 0, 100));
    return { n: xs.length, ratio, back, down, top, score };
  };

  SL.analyzer = A;
})(typeof window !== 'undefined' ? window.SL : (globalThis.SL = globalThis.SL || {}));
