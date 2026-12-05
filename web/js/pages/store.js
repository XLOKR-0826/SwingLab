// 스토어: 내 스윙 진단에 맞는 연습용품 추천 + 카테고리별 고르는 법. 판매는 하지 않고 쇼핑몰 검색으로 연결
(function (SL) {
  // fix: 도움이 되는 진단 항목 id (analyzer 진단과 같은 키)
  const ITEMS = [
    { id: 'stick', cat: 'practice', icon: 'line', n: '얼라인먼트 스틱', q: '골프 얼라인먼트 스틱',
      d: '바닥에 놓아 발·어깨 방향을 맞추고, 허리 옆에 세워 스웨이를 막는 연습 막대예요.',
      use: '타깃 선에 하나, 볼 앞에 하나 / 오른쪽 골반 옆에 세워서 백스윙 때 닿지 않게', fix: ['sway', 'over_top', 'inside_out', 'inside_takeaway', 'hang_back'] },
    { id: 'impactbag', cat: 'practice', icon: 'target', n: '임팩트 백', q: '골프 임팩트백',
      d: '천 가방을 클럽으로 치면서 임팩트 순간의 손·몸 위치를 익혀요.',
      use: '손이 헤드보다 앞, 왼팔이 펴진 상태로 백을 미는 느낌', fix: ['casting', 'hang_back', 'lead_arm_bent', 'early_ext'] },
    { id: 'tempo', cat: 'practice', icon: 'trend', n: '템포 트레이너 (휘는 샤프트 연습기)', q: '골프 템포 스윙 연습기',
      d: '샤프트가 휘어서 서두르면 박자가 틀어지는 게 느껴져요. 백스윙:다운스윙 3:1 감각에 좋아요.',
      use: '연속 스윙 10회, 탑에서 샤프트 휨이 느껴질 때 전환', fix: ['tempo_fast', 'tempo_slow', 'casting', 'over_swing'] },
    { id: 'band', cat: 'practice', icon: 'stack', n: '팔 연결 밴드 (암 밴드)', q: '골프 스윙 팔 밴드 연습',
      d: '양팔 윗부분을 묶어 팔과 몸통이 함께 돌게 만들어요.',
      use: '하프 스윙부터, 밴드가 빠지지 않게 몸통 회전으로', fix: ['flying_elbow', 'lead_arm_bent', 'over_top', 'hands_high'] },
    { id: 'mirror', cat: 'practice', icon: 'posture', n: '스윙 자세 거울', q: '골프 스윙 거울',
      d: '어드레스·탑 자세를 눈으로 바로 확인해요. 앱의 자세 보조선과 같이 쓰기 좋아요.',
      use: '척추 각도·무릎 굽힘·머리 위치를 멈춘 자세로 확인', fix: ['posture_loss', 'spine_too_bent', 'spine_upright', 'knee_bend', 'head_move'] },
    { id: 'roller', cat: 'practice', icon: 'skeleton', n: '스트레칭 밴드 · 폼롤러', q: '골프 스트레칭 밴드',
      d: '어깨·흉추 회전 범위를 늘려서 백스윙 회전이 짧은 경우에 도움이 돼요.',
      use: '연습 전 5분 흉추 회전 스트레칭', fix: ['short_turn', 'over_swing', 'early_ext'] },
    { id: 'net', cat: 'practice', icon: 'target', n: '연습용 네트 · 스윙 매트', q: '골프 연습 네트 매트',
      d: '집이나 마당에서 실제로 공을 치며 연습할 때 필요해요.', use: '촬영할 때 배경이 단순해져 분석도 잘 돼요', fix: [] },
    { id: 'tripod', cat: 'gear', icon: 'camera', n: '휴대폰 삼각대', q: '휴대폰 삼각대 골프 촬영',
      d: '스윙 분석 정확도는 촬영 각도에서 결정돼요. 허리 높이, 손 높이에 고정해 찍으세요.',
      use: '측면: 공 뒤 타깃 방향 / 정면: 몸 정면, 둘 다 1080p', fix: [] },
    { id: 'rangefinder', cat: 'gear', icon: 'target', n: '거리측정기', q: '골프 거리측정기',
      d: '레이저형은 핀까지 정확한 거리, GPS형은 그린 앞·뒤 거리를 보여줘요.', use: '대회 규칙상 경사 보정 기능은 끄고 사용', fix: [] },
    { id: 'monitor', cat: 'gear', icon: 'shot', n: '휴대용 론치 모니터', q: '휴대용 론치모니터 골프',
      d: '볼 스피드·발사각·스핀을 측정해요. 앱의 샷 데이터 기능과 함께 쓰면 좋아요.', use: '연습장 매트 위 일정한 위치에 두고 측정', fix: [] },
    { id: 'gloves', cat: 'wear', icon: 'shirt', n: '골프 장갑', q: '골프 장갑', d: '손에 딱 맞게(손가락 끝 여유 없이) 고르면 그립이 안정돼요.', use: '연습용·라운드용 분리', fix: [] },
    { id: 'shoes', cat: 'wear', icon: 'shirt', n: '골프화', q: '골프화', d: '하체 고정이 약해 스웨이가 있다면 접지력이 좋은 스파이크형이 도움이 돼요.', use: '', fix: ['sway'] },
  ];
  // 클럽·볼은 상품보다 '고르는 법'이 먼저
  const GUIDES = {
    club: [
      ['드라이버', '슬라이스가 잦다면 무게추를 힐(안쪽)로 옮길 수 있는 모델이나 드로우 성향 모델을 시타해 보세요. 로프트는 10.5° 이상이 탄도 확보에 유리해요.', '드라이버'],
      ['우드 · 유틸', '롱아이언(3~5번)이 어렵다면 같은 거리의 유틸리티로 바꾸는 게 일반적이에요. 우드는 3번보다 5번이 띄우기 쉬워요.', '골프 유틸리티'],
      ['아이언', '캐비티백은 실수 관용성이 크고, 머슬백은 컨트롤이 좋지만 어려워요. 입문·중급은 캐비티백부터.', '골프 아이언 세트'],
      ['웨지', '피칭웨지 로프트부터 4~6° 간격으로 맞추세요 (예: 46° · 52° · 56°). 바운스가 크면 뒷땅에 강해요.', '골프 웨지'],
      ['샤프트', '강도(R·SR·S)는 헤드스피드 기준이에요. 매장에서 측정 후 결정하는 걸 권해요.', '골프 피팅'],
    ],
    ball: [
      ['투피스 (디스턴스)', '단단하고 스핀이 적어 멀리 가요. 입문자·연습용.', '디스턴스 골프공'],
      ['3~4피스 (투어)', '우레탄 커버로 그린 주변 스핀이 많아요. 숏게임이 중요해지면.', '투어 골프공'],
      ['로스트볼', '연습·입문 라운드용으로 부담이 적어요.', '로스트볼'],
    ],
  };
  const CATS = [['fit', '내 스윙 맞춤', 'ai'], ['practice', '연습용품', 'drill'], ['club', '클럽', 'club'], ['ball', '볼', 'ball'], ['gear', '장비·촬영', 'camera'], ['wear', '웨어', 'shirt']];
  const shopLinks = (q) => `<div class="shop"><a href="https://search.shopping.naver.com/search/all?query=${encodeURIComponent(q)}" target="_blank" rel="noopener">네이버쇼핑</a>
    <a href="https://www.coupang.com/np/search?q=${encodeURIComponent(q)}" target="_blank" rel="noopener">쿠팡</a></div>`;
  const card = (it, why) => `<div class="sitem"><span class="si">${SL.icon(it.icon)}</span><div class="sm">
      <b>${SL.esc(it.n)}</b>${why ? `<div class="why">${SL.esc(why)}</div>` : ''}<p>${SL.esc(it.d)}</p>${it.use ? `<p class="tiny dim">쓰는 법 · ${SL.esc(it.use)}</p>` : ''}${shopLinks(it.q)}</div></div>`;

  SL.route('store', async (view, params) => {
    let cat = params.c || 'fit';
    view.innerHTML = `${SL.pageHead('스토어')}
      <div class="chips" id="scat">${CATS.map(([k, n, i]) => `<button class="chip" data-c="${k}">${n}</button>`).join('')}</div>
      <div id="sbody" style="margin-top:12px"></div>
      <p class="tiny dim" style="margin-top:18px;line-height:1.6">SwingLab은 상품을 직접 판매하지 않아요. 버튼을 누르면 각 쇼핑몰 검색 결과로 이동하며, 가격·재고는 쇼핑몰에서 확인하세요. 제휴(수수료) 링크가 아니에요.</p>`;
    const body = SL.$('#sbody', view);

    // 가장 최근 분석 기록의 진단
    let latest = null;
    try {
      const all = (await SL.db.all()).filter(r => r.diagnosis && r.diagnosis.issues).sort((a, b) => b.createdAt - a.createdAt);
      latest = all[0] || null;
    } catch (e) {}

    const render = () => {
      SL.$$('#scat .chip', view).forEach(b => b.classList.toggle('on', b.dataset.c === cat));
      if (cat === 'fit') {
        const issues = latest ? latest.diagnosis.issues : [];
        const picks = [];
        issues.forEach(is => ITEMS.forEach(it => {
          if (!it.fix.includes(is.id)) return;
          const p = picks.find(x => x.it === it), name = ((SL.issueLib.get(is.id) || {}).name) || is.short || is.id;
          if (p) { if (!p.why.includes(name)) p.why.push(name); } else picks.push({ it, why: [name], sev: is.severity || 1 });
        }));
        picks.sort((a, b) => b.why.length - a.why.length || b.sev - a.sev);
        body.innerHTML = !latest
          ? `<div class="soon-hero"><span class="tag">맞춤 추천</span><h2>스윙을 먼저 분석해 주세요</h2><p>분석 결과의 문제점에 맞는 연습용품을 골라 드려요.</p>
              <a class="btn sm primary" style="margin-top:12px" href="#/analyze">${SL.icon('upload')}스윙 분석하기</a></div>`
          : !picks.length
            ? `<div class="soon-hero"><span class="tag">맞춤 추천</span><h2>눈에 띄는 문제가 없었어요</h2><p>최근 분석(${SL.fmtDate(latest.createdAt)})에서 큰 문제가 발견되지 않았어요. 기본 연습용품을 둘러보세요.</p></div>
               <div style="margin-top:10px">${ITEMS.filter(i => i.cat === 'practice').slice(0, 3).map(i => card(i)).join('')}</div>`
            : `<div class="small muted" style="margin:0 2px 8px">최근 분석 ${SL.fmtDate(latest.createdAt)} 진단 기준</div>
               ${picks.slice(0, 5).map(p => card(p.it, '→ ' + p.why.join(', ') + ' 교정에 도움')).join('')}`;
      } else if (GUIDES[cat]) {
        body.innerHTML = `<div class="small muted" style="margin:0 2px 8px">고르는 법</div>` + GUIDES[cat].map(([t, d, q]) =>
          `<div class="sitem"><span class="si">${SL.icon(cat)}</span><div class="sm"><b>${t}</b><p>${SL.esc(d)}</p>${shopLinks(q)}</div></div>`).join('');
      } else {
        body.innerHTML = ITEMS.filter(i => i.cat === cat).map(i => card(i)).join('');
      }
    };
    SL.$('#scat', view).addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { cat = b.dataset.c; render(); } });
    render();
  });
})(window.SL);
