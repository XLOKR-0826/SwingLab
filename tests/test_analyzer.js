// 합성 스윙 데이터로 구간검출·템포·진단·일관성 로직 검증 (node tests/test_analyzer.js)
globalThis.SL = { clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  PHASES: ['address', 'takeaway', 'backswing', 'top', 'downswing', 'impact', 'follow', 'finish'].map(k => ({ key: k, name: k })) };
require('../web/js/analyzer.js');
const A = SL.analyzer;
let fail = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fail++; };

// 오른손 골퍼 측면 영상 흉내: 30fps, 1s 정지 → 0.9s 백스윙 → 0.3s 다운 → 0.4s 팔로우 → 1s 정지
function makeSwing({ back = 0.9, down = 0.3, earlyExt = 0, fps = 30 } = {}) {
  const ar = 9 / 16, frames = [];
  const seq = [];
  const still1 = Math.round(1 * fps), nb = Math.round(back * fps), nd = Math.round(down * fps), nf = Math.round(0.4 * fps), still2 = Math.round(1 * fps);
  const addrH = [0.5, 0.62], topH = [0.42, 0.22], finH = [0.6, 0.25];
  for (let i = 0; i < still1; i++) seq.push({ h: addrH, e: 0 });
  for (let i = 1; i <= nb; i++) { const r = i / nb, s = (1 - Math.cos(Math.PI * r)) / 2; seq.push({ h: [addrH[0] + (topH[0] - addrH[0]) * s, addrH[1] + (topH[1] - addrH[1]) * s], e: 0 }); }
  for (let i = 1; i <= nd; i++) { const r = i / nd, s = r * r; seq.push({ h: [topH[0] + (addrH[0] - topH[0]) * s, topH[1] + (addrH[1] + 0.01 - topH[1]) * s], e: earlyExt * r }); }
  for (let i = 1; i <= nf; i++) { const r = Math.sin(i / nf * Math.PI / 2); seq.push({ h: [addrH[0] + (finH[0] - addrH[0]) * r, addrH[1] + 0.01 + (finH[1] - addrH[1] - 0.01) * r], e: earlyExt }); }
  for (let i = 0; i < still2; i++) seq.push({ h: finH, e: earlyExt });
  seq.forEach((s, i) => {
    const lm = Array.from({ length: 33 }, () => [0.5, 0.5, 0.9]);
    lm[0] = [0.52, 0.2, 0.9];
    lm[11] = [0.5, 0.3, 0.9]; lm[12] = [0.48, 0.3, 0.9];
    lm[23] = [0.46 + s.e, 0.52, 0.9]; lm[24] = [0.44 + s.e, 0.52, 0.9];
    lm[13] = [(lm[11][0] + s.h[0]) / 2, (lm[11][1] + s.h[1]) / 2, 0.9];
    lm[15] = [s.h[0], s.h[1], 0.9]; lm[16] = [s.h[0] + 0.01, s.h[1], 0.9];
    lm[27] = [0.46, 0.9, 0.9]; lm[28] = [0.44, 0.9, 0.9];
    lm[29] = [0.44, 0.92, 0.9]; lm[30] = [0.42, 0.92, 0.9]; lm[31] = [0.5, 0.93, 0.9]; lm[32] = [0.48, 0.93, 0.9]; // 발끝이 +x (공 쪽)
    frames.push({ t: i / fps, lm, club: null });
  });
  return { frames, fps, ar, still1, nb, nd };
}

const s = makeSwing();
const ph = A.detectPhases(s.frames, s.fps, s.ar);
ok(ph, '구간 검출됨');
console.log('  idx', ph && ph.idx);
ok(ph && Math.abs(ph.idx.address - (s.still1 - 1)) <= 3, '어드레스 ≈ 움직임 시작');
ok(ph && Math.abs(ph.idx.top - (s.still1 + s.nb)) <= 2, '탑 ≈ 백스윙 끝');
ok(ph && Math.abs(ph.idx.impact - (s.still1 + s.nb + s.nd)) <= 2, '임팩트 ≈ 다운스윙 끝');
const order = ph && ['address', 'takeaway', 'backswing', 'top', 'downswing', 'impact', 'follow', 'finish'].every((k, i, a) => !i || ph.idx[a[i - 1]] <= ph.idx[k]);
ok(order, '8개 구간 순서 정상');
const t = A.tempo(ph, s.fps);
console.log('  tempo', t);
ok(t && t.ratio >= 2.6 && t.ratio <= 3.4, '템포 ≈ 3:1');
const d = A.diagnose({ frames: s.frames, phases: ph, ar: s.ar, view: 'side', hand: 'right', tempo: t });
console.log('  issues', d.issues.map(i => i.id), d.headline);
ok(!d.issues.some(i => i.id === 'tempo_fast'), '정상 템포는 경고 없음');

const fast = makeSwing({ back: 0.5, down: 0.3 });
const pf = A.detectPhases(fast.frames, fast.fps, fast.ar), tf = A.tempo(pf, fast.fps);
const df = A.diagnose({ frames: fast.frames, phases: pf, ar: fast.ar, view: 'side', hand: 'right', tempo: tf });
console.log('  fast tempo', tf, df.issues.map(i => i.id));
ok(df.issues.some(i => i.id === 'tempo_fast'), '빠른 백스윙 감지');

