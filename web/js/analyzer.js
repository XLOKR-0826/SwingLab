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
    const n = Math.max(2, Math.floor((t1 - t0) * fps)), frames = [], base = scanned ? 0.25 : 0;
    for (let i = 0; i < n; i++) {
      const t = t0 + i / fps;
      await SL.seek(video, Math.min(t + 0.001, dur - 0.01));
      let pose = null;
      try { pose = SL.pose.detect(lm, video); } catch (e) { console.warn(e); }
      frames.push({ t: +t.toFixed(3), lm: pose, club: null });
      onProgress(base + (1 - base) * (i + 1) / n, '프레임 분석');
    }
    return { frames, fps, ar, width: vw, height: vh, t0: +t0.toFixed(3) };
  };

  // ---------------- 클럽헤드 위치 (SwingTrace 방식) ----------------
  // 모델이 찾은 상자 → 헤드 좌표: 헤드 상자가 있으면 그 중심, 없으면 손을 품은 샤프트 상자에서 손과 가장 먼 모서리
  A.clubPoint = (boxes, lm, ar) => {
    const T = torsoOf(lm, ar) || 0.2;
    let h = handsOf(lm, ar);
    const cen = b => [(b[2] + b[4]) / 2 * ar, (b[3] + b[5]) / 2];
    const hb = boxes.filter(b => b[0] === 2 && b[1] >= 0.3).sort((x, y) => y[1] - x[1])[0];
    if (hb && (!h || dist(cen(hb), h) < 0.8 * T)) h = cen(hb);
    if (!h) return null;
    // 손을 품은 샤프트만 진짜 클럽으로 봄 (주변 기둥·골프백 등은 손과 안 붙어 있음)
    const m = 0.06;
    const sh = boxes.filter(b => b[0] === 0 && b[1] >= 0.2 && b[2] * ar - m <= h[0] && h[0] <= b[4] * ar + m && b[3] - m <= h[1] && h[1] <= b[5] + m)
      .sort((x, y) => y[1] - x[1])[0];
    const heads = boxes.filter(b => b[0] === 1 && b[1] >= 0.2).map(b => ({ b, c: cen(b), d: dist(cen(b), h) }))
      .filter(o => o.d > 0.5 * T && o.d < 3.2 * T);
    if (sh) {
      const cs = [[sh[2], sh[3]], [sh[4], sh[3]], [sh[2], sh[5]], [sh[4], sh[5]]];
      const far = cs.reduce((x, y) => (dist([y[0] * ar, y[1]], h) > dist([x[0] * ar, x[1]], h) ? y : x));
      const fp = [far[0] * ar, far[1]];
      // 샤프트 끝 근처의 헤드 상자가 있으면 그게 헤드
      const hd = heads.filter(o => dist(o.c, fp) < 0.7 * T).sort((x, y) => y.b[1] - x.b[1])[0];
      if (hd) return { p: [hd.c[0] / ar, hd.c[1]], src: 'head' };
      return dist(fp, h) > 0.8 * T ? { p: far, src: 'shaft' } : null;
    }
    // 샤프트가 안 보이면 헤드 상자만으로 (흔들림이 큰 경우) — 뒤에서 앞뒤 프레임과 맞는지 다시 거름
    const hd = heads.sort((x, y) => y.b[1] - x.b[1])[0];
    return hd && hd.b[1] >= 0.5 ? { p: [hd.c[0] / ar, hd.c[1]], src: 'head', loose: true } : null;
  };

  // 스윙 내내 같은 자리에 잡히는 상자 = 움직이지 않는 물체(오토티업기 기둥, 거치대 등) → 제외
  A.dropStatic = (samples, ar) => {
    const n = samples.length; if (n < 6) return;
    const cen = b => [(b[2] + b[4]) / 2 * ar, (b[3] + b[5]) / 2];
    const orig = samples.map(s => s.boxes);   // 판정은 걸러내기 전 원본 기준
    samples.forEach(s => {
      s.keep = s.boxes.filter(b => {
        if (b[0] === 2) return true;
        const c = cen(b), w = (b[4] - b[2]) * ar, hgt = b[5] - b[3];
        let same = 0;
        orig.forEach(ob => { if (ob.some(x => x[0] === b[0] && dist(cen(x), c) < 0.02 && Math.abs((x[4] - x[2]) * ar - w) < 0.03 && Math.abs((x[5] - x[3]) - hgt) < 0.03)) same++; });
        return same < 0.35 * n;
      });
    });
    samples.forEach(s => { s.boxes = s.keep; delete s.keep; });
  };

  // 앞뒤 검출과 동떨어진 점(순간 오검출)은 버림
  A.cleanClubs = (fr, ar) => {
    const T = median(fr.map(f => torsoOf(f.lm, ar))) || 0.2;
    const ids = fr.map((f, i) => (f.club ? i : -1)).filter(i => i >= 0);
    const P = i => [fr[i].club[0] * ar, fr[i].club[1]];
    // 앞뒤 검출을 이은 선에서 크게 벗어나고, 앞뒤끼리는 서로 가까운 점 = 혼자 튄 점
    const bad = ids.filter((i, k) => {
      const p = ids[k - 1], q = ids[k + 1];
      if (p == null || q == null) {
        const o = p != null ? p : q; if (o == null) return true;
        return !!fr[i].clubLoose && dist(P(i), P(o)) > 1.2 * T * Math.min(4, Math.abs(o - i));
      }
      const r = (i - p) / (q - p), m = [P(p)[0] + (P(q)[0] - P(p)[0]) * r, P(p)[1] + (P(q)[1] - P(p)[1]) * r];
      const off = dist(P(i), m), lim = (fr[i].clubLoose ? 0.6 : 1.0) * T;
      return off > lim && off > 0.8 * dist(P(p), P(q));
    });
    bad.forEach(i => { fr[i].club = null; delete fr[i].clubSrc; });
    fr.forEach(f => delete f.clubLoose);
  };

  // 못 찾은 프레임 채우기: 클럽 = 손 + (길이, 각도). 손은 매 프레임 있으니 앞뒤 검출 사이의 각도·길이만 이어서
  // 손이 그리는 호를 따라가게 함. 회전 방향은 백스윙/다운스윙 방향을 따름. 너무 긴 공백(실제 0.5초 초과)은 비워 둠
  A.fillClubs = (rec, step = 1) => {
    const fr = rec.frames, ph = rec.phases, ar = rec.ar, slow = rec.slow || 1;
    const H = i => (fr[i].lm ? handsOf(fr[i].lm, ar) : null);
    const got = fr.map((f, i) => (f.club && H(i) ? i : -1)).filter(i => i >= 0);
    const ang = i => { const h = H(i), c = fr[i].club; return Math.atan2(c[1] - h[1], c[0] * ar - h[0]); };
    const len = i => { const h = H(i), c = fr[i].club; return Math.hypot(c[0] * ar - h[0], c[1] - h[1]); };
    const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
    // 백스윙 회전 방향 (화면 기준 시계/반시계)
    let turn = 0;
    for (let k = 1; k < got.length; k++) if (ph && got[k] <= ph.idx.top) turn += wrap(ang(got[k]) - ang(got[k - 1]));
    const backSign = Math.abs(turn) > 0.5 ? Math.sign(turn) : 0;
    const maxGap = Math.max(3 * step, Math.round(0.5 * rec.fps * slow));
    for (let k = 1; k < got.length; k++) {
      const i0 = got[k - 1], i1 = got[k]; if (i1 - i0 < 2 || i1 - i0 > maxGap) continue;
      let dA = wrap(ang(i1) - ang(i0));
      const down = ph && i0 >= ph.idx.top - 1 && i1 <= ph.idx.finish;
      const sign = backSign ? (down ? -backSign : backSign) : 0;
      if (sign && Math.sign(dA) !== sign && Math.abs(dA) > 0.3) dA += sign * 2 * Math.PI;
      const a0 = ang(i0), l0 = len(i0), l1 = len(i1);
      for (let i = i0 + 1; i < i1; i++) {
        const h = H(i); if (!h) continue;
        const r = (i - i0) / (i1 - i0), A_ = a0 + dA * r, L = l0 + (l1 - l0) * r;
        fr[i].club = [+((h[0] + L * Math.cos(A_)) / ar).toFixed(4), +(h[1] + L * Math.sin(A_)).toFixed(4)]; fr[i].clubSrc = 'fill';
      }
    }
  };

  // 스윙 구간 프레임만 골라 모델을 돌림 (폰에서 1장 약 1초라 최대 60장 정도로 간격을 둠)
  A.findClubs = async (rec, video, onProgress = () => {}) => {
    const fr = rec.frames, ph = rec.phases; if (!fr || !ph) return 0;
    const a = Math.max(0, ph.idx.address - 3), b = Math.min(fr.length - 1, ph.idx.finish);
    // 다운스윙(탑~팔로스루)은 빠르고 번져서 놓치기 쉬우니 모든 프레임, 나머지는 간격을 둠
    const d0 = Math.max(a, ph.idx.top - 2), d1 = Math.min(b, ph.idx.follow);
    const step = Math.max(1, Math.ceil(((b - a + 1) - (d1 - d0 + 1)) / 45));
    // 폰 메모리 한도 때문에 포즈 모델을 먼저 내리고 클럽 모델을 올림
    try { await SL.pose.release(); } catch (e) {}
    await SL.clubnet.load(p => onProgress(0.15 * p, '클럽 인식 모델 받는 중 (처음 한 번, 20MB)'));
    fr.forEach(f => { f.club = null; delete f.clubSrc; });
    const set = new Set(); for (let i = a; i <= b; i += step) set.add(i); set.add(b);
    for (let i = d0; i <= d1; i++) set.add(i);
    const idx = [...set].sort((x, y) => x - y), samples = [];
    for (let j = 0; j < idx.length; j++) {
      const f = fr[idx[j]];
      await SL.seek(video, Math.min(f.t + 0.001, video.duration - 0.01));
      let boxes = [];
      if (f.lm) { try { boxes = await SL.clubnet.detect(video, video.videoWidth, video.videoHeight, 0.15); } catch (e) { console.warn(e); } }
      samples.push({ i: idx[j], boxes });
      onProgress(0.15 + 0.85 * (j + 1) / idx.length, '클럽헤드 찾는 중');
    }
    SL.clubnet.release();
    A.dropStatic(samples, rec.ar);
    samples.forEach(sm => {
      const f = fr[sm.i]; if (!f.lm) return;
      const c = A.clubPoint(sm.boxes, f.lm, rec.ar);
      if (c) { f.club = [+c.p[0].toFixed(4), +c.p[1].toFixed(4)]; f.clubSrc = c.src; if (c.loose) f.clubLoose = true; }
    });
    A.cleanClubs(fr, rec.ar);
    A.fillClubs(rec, step);
    rec.clubVer = 1;
    return fr.filter(f => f.club).length;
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

  // 임팩트 보정: 손이 가장 낮은 순간은 실제 임팩트보다 조금 이를 수 있음(특히 정면·슬로모션)
  // → 클럽헤드가 실제로 잡힌 프레임 중 어드레스 높이(볼 위치)까지 내려온 가장 낮은 순간으로 옮김
  // 탑: 손이 가장 높은 순간보다 클럽헤드가 멈췄다 돌아서는 순간이 실제 탑에 가까움 (헤드는 손보다 늦게 멈춤)
  A.refineTop = (rec) => {
    const ph = rec.phases, fr = rec.frames; if (!ph || !fr) return false;
    const real = i => fr[i] && fr[i].club && fr[i].clubSrc !== 'fill';
    const k = Math.max(2, Math.round(0.15 * rec.fps * (rec.slow || 1)));
    const hi = Math.min(ph.idx.top + k, Math.floor((ph.idx.top + ph.idx.impact) / 2));
    const g = Math.max(1, Math.round(0.02 * rec.fps * (rec.slow || 1)));
    let best = -1, bv = Infinity;
    for (let i = ph.idx.top; i <= hi; i++) {
      if (!real(i) || !real(i - g) || !real(i + g)) continue;
      const a = fr[i - g].club, b = fr[i + g].club, v = Math.hypot((b[0] - a[0]) * (rec.ar || 1), b[1] - a[1]);
      if (v < bv) { bv = v; best = i; }
    }
    if (best <= ph.idx.top) return false;
    const idx = ph.idx; idx.top = best;
    if (idx.downswing <= best) idx.downswing = Math.round((best + idx.impact) / 2);
    for (const key of ['top', 'downswing']) ph.t[key] = +((fr[idx[key]] && fr[idx[key]].t != null ? fr[idx[key]].t : idx[key] / rec.fps)).toFixed(3);
    ph.topSrc = 'club'; return true;
  };

  A.refineImpact = (rec) => {
    const ph = rec.phases, fr = rec.frames; if (!ph || !fr) return false;
    const real = i => fr[i] && fr[i].club && fr[i].clubSrc !== 'fill';
    const near = (c, r) => { for (let d = 0; d <= r; d++) for (const i of [c - d, c + d]) if (real(i)) return fr[i].club; return null; };
    const a0 = near(ph.idx.address, 3); if (!a0) return false;
    const k = Math.max(3, Math.round(0.12 * rec.fps * (rec.slow || 1)));
    let best = -1;
    for (let i = ph.idx.top + 1; i <= Math.min(fr.length - 1, ph.idx.impact + k); i++)
      if (real(i) && (best < 0 || fr[i].club[1] > fr[best].club[1])) best = i;
    if (best < 0 || best === ph.idx.impact || fr[best].club[1] < a0[1] - 0.05) return false;
    const idx = ph.idx; idx.impact = best;
    if (idx.downswing >= best) idx.downswing = Math.round((idx.top + best) / 2);
    if (idx.follow <= best) idx.follow = Math.min(fr.length - 1, best + Math.max(2, Math.round(0.12 * rec.fps * (rec.slow || 1))));
    if (idx.finish <= idx.follow) idx.finish = Math.min(fr.length - 1, idx.follow + 2);
    for (const key of ['downswing', 'impact', 'follow', 'finish']) ph.t[key] = +((fr[idx[key]] && fr[idx[key]].t != null ? fr[idx[key]].t : idx[key] / rec.fps)).toFixed(3);
    ph.impactSrc = 'club';
    return true;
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

  // 실력 수준 (설정에서 고름). max = 진단에서 보여 줄 문제 수
  A.LEVELS = {
    starter: { name: '입문', desc: '라운드 전 · 연습장 위주', max: 2 },
    l100: { name: '100타 이상', desc: '라운드 평균 100타 이상', max: 3 },
    l90: { name: '90타대', desc: '보기 플레이어', max: 4 },
    l80: { name: '80타대', desc: '안정적인 아마추어', max: 6 },
    single: { name: '싱글', desc: '70타대 · 세부 교정', max: 99 },
  };
  // 수준별 코칭 한마디: 무엇에 집중할지
  A.coach = (level, issues) => {
    const top = issues[0] && (SL.issueLib && SL.issueLib.get(issues[0].id) ? SL.issueLib.get(issues[0].id).name : issues[0].short);
    const T = {
      starter: top ? `지금은 '${top}' 하나만 신경 써요. 셋업과 리듬이 잡히면 나머지는 따라와요.` : '기본기가 잘 잡혀 있어요. 같은 리듬으로 반복해서 몸에 익혀요.',
      l100: top ? `'${top}'부터 고치면 컨택이 가장 빨리 좋아져요. 하프스윙 드릴로 먼저 연습해요.` : '큰 문제는 없어요. 하프스윙으로 정타 비율을 높여 보세요.',
      l90: top ? `'${top}'이 방향과 거리를 가장 많이 흔들어요. 드릴 후 풀스윙으로 확인해요.` : '안정적이에요. 클럽별 거리와 방향 편차를 줄이는 연습을 추천해요.',
      l80: top ? `'${top}'을 다듬으면 미스 샷 폭이 줄어요. 수치가 기준 안으로 들어오는지 영상으로 비교해요.` : '기준 범위 안이에요. 템포·회전 수치를 일정하게 유지하는 데 집중해요.',
      single: top ? `세부 포인트 ${issues.length}가지 — '${top}'부터 수치로 비교하며 미세 조정해요.` : '엄격한 기준에서도 깔끔해요. 일관성(편차) 관리에 집중해요.',
    };
    return T[level] || T.l90;
  };

  // 실력 수준별 기준: 경고·심한 기준선을 (심한-경고) 폭의 일정 비율만큼 옮김
  //  + = 너그럽게(입문자는 큰 문제만), - = 엄격하게(싱글은 작은 차이도)
  A.LEVEL_SHIFT = { starter: 0.6, l100: 0.35, l90: 0, l80: -0.25, single: -0.45 };
  A.meta = (id, level = SL.settings && SL.settings.level) => {
    const m = A.ISSUE_META[id]; if (!m) return null;
    const k = A.LEVEL_SHIFT[level] || 0, w = m[1] + k * (m[2] - m[1]), b = m[2] + k * (m[2] - m[1]);
    return [m[0], w, b];
  };
  const past = (v, lim, w, b) => (b > w ? v > lim : v < lim);

  A.diagnose = (rec) => {
    const { frames, phases: ph, ar = 9 / 16, view = 'side', hand = 'right', tempo } = rec;
    const level = (SL.settings && SL.settings.level) || 'l90';
    const ov = (id, v) => { const m = A.meta(id, level); return v != null && past(v, m[1], m[1], m[2]); };
    const sv = (id, v) => { const m = A.meta(id, level); return past(v, m[2], m[1], m[2]) ? 2 : 1; };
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
      if (ov('head_move', d)) add({ id: 'head_move', phase: 'impact', severity: sv('head_move', d), short: '머리 이동 큼',
        title: '임팩트까지 머리(축)가 많이 움직여요', detail: `어드레스 대비 머리 이동량이 몸통 길이의 ${Math.round(d * 100)}%예요. 축이 흔들리면 컨택이 불안정해져요.`, miss: ['fat', 'thin'] });
    }
    // 2) 템포
    if (tempo && tempo.ratio) {
      measured.tempo = tempo.ratio;
      if (ov('tempo_fast', tempo.ratio)) add({ id: 'tempo_fast', phase: 'backswing', severity: 1, short: '백스윙 빠름',
        title: '백스윙 템포가 빨라요', detail: `백스윙:다운스윙 = ${tempo.ratio}:1 이에요. 투어 평균은 약 3:1이에요. 서두르면 전환이 급해져요.`, miss: ['slice', 'pull'] });
      else if (ov('tempo_slow', tempo.ratio)) add({ id: 'tempo_slow', phase: 'top', severity: 1, short: '전환 늘어짐',
        title: '백스윙이 느리거나 탑에서 멈춰요', detail: `템포 ${tempo.ratio}:1 — 탑에서 리듬이 끊기면 다운스윙에서 손으로 치기 쉬워요.`, miss: ['push', 'slice'] });
    }
    // 3) 탑에서 리드 팔
    const sh = at('top', lead.sh), el = at('top', lead.el), wr = at('top', lead.wr);
    if (sh && el && wr && Math.min(sh[2], el[2], wr[2]) > 0.4) {
      const a = angleAt(sh, el, wr); measured.leadArmTop = Math.round(a);
      if (ov('lead_arm_bent', a)) add({ id: 'lead_arm_bent', phase: 'top', severity: sv('lead_arm_bent', a), short: `왼팔 ${Math.round(a)}°`,
        title: '탑에서 리드 팔(왼팔)이 많이 굽어요', detail: `탑에서 왼팔 각도가 ${Math.round(a)}°예요. 스윙 아크가 작아지고 타점이 흔들릴 수 있어요.`, miss: ['slice', 'thin'] });
      else notes.top.text = `왼팔 ${Math.round(a)}° 유지`;
    }
    // 4) 임팩트 손 높이
    const h0 = hands('address'), h1 = hands('impact');
    if (h0 && h1) {
      const up = (h0[1] - h1[1]) / T; measured.handsUp = +up.toFixed(2);
      if (ov('hands_high', up)) add({ id: 'hands_high', phase: 'impact', severity: sv('hands_high', up), short: '손 들림',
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
        if (ov('early_ext', dx)) add({ id: 'early_ext', phase: 'impact', severity: sv('early_ext', dx), short: '배치기',
          title: '골반이 공 쪽으로 밀려요 (얼리 익스텐션)', detail: '다운스윙에서 골반이 앞으로 나오면 공간이 없어져 블록·훅·생크가 나올 수 있어요.', miss: ['push', 'shank', 'hook'] });
      }
      // 6) 척추각 유지
      const sp = (key) => { const s = shMid(key), h = hipMid(key); return s && h ? deg(Math.atan2(Math.abs(s[0] - h[0]), h[1] - s[1])) : null; };
      const a0 = sp('address'), a1 = sp('impact');
      // 어드레스 자세: 척추 기울기(수직 기준)와 무릎 각도
      if (a0 != null) {
        measured.spineAddr = Math.round(a0);
        if (ov('spine_too_bent', a0)) add({ id: 'spine_too_bent', phase: 'address', severity: sv('spine_too_bent', a0), short: `척추 ${Math.round(a0)}° 숙임`,
          title: '어드레스 때 상체를 너무 많이 숙였어요', detail: `척추 기울기가 수직 기준 약 ${Math.round(a0)}°예요(보통 25~45°). 팔이 매달리듯 늘어지고 회전이 막히기 쉬워요.`, miss: ['fat', 'shank'] });
        else if (ov('spine_upright', a0)) add({ id: 'spine_upright', phase: 'address', severity: sv('spine_upright', a0), short: `척추 ${Math.round(a0)}° 세움`,
          title: '어드레스 때 상체가 너무 서 있어요', detail: `척추 기울기가 수직 기준 약 ${Math.round(a0)}°예요(보통 25~45°). 스윙이 평평해지고 공과의 거리가 불안정해져요.`, miss: ['thin', 'hook'] });
      }
      const knee = (hp, kn, an) => { const a = at('address', hp), b = at('address', kn), c = at('address', an); return a && b && c && Math.min(a[2], b[2], c[2]) > 0.4 ? angleAt(a, b, c) : null; };
      const kk = [knee(23, 25, 27), knee(24, 26, 28)].filter(v => v != null);
      if (kk.length) {
        const ka = kk.reduce((p, q) => p + q, 0) / kk.length; measured.kneeAddr = Math.round(ka);
        if (ov('knee_bend', ka)) add({ id: 'knee_bend', phase: 'address', severity: sv('knee_bend', ka), short: `무릎 ${Math.round(ka)}°`,
          title: '어드레스 때 무릎을 너무 많이 굽혔어요', detail: `무릎 각도가 약 ${Math.round(ka)}°예요(보통 150~165°). 앉은 자세가 되어 상체가 세워지고 하체 회전이 둔해져요.`, miss: ['thin', 'push'] });
      }
      if (a0 != null && a1 != null) {
        const ch = a0 - a1; measured.spineChange = Math.round(ch);
        if (ov('posture_loss', ch)) add({ id: 'posture_loss', phase: 'downswing', severity: sv('posture_loss', ch), short: `척추각 -${Math.round(ch)}°`,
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
          if (ov('inside_takeaway', v)) add({ id: 'inside_takeaway', phase: 'takeaway', severity: sv('inside_takeaway', v), short: '테이크백 안으로',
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
          if (ov('over_top', dx)) add({ id: 'over_top', phase: 'downswing', severity: sv('over_top', dx), short: '아웃-인 궤도',
            title: '다운스윙이 바깥에서 들어와요 (오버 더 탑)', detail: '손이 백스윙 때보다 공 쪽(바깥)으로 내려와 아웃-인 궤도가 만들어져요.', miss: ['slice', 'pull'] });
          else if (ov('inside_out', dx)) add({ id: 'inside_out', phase: 'downswing', severity: 1, short: '과한 인-아웃',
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
        if (ov('sway', d)) add({ id: 'sway', phase: 'backswing', severity: sv('sway', d), short: '스웨이',
          title: '백스윙 때 골반이 옆으로 밀려요 (스웨이)', detail: '회전 대신 옆으로 이동하면 다운스윙에서 되돌아오기 어려워 뒷땅·슬라이스가 생겨요.', miss: ['fat', 'slice'] });
      }
      // 9) 어깨 회전
      const swT = shW('top');
      if (sw0 && swT) {
        const r = swT / sw0; measured.shoulderTurn = +r.toFixed(2);
        if (ov('short_turn', r)) add({ id: 'short_turn', phase: 'top', severity: sv('short_turn', r), short: '회전 부족',
          title: '탑에서 어깨 회전이 부족해요', detail: '정면에서 어깨 폭이 거의 줄지 않았어요. 팔로만 들어 올리면 아웃-인 궤도가 되기 쉬워요.', miss: ['slice', 'pull'] });
      }
      // 10) 피니시 체중이동
      const pf = hipMid('finish'), la = at('finish', lead.an);
      if (pf && la && sw0) {
        const d = Math.abs(pf[0] - la[0]) / sw0; measured.finishWeight = +d.toFixed(2);
        if (ov('hang_back', d)) add({ id: 'hang_back', phase: 'finish', severity: 1, short: '체중 뒤에 남음',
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
        if (ov('casting', a)) add({ id: 'casting', phase: 'downswing', severity: 1, short: '손목 일찍 풀림',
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
        if (ov('flying_elbow', out)) add({ id: 'flying_elbow', phase: 'top', severity: sv('flying_elbow', out), short: '플라잉 엘보',
          title: '탑에서 오른 팔꿈치가 들려요 (플라잉 엘보)', detail: '탑에서 뒷팔 팔꿈치가 몸에서 멀어지며 위로 들렸어요. 다운스윙 궤도가 가팔라지고 클럽이 바깥에서 들어오기 쉬워요.', miss: ['slice', 'pull'] });
      }
    }
    // 13) 오버스윙 (클럽헤드 추정값이 탑에서 잡힐 때만, 베타)
    const ftop = frames[ph.idx.top];
    if (ftop && ftop.club && ftop.lm) {
      const hnd = handsOf(ftop.lm, ar), c = [ftop.club[0] * ar, ftop.club[1]];
      const deg = Math.atan2(c[1] - hnd[1], Math.abs(c[0] - hnd[0]) || 1e-6) * 180 / Math.PI;   // +면 헤드가 손보다 아래 = 평행을 넘음
      measured.overSwing = Math.round(deg);
      if (ov('over_swing', deg)) add({ id: 'over_swing', phase: 'top', severity: sv('over_swing', deg), short: '오버스윙',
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
    const good = 100 - issues.reduce((s, i) => s + (i.severity === 2 ? 12 : 6), 0);
    // 수준별로 보여 줄 개수: 입문은 가장 급한 것만, 싱글은 전부
    const LV = A.LEVELS[level] || A.LEVELS.l90;
    const shown = issues.slice(0, LV.max);
    const sub = !issues.length ? '지금 리듬을 유지하는 드릴을 추천해 드릴게요'
      : shown.length < issues.length ? `${LV.name} 기준으로 먼저 고칠 ${shown.length}가지를 골랐어요`
      : `${LV.name} 기준 ${issues.length}가지 체크 포인트를 찾았어요`;
    return { issues: shown, allIssues: issues, notes, headline, sub, miss, measured, score: SL.clamp(good, 40, 100), level, coach: A.coach(level, shown) };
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
    const m = A.meta(id); if (!m || v == null || !isFinite(v)) return null;
    const t = (v - m[1]) / (m[2] - m[1]);
    if (t < 0) return Math.round(SL.clamp(80 - t * 40, 80, 100));
    return Math.round(SL.clamp(70 - 50 * t, 3, 79));
  };

  // ---------------- 4. 한 번에 분석 ----------------
  A.analyzeRecord = async (rec, video, onProgress) => {
    const fps = SL.settings.analysisFps || 30;
    const r = await A.extract(video, { fps, onProgress: (p, msg) => onProgress(0.75 * p, msg) });
    Object.assign(rec, { frames: r.frames, fps: r.fps, ar: r.ar, width: r.width, height: r.height, t0: r.t0 || 0 });
    rec.phases = A.detectPhases(rec.frames, rec.fps, rec.ar);
    // '일반 속도'로 올렸는데 백스윙이 2.2초 넘게 걸리면 슬로모션 영상으로 보고 자동 보정
    if ((rec.slow || 1) === 1 && rec.phases) {
      const back = (rec.phases.idx.top - rec.phases.idx.address) / rec.fps;
      if (back > 2.2) { rec.slow = back > 4.5 ? 8 : 4; rec.slowAuto = true; }
    }
    rec.tempo = A.tempo(rec.phases, rec.fps, rec.slow || 1);
    // 클럽헤드: 인식 모델을 못 불러오면(오프라인 등) 손 경로만 씀
    if (rec.phases && SL.clubOn && !SL.clubOn()) rec.clubSkipped = true;
    else if (rec.phases) {
      try { await A.findClubs(rec, video, (p, msg) => onProgress(0.75 + 0.25 * p, msg)); }
      catch (e) { console.warn('club', e); rec.clubErr = String(e.message || e); }
      finally { SL.clubnet.release(); }
    }
    const ri = A.refineImpact(rec), rt = A.refineTop(rec);
    if (ri || rt) rec.tempo = A.tempo(rec.phases, rec.fps, rec.slow || 1);
    rec.diagnosis = A.diagnose(rec); rec.diagVer = 2;
    delete rec.guides;   // 다시 분석하면 보조선도 새로 계산
    rec.analyzed = true;
    return rec;
  };

  // 예전 버전으로 분석한 기록: 저장된 관절 데이터로 진단만 다시 계산 (영상 재분석 불필요)
  A.ensureDiag = async (rec) => {
    if (!rec || !rec.frames || !rec.phases || !rec.diagnosis) return rec;
    if (rec.diagVer === 2 && rec.diagnosis.level === ((SL.settings && SL.settings.level) || 'l90')) return rec;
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
