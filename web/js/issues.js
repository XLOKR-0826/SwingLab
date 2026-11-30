// 문제점 상세: 설명 · 원인과 영향 · 해결 솔루션 · 좋은 예/나쁜 예 그림(SVG로 직접 그림)
(function (SL) {
  // ---------- 그림: 관절 좌표로 사람 모양 그리기 (viewBox 200x260) ----------
  // 측면(후방) 기본 자세 — 공은 오른쪽
  const SIDE = {
    address: { head: [124, 66], neck: [113, 86], sh: [110, 92], hip: [80, 150], kn: [96, 198], an: [88, 246], elL: [122, 128], wrL: [130, 160], elR: [118, 126], wrR: [128, 158], club: [174, 236] },
    top: { head: [124, 66], neck: [113, 86], sh: [110, 92], hip: [80, 150], kn: [96, 198], an: [88, 246], elL: [98, 84], wrL: [86, 56], elR: [92, 108], wrR: [86, 58], club: [146, 38] },
    down: { head: [124, 68], neck: [113, 88], sh: [110, 94], hip: [84, 150], kn: [100, 198], an: [88, 246], elL: [114, 116], wrL: [108, 138], elR: [100, 122], wrR: [106, 138], club: [70, 86] },
    takeaway: { head: [124, 66], neck: [113, 86], sh: [110, 92], hip: [80, 150], kn: [96, 198], an: [88, 246], elL: [112, 126], wrL: [110, 152], elR: [104, 124], wrR: [108, 150], club: [150, 206] },
    impact: { head: [124, 68], neck: [113, 88], sh: [110, 94], hip: [86, 150], kn: [102, 198], an: [88, 246], elL: [124, 128], wrL: [128, 160], elR: [118, 130], wrR: [126, 160], club: [172, 238] },
  };
  // 정면 기본 자세 — 타겟은 왼쪽
  const FRONT = {
    address: { head: [100, 60], shL: [80, 94], shR: [120, 94], hipL: [86, 150], hipR: [114, 150], knL: [82, 198], knR: [118, 198], anL: [78, 246], anR: [122, 246], hands: [100, 160], club: [96, 236] },
    top: { head: [104, 60], shL: [92, 96], shR: [118, 92], hipL: [88, 150], hipR: [116, 150], knL: [86, 198], knR: [118, 198], anL: [78, 246], anR: [122, 246], hands: [128, 58], club: [80, 40] },
    finish: { head: [86, 62], shL: [74, 94], shR: [100, 92], hipL: [78, 150], hipR: [100, 150], knL: [78, 198], knR: [104, 202], anL: [76, 246], anR: [120, 242], hands: [60, 64], club: [104, 40] },
  };
  const merge = (a, b) => Object.assign({}, a, b || {});
  const INK = '#2B3038', BODY = '#FFFFFF', FAR = '#E9ECEF', PANT = '#F4F5F7';
  const f1 = (v) => Math.round(v * 10) / 10;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add2 = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
  const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  const nrm = (v) => [-v[1], v[0]];
  const pt = (p) => `${f1(p[0])} ${f1(p[1])}`;

  // 굵기가 변하는 팔·다리 (끝이 둥근 사다리꼴)
  const limbD = (a, b, w1, w2) => {
    const u = unit(sub(b, a)), n = nrm(u);
    const a1 = add2(a, mul(n, w1 / 2)), a2 = add2(a, mul(n, -w1 / 2)), b1 = add2(b, mul(n, w2 / 2)), b2 = add2(b, mul(n, -w2 / 2));
    const k1 = w1 / 2 * 1.33, k2 = w2 / 2 * 1.33;     // 반원에 가까운 3차 곡선으로 양 끝을 바깥쪽으로 둥글게
    return `M${pt(a1)}L${pt(b1)}C${pt(add2(b1, mul(u, k2)))} ${pt(add2(b2, mul(u, k2)))} ${pt(b2)}L${pt(a2)}C${pt(add2(a2, mul(u, -k1)))} ${pt(add2(a1, mul(u, -k1)))} ${pt(a1)}Z`;
  };
  // 여러 마디를 한 덩어리로: 외곽선을 먼저 굵게, 그 위에 채움 → 무릎·팔꿈치 이음새가 자연스럽게 이어짐
  const part = (segs, fill = BODY, extra = '') => {
    const ds = segs.map(s => limbD(...s));
    return `<g>${ds.map(d => `<path d="${d}" fill="${INK}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>`).join('')}${ds.map(d => `<path d="${d}" fill="${fill}"/>`).join('')}${extra}</g>`;
  };
  const limb = (a, b, w1, w2, fill = BODY, extra = '') => part([[a, b, w1, w2]], fill, extra);
  // 소매 끝·바지 주름 같은 옷 디테일 선
  const cuff = (a, b, w, t = 0.86) => { const u = unit(sub(b, a)), n = nrm(u), c = add2(a, mul(sub(b, a), t)); return `<path d="M${pt(add2(c, mul(n, w / 2)))}L${pt(add2(c, mul(n, -w / 2)))}" stroke="${INK}" stroke-width="1.2"/>`; };
  const crease = (a, b, t0 = 0.15, t1 = 0.9) => `<path d="M${pt(add2(a, mul(sub(b, a), t0)))}L${pt(add2(a, mul(sub(b, a), t1)))}" stroke="${INK}" stroke-width=".8" stroke-opacity=".55"/>`;
  const hand = (p, r = 6.5) => `<ellipse cx="${f1(p[0])}" cy="${f1(p[1])}" rx="${r}" ry="${r * 0.82}" fill="${BODY}" stroke="${INK}" stroke-width="1.5"/>`;
  // 골프화 (dir: 발끝 방향 +1 오른쪽, -1 왼쪽)
  const shoe = (an, dir, fill = BODY) => {
    const x = an[0], y = an[1], d = dir;
    return `<path d="M${pt([x - 7 * d, y - 6])}C${pt([x - 9 * d, y + 3])} ${pt([x - 8 * d, y + 6])} ${pt([x - 2 * d, y + 6])}L${pt([x + 17 * d, y + 6])}C${pt([x + 23 * d, y + 6])} ${pt([x + 22 * d, y - 1])} ${pt([x + 14 * d, y - 3])}C${pt([x + 8 * d, y - 4])} ${pt([x + 5 * d, y - 8])} ${pt([x - 1 * d, y - 9])}Z" fill="${fill}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M${pt([x - 8 * d, y + 3])}H${f1(x + 21 * d)}" stroke="${INK}" stroke-width="1"/><path d="M${pt([x + 2 * d, y - 5])}l${f1(5 * d)} 3" stroke="${INK}" stroke-width=".9"/>`;
  };
  // 아이언 (손 → 헤드)
  const club = (h, e) => {
    const u = unit(sub(e, h)), n = nrm(u), g = add2(h, mul(u, 16));
    const tip = add2(e, mul(u, 2)), toe = add2(tip, mul(n, 11)), heel = add2(e, mul(n, -2));
    return `<path d="M${pt(h)}L${pt(e)}" stroke="#8A929C" stroke-width="2.2" stroke-linecap="round"/><path d="M${pt(add2(h, mul(u, -3)))}L${pt(g)}" stroke="${INK}" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M${pt(heel)}L${pt(add2(heel, mul(u, 7)))}Q${pt(add2(toe, mul(u, 9)))} ${pt(add2(toe, mul(u, 2)))}L${pt(add2(toe, mul(u, -3)))}Z" fill="#C9CED6" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`;
  };
  // 머리 (face: 얼굴이 향하는 방향 벡터)
  const head = (c, face, r = 14) => {
    const f = unit(face), th = Math.atan2(f[1], f[0]), R = r + 1.2;
    const at = (deg, rr) => [c[0] + Math.cos(th + deg * Math.PI / 180) * rr, c[1] + Math.sin(th + deg * Math.PI / 180) * rr];
    // 머리카락: 얼굴 반대쪽(뒤통수) 기준 ±110° — 이마 위까지 덮고 얼굴은 비움
    const h1 = at(70, R), h2 = at(290, R), inner = at(180, r * 0.25);
    const up = Math.sin(th) > 0 ? -1 : 1;     // 얼굴이 아래를 보면 정수리 쪽으로 머리카락이 더 넘어옴
    const hair = `<path d="M${pt(h1)}A${f1(R)} ${f1(R)} 0 1 1 ${pt(h2)}Q${pt(at(320, r * 0.55))} ${pt(inner)}Q${pt(at(40, r * 0.55))} ${pt(h1)}Z" fill="${INK}" fill-opacity=".88"/>`;
    const nose = at(0, r + 2.6), ear = at(178, r * 0.15);
    return `<circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="${r}" fill="${BODY}" stroke="${INK}" stroke-width="1.6"/>${hair}
      <path d="M${pt(at(-18, r * 0.98))}Q${pt(nose)} ${pt(at(14, r * 0.98))}" stroke="${INK}" stroke-width="1.3" fill="none"/>
      <path d="M${pt(at(-40, r * 0.55))}l${f1(Math.cos(th) * 2.2)} ${f1(Math.sin(th) * 2.2)}" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>
      <ellipse cx="${f1(ear[0])}" cy="${f1(ear[1])}" rx="2.6" ry="3.8" fill="${BODY}" stroke="${INK}" stroke-width="1.1"/>`;
  };

  function figureSide(p) {
    const kn2 = p.kn2 || [p.kn[0] - 9, p.kn[1] - 2], an2 = p.an2 || [p.an[0] - 14, p.an[1] + 1];
    const up = unit(sub(p.neck, p.hip)), n = nrm(up), fr = n[0] > 0 ? n : mul(n, -1);   // fr = 공 쪽(가슴 쪽)
    // 몸통: 등선·가슴선을 곡선으로
    const shB = add2(p.sh, mul(fr, -15)), shF = add2(p.sh, mul(fr, 13)), chest = add2(add2(p.sh, mul(sub(p.hip, p.sh), 0.35)), mul(fr, 17));
    const belly = add2(add2(p.sh, mul(sub(p.hip, p.sh), 0.75)), mul(fr, 14)), hipF = add2(p.hip, mul(fr, 12)), hipB = add2(p.hip, mul(fr, -17));
    const back = add2(add2(p.sh, mul(sub(p.hip, p.sh), 0.5)), mul(fr, -17));
    const torso = `<path d="M${pt(shB)}Q${pt(add2(p.sh, mul(up, 6)))} ${pt(shF)}Q${pt(chest)} ${pt(belly)}L${pt(hipF)}L${pt(hipB)}Q${pt(back)} ${pt(shB)}Z" fill="${BODY}" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M${pt(add2(hipF, mul(up, 7)))}L${pt(add2(hipB, mul(up, 7)))}" stroke="${INK}" stroke-width="1.3"/>
      <path d="M${pt(add2(p.sh, mul(fr, 2)))}q${f1(fr[0] * 4)} 10 ${f1(fr[0] * 2)} 24" stroke="${INK}" stroke-width=".9" stroke-opacity=".5" fill="none"/>`;
    const face = p.face || unit(add2(mul(fr, 1), [0, 0.9]));
    return [
      part([[p.hip, kn2, 21, 16], [kn2, an2, 16, 12]], FAR) + shoe(an2, 1, FAR),                                         // 먼 다리
      part([[p.sh, p.elL, 13, 11], [p.elL, p.wrL, 11, 9]], FAR, cuff(p.elL, p.wrL, 10)),                               // 먼 팔(리드)
      part([[p.hip, p.kn, 22, 17], [p.kn, p.an, 17, 13]], PANT, crease(p.hip, p.kn) + crease(p.kn, p.an, 0.05, 0.85)) + shoe(p.an, 1),
      torso,
      limb(add2(p.neck, mul(up, -2)), add2(p.neck, mul(up, 9)), 11, 10),
      head(p.head, face),
      club(p.wrR, p.club),
      part([[p.sh, p.elR, 14, 11.5], [p.elR, p.wrR, 11.5, 9]], BODY, cuff(p.elR, p.wrR, 10.5)),                              // 가까운 팔(트레일)
      hand(p.wrL, 6) + hand(p.wrR, 6.5),
    ].join('');
  }
  function figureFront(p) {
    const neck = [(p.shL[0] + p.shR[0]) / 2, Math.min(p.shL[1], p.shR[1]) - 4];
    const hipC = [(p.hipL[0] + p.hipR[0]) / 2, (p.hipL[1] + p.hipR[1]) / 2];
    const ctl = (a, b, k) => [(a[0] + b[0]) / 2 + k, (a[1] + b[1]) / 2];
    const torso = `<path d="M${pt(add2(p.shL, [-5, 2]))}Q${pt(neck)} ${pt(add2(p.shR, [5, 2]))}Q${pt(ctl(p.shR, p.hipR, 4))} ${pt(add2(p.hipR, [3, 0]))}L${pt(add2(p.hipL, [-3, 0]))}Q${pt(ctl(p.shL, p.hipL, -4))} ${pt(add2(p.shL, [-5, 2]))}Z" fill="${BODY}" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M${pt(add2(p.hipL, [-3, -7]))}L${pt(add2(p.hipR, [3, -7]))}" stroke="${INK}" stroke-width="1.3"/>
      <path d="M${pt([neck[0] - 6, neck[1] + 3])}L${pt([neck[0], neck[1] + 11])}L${pt([neck[0] + 6, neck[1] + 3])}" stroke="${INK}" stroke-width="1.2" fill="none"/>`;
    const face = p.face || [0.25, 1];
    return [
      part([[p.hipL, p.knL, 22, 17], [p.knL, p.anL, 17, 13]], PANT, crease(p.hipL, p.knL) + crease(p.knL, p.anL, 0.05, 0.85)) + shoe(p.anL, -1),
      part([[p.hipR, p.knR, 22, 17], [p.knR, p.anR, 17, 13]], PANT, crease(p.hipR, p.knR) + crease(p.knR, p.anR, 0.05, 0.85)) + shoe(p.anR, 1),
      torso,
      limb([neck[0], neck[1] + 4], [p.head[0], p.head[1] + 10], 11, 10),
      head(p.head, face),
      club(p.hands, p.club),
      limb(p.shL, p.hands, 13, 9, BODY, cuff(p.shL, p.hands, 10)) + limb(p.shR, p.hands, 13, 9, BODY, cuff(p.shR, p.hands, 10)),
      hand(p.hands, 7),
    ].join('');
  }
  const GOOD = '#34C759', BAD = '#FF453A';
  const mark = {
    circle: (p, r, c, dash) => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="${c}" fill-opacity=".1" stroke="${c}" stroke-width="2" ${dash ? 'stroke-dasharray="4 4"' : ''}/>`,
    line: (a, b, c, dash, w = 2.5) => `<path d="M${a}L${b}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${dash ? 'stroke-dasharray="5 5"' : ''}/>`,
    angle: (a, o, b, c) => `<path d="M${a}L${o}L${b}" stroke="${c}" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`,
    vline: (x, c, dash) => `<path d="M${x} 40V250" stroke="${c}" stroke-width="2" ${dash ? 'stroke-dasharray="5 5"' : ''}/>`,
  };
  const panel = (inner, ok) => `<svg viewBox="0 0 200 260" class="ill-panel">
      <rect width="200" height="260" fill="#F6F7F9"/><path d="M0 250H200" stroke="${INK}" stroke-width="1.5"/>
      <path d="M0 170q50-20 100-8t100-12V250H0Z" fill="#ECEEF1"/>
      ${inner}
      <circle cx="170" cy="28" r="17" fill="${ok ? GOOD : BAD}"/>
      ${ok ? '<path d="m161 28 6 6 12-12" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' : '<path d="m163 21 14 14m0-14-14 14" stroke="#fff" stroke-width="4" stroke-linecap="round"/>'}
    </svg>`;
  const side = (base, over, marks, ok) => panel(figureSide(merge(SIDE[base], over)) + (marks || ''), ok);
  const front = (base, over, marks, ok) => panel(figureFront(merge(FRONT[base], over)) + (marks || ''), ok);
  const tempoPanel = (back, down, ok) => {
    const W = 150, tot = back + down, bw = W * back / tot;
    return panel(`<text x="100" y="92" text-anchor="middle" font-size="30" font-weight="800" fill="${INK}" font-family="sans-serif">${(back / down).toFixed(1)} : 1</text>
      <rect x="25" y="120" width="${bw}" height="22" rx="5" fill="#40C8E0"/><rect x="${25 + bw}" y="120" width="${W - bw}" height="22" rx="5" fill="${ok ? GOOD : BAD}"/>
      <text x="25" y="162" font-size="11" fill="${INK}" font-family="sans-serif">백스윙 ${back}s</text><text x="175" y="162" text-anchor="end" font-size="11" fill="${INK}" font-family="sans-serif">다운 ${down}s</text>`, ok);
  };

  // ---------- 문제별 내용 ----------
  const T = {};
  T.flying_elbow = {
    name: '탑 플라잉 엘보', desc: '백스윙 탑에서 오른쪽 팔꿈치가 몸에서 멀어지며 뒤·위로 들리는 현상이에요.',
    cause: ['테이크백 때 손으로 클럽을 들어 올리면 팔이 몸과 따로 움직여 탑에서 팔꿈치가 겨드랑이에서 크게 벌어져요.',
      '다운스윙에서 팔을 다시 붙이려는 보상 동작이 생기고, 궤도가 가팔라져 아웃-인·슬라이스·뒷땅으로 이어지기 쉬워요.'],
    fix: ['오른쪽 겨드랑이에 수건이나 장갑을 끼우고 하프스윙 — 탑까지 떨어지지 않게 연습해요.', '탑에서 오른 팔꿈치가 지면을 가리키는지(쟁반 드는 손 모양) 거울로 확인해요.', '어깨가 뻣뻣하면 팔이 대신 움직이니 어깨 회전 스트레칭을 함께 해요.'],
    ill: () => [side('top', {}, mark.angle([84, 56], [92, 108], [110, 92], GOOD), true), side('top', { elR: [70, 78] }, mark.angle([86, 58], [70, 78], [110, 92], BAD), false)] };
  T.over_swing = {
    name: '오버스윙', desc: '백스윙 탑에서 클럽이 지면과 평행인 선을 넘어 헤드가 아래로 처진 상태예요.',
    cause: ['팔과 손목만으로 끝까지 올리거나 왼팔이 굽으면 몸통 회전보다 클럽이 더 많이 넘어가요.', '전환이 늦어지고 손으로 끌어내리며 엎어치기·캐스팅이 나와 슬라이스와 비거리 손실로 이어져요.'],
    fix: ['탑에서 클럽이 지면과 평행 이전에 멈추도록 3/4 스윙을 반복해요.', '왼팔을 편 채 몸통 회전이 끝나면 백스윙도 끝난다는 느낌으로 올려요.', '그립을 너무 느슨하게 잡지 않았는지 확인해요.'],
    ill: () => [side('top', {}, mark.line([60, 52], [170, 52], GOOD, true, 1.5) + mark.circle([146, 38], 10, GOOD, false), true), side('top', { club: [146, 96], elL: [104, 70] }, mark.line([60, 52], [170, 52], BAD, true, 1.5) + mark.circle([146, 96], 12, BAD, false), false)] };
  T.lead_arm_bent = {
    name: '탑에서 왼팔 굽음', desc: '백스윙 탑에서 왼팔(리드 암)이 크게 굽어 스윙 아크가 작아진 상태예요.',
    cause: ['어깨 회전이 부족한 만큼 팔을 접어서 백스윙을 크게 만들려 할 때 자주 생겨요.', '반지름이 매번 달라져 임팩트 타점이 흔들리고 얇은 샷·슬라이스가 나와요.'],
    fix: ['왼팔을 편 채 9시-3시 하프스윙으로 아크를 익혀요.', '백스윙 크기는 왼팔이 펴진 상태에서 갈 수 있는 곳까지만 — 무리해서 높이지 않아요.'],
    ill: () => [side('top', {}, mark.line([110, 92], [86, 56], GOOD, false, 3), true), side('top', { elL: [108, 64], wrL: [88, 62] }, mark.angle([110, 92], [108, 64], [88, 62], BAD), false)] };
  T.head_move = {
    name: '머리(축) 이동', desc: '어드레스부터 임팩트까지 머리 위치가 크게 움직인 상태예요.',
    cause: ['체중 이동을 머리와 상체로 하거나 공을 끝까지 보려고 상체가 따라가면 축이 흔들려요.', '최저점이 매번 바뀌어 뒷땅·탑볼 같은 컨택 실수가 늘어나요.'],
    fix: ['벽이나 우산에 머리를 가볍게 대고 하프스윙으로 회전해요.', '임팩트 후에도 공이 있던 자리를 0.5초 보고 고개를 들어요.'],
    ill: () => [side('impact', {}, mark.circle([124, 68], 20, GOOD, false), true), side('impact', { head: [140, 60], neck: [122, 84] }, mark.circle([124, 68], 20, BAD, true) + mark.circle([140, 60], 20, BAD, false), false)] };
  T.early_ext = {
    name: '얼리 익스텐션 (배치기)', desc: '다운스윙에서 골반이 공 쪽으로 밀려 나오며 몸이 일어서는 동작이에요.',
    cause: ['고관절 유연성이 부족하거나 하체 대신 상체로 공을 치려 할 때 생겨요.', '손이 지나갈 공간이 없어져 블록·훅·생크가 나오고 일관성이 떨어져요.'],
    fix: ['엉덩이를 벽에 대고 어드레스 → 임팩트까지 벽에서 떨어지지 않게 연습해요.', '의자를 엉덩이 뒤에 두고 스윙 중 의자에서 떨어지지 않는 드릴을 해요.'],
    ill: () => [side('impact', {}, mark.vline(72, GOOD, true), true), side('impact', { hip: [104, 146], neck: [118, 84], head: [128, 62], kn: [112, 198] }, mark.vline(72, BAD, true) + mark.circle([104, 146], 16, BAD, false), false)] };
  T.posture_loss = {
    name: '척추각 무너짐', desc: '다운스윙에서 어드레스 때의 상체 기울기를 유지하지 못하고 몸이 일어나는 상태예요.',
    cause: ['힘으로 치려 하거나 하체가 먼저 버텨주지 못하면 상체가 들려요.', '헤드가 공 위로 지나가 탑볼·푸시가 나기 쉬워요.'],
    fix: ['등에 클럽을 대고 기울기를 유지하며 회전하는 연습을 해요.', '다운스윙에서 왼 무릎이 너무 빨리 펴지지 않게 하프스윙해요.'],
    ill: () => [side('impact', {}, mark.line([113, 88], [86, 150], GOOD, false, 3), true), side('impact', { neck: [100, 84], head: [108, 62], sh: [100, 90] }, mark.line([113, 88], [86, 150], BAD, true, 2) + mark.line([100, 84], [86, 150], BAD, false, 3), false)] };
  T.hands_high = {
    name: '임팩트 때 손 들림', desc: '임팩트에서 손 높이가 어드레스 때보다 높아진 상태예요.',
    cause: ['몸이 일어서거나 손목을 빨리 풀면 손이 들려요.', '페이스가 열리고 얇게 맞아 탑볼·슬라이스가 나기 쉬워요.'],
    fix: ['임팩트 때 손이 왼쪽 허벅지 앞을 지나가도록 핸드퍼스트를 연습해요.', '척추각 유지 드릴을 함께 해요.'],
    ill: () => [side('impact', {}, mark.circle([128, 160], 14, GOOD, false), true), side('impact', { wrL: [134, 140], wrR: [132, 140], elL: [128, 116], club: [176, 232] }, mark.circle([128, 160], 14, BAD, true) + mark.circle([134, 140], 14, BAD, false), false)] };
  T.over_top = {
    name: '오버 더 탑 (아웃-인)', desc: '다운스윙에서 손과 클럽이 백스윙 때보다 바깥(공 쪽)으로 내려오는 궤도예요.',
    cause: ['상체와 어깨가 먼저 돌거나 오른팔로 끌어내리면 궤도가 바깥에서 시작돼요.', '공을 깎아 치게 되어 슬라이스·풀 샷이 나와요.'],
    fix: ['다운스윙 시작에 오른 팔꿈치가 옆구리로 떨어지는 느낌으로 내려요.', '공 바깥 앞에 헤드커버를 두고 맞히지 않게 인-아웃으로 지나가요.', '보조선의 두 선 사이로 손이 내려오는지 영상으로 확인해요.'],
    ill: () => [side('down', {}, mark.line([180, 240], [40, 120], GOOD, false, 2), true), side('down', { elR: [116, 104], wrL: [128, 118], wrR: [126, 118], elL: [124, 104], club: [100, 40] }, mark.line([180, 240], [40, 120], GOOD, true, 1.5) + mark.line([180, 240], [96, 40], BAD, false, 2.5), false)] };
  T.inside_out = {
    name: '과한 인-아웃', desc: '다운스윙에서 클럽이 몸 뒤쪽으로 너무 깊게 들어와 안에서 밖으로 지나가는 궤도예요.',
    cause: ['슬라이스를 고치려다 너무 안쪽으로 끌어내리거나 하체가 과하게 밀릴 때 생겨요.', '푸시·훅이 나기 쉬워요.'],
    fix: ['정렬봉 2개로 스윙 길을 만들고 스퀘어 경로를 익혀요.', '임팩트 후 가슴이 타겟을 보게 끝까지 회전해요.'],
    ill: () => [side('down', {}, mark.line([180, 240], [40, 120], GOOD, false, 2), true), side('down', { wrL: [96, 146], wrR: [94, 146], elL: [104, 124], club: [40, 140] }, mark.line([180, 240], [40, 120], GOOD, true, 1.5) + mark.line([180, 240], [30, 170], BAD, false, 2.5), false)] };
  T.casting = {
    name: '캐스팅 (손목 일찍 풀림)', desc: '다운스윙 초반에 손목 각(래깅)이 일찍 풀려 클럽이 먼저 나오는 동작이에요.',
    cause: ['손과 팔로 공을 때리려 하거나 오버스윙 후 끌어내릴 때 자주 생겨요.', '헤드 스피드가 줄고 뒷땅·슬라이스·비거리 손실로 이어져요.'],
    fix: ['탑에서 허리 높이까지 손목 각을 유지하며 내려오는 펌프 드릴을 해요.', '손이 허리 높이일 때 샤프트가 아직 위를 가리키는지 확인해요.'],
    ill: () => [side('down', {}, mark.angle([114, 116], [107, 138], [70, 86], GOOD), true), side('down', { club: [150, 168] }, mark.angle([114, 116], [107, 138], [150, 168], BAD), false)] };
  T.sway = {
    name: '스웨이', desc: '백스윙에서 골반이 회전하지 않고 오른쪽 옆으로 밀려나는 동작이에요.',
    cause: ['체중 이동을 옆으로 미는 것으로 오해하거나 오른 무릎이 버티지 못하면 생겨요.', '다운스윙에서 원래 자리로 돌아오기 어려워 뒷땅·슬라이스가 나와요.'],
    fix: ['오른발 바깥에 막대를 세우고 골반이 닿지 않게 회전해요.', '오른 무릎 각도를 탑까지 유지해요.'],
    ill: () => [front('top', {}, mark.vline(84, GOOD, true) + mark.vline(120, GOOD, true), true), front('top', { hipL: [100, 150], hipR: [132, 150], knR: [128, 198], head: [114, 62], shL: [100, 96], shR: [130, 92] }, mark.vline(84, BAD, true) + mark.vline(120, BAD, true) + mark.circle([132, 150], 14, BAD, false), false)] };
  T.short_turn = {
    name: '어깨 회전 부족', desc: '백스윙 탑에서 어깨가 충분히 돌지 않아 팔로만 들어 올린 상태예요.',
    cause: ['상체 유연성이 부족하거나 팔 위주로 백스윙하면 생겨요.', '아웃-인 궤도가 되기 쉽고 비거리가 줄어요.'],
    fix: ['클럽을 어깨에 걸고 왼어깨가 턱 밑까지 오게 회전해요.', '탑에서 등이 타겟을 보는 느낌으로 몸통을 돌려요.'],
    ill: () => [front('top', {}, mark.line([92, 96], [118, 92], GOOD, false, 3), true), front('top', { shL: [78, 94], shR: [122, 92] }, mark.line([78, 94], [122, 92], BAD, false, 3), false)] };
  T.hang_back = {
    name: '피니시 체중 뒤에 남음', desc: '피니시에서 골반이 왼발 위로 오지 못하고 체중이 오른발에 남은 상태예요.',
    cause: ['공을 띄우려고 퍼 올리거나 하체 회전이 멈추면 체중이 뒤에 남아요.', '뒷땅·탑볼·훅이 나고 비거리가 줄어요.'],
    fix: ['피니시에서 오른발을 앞으로 한 걸음 내딛는 스텝 스루 드릴을 해요.', '피니시를 왼발 위에서 3초 유지해요.'],
    ill: () => [front('finish', {}, mark.vline(78, GOOD, true), true), front('finish', { hipL: [96, 150], hipR: [118, 150], head: [104, 64], shL: [90, 96], shR: [116, 94], knR: [118, 200] }, mark.vline(78, BAD, true) + mark.circle([107, 150], 16, BAD, false), false)] };
  T.tempo_fast = {
    name: '백스윙 템포 빠름', desc: '백스윙이 다운스윙에 비해 너무 빨라 리듬이 급해진 상태예요. 투어 평균은 약 3:1이에요.',
    cause: ['힘을 빨리 쓰려는 마음에 백스윙을 서두르면 탑에서 전환이 급해져요.', '상체가 먼저 나가 슬라이스·풀 샷이 나기 쉬워요.'],
    fix: ['메트로놈 앱으로 "하나-둘-셋(백)·넷(다운)" 리듬을 맞춰요.', '탑에서 1초 멈췄다가 하체부터 출발해요.'],
    ill: () => [tempoPanel(0.84, 0.28, true), tempoPanel(0.5, 0.28, false)] };
  T.tempo_slow = {
    name: '전환 늘어짐', desc: '백스윙이 너무 느리거나 탑에서 멈춰 리듬이 끊긴 상태예요.',
    cause: ['탑에서 오래 멈추면 다운스윙을 손으로 시작하기 쉬워요.', '푸시·슬라이스가 나고 거리 편차가 커져요.'],
    fix: ['백-다운을 멈추지 않고 3번 이어서 휘두르는 펌프 드릴을 해요.', '3:1 메트로놈 리듬에 맞춰 연속 스윙해요.'],
    ill: () => [tempoPanel(0.84, 0.28, true), tempoPanel(1.4, 0.28, false)] };

  T.spine_too_bent = {
    name: '어드레스 척추 과하게 숙임', desc: '어드레스에서 상체를 너무 많이 숙여 등이 공 쪽으로 쏟아진 자세예요.',
    cause: ['공에 가까이 서거나 클럽에 맞춰 상체만 숙이면 등이 둥글게 말려요.', '팔이 매달리듯 늘어져 회전이 막히고, 다운스윙에서 몸이 일어나며 생크·뒷땅이 나기 쉬워요.'],
    fix: ['클럽을 등에 대고 머리·등·엉덩이 세 점이 닿은 채 고관절에서 숙여요.', '팔은 어깨 아래로 자연스럽게 떨어지는 위치에서 그립해요.'],
    ill: () => [side('address', {}, mark.line([113, 86], [80, 150], GOOD, true, 3), true),
      side('address', { head: [138, 98], neck: [126, 110], sh: [122, 114], elL: [130, 146], wrL: [134, 170], elR: [126, 144], wrR: [132, 168], club: [176, 238] }, mark.line([126, 110], [80, 150], BAD, true, 3), false)] };
  T.spine_upright = {
    name: '어드레스 척추 너무 세움', desc: '어드레스에서 상체가 너무 서 있어 고관절 숙임이 부족한 자세예요.',
    cause: ['공에서 멀리 서거나 무릎만 굽히고 상체를 세우면 생겨요.', '스윙이 평평해져 클럽이 몸 뒤로 감기고, 공과의 거리가 매번 달라져 탑볼·훅이 나기 쉬워요.'],
    fix: ['엉덩이를 뒤로 빼며 고관절에서 상체를 숙이는 연습을 거울 앞에서 해요.', '척추가 수직에서 약 30~45° 기울어진 느낌을 기준으로 잡아요.'],
    ill: () => [side('address', {}, mark.line([113, 86], [80, 150], GOOD, true, 3), true),
      side('address', { head: [108, 54], neck: [100, 74], sh: [98, 80], elL: [106, 118], wrL: [114, 152], elR: [102, 116], wrR: [112, 150], club: [170, 236] }, mark.line([100, 74], [80, 150], BAD, true, 3), false)] };
  T.knee_bend = {
    name: '어드레스 무릎 과하게 굽힘', desc: '어드레스에서 무릎을 너무 많이 굽혀 의자에 앉은 듯한 자세예요.',
    cause: ['상체를 숙이는 대신 무릎으로 높이를 맞추면 생겨요.', '상체가 세워지고 하체 회전이 둔해져 체중 이동이 막히고 탑볼·푸시가 나기 쉬워요.'],
    fix: ['무릎은 살짝만 굽히고(약 20°) 고관절에서 숙여 높이를 맞춰요.', '정강이가 거의 수직에 가깝게 서 있는지 측면 영상으로 확인해요.'],
    ill: () => [side('address', {}, mark.line([80, 150], [96, 198], GOOD, true, 3) + mark.line([96, 198], [88, 246], GOOD, true, 3), true),
      side('address', { hip: [74, 168], kn: [112, 204], neck: [106, 100], head: [116, 80], sh: [104, 104], elL: [116, 138], wrL: [122, 166], elR: [112, 136], wrR: [120, 164] }, mark.line([74, 168], [112, 204], BAD, true, 3) + mark.line([112, 204], [88, 246], BAD, true, 3), false)] };
  T.inside_takeaway = {
    name: '테이크백 클럽 헤드 안으로 빠짐', desc: '테이크백 초반에 클럽 헤드가 정상 궤도보다 몸 안쪽으로 빠지는 동작이에요.',
    cause: ['어드레스 때 그립 끝과 몸 사이 공간을 유지하지 못하고 손으로 클럽을 돌리면 생겨요.', '탑에서 팔꿈치가 벌어지는 플라잉 엘보·크로스오버로 이어지고, 다운스윙에서 클럽이 몸 뒤에 걸려 푸시·훅이 나기 쉬워요.'],
    fix: ['테이크백 때 손이 허리 높이까지 올 때 클럽 헤드가 손보다 바깥(공 쪽)에 있게 해요.', '정렬봉을 발끝 라인과 나란히 두고 헤드가 그 선을 따라 빠지게 연습해요.'],
    ill: () => [side('takeaway', {}, mark.line([180, 236], [60, 130], GOOD, false, 2.5), true),
      side('takeaway', { wrL: [104, 150], wrR: [102, 148], club: [44, 136] }, mark.line([180, 236], [60, 130], GOOD, true, 1.5) + mark.line([104, 150], [30, 140], BAD, true, 2.5), false)] };

  const GRADE = (s) => s >= 80 ? { t: '좋아요', c: 'g' } : s >= 50 ? { t: '아쉬워요', c: 'o' } : { t: '더 노력해요', c: 'r' };
  // 직접 만든 그림이 있으면 그걸 사용 (없으면 위에서 그린 기본 그림 유지)
  //  ① 한 장짜리(좋은 예|나쁜 예 나란히): img/issues/<문제id>.jpg 또는 .png
  //  ② 두 장짜리: img/issues/<문제id>_good.png, <문제id>_bad.png
  const NEED_BADGE = new Set(['head_move']);   // 그림 안에 ✓/✕가 없는 한 장짜리 그림
  const load = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src + '?v=' + (SL.VERSION || ''); });
  const useImages = async (box, id) => {
    if (!box) return;
    const one = (await load(`img/issues/${id}.jpg`)) || (await load(`img/issues/${id}.png`));
    if (box.dataset.ill !== id) return;                 // 그 사이 다른 문제로 넘어갔으면 중단
    if (one) {
      one.alt = '좋은 예와 나쁜 예'; box.classList.add('one');
      box.innerHTML = ''; box.appendChild(one);
      if (NEED_BADGE.has(id)) box.insertAdjacentHTML('beforeend', '<span class="ill-badge good" style="right:calc(50% + 8px)">✓</span><span class="ill-badge bad">✕</span>');
      return;
    }
    ['good', 'bad'].forEach(async (kind, n) => {
      const img = await load(`img/issues/${id}_${kind}.png`);
      const old = box.children[n]; if (!img || !old || box.dataset.ill !== id) return;
      const wrap = document.createElement('div'); wrap.className = 'ill-img';
      wrap.innerHTML = `<span class="ill-badge ${kind}">${kind === 'good' ? '✓' : '✕'}</span>`;
      img.alt = kind === 'good' ? '좋은 예' : '나쁜 예'; wrap.prepend(img); old.replaceWith(wrap);
    });
  };
  SL.issueLib = { T, GRADE, get: (id) => T[id] || null, useImages };
})(window.SL);