const ee = makeSwing({ earlyExt: 0.06 });
const pe = A.detectPhases(ee.frames, ee.fps, ee.ar);
const de = A.diagnose({ frames: ee.frames, phases: pe, ar: ee.ar, view: 'side', hand: 'right', tempo: A.tempo(pe, ee.fps) });
console.log('  early-ext', de.issues.map(i => i.id), de.headline);
ok(de.issues.some(i => i.id === 'early_ext'), '얼리 익스텐션 감지');

const slow = A.tempo(ph, s.fps, 4);
ok(slow.back < t.back && slow.ratio === t.ratio, '슬로모 보정 시 시간만 줄고 비율 유지');

const c = A.consistency([{ tempo: { ratio: 3, back: .9, down: .3 }, topHeight: .5 }, { tempo: { ratio: 3.1, back: .93, down: .3 }, topHeight: .52 }, { tempo: { ratio: 2.9, back: .87, down: .3 }, topHeight: .49 }]);
const c2 = A.consistency([{ tempo: { ratio: 2, back: .6, down: .3 }, topHeight: .3 }, { tempo: { ratio: 4, back: 1.2, down: .3 }, topHeight: .7 }]);
console.log('  consistency', c.score, c2.score);
ok(c.score > c2.score && c.score >= 80, '일관된 세션 점수가 더 높음');

ok(A.detectPhases(s.frames.map(f => ({ ...f, lm: null })), 30, s.ar) === null, '관절 없으면 null');
ok(A.missMessage('slice', 'left').includes('좌측'), '왼손잡이 방향 반전');
// 슬로모션(×4) + 앞뒤로 긴 정지 + 관절 떨림: 스윙 구간 찾기와 구간 검출
{
  const base = makeSwing({ back: 3.6, down: 1.2, fps: 30 });
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  const still = base.frames[0], pad = [];
  for (let i = 0; i < 300; i++) pad.push({ ...still, lm: still.lm.map(p => p.slice()) });
  const all = pad.concat(base.frames).concat(pad.map(f => ({ ...f, lm: base.frames[base.frames.length - 1].lm.map(p => p.slice()) })));
  all.forEach((f, i) => { f.t = i / 30; f.lm = f.lm.map(p => [p[0] + rnd() * 0.004, p[1] + rnd() * 0.004, p[2]]); });
  if (all[700]) all[700].lm[15] = [0.2, 0.9, 0.2];               // 한 프레임 튐
  const w = A.findSwingWindow(all.filter((_, i) => i % 5 === 0), base.ar);
  ok(w && w.t0 - 1.2 <= 11.1 && w.t0 > 9 && w.t1 + 1.5 >= 16.2 && w.t1 < 17, `긴 영상에서 스윙 구간 찾음 ${w && w.t0}~${w && w.t1}`);
  const sub = all.filter(f => f.t >= w.t0 - 1.2 && f.t < w.t1 + 1.5);
  const ph2 = A.detectPhases(sub, 30, base.ar);
  ok(ph2 && Math.abs(ph2.t.top - (10 + 1 + 3.6)) < 0.25, `슬로모션 탑 시간(절대) ${ph2 && ph2.t.top}`);
  ok(ph2 && Math.abs(ph2.t.impact - (10 + 1 + 4.8)) < 0.25, `슬로모션 임팩트 시간(절대) ${ph2 && ph2.t.impact}`);
}

// 모델 상자 → 클럽헤드 좌표
{
  const lm = s.frames[0].lm, ar = s.ar;   // 손 ≈ (0.5, 0.62)
  const head = A.clubPoint([[1, 0.8, 0.70, 0.85, 0.74, 0.89], [0, 0.9, 0.48, 0.6, 0.73, 0.88]], lm, ar);
  ok(head && head.src === 'head' && Math.abs(head.p[0] - 0.72) < 0.01, '헤드 상자가 있으면 헤드 중심');
  const sh = A.clubPoint([[0, 0.9, 0.48, 0.6, 0.73, 0.88]], lm, ar);
  ok(sh && sh.src === 'shaft' && Math.abs(sh.p[0] - 0.73) < 0.01 && Math.abs(sh.p[1] - 0.88) < 0.01, '헤드가 없으면 샤프트 상자에서 손과 먼 모서리');
  const bag = A.clubPoint([[0, 0.9, 0.9, 0.9, 1.0, 1.0]], lm, ar);
  ok(bag === null, '손과 떨어진 샤프트(골프백 등)는 무시');
}

// 오토티업기 기둥처럼 가만히 있는 물체를 클럽으로 착각하지 않는지
{
  const lm = s.frames[0].lm, ar = s.ar;
  const pole = [[1, 0.9, 0.86, 0.50, 0.90, 0.54], [0, 0.9, 0.85, 0.50, 0.92, 0.95]];   // 손과 떨어진 둥근 머리 + 막대
  const pc = A.clubPoint(pole, lm, ar);
  ok(!pc || pc.loose, '손과 안 붙은 기둥은 확정 클럽이 아님 (앞뒤 프레임 검사 대상)');
  const samples = Array.from({ length: 20 }, (_, k) => ({ i: k, boxes: pole.map(b => b.slice()).concat(k % 2 ? [[1, 0.6, 0.2 + k * 0.01, 0.3, 0.24 + k * 0.01, 0.34]] : []) }));
  A.dropStatic(samples, ar);
  ok(samples.every(x => !x.boxes.some(b => b[2] === 0.86 || b[2] === 0.85)) && samples[1].boxes.length === 1, '스윙 내내 같은 자리 상자는 제외, 움직이는 헤드는 남김');
}

console.log(fail ? `\n${fail}개 실패` : '\n모두 통과');
process.exit(fail ? 1 : 0);
