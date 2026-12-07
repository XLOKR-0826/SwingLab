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

  SL.route('store-fit', async (view, params) => {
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

(function(SL){
const groups={클럽:['드라이버','우드','유틸리티','아이언','웨지','퍼터'],용품:['볼','티','장갑','드릴용품','골프화','거리측정기','골프백'],어패럴:['상의','하의','아우터','모자','액세서리']};
const clubs='타이틀리스트|테일러메이드|캘러웨이|PING|SRIXON|PXG|미즈노|젝시오|브리지스톤'.split('|');
const apparel='WAAC|타이틀리스트|테일러메이드|나이키|아디다스|PXG|ANEW|말본|언더아머|아페쎄 골프|지포어|제이린더버그|PING|파리게이츠|까스텔바작|와이드앵글|루이까스텔|어메이징크리|마스터바니에디션'.split('|');
const gear={볼:'타이틀리스트|테일러메이드|캘러웨이|브리지스톤|SRIXON|볼빅',장갑:'풋조이|타이틀리스트|캘러웨이|테일러메이드',골프화:'나이키|풋조이|아디다스|데상트|ECCO|지포어',거리측정기:'부쉬넬|보이스캐디|가민|니콘',골프백:'타이틀리스트|PING|선마운틴|베셀|테일러메이드|캘러웨이|말본'};
const extra={웨지:['보키','클리브랜드'],퍼터:['스카티카메론','오디세이','베티나르디','스파이더','L.A.B. Golf','이븐롤']};
const knownBrands=(c,t)=>c==='클럽'?[...clubs,...(t==='전체'?Object.values(extra).flat():extra[t]||[])]:c==='어패럴'?apparel:t==='전체'?[...new Set(Object.values(gear).join('|').split('|'))]:(gear[t]||'').split('|').filter(Boolean);
const ballInfo={
'타이틀리스트':[['Pro V1',3,'균형형 투어볼 · 부드러운 타감과 숏게임 컨트롤'],['Pro V1x',4,'높은 탄도와 스핀 성향'],['AVX',3,'낮은 탄도와 부드러운 타감'],['Tour Soft',2,'부드러운 타감과 거리'],['Velocity',2,'거리 중심'],['TruFeel',2,'소프트 타감 중심']],
'테일러메이드':[['TP5',5,'투어 컨트롤과 부드러운 타감'],['TP5x',5,'볼 스피드와 높은 탄도'],['Tour Response',3,'우레탄 커버와 부드러운 타감'],['Distance+',2,'거리 중심']],
'캘러웨이':[['Chrome Tour',4,'투어 균형형'],['Chrome Tour X',4,'스핀과 컨트롤 중심'],['Chrome Soft',3,'부드러운 투어 타감'],['Supersoft',2,'낮은 압축감과 거리']],
'브리지스톤':[['Tour B X',3,'빠른 스윙의 거리 성향'],['Tour B XS',3,'숏게임 스핀 성향'],['Tour B RX',3,'거리 중심'],['Tour B RXS',3,'부드러운 타감과 스핀'],['e12 Contact',3,'직진성과 거리 성향']],
'SRIXON':[['Z-Star',3,'부드러운 투어 컨트롤'],['Z-Star XV',3,'볼 스피드와 거리 성향'],['Z-Star Diamond',3,'아이언 스핀 성향'],['Q-Star Tour',3,'부드러운 우레탄 투어볼'],['Soft Feel',2,'소프트 타감과 거리']],
'볼빅':[['Vivid',3,'무광 컬러와 시인성'],['Vivid Soft',null,'부드러운 타감 성향 · 세대별 사양 확인'] ]};
const clubGuide=[['투어·상급자용','타이틀리스트 T100, 테일러메이드 P7MB, PING Blueprint, 캘러웨이 Apex Pro, 미즈노 Pro, SRIXON ZXi7','정교한 거리 조절과 타구 피드백. 관용성은 모델마다 다릅니다.'],['프리미엄·고가','PXG, 스카티카메론','소재, 피팅 옵션, 마감과 가격을 비교하세요.'],['경량·시니어·여성용','젝시오, 캘러웨이 REVA, 타이틀리스트 GT1, 테일러메이드 MAX Lite','전체 무게와 샤프트, 로프트를 시타로 확인하세요. 성별보다 실제 스윙에 맞는 피팅이 중요합니다.'],['가성비','클리브랜드, 이전 세대 모델','예산과 관용성, 보증 조건을 비교하세요. 브랜드 전체의 가격 등급은 아닙니다.']];
const layers=['#dfb76d','#81b7b0','#7796d5','#bba3d9','#f4f4f4'];
function ballDiagram(n){return `<svg viewBox="0 0 120 120" role="img" aria-label="${n}피스 단면 개념도">${Array.from({length:n},(_,i)=>`<circle cx="60" cy="60" r="${52-i*44/n}" fill="${layers[n-1-i]}" stroke="#252525" stroke-width="1.5"/>`).join('')}</svg>`;}
const collator = new Intl.Collator('ko-KR');
const money = new Intl.NumberFormat('ko-KR');
const esc = SL.esc;
const priceLabel = p => p.price == null ? '공식 가격 미확인' : money.format(p.price) + '원';

function https(value) {
  try { return new URL(value).protocol === 'https:'; }
  catch (_) { return false; }
}

function validate(data) {
  if (data?.schema !== 1 || !Array.isArray(data.products)) throw Error('Invalid catalog');
  const products = new Map();
  for (const p of data.products) {
    if (!p || !Object.hasOwn(groups, p.cat) || !groups[p.cat].includes(p.type) ||
        ![p.id, p.brand, p.name, p.sex].every(v => typeof v === 'string' && v.trim()) ||
        !https(p.url) || !https(p.source)) continue;
    products.set(p.id, {
      ...p,
      price: p.currency === 'KRW' && Number.isSafeInteger(p.price) && p.price > 0 ? p.price : null,
      image: https(p.image) ? p.image : null,
      logo: https(p.logo) ? p.logo : null
    });
  }
  if (!products.size) throw Error('Empty catalog');
  return { ...data, products: [...products.values()] };
}

async function loadCatalog(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
    throw Error('Catalog unavailable');
  }
  return { data: validate(await response.json()), source: response.headers.get('X-Store-Catalog') };
}

SL.route('store', (view, params) => {
  if (params.c === 'fit') return SL.routes['store-fit'](view, params);

  let cat = '클럽', type = '전체', brand = '전체', sex = '전체', shoe = '전체';
  let guideBrand = '전체', query = '', sort = 'default', only = false, limit = 40, slide = 0;
  let catalog = [], checked = '', selected = [];
  const favorites = new Set();
  try {
    const stored = JSON.parse(localStorage.getItem('sl.store.fav') || '[]');
    if (Array.isArray(stored)) stored.filter(key => typeof key === 'string').forEach(key => favorites.add(key));
  } catch (_) {}

  const categories = Object.keys(groups);
  const banners = [
    ['클럽 컬렉션', '클럽별 공식 사양 살펴보기', '클럽'],
    ['라운드 용품', '골프볼부터 골프백까지', '용품'],
    ['골프 어패럴', '라운드를 위한 의류와 액세서리', '어패럴']
  ];
  const byId = key => catalog.find(p => p.id === key);
  const legacyKey = p => [p.brand, p.type, p.name].join('|');
  const isFavorite = p => favorites.has(p.id) || favorites.has(legacyKey(p));

  view.innerHTML = SL.pageHead('스토어') + `
    <section class="slshop">
      <section class="ss-banner" id="ssbanner" aria-label="컬렉션 홍보"></section>
      <div class="ss-tabs" id="sstabs"></div>
      <input id="ssquery" type="search" placeholder="브랜드 · 상품 검색" aria-label="상품 검색">
      <div id="sssex" class="ss-scroll"></div><div id="sstypes" class="ss-scroll"></div>
      <div id="ssbrands" class="ss-scroll"></div><div id="ssshoe" class="ss-scroll"></div>
      <div class="ss-tools">
        <span id="sscount" aria-live="polite"></span>
        <button id="ssguide" aria-controls="ssguidepanel" aria-expanded="false">ⓘ 구매 팁</button>
        <button id="ssfav" aria-pressed="false">♡ 관심상품</button>
        <button id="sscompare">비교 (0)</button>
        <select id="sssort" aria-label="상품 정렬"><option value="default">추천순</option>
          <option value="name">이름순</option><option value="low">가격 낮은순</option></select>
      </div>
      <div id="ssguidepanel" hidden></div>
      <div id="ssgrid" class="ss-grid"></div>
      <dialog id="ssdetail" aria-labelledby="ssdetail-title"></dialog>
      <dialog id="sscomparison" aria-labelledby="sscomparison-title"></dialog>
      <button id="ssmore" hidden>더 보기</button>
      <a class="btn" href="#/store?c=fit">내 스윙 맞춤 연습용품</a>
      <p class="tiny dim"><span id="sssync" role="status">공식 카탈로그 불러오는 중…</span>
        · 표시 가격과 판매 여부는 공식 페이지에서 확인하세요.</p>
    </section>`;

  const root = view.querySelector('.slshop');
  const $ = selector => root.querySelector(selector);
  const buttons = (values, active, key) => values.map(value =>
    `<button data-${key}="${esc(value)}" aria-pressed="${value === active}" class="${value === active ? 'active' : ''}">${esc(value)}</button>`
  ).join('');
  const image = (src, name, lazy = true) => src
    ? `<img ${lazy ? 'loading="lazy"' : ''} decoding="async" src="${esc(src)}" alt="${esc(name)}">`
    : '';
  const link = (url, label) => `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;

  function banner() {
    const [title, copy, category] = banners[slide];
    const feature = catalog.find(p => p.cat === category && p.image);
    $('#ssbanner').innerHTML = `
      ${feature ? `<div class="ss-banner-image">${image(feature.image, '')}</div>` : ''}
      <div class="ss-banner-copy"><small>SWING LAB 컬렉션</small><h2>${title}</h2>
        <p>${copy}</p><button data-banner="${category}">컬렉션 보기 →</button>
        <div class="ss-banner-nav">
          <button data-slide="${(slide + banners.length - 1) % banners.length}" aria-label="이전 배너">‹</button>
          ${banners.map(([name], i) => `<button class="ss-dot ${i === slide ? 'active' : ''}"
            data-slide="${i}" aria-pressed="${i === slide}" aria-label="${name} 배너"></button>`).join('')}
          <button data-slide="${(slide + 1) % banners.length}" aria-label="다음 배너">›</button>
        </div>
      </div>`;
  }

  function guide() {
    const panel = $('#ssguidepanel');
    let content;
    if (cat === '클럽') {
      content = clubGuide.map(([title, models, copy]) =>
        `<article><h3>${title}</h3><b>${models}</b><p>${copy}</p></article>`
      ).join('');
    } else if (cat === '용품' && type === '볼') {
      const pieces = ['여러 중간층으로 샷별 반응 조절', '다층 구조로 거리와 스핀 조절',
        '코어·중간층·커버의 균형', '코어와 커버의 단순 구조'];
      const layers = [5, 4, 3, 2].map((n, i) =>
        `<article>${ballDiagram(n)}<h3>${n}피스</h3><p>${pieces[i]}</p></article>`
      ).join('');
      const models = Object.entries(ballInfo).filter(([b]) => guideBrand === '전체' || guideBrand === b)
        .map(([b, entries]) => `<h3>${b}</h3>${entries.map(([name, count, copy]) =>
          `<article><b>${name} · ${count ? count + '피스' : '사양 확인'}</b><p>${copy}</p></article>`
        ).join('')}`).join('');
      content = `<div class="ss-balllayers">${layers}</div>
        <p>단면은 개념도입니다. 피스 수만으로 거리, 타감, 성능을 판단할 수 없습니다.</p>
        <div class="ss-scroll">${buttons(['전체', ...Object.keys(ballInfo)], guideBrand, 'guidebrand')}</div>
        ${models}<p>대표 모델의 일반적 특성입니다. 출시 연도별 공식 사양 확인이 필요합니다.</p>`;
    } else if (cat === '용품' && type === '골프화') {
      content = `<article><h3>스파이크</h3><p>돌기형 클리트로 잔디 접지력을 확보하는 구조.
        교체 가능 여부와 코스 규정을 확인하세요.</p></article>
        <article><h3>스파이크리스</h3><p>밑창 패턴으로 접지력을 확보하며 일상 이동에도 편리한 모델이 많습니다.</p></article>`;
    } else {
      content = '<article><h3>구매 전 확인</h3><p>제품 사양, 사이즈, 공식 판매처, 보증과 반품 조건을 확인하세요.</p></article>';
    }
    panel.innerHTML = `<div class="ss-guidehead"><h2>구매 가이드</h2>
      <button id="ssguideclose" aria-label="닫기">✕</button></div>${content}`;
  }

  function filters() {
    const inCategory = catalog.filter(p => p.cat === cat && (type === '전체' || p.type === type));
    const confirmedBrands = new Set(inCategory.map(p => p.brand));
    const brands = [...confirmedBrands].sort(collator.compare);
    brands.push(...knownBrands(cat, type).filter(name => !confirmedBrands.has(name)).sort(collator.compare));
    if (!brands.includes(brand)) brand = '전체';
    $('#sstabs').innerHTML = buttons(categories, cat, 'cat');
    $('#sssex').innerHTML = cat === '용품' ? '' : buttons(['전체', '남성', '여성'], sex, 'sex');
    $('#sstypes').innerHTML = buttons(['전체', ...groups[cat]], type, 'type');
    const logos = new Map(catalog.filter(p => p.logo).map(p => [p.brand, p.logo]));
    $('#ssbrands').innerHTML = buttons(['전체'], brand, 'brand') + brands.map(name =>
      `<button data-brand="${esc(name)}" aria-pressed="${name === brand}" class="${name === brand ? 'active' : ''}">
        ${image(logos.get(name), '')}<span>${esc(name)}</span></button>`
    ).join('');
    $('#ssshoe').innerHTML = cat === '용품' && type === '골프화'
      ? buttons(['전체', '스파이크', '스파이크리스', '미확인'], shoe, 'shoe') : '';
    if (!$('#ssguidepanel').hidden) guide();
  }

  function render() {
    const term = query.trim().toLocaleLowerCase('ko-KR');
    const list = catalog.filter(p => p.cat === cat
      && (type === '전체' || p.type === type)
      && (brand === '전체' || p.brand === brand)
      && (sex === '전체' || p.sex === sex || p.sex === '공용')
      && (type !== '골프화' || shoe === '전체' || (p.shoeType || '미확인') === shoe)
      && (!only || isFavorite(p))
      && `${p.brand} ${p.name} ${p.type} ${p.sku || ''}`.toLocaleLowerCase('ko-KR').includes(term));
    if (sort === 'name') list.sort((a, b) => collator.compare(a.name, b.name));
    if (sort === 'low') list.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    $('#sscompare').textContent = `비교 (${selected.length})`;
    $('#sscount').textContent = `상품 ${list.length}개`;
    $('#ssfav').classList.toggle('active', only);
    $('#ssfav').setAttribute('aria-pressed', only);
    $('#ssgrid').innerHTML = list.slice(0, limit).map(p => {
      const id = esc(p.id);
      const favorite = isFavorite(p);
      const compared = selected.includes(p.id);
      return `<article>
        <button class="ss-photo" data-detail="${id}" aria-label="${esc(p.name)} 상세 보기">
          ${image(p.image, '') || '<small>공식 이미지 미확인</small>'}</button>
        <div class="ss-meta"><small>${esc(p.brand)}</small>
          <button data-fav="${id}" aria-label="관심 상품" aria-pressed="${favorite}">${favorite ? '♥' : '♡'}</button>
        </div>
        <button class="ss-name" data-detail="${id}">${esc(p.name)}</button>
        <small>${esc(p.type)}</small><strong>${priceLabel(p)}</strong>
        <button class="ss-compare-toggle" data-compare="${id}" aria-pressed="${compared}">
          ${compared ? '✓ 비교 선택' : '+ 비교'}</button>
      </article>`;
    }).join('') || '<p class="ss-empty">조건에 맞는 확인 상품이 없습니다.</p>';
    $('#ssmore').hidden = list.length <= limit;
  }

  function detailAddress(key) {
    const hash = key ? '#/store?' + new URLSearchParams({ product: key }) : '#/store';
    try {
      history.replaceState(history.state, '', hash);
      return true;
    } catch (_) {
      // Embedded HTML can prohibit changing the frame URL.
      return false;
    }
  }

  function detail(key) {
    const p = byId(key);
    const dialog = $('#ssdetail');
    dialog.innerHTML = `<button id="ssdetailclose" aria-label="닫기" autofocus>✕</button>
      ${p ? `${image(p.logo, p.brand) && `<div class="ss-logo">${image(p.logo, p.brand)}</div>`}
        <small>${esc(p.brand)}</small><h2 id="ssdetail-title">${esc(p.name)}</h2>
        <div class="ss-detail-image">${image(p.image, p.name, false)}</div>
        <p>${esc(p.cat)} · ${esc(p.type)} · ${esc(p.sex)}${p.sku ? ' · ' + esc(p.sku) : ''}</p>
        <strong>${priceLabel(p)}</strong>
        ${p.description ? `<p>${esc(p.description)}</p>` : ''}
        <p class="tiny dim">${p.price == null ? '' : '국내 공식 페이지 표시 가격 · '}${esc(p.checked || checked)}</p>
        ${link(p.url, '공식 상품 페이지')}
        ${p.source !== p.url ? link(p.source, '확인 출처') : ''}
        <button id="ssshare">상세 링크 복사</button><span id="ssshare-status" role="status"></span>`
      : '<h2 id="ssdetail-title">상품 정보가 없습니다</h2><p>카탈로그에서 상품을 다시 선택해 주세요.</p>'}`;
    if (p && !detailAddress(key)) $('#ssshare').hidden = true;
    dialog.showModal();
  }

  function comparison() {
    const dialog = $('#sscomparison');
    const products = selected.map(byId).filter(Boolean);
    const rows = [
      ['브랜드', p => esc(p.brand)],
      ['분류', p => esc(p.type)],
      ['대상', p => esc(p.sex)],
      ['국내 공식 가격', priceLabel],
      ['모델 번호', p => esc(p.sku || '—')],
      ['공식 페이지', p => link(p.url, '상품 보기')]
    ];
    dialog.innerHTML = `<button id="sscompareclose" autofocus>닫기 ✕</button><h2 id="sscomparison-title">상품 비교</h2>
      ${products.length ? `<div class="ss-table-scroll" tabindex="0" role="region" aria-label="상품 비교 표">
        <table><thead><tr><th scope="col">항목</th>${products.map(p =>
          `<th scope="col">${image(p.image, '')}${esc(p.name)}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(([label, value]) => `<tr><th scope="row">${label}</th>
          ${products.map(p => `<td>${value(p)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
        : '<p>상품 카드에서 최대 3개를 선택하세요.</p>'}`;
    dialog.showModal();
  }

  function reset(category) {
    cat = category;
    type = brand = sex = shoe = guideBrand = '전체';
    limit = 40;
    filters();
    render();
  }

  function toggleGuide(show) {
    $('#ssguidepanel').hidden = !show;
    $('#ssguide').setAttribute('aria-expanded', show);
    if (show) {
      guideBrand = Object.hasOwn(ballInfo, brand) ? brand : '전체';
      guide();
    }
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    const product = byId(d.fav);
    if (d.detail) detail(d.detail);
    else if (button.id === 'ssdetailclose') $('#ssdetail').close();
    else if (button.id === 'sscompare') comparison();
    else if (button.id === 'sscompareclose') $('#sscomparison').close();
    else if (button.id === 'ssshare') {
      const status = $('#ssshare-status');
      if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(
        () => { status.textContent = '링크를 복사했습니다.'; },
        () => { status.textContent = '주소 표시줄에서 링크를 복사하세요.'; }
      );
      else status.textContent = '주소 표시줄에서 링크를 복사하세요.';
    } else if (d.slide != null) {
      slide = Number(d.slide);
      banner();
      $('#ssbanner .ss-dot.active').focus();
    } else if (d.cat || d.banner) reset(d.cat || d.banner);
    else if (d.guidebrand) { guideBrand = d.guidebrand; guide(); }
    else if (button.id === 'ssguide') toggleGuide($('#ssguidepanel').hidden);
    else if (button.id === 'ssguideclose') { toggleGuide(false); $('#ssguide').focus(); }
    else if (d.type || d.shoe || d.brand || d.sex) {
      if (d.type) { type = d.type; brand = shoe = guideBrand = '전체'; }
      if (d.shoe) shoe = d.shoe;
      if (d.brand) brand = d.brand;
      if (d.sex) sex = d.sex;
      limit = 40;
      filters();
      render();
    } else if (d.compare) {
      if (selected.includes(d.compare)) selected = selected.filter(key => key !== d.compare);
      else if (selected.length < 3) selected.push(d.compare);
      else { $('#sscount').textContent = '최대 3개까지 비교할 수 있습니다.'; return; }
      render();
    } else if (product) {
      if (isFavorite(product)) { favorites.delete(product.id); favorites.delete(legacyKey(product)); }
      else favorites.add(product.id);
      try { localStorage.setItem('sl.store.fav', JSON.stringify([...favorites])); } catch (_) {}
      render();
    } else if (button.id === 'ssfav') { only = !only; limit = 40; render(); }
    else if (button.id === 'ssmore') { limit += 40; render(); }
    if (!button.isConnected && (d.compare || d.fav || d.type || d.shoe || d.brand || d.sex || d.cat || d.banner || d.guidebrand)) {
      const entries = Object.entries(d);
      const [name, value] = entries[0];
      [...root.querySelectorAll('button')].find(el =>
        el.dataset[name === 'banner' ? 'cat' : name] === value)?.focus();
    }
  });

  $('#ssdetail').addEventListener('close', () => {
    if (root.isConnected) detailAddress();
  });
  $('#ssquery').addEventListener('input', e => { query = e.target.value; limit = 40; render(); });
  $('#sssort').addEventListener('change', e => { sort = e.target.value; limit = 40; render(); });
  root.addEventListener('error', e => {
    if (e.target.tagName !== 'IMG') return;
    const parent = e.target.parentElement;
    e.target.remove();
    if (parent.matches('.ss-photo, .ss-detail-image')) parent.textContent = '이미지를 불러오지 못했습니다.';
  }, true);

  function apply(data, status) {
    if (!root.isConnected) return;
    catalog = data.products;
    checked = data.checked || '';
    selected = selected.filter(byId);
    $('#sssync').textContent = `${status} · 확인 상품 ${catalog.length}개`;
    banner();
    filters();
    render();
    if (params.product && !$('#ssdetail').open) {
      const p = byId(params.product);
      if (p) reset(p.cat);
      detail(params.product);
      delete params.product;
    }
  }

  banner();
  filters();
  const controller = new AbortController();
  const fallback = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  const embedded = document.getElementById('sl-store-catalog');
  if (window.SL_STORE_CATALOG) {
    clearTimeout(timer);
    try { apply(validate(window.SL_STORE_CATALOG), '포함된 공식 카탈로그'); }
    catch (_) { $('#sssync').textContent = '공식 카탈로그 형식 오류'; }
  } else if (embedded) {
    clearTimeout(timer);
    try { apply(validate(JSON.parse(embedded.textContent)), '포함된 공식 카탈로그'); }
    catch (_) { $('#sssync').textContent = '공식 카탈로그 형식 오류'; }
  } else {
    loadCatalog('/api/store', controller.signal)
      .then(({data, source}) => apply(data, source === 'kv' ? 'Cloudflare KV' : '포함된 공식 카탈로그'))
      .catch(async () => {
        if (!root.isConnected) return;
        const fallbackTimer = setTimeout(() => fallback.abort(), 5000);
        try {
          const { data } = await loadCatalog('store-catalog.json', fallback.signal);
          apply(data, '포함된 공식 카탈로그');
        } catch (_) {
          if (root.isConnected) $('#sssync').textContent = '공식 카탈로그를 불러오지 못했습니다.';
        } finally { clearTimeout(fallbackTimer); }
      }).finally(() => clearTimeout(timer));
  }
  return () => { clearTimeout(timer); controller.abort(); fallback.abort(); };
});
})(window.SL);
