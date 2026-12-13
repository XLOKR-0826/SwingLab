// 샷 데이터: 슬로모션 영상에서 볼·클럽 속도와 각도를 재고, 캐리는 탄도 계산으로 추정
// A = 자세 데이터(템포·머리·스웨이·회전), B = 볼/클럽(슬로모션 필요), C = 캐리·최고 높이(추정)
(function (SL) {
  const S = {};
  const BALL_M = 0.04267;                 // 볼 지름(m) — 화면 속 자 역할
  const RAD = Math.PI / 180;
  const hyp = Math.hypot;

  // ---------------- 탄도 (C) ----------------
  // 클럽별 평균 스핀(rpm). 카메라로 스핀은 못 재니 이 값으로 계산
  S.SPIN = { 드라이버: 2700, 우드: 3700, 유틸: 4500, 아이언: 6800, 웨지: 9000 };
  // 공기저항·양력 계수는 PGA 투어 평균(드라이버·7번·PW)에 맞춰 둔 값 — 오차 2% 안팎
  S.flight = (v0, launch, rpm) => {
    const m = 0.04593, r = BALL_M / 2, A = Math.PI * r * r, rho = 1.2, g = 9.81, w = rpm * 2 * Math.PI / 60;
    let x = 0, y = 0, vx = v0 * Math.cos(launch * RAD), vy = v0 * Math.sin(launch * RAD), t = 0, top = 0, n = 0;
    const dt = 0.004, pts = [[0, 0]];
    while (t < 15) {
      const v = hyp(vx, vy), sp = r * w * Math.exp(-t / 20) / v;
      const cd = 0.22 + 0.2 * sp, cl = Math.min(0.25, 1.6 * sp), k = 0.5 * rho * A * v / m;
      vx += -k * (cd * vx + cl * vy) * dt;
      vy += (-g + k * (cl * vx - cd * vy)) * dt;
      x += vx * dt; y += vy * dt; t += dt; top = Math.max(top, y);
      if (y < 0) break;
      if (++n % 12 === 0) pts.push([x, y]);
    }
    pts.push([x, Math.max(0, y)]);
    return { carry: x, apex: top, time: t, land: Math.atan2(-vy, vx) / RAD, pts };
  };

  // ---------------- 영상 → 픽셀 ----------------
  const grab = (video, w) => {
    const c = grab.c || (grab.c = document.createElement('canvas'));
    c.width = w; c.height = Math.round(w * video.videoHeight / video.videoWidth);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(video, 0, 0, c.width, c.height);
    return g.getImageData(0, 0, c.width, c.height);
  };
  const lumOf = (img) => {
    const d = img.data, n = img.width * img.height, L = new Uint8Array(n), W = new Uint8Array(n), C = new Uint8Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      const r = d[j], g = d[j + 1], b = d[j + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      L[i] = (r * 3 + g * 6 + b) / 10;
      C[i] = mx - mn;                          // 채도 (볼은 회색·흰색이라 낮음)
      W[i] = mx - mn < 70 ? L[i] : 0;          // 채도가 낮은 밝은 점 = 흰 볼 후보
    }
    return { L, W, C, w: img.width, h: img.height };
  };
  S._lumOf = lumOf;

  // 마스크 덩어리 나누기 (4방향 연결)
  const blobs = (mask, w, h, x0, y0, x1, y1, minA, maxA) => {
    const seen = new Uint8Array(w * h), out = [], q = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const s = y * w + x; if (!mask[s] || seen[s]) continue;
      let a = 0, sx = 0, sy = 0, bx0 = x, bx1 = x, by0 = y, by1 = y;
      q.length = 0; q.push(s); seen[s] = 1;
      while (q.length) {
        const p = q.pop(), px = p % w, py = (p - px) / w;
        a++; sx += px; sy += py;
        if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (py < by0) by0 = py; if (py > by1) by1 = py;
        if (a > maxA * 3) continue;
        const nb = [p - 1, p + 1, p - w, p + w];
        for (const n of nb) {
          const nx = n % w, ny = (n - nx) / w;
          if (n < 0 || n >= w * h || nx < x0 || nx > x1 || ny < y0 || ny > y1 || seen[n] || !mask[n]) continue;
          seen[n] = 1; q.push(n);
        }
      }
      if (a < minA || a > maxA) continue;
      const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
      out.push({ x: sx / a, y: sy / a, a, bw, bh, fill: a / (bw * bh), asp: bw / bh });
    }
    return out;
  };

  // 어드레스 프레임에서 볼 찾기: 발목 근처의 밝고 둥근 점
  // body = { ank:[[x,y],[x,y]] (픽셀), T: 몸통 길이(픽셀) }
  // after = 스윙이 끝난 뒤 화면: 그때 사라진 점이 친 볼 (매트 위 다른 볼·티·기계와 구분)
  S.findBall = (F, body, after, early) => {
    const { W, L, w, h } = F, T = body.T;
    const ax0 = Math.min(body.ank[0][0], body.ank[1][0]), ax1 = Math.max(body.ank[0][0], body.ank[1][0]);
    const ay = Math.max(body.ank[0][1], body.ank[1][1]);
    // 정면은 두 발 사이, 후방은 발 앞쪽으로 떨어져 있어서 좌우를 넓게 봄
    const x0 = Math.max(0, Math.round(ax0 - 2.4 * T)), x1 = Math.min(w - 1, Math.round(ax1 + 2.4 * T));
    const y0 = Math.max(0, Math.round(ay - 0.7 * T)), y1 = Math.min(h - 1, Math.round(ay + 0.6 * T));
    if (x1 <= x0 || y1 <= y0) return null;
    const exp = 0.085 * T;                                 // 볼 지름 ≈ 몸통 길이의 8.5%
    const minA = Math.max(4, Math.PI * (0.35 * exp) ** 2 / 4), maxA = Math.PI * (1.9 * exp) ** 2 / 4;
    const pick = (mask, extra) => blobs(mask, w, h, x0, y0, x1, y1, minA, maxA)
      .filter(b => b.fill > 0.35 && b.asp > 0.55 && b.asp < 1.8)
      .map(b => {
        // 꽉 찬 덩어리는 넓이로 지름을 잡으면 1픽셀 단위 오차가 줄어듦
        const d = b.fill > 0.6 ? 2 * Math.sqrt(b.a / Math.PI) : Math.max(b.bw, b.bh);
        const size = Math.abs(Math.log(d / exp));
        const low = Math.abs(b.y - ay) / T;               // 발목 높이에 가까울수록
        return { ...b, d, score: size * 1.2 + low + (1 - b.fill) + (extra ? extra(b, d) : 0) };
      })
      .sort((a, b) => a.score - b.score)[0];
    const mask = new Uint8Array(w * h);
    let c = null;
    // ① 스윙 전후로 사라진 무채색 점 = 친 볼 (매트 위 다른 볼·티·기계와 구분)
    // 볼은 흰색: 어드레스 화면에서 덩어리 가운데가 어두우면(검은 신발 등) 감점
    const dark = (b, d) => {
      const r = Math.max(1, Math.round(0.3 * d)); let sum = 0, n = 0;
      for (let y = Math.round(b.y) - r; y <= Math.round(b.y) + r; y++) for (let x = Math.round(b.x) - r; x <= Math.round(b.x) + r; x++)
        if (x >= 0 && y >= 0 && x < w && y < h) { sum += L[y * w + x]; n++; }
      return n ? Math.max(0, 1 - (sum / n) / 170) : 0;
    };
    const gone = (G, s) => F.C[s] < 80 && (G.C[s] - F.C[s] > 18 || L[s] - G.L[s] > 25);
    // 임팩트 직후 장면이 있으면 그때도 사라진 점만 (피니시 때 발이 돌아가며 흰 신발이 볼처럼 잡히는 것 방지)
    if (after && early) {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const s = y * w + x; if (gone(after, s) && gone(early, s)) mask[s] = 1; }
      c = pick(mask, dark);
    }
    if (!c && after) {
      mask.fill(0);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const s = y * w + x;
        // 볼은 매트·잔디보다 채도가 낮거나 밝음
        if (gone(after, s)) mask[s] = 1;
      }
      c = pick(mask, dark);
    }
    // ② 못 찾으면 주변보다 밝은 둥근 점
    if (!c) {
      const vals = [];
      for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) vals.push(W[y * w + x]);
      vals.sort((a, b) => a - b);
      const thr = Math.max(120, Math.min(170, vals[Math.floor(vals.length * 0.985)] - 25));
      mask.fill(0);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const s = y * w + x; if (W[s] >= thr) mask[s] = 1; }
      c = pick(mask, after ? (b, d) => (patchDiff(F, after, b, 0.45 * d) > 20 ? 0 : 2) : null);
    }
    return c ? { x: c.x, y: c.y, d: c.d } : null;
  };

  // 볼이 원래 자리에서 사라졌는지 (자리 패치의 밝기 차이)
  const patchDiff = (A_, B_, c, r) => {
    let s = 0, n = 0;
    for (let y = Math.round(c.y - r); y <= c.y + r; y++) for (let x = Math.round(c.x - r); x <= c.x + r; x++) {
      if (x < 0 || y < 0 || x >= A_.w || y >= A_.h || hyp(x - c.x, y - c.y) > r) continue;
      s += Math.abs(A_.L[y * A_.w + x] - B_.L[y * A_.w + x]); n++;
    }
    return n ? s / n : 0;
  };

  // 날아가는 볼 후보: 바로 앞 프레임에 없다가 새로 나타난 무채색 점
  // (앞 프레임과 비교하면 조명·흔들림 같은 느린 변화는 빠지고 빠르게 움직이는 것만 남음)
  const movers = (F, prev, ball, R, side) => {
    const { C, L, w, h } = F, mask = new Uint8Array(w * h);
    const x0 = Math.max(0, Math.round(ball.x - R)), x1 = Math.min(w - 1, Math.round(ball.x + R));
    const y0 = Math.max(0, Math.round(ball.y - R)), y1 = Math.min(h - 1, Math.round(ball.y + 0.3 * R));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const s = y * w + x, dl = L[s] - prev.L[s];
      // 볼이 새로 덮은 자리: 배경보다 채도가 떨어지거나, 밝기가 확 바뀜 (밝은 그물 앞에서는 어둡게 찍힘)
      if ((prev.C[s] - C[s] > 18 && Math.abs(dl) > 10) || Math.abs(dl) > 35) mask[s] = 1;
    }
    const d = ball.d;
    // 멀어지는 볼은 어드레스 때보다 작게 찍힘
    return blobs(mask, w, h, x0, y0, x1, y1, Math.max(3, 0.08 * d * d), 6 * d * d)
      .filter(b => Math.max(b.bw, b.bh) < 6 * d && Math.min(b.bw, b.bh) > 0.25 * d && b.fill > 0.3)
      .filter(b => hyp(b.x - ball.x, b.y - ball.y) > 0.6 * d)
      .filter(b => side === 'up' ? b.y < ball.y + 0.3 * d : (b.x - ball.x) * side > -0.3 * d);
  };

  // 후보들 중 볼 자리에서 직선으로 멀어지는 한 줄 찾기 (RANSAC)
  // pts: [{t, x, y}] (t = 실제 시간 초), 반환: 속도 벡터(px/s), 출발 시각
  S.fitLaunch = (pts, ball, lim = {}) => {
    if (pts.length < 2) return null;
    const vmin = lim.vmin || 0, vmax = lim.vmax || Infinity, dirOk = lim.dirOk || (() => true);
    // 출발 시각은 임팩트 근처, 줄 맞추기는 출발 직후 몇 장만 (멀어지며 원근 때문에 휘어 보임)
    const tlLo = lim.tlLo ?? -Infinity, tlHi = lim.tlHi ?? Infinity, span = lim.span ?? Infinity;
    let best = null;
    const tol = Math.max(2, 0.6 * ball.d);
    for (let i = 0; i < pts.length; i++) for (let j = 0; j < pts.length; j++) {
      const a = pts[i], b = pts[j]; if (b.t <= a.t) continue;
      const vx = (b.x - a.x) / (b.t - a.t), vy = (b.y - a.y) / (b.t - a.t), sp = hyp(vx, vy);
      if (sp <= vmin || sp > vmax || !dirOk(vx, vy)) continue;
      // 이 선이 볼 자리를 지나는 시각
      const tl = a.t - ((a.x - ball.x) * vx + (a.y - ball.y) * vy) / (sp * sp);
      const off = hyp(a.x + vx * (tl - a.t) - ball.x, a.y + vy * (tl - a.t) - ball.y);
      if (off > 1.5 * tol || tl > a.t || tl < tlLo || tl > tlHi || a.t - tl > span) continue;
      const inl = pts.filter(p => p.t - tl <= span && hyp(ball.x + vx * (p.t - tl) - p.x, ball.y + vy * (p.t - tl) - p.y) < tol);
      const frames = new Set(inl.map(p => p.t)).size;
      if (frames < 2) continue;
      if (!best || frames > best.frames || (frames === best.frames && off < best.off)) best = { vx, vy, tl, frames, off, inl };
    }
    if (!best) return null;
    // 볼 자리 + 같은 줄의 점들로 다시 맞춤 (최소제곱, 원점 고정)
    const P_ = best.inl;
    let sx = 0, sy = 0, st = 0, stt = 0;
    const n = P_.length;
    P_.forEach(p => { st += p.t; stt += p.t * p.t; sx += p.x * p.t; sy += p.y * p.t; });
    const mx = P_.reduce((s, p) => s + p.x, 0) / n, my = P_.reduce((s, p) => s + p.y, 0) / n, mt = st / n;
    const den = stt - n * mt * mt;
    let vx = best.vx, vy = best.vy;
    if (n >= 3 && den > 1e-12) { vx = (sx - n * mt * mx) / den; vy = (sy - n * mt * my) / den; }
    return { vx, vy, tl: best.tl, frames: best.frames, pts: P_ };
  };

  // ---------------- 자세 데이터 (A) ----------------
  S.body = (rec) => {
    const A = SL.analyzer, ph = rec.phases; if (!ph) return null;
    const ar = rec.ar, fr = rec.frames, at = k => fr[ph.idx[k]] && fr[ph.idx[k]].lm;
    const T = A.util.median(fr.map(f => A.torsoOf(f.lm, ar))) || 0.2;
    const P = (lm, k) => A.P(lm, k, ar);
    const mid = (lm, a, b) => A.util.mid(P(lm, a), P(lm, b));
    const out = { tempo: rec.tempo || null };
    const l0 = at('address'), lt = at('top'), li = at('impact');
    // 몸통(어깨 중앙~골반 중앙) 실제 길이 약 0.5m로 보고 cm 환산 — 볼이 잡히면 볼 기준으로 바꿈
    out.T = T;
    if (l0 && li && l0[0] && li[0]) {
      const d = [P(li, 0)[0] - P(l0, 0)[0], P(li, 0)[1] - P(l0, 0)[1]];
      out.head = { dx: d[0] / T, dy: d[1] / T };
    }
    if (l0 && lt) {
      const h0 = mid(l0, 23, 24), h1 = mid(lt, 23, 24);
      out.sway = (h1[0] - h0[0]) / T;
    }
    if (l0 && li) {
      const h0 = mid(l0, 23, 24), h1 = mid(li, 23, 24);
      out.slide = (h1[0] - h0[0]) / T;
    }
    // 정면 영상: 어깨·골반 폭이 줄어든 만큼 돌아간 것 (cos 근사)
    if (rec.view === 'front' && l0 && lt) {
      const w = (lm, a, b) => Math.abs(P(lm, a)[0] - P(lm, b)[0]);
      const rot = (a, b) => { const r = w(lt, a, b) / Math.max(1e-6, w(l0, a, b)); return Math.round(Math.acos(SL.clamp(r, 0, 1)) / RAD); };
      out.shoulderTurn = rot(11, 12); out.hipTurn = rot(23, 24);
      out.xFactor = out.shoulderTurn - out.hipTurn;
    }
    return out;
  };

  // ---------------- 측정 (B + C) ----------------
  // rec: 분석이 끝난 기록, video: 같은 영상. 결과는 rec.shot
  S.measure = async (rec, video, onProgress = () => {}) => {
    const W = Math.min(720, video.videoWidth), H = Math.round(video.videoHeight * W / video.videoWidth);
    const frameAt = async (tv) => { await SL.seek(video, tv + 0.001); return grab(video, W); };
    try { return await S.run(rec, frameAt, { W, H, duration: video.duration }, onProgress); }
    finally { if (grab.c) { grab.c.width = grab.c.height = 1; grab.c = null; } }   // 캔버스 메모리 반환
  };

  // 측정 본체: frameAt(영상 시간) → 픽셀. 테스트에서는 이미지 파일로 대신함
  S.run = async (rec, frameAt, { W, H, duration }, onProgress = () => {}) => {
    const ph = rec.phases, slow = rec.slow || 1;
    const shot = { ver: 1, view: rec.view, club: rec.club, slow, body: S.body(rec), notes: [] };
    rec.shot = shot;
    if (!ph) { shot.notes.push('스윙 구간을 찾지 못했어요'); return shot; }
    const lm0 = rec.frames[ph.idx.address].lm;
    if (!lm0) { shot.notes.push('어드레스 자세를 찾지 못했어요'); return shot; }
    const px = (lm, k) => [lm[k][0] * W, lm[k][1] * H];
    const T = SL.analyzer.torsoOf(lm0, rec.ar) * H;
    const body = { ank: [px(lm0, 27), px(lm0, 28)], T };

    // ① 어드레스에서 볼 찾기 — 임팩트 직전 몇 프레임도 확인 (어드레스 때 클럽헤드가 볼을 가리는 경우)
    const bg = lumOf(await frameAt(SL.ft(rec, ph.idx.address)));
    const end = lumOf(await frameAt(SL.ft(rec, ph.idx.finish)));
    const iE = Math.min(ph.idx.finish, ph.idx.impact + Math.max(2, Math.round(0.06 * (rec.fps || 30) * slow)));
    const early = iE > ph.idx.impact ? lumOf(await frameAt(SL.ft(rec, iE))) : null;
    const ball = S.findBall(bg, body, end, early);
    if (!ball) { shot.notes.push('볼을 찾지 못했어요 — 볼이 화면 아래쪽에 잘 보이게 찍어 주세요'); return shot; }
    shot.ball0 = { x: ball.x / W, y: ball.y / H, d: ball.d / W };
    const pxPerM = ball.d / BALL_M;
    shot.pxPerM = pxPerM;

    // ② 임팩트 앞뒤를 촘촘히 훑음. 영상 시간 간격: 늘어난 슬로모션은 1/30초, 원본 240fps는 1/240초
    const tImp = SL.ft(rec, ph.idx.impact);
    const stepV = slow > 1 ? 1 / 30 : 1 / 240;
    const t0 = tImp - 6 * stepV, n = slow > 1 ? 26 : 70;
    const R = Math.min(W, H) * 0.95;
    const side = rec.view === 'front' ? (rec.hand === 'left' ? -1 : 1) : 'up';
    const pts = []; let prev = null, lastBl = [];
    const tImpR = tImp / slow;
    for (let i = 0; i < n; i++) {
      const tv = t0 + i * stepV; if (tv < 0 || tv > duration - 0.02) continue;
      const F = lumOf(await frameAt(tv));
      // 앞 프레임과 똑같으면(늘어난 영상의 중복 프레임) 건너뜀
      if (prev) { let same = true; for (let k = 0; k < F.L.length; k++) if (Math.abs(F.L[k] - prev.L[k]) > 3) { same = false; break; } if (same) continue; }
      const tr = tv / slow;                             // 실제 시간
      if (prev && tr >= tImpR - 2 * stepV / slow) {
        // 앞 프레임에서 잡힌 자리와 겹치면 '볼이 떠난 자리'라서 뺌
        const cur = movers(F, prev, ball, R, side);
        cur.filter(b => !lastBl.some(o => hyp(o.x - b.x, o.y - b.y) < 0.5 * ball.d)).forEach(b => pts.push({ t: tr, x: b.x, y: b.y, a: b.a }));
        lastBl = cur;
      }
      prev = F;
      onProgress((i + 1) / n);
    }
    // 볼 스피드 8~95m/s 범위 밖의 줄은 볼이 아님
    // 방향 조건: 정면은 타깃 쪽으로 -10°~60°, 후방은 위쪽 ±35° 안
    const dirOk = side === 'up'
      ? (vx, vy) => vy < 0 && Math.abs(Math.atan2(vx, -vy)) < 35 * RAD
      : (vx, vy) => vx * side > 0 && Math.atan2(-vy, Math.abs(vx)) > -10 * RAD && Math.atan2(-vy, Math.abs(vx)) < 60 * RAD;
    const dtR = stepV / slow;
    const fit = S.fitLaunch(pts, ball, { vmin: 8 * pxPerM, vmax: 95 * pxPerM, dirOk, tlLo: tImpR - 4 * dtR, tlHi: tImpR + 4 * dtR, span: 4.5 * Math.max(dtR, 1 / 240) });
    if (fit && rec.view !== 'front' && fit.pts.length < 3) {
      // 후방은 볼이 화면 안쪽으로 멀어져 작게 보임 → 두 점만으로는 다른 물체와 구별이 안 돼 방향을 내지 않음
      shot.notes.push('볼이 두 장면에만 잡혀 출발 방향은 빼었어요');
    } else if (!fit) {
      shot.notes.push(slow > 1 ? '날아가는 볼을 따라가지 못했어요 — 볼 뒤 배경이 어둡고 단순하면 잘 잡혀요' : '일반 속도 영상은 볼이 한두 장에만 찍혀요 — 240fps 슬로모션으로 찍어 주세요');
    } else {
      const sp = hyp(fit.vx, fit.vy) / pxPerM;           // m/s (화면과 나란한 성분)
      shot.track = fit.pts.map(p => [+(p.x / W).toFixed(4), +(p.y / H).toFixed(4)]);
      shot.trackFrames = fit.frames;
      if (rec.view === 'front') {
        shot.ballSpeed = +sp.toFixed(1);
        shot.launch = +(Math.atan2(-fit.vy, Math.abs(fit.vx)) / RAD).toFixed(1);
      } else {
        // 후방: 위로 올라가는 화면에서 좌우로 벗어난 각도 (오른손잡이 기준 + = 오른쪽)
        const dir = Math.atan2(fit.vx, -fit.vy) / RAD * (rec.hand === 'left' ? -1 : 1);
        shot.startDir = +dir.toFixed(1);
      }
    }

    // ③ 클럽헤드 스피드 (정면 + 클럽 인식 결과가 있을 때) — 임팩트 직전 헤드 이동 거리
    const fr = rec.frames, imp = ph.idx.impact;
    const real = (i) => fr[i].club && fr[i].clubSrc !== 'fill';
    if (rec.view === 'front') {
      const ids = [];
      for (let i = Math.max(0, imp - 5); i <= Math.min(fr.length - 1, imp + 1); i++) {
        if (!real(i)) continue;
        // 프레임레이트가 일정하지 않은 영상은 같은 장면이 두 번 들어감 → 그대로 두면 0과 두 배 속도가 번갈아 나옴
        const p = ids.length ? fr[ids[ids.length - 1]].club : null;
        if (p && Math.abs(fr[i].club[0] - p[0]) < 1e-4 && Math.abs(fr[i].club[1] - p[1]) < 1e-4) continue;
        ids.push(i);
      }
      const sps = [];
      for (let k = 1; k < ids.length; k++) {
        const a = fr[ids[k - 1]], b = fr[ids[k]];
        const d = hyp((b.club[0] - a.club[0]) * W, (b.club[1] - a.club[1]) * H) / pxPerM;
        const dt = (b.t - a.t) / slow; if (dt > 0) sps.push(d / dt);
      }
      if (sps.length && slow > 1) {
        const ok = sps.filter(v => v > 8 && v < 70).sort((a, b) => a - b);
        if (ok.length) shot.headSpeed = +ok[ok.length - 1].toFixed(1);
        if (shot.ballSpeed && shot.headSpeed) {
          const sm = shot.ballSpeed / shot.headSpeed;
          if (sm >= 1 && sm < 1.65) shot.smash = +sm.toFixed(2);
          else shot.notes.push('볼·헤드 속도 비율이 범위를 벗어나 스매시 팩터는 빼 두었어요');
        }
      } else if (!rec.clubVer) shot.notes.push('헤드 스피드는 클럽헤드 인식을 켠 분석에서 나와요 (MY → 클럽헤드 인식)');
    }
    // 후방: 임팩트 앞뒤 헤드 이동 방향 → 인-아웃(+) / 아웃-인(-)
    if (rec.view !== 'front' && !rec.clubVer) shot.notes.push('클럽 궤도는 클럽헤드 인식을 켠 분석에서 나와요 (MY → 클럽헤드 인식)');
    // 일반 속도(30fps)는 임팩트 앞뒤 프레임 사이에 헤드가 너무 많이 움직여 궤도 각도를 믿을 수 없음 → 슬로모션에서만
    if (rec.view !== 'front' && slow === 1 && rec.clubVer) shot.notes.push('클럽 궤도는 240fps 슬로모션 영상에서 나와요');
    if (rec.view !== 'front' && slow > 1) {
      const a = [imp - 2, imp - 1, imp].find(real), b = [imp + 2, imp + 1].find(real);
      if (a != null && b != null && a < b) {
        const dx = (fr[b].club[0] - fr[a].club[0]) * W, dy = (fr[b].club[1] - fr[a].club[1]) * H;
        const pa = (Math.atan2(dx, -dy) / RAD) * (rec.hand === 'left' ? -1 : 1);
        if (hyp(dx, dy) > 0.5 * ball.d && Math.abs(pa) <= 20) shot.path = +pa.toFixed(1);   // ±20° 밖은 측정 오류로 봄
      }
    }

    // ④ 캐리·최고 높이 (C) — 정면에서 볼 스피드와 발사각이 있을 때
    if (shot.ballSpeed && shot.launch != null && shot.launch > -5 && shot.launch < 50) {
      const rpm = S.SPIN[rec.club] || 4000;
      const f = S.flight(shot.ballSpeed, Math.max(0, shot.launch), rpm);
      shot.carry = Math.round(f.carry); shot.apex = +f.apex.toFixed(1); shot.spinUsed = rpm;
    }
    shot.at = Date.now();
    return shot;
  };

  // ---------------- 표시 ----------------
  const kmh = v => Math.round(v * 3.6), mph = v => Math.round(v * 2.237);
  const lr = (v, unit = '°') => v == null ? '-' : v === 0 ? `0${unit}` : `${v > 0 ? 'R' : 'L'} ${Math.abs(v)}${unit}`;
  // TrackMan이 공개한 PGA 투어 평균 (헤드·볼 mph, 발사각°, 스핀 rpm, 최고 높이·캐리 yd)
  S.TOUR = {
    드라이버: { club: 113, ball: 167, smash: 1.48, launch: 10.9, spin: 2686, height: 32, carry: 275 },
    우드: { club: 107, ball: 158, smash: 1.48, launch: 9.2, spin: 3655, height: 30, carry: 243 },
    유틸: { club: 100, ball: 146, smash: 1.49, launch: 10.2, spin: 4437, height: 29, carry: 225 },
    아이언: { club: 90, ball: 120, smash: 1.33, launch: 16.3, spin: 7097, height: 32, carry: 172 },
    웨지: { club: 83, ball: 102, smash: 1.23, launch: 24.2, spin: 9304, height: 29, carry: 136 },
  };
  const recs = new Map();
  const imperial = () => SL.settings.units === 'imperial';
  const U = {
    speed: v => imperial() ? [(v * 2.237).toFixed(1), 'mph'] : [v.toFixed(1), 'm/s'],
    dist: v => imperial() ? [Math.round(v * 1.0936), 'yd'] : [Math.round(v), 'm'],
    height: v => imperial() ? [Math.round(v * 1.0936), 'yd'] : [v.toFixed(1), 'm'],
  };
  const tourRef = (club, k) => {
    const T = S.TOUR[club]; if (!T || T[k] == null) return '';
    const v = T[k];
    if (k === 'club' || k === 'ball') return imperial() ? `${v}mph` : `${(v / 2.237).toFixed(1)}m/s`;
    if (k === 'height' || k === 'carry') return imperial() ? `${v}yd` : `${Math.round(v / 1.0936)}m`;
    if (k === 'launch') return `${v}°`;
    return String(v);
  };

  // 측면 탄도 그래프 (내 샷 vs 투어 평균)
  const sideChart = (s, club) => {
    if (s.carry == null) return '';
    const me = S.flight(s.ballSpeed, Math.max(0, s.launch), s.spinUsed || S.SPIN[club] || 4000);
    const T = S.TOUR[club];
    const ref = T ? S.flight(T.ball / 2.237, T.launch, T.spin) : null;
    const k = imperial() ? 1.0936 : 1, unit = imperial() ? 'yd' : 'm';
    const maxX = Math.max(me.carry, ref ? ref.carry : 0) * k, maxY = Math.max(me.apex, ref ? ref.apex : 0) * k;
    const step = maxX > 220 ? 50 : maxX > 110 ? 25 : 10;
    const XM = Math.ceil(maxX * 1.08 / step) * step, YM = Math.max(10, Math.ceil(maxY * 1.35 / 10) * 10);
    const W = 340, H = 150, L = 8, R = 8, Tp = 18, B = 22;
    const X = x => L + x * k / XM * (W - L - R), Y = y => H - B - y * k / YM * (H - Tp - B);
    const line = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('');
    let grid = '';
    for (let g = step; g <= XM; g += step) grid += `<line x1="${X(g / k)}" y1="${Tp}" x2="${X(g / k)}" y2="${H - B}" class="g"/><text x="${X(g / k)}" y="${H - 7}" class="gt">${g}</text>`;
    const ai = me.pts.reduce((b, p, i) => p[1] > me.pts[b][1] ? i : b, 0), A = me.pts[ai];
    return `<div class="tm-chart"><div class="tm-ch-h"><b>SIDE VIEW</b><span><i class="me"></i>내 샷${ref ? '<i class="ref"></i>PGA 투어 평균' : ''}</span></div>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="탄도 그래프: 캐리 ${s.carry}m, 최고 높이 ${s.apex}m">
        ${grid}<line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" class="gnd"/><text x="${L}" y="${Tp - 6}" class="gt start">${unit}</text>
        ${ref ? `<path d="${line(ref.pts)}" class="ref"/>` : ''}
        <path d="${line(me.pts)}" class="me" pathLength="1"/>
        <circle cx="${X(A[0])}" cy="${Y(A[1])}" r="3.5" class="pt"/>
        <text x="${X(A[0])}" y="${Y(A[1]) - 8}" class="lb">최고 ${U.height(me.apex).join('')}</text>
        <circle cx="${X(me.carry)}" cy="${Y(0)}" r="4" class="pt"/>
        ${X(me.carry) + 78 < W ? `<text x="${X(me.carry) + 8}" y="${Y(0) - 6}" class="lb start">캐리 ${U.dist(me.carry).join('')}</text>` : `<text x="${X(me.carry) - 8}" y="${Y(0) - 16}" class="lb end">캐리 ${U.dist(me.carry).join('')}</text>`}
      </svg></div>`;
  };

  // 위에서 본 방향 그래프 (후방 영상: 출발 방향 + 클럽 궤도)
  const topChart = (s) => {
    if (s.startDir == null && s.path == null) return '';
    const W = 340, H = 170, cx = W / 2, by = H - 18, len = H - 40;
    const ray = (deg, l) => [cx + Math.sin(deg * RAD) * l, by - Math.cos(deg * RAD) * l];
    const amp = d => SL.clamp(d * 2, -40, 40);      // 작은 각도도 눈에 보이게 2배로 그림
    const dir = s.startDir != null ? ray(amp(s.startDir), len) : null;
    const pth = s.path != null ? ray(amp(s.path), len * 0.42) : null;
    return `<div class="tm-chart"><div class="tm-ch-h"><b>TOP VIEW</b><span>${dir ? '<i class="me"></i>출발 방향' : ''}${pth ? '<i class="club"></i>클럽 궤도' : ''}</span></div>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="위에서 본 방향">
        <path d="M${cx - 70} ${by} L${cx - 22} 18 L${cx + 22} 18 L${cx + 70} ${by}Z" class="fw"/>
        <line x1="${cx}" y1="${by}" x2="${cx}" y2="14" class="tgt"/><text x="${cx + 4}" y="12" class="gt">TARGET</text>
        ${dir ? `<path d="M${cx} ${by} L${dir[0].toFixed(1)} ${dir[1].toFixed(1)}" class="me" pathLength="1"/><text x="${dir[0] + (s.startDir >= 0 ? 10 : -10)}" y="${dir[1] + 16}" class="lb ${s.startDir >= 0 ? '' : 'end'}">${lr(s.startDir)}</text>` : ''}
        ${pth ? `<path d="M${cx - (pth[0] - cx)} ${by + (by - pth[1]) * 0.35} L${pth[0].toFixed(1)} ${pth[1].toFixed(1)}" class="club" marker-end="url(#tmArrow)"/>` : ''}
        <defs><marker id="tmArrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#FF9F0A"/></marker></defs>
        <circle cx="${cx}" cy="${by}" r="4.5" class="ball"/>
      </svg><p class="tiny muted" style="margin-top:4px">각도는 보기 쉽게 2배로 그렸어요 · 오른손잡이 기준 R = 타깃 오른쪽</p></div>`;
  };

  S.card = (rec) => {
    const s = rec.shot; if (!s) return '';
    recs.set(rec.id, rec);
    const b = s.body || {}, t = b.tempo, club = rec.club || s.club;
    const tile = (en, ko, val, unit, { est = false, ref = '', hint = '' } = {}) => `<div class="tm-tile ${val == null ? 'na' : ''}">
        <span class="tm-en">${en}${est ? '<em>EST</em>' : ''}</span><span class="tm-ko">${ko}</span>
        <b>${val == null ? '—' : unit === '°' ? val + '°' : val}${val == null || unit === '°' || !unit ? '' : `<small>${unit}</small>`}</b>
        ${ref ? `<i class="tm-ref">투어 ${ref}</i>` : hint ? `<i class="tm-ref">${hint}</i>` : ''}</div>`;
    const sp = v => v == null ? [null, ''] : U.speed(v);
    let tiles;
    if (s.view === 'front') {
      const [cs, cu] = sp(s.headSpeed), [bs, bu] = sp(s.ballSpeed);
      const [ca, cau] = s.carry != null ? U.dist(s.carry) : [null, ''], [ap, apu] = s.apex != null ? U.height(s.apex) : [null, ''];
      tiles = [
        tile('CLUB SPEED', '헤드 스피드', cs, cu, { ref: tourRef(club, 'club') }),
        tile('BALL SPEED', '볼 스피드', bs, bu, { ref: tourRef(club, 'ball') }),
        tile('SMASH FACTOR', '스매시 팩터', s.smash != null ? s.smash.toFixed(2) : null, '', { ref: tourRef(club, 'smash') }),
        tile('LAUNCH ANGLE', '발사각', s.launch != null ? s.launch.toFixed(1) : null, '°', { ref: tourRef(club, 'launch') }),
        tile('CARRY', '캐리', ca, cau, { est: true, ref: tourRef(club, 'carry') }),
        tile('HEIGHT', '최고 높이', ap, apu, { est: true, ref: tourRef(club, 'height') }),
      ];
    } else {
      tiles = [
        tile('LAUNCH DIRECTION', '출발 방향', s.startDir == null ? null : lr(s.startDir), '', { hint: '타깃 기준' }),
        tile('CLUB PATH', '클럽 궤도', s.path == null ? null : `${s.path > 0 ? '+' : ''}${s.path.toFixed(1)}`, '°', { hint: s.path == null ? '' : s.path > 0 ? '+ 인-아웃 · 드로 성향' : s.path < 0 ? '− 아웃-인 · 페이드 성향' : '스퀘어' }),
      ];
    }
    const cm = v => v == null ? null : Math.round(v * 50);          // 몸통 ≈ 50cm
    const chip = (label, val, unit) => val == null ? '' : `<span><small>${label}</small>${val}${unit}</span>`;
    const body = [
      t ? chip('템포', t.ratio, ':1') : '',
      b.head ? chip('머리 이동', cm(hyp(b.head.dx, b.head.dy)), 'cm') : '',
      b.sway != null ? chip('스웨이', cm(Math.abs(b.sway)), 'cm') : '',
      chip('어깨 회전', b.shoulderTurn, '°'), chip('골반 회전', b.hipTurn, '°'), chip('X-팩터', b.xFactor, '°'),
    ].join('');
    const chart = s.view === 'front' ? sideChart(s, club) : topChart(s);
    return `<div class="card sd tm" data-sdrec="${SL.esc(rec.id)}">
      <div class="tm-head"><div><b>SHOT DATA</b><span>${SL.esc(club || '')} · ${s.view === 'front' ? '정면' : '후방'} · ${s.slow > 1 ? `슬로모 ×${s.slow}` : '일반 속도'}</span></div>
        <button class="tm-unit" data-sdunit aria-label="단위 바꾸기">${imperial() ? 'mph · yd' : 'm/s · m'}</button></div>
      ${chart}
      <div class="tm-grid">${tiles.join('')}</div>
      ${body ? `<div class="tm-body">${body}</div>` : ''}
      ${s.notes.length ? `<div class="sd-notes">${s.notes.map(n => `<p>· ${SL.esc(n)}</p>`).join('')}</div>` : ''}
      <p class="tiny muted" style="margin-top:10px">카메라로 직접 잰 값만 숫자로 보여줘요. <b class="tm-estk">EST</b> 표시는 ${SL.esc(club || '클럽')} 평균 스핀 ${s.spinUsed || S.SPIN[club] || 4000}rpm을 넣어 계산한 추정치예요. 스핀·페이스 각도는 카메라로 잴 수 없어 넣지 않았어요.${S.TOUR[club] ? ' 투어 값은 TrackMan이 공개한 PGA 투어 평균이에요.' : ''}</p>
    </div>`;
  };
  // 단위 바꾸기 (m/s·m ↔ mph·yd): 카드만 다시 그림
  if (typeof document !== 'undefined') document.addEventListener('click', e => {
    const btn = e.target.closest('[data-sdunit]'); if (!btn) return;
    SL.settings.units = imperial() ? 'metric' : 'imperial'; SL.saveSettings();
    document.querySelectorAll('[data-sdrec]').forEach(el => { const r = recs.get(el.dataset.sdrec); if (r) el.outerHTML = S.card(r); });
  });

  // 기록 화면용 한 줄 요약
  S.summary = (rec) => {
    const s = rec.shot; if (!s) return '';
    const a = [];
    if (s.ballSpeed != null) a.push(`볼 ${s.ballSpeed}m/s`);
    if (s.launch != null) a.push(`${s.launch}°`);
    if (s.carry != null) a.push(`캐리 ~${s.carry}m`);
    if (s.startDir != null) a.push(`방향 ${lr(s.startDir)}`);
    return a.join(' · ');
  };

  S._movers = (...a) => movers(...a); S._patchDiff = (...a) => patchDiff(...a);
  SL.shot = S;
})(window.SL);
