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
const brands=(c,t)=>c==='클럽'?[...clubs,...(t==='전체'?Object.values(extra).flat():extra[t]||[])]:c==='어패럴'?apparel:t==='전체'?[...new Set(Object.values(gear).join('|').split('|'))]:(gear[t]||'').split('|').filter(Boolean);
// Local starter model index, not a live inventory or price feed.
const rows=[
['타이틀리스트','드라이버','GT2|GT3|GT4|GT1'],['타이틀리스트','우드','GT2|GT3|GT1'],['타이틀리스트','유틸리티','GT1|GT2|GT3'],['타이틀리스트','아이언','T100|T150|T200|T350'],['테일러메이드','드라이버','Qi35|Qi35 MAX|Qi35 LS|Qi35 MAX Lite'],['테일러메이드','우드','Qi35|Qi35 MAX|Qi35 Tour'],['테일러메이드','유틸리티','Qi35 Rescue|Qi35 MAX Rescue'],['테일러메이드','아이언','P790|P770|P7MB|P7CB|Qi'],['캘러웨이','드라이버','Elyte|Elyte X|Elyte Triple Diamond|Elyte Max Fast'],['캘러웨이','우드','Elyte|Elyte X|Elyte Triple Diamond'],['캘러웨이','유틸리티','Elyte|Elyte X'],['캘러웨이','아이언','Apex Pro|Apex Ai200|Apex Ai300|Elyte'],['PING','드라이버','G440 MAX|G440 LST|G440 SFT'],['PING','우드','G440 MAX|G440 LST|G440 SFT'],['PING','유틸리티','G440 Hybrid'],['PING','아이언','G440|i230|i530|Blueprint T|Blueprint S'],['SRIXON','드라이버','ZXi|ZXi LS|ZXi MAX'],['SRIXON','우드','ZXi'],['SRIXON','유틸리티','ZXi Hybrid'],['SRIXON','아이언','ZXi4|ZXi5|ZXi7'],['PXG','드라이버','0311 Black Ops|0311 Black Ops Tour-1'],['PXG','아이언','0311 P GEN7|0311 XP GEN7'],['미즈노','아이언','Mizuno Pro 241|Mizuno Pro 243|Mizuno Pro 245|JPX 925 Forged|JPX 925 Hot Metal'],['젝시오','드라이버','XXIO 13|XXIO X'],['브리지스톤','아이언','221CB|222CB+'],['보키','웨지','SM10|SM9'],['클리브랜드','웨지','RTX 6 ZipCore|RTZ|CBX 4 ZipCore'],['스카티카메론','퍼터','Newport|Newport 2|Phantom 5|Phantom 7|Phantom 9'],['오디세이','퍼터','Ai-ONE #1|Ai-ONE #7|Ai-ONE Jailbird'],['베티나르디','퍼터','BB1|BB8|Queen B 6'],['스파이더','퍼터','Spider Tour|Spider Tour X|Spider Tour Z'],['L.A.B. Golf','퍼터','DF3|MEZZ.1|LINK.1'],['이븐롤','퍼터','ER2|ER5'],['타이틀리스트','볼','Pro V1|Pro V1x|AVX|Tour Soft|Velocity|TruFeel'],['테일러메이드','볼','TP5|TP5x|Tour Response|Distance+'],['캘러웨이','볼','Chrome Tour|Chrome Tour X|Chrome Soft|Supersoft'],['브리지스톤','볼','Tour B X|Tour B XS|Tour B RX|Tour B RXS|e12 Contact'],['SRIXON','볼','Z-Star|Z-Star XV|Z-Star Diamond|Q-Star Tour|Soft Feel'],['볼빅','볼','Vivid|Vivid Soft'],['풋조이','골프화','Pro/SLX|Premiere Series|HyperFlex|Fuel'],['나이키','골프화','Air Zoom Victory Tour|Infinity Tour|Air Max 90 G'],['아디다스','골프화','Tour360|Codechaos|S2G'],['ECCO','골프화','BIOM C4|BIOM H4'],['부쉬넬','거리측정기','Tour V6|Tour V6 Shift|Pro X3+'],['가민','거리측정기','Approach S70|Approach S62|Approach Z82'],['보이스캐디','거리측정기','T11 Pro|SL3|TL1'],['니콘','거리측정기','COOLSHOT PRO II STABILIZED|COOLSHOT 50i'],['풋조이','장갑','StaSof|WeatherSof|Pure Touch'],['타이틀리스트','장갑','Players|Perma-Soft'],['젝시오','드라이버','XXIO 13 Ladies','여성'],['젝시오','아이언','XXIO 13 Ladies','여성'],['캘러웨이','드라이버','REVA','여성']];
rows.push(['테일러메이드','골프백','FlexTech Stand Bag'],['캘러웨이','골프백','Fairway C'],['말본','골프백','Buckets Stand Bag'],['타이틀리스트','골프백','Players 4'],['PING','골프백','Hoofer'],['선마운틴','골프백','4.5 LS'],['베셀','골프백','Player IV']);
const shoeTypes={'Pro/SLX':'스파이크리스','Premiere Series':'스파이크','HyperFlex':'스파이크','Fuel':'스파이크리스','Air Zoom Victory Tour':'스파이크','Infinity Tour':'스파이크','Air Max 90 G':'스파이크리스','Tour360':'스파이크','Codechaos':'스파이크리스','BIOM C4':'스파이크리스','BIOM H4':'스파이크리스'};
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
const official={"타이틀리스트":"https://www.titleist.co.kr/","테일러메이드":"https://www.taylormadegolf.co.kr/","캘러웨이":"https://www.callawaygolfkorea.co.kr/","PING":"https://ping.com/","SRIXON":"https://www.srixon.com/","PXG":"https://www.pxg.com/","미즈노":"https://mizunogolf.com/","젝시오":"https://www.xxio.com/","브리지스톤":"https://www.bridgestonegolf.com/","보키":"https://www.vokey.com/","스카티카메론":"https://www.scottycameron.com/","오디세이":"https://odyssey.callawaygolf.com/","클리브랜드":"https://www.clevelandgolf.com/","풋조이":"https://www.footjoy.com/","나이키":"https://www.nike.com/kr/","아디다스":"https://www.adidas.co.kr/","가민":"https://www.garmin.co.kr/","ECCO":"https://www.ecco.com/"};
rows.push(['테일러메이드','드라이버','Qi4D|Qi4D MAX|Qi4D LS|Qi4D MAX Lite'],['테일러메이드','아이언','P790|P770|P7MB|P7MC'],['테일러메이드','퍼터','Spider Tour|Spider ZT'],['보키','웨지','SM10'],['캘러웨이','볼','Chrome Tour|Chrome Tour X|Chrome Soft|Supersoft'],['타이틀리스트','볼','Pro V1|Pro V1x|AVX|Tour Soft|Velocity|TruFeel']);
let items=rows.flatMap(([brand,type,names,sex])=>names.split('|').map(name=>({brand,type,name,sex:sex||'미확인',cat:groups.클럽.includes(type)?'클럽':groups.어패럴.includes(type)?'어패럴':'용품',price:null}))); 
// Optional locally verified catalog: no invented prices or image URLs.
const unique=new Map(items.map(p=>[[p.brand,p.type,p.name].join('|'),p]));items=[...unique.values()];
SL.route('store', (view,params)=>{
if(params.c==='fit'){SL.routes['store-fit'](view,params);return;}
let cat='클럽',type='전체',brand='전체',sex='전체',query='',sort='default',only=false,limit=40,slide=0,shoe='전체',guideBrand='전체';
let fav=[];try{fav=JSON.parse(localStorage.getItem('sl.store.fav')||'[]')}catch(e){}
const verifiedLocal=[{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Pro V1","sex":"공용","price":73000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Pro V1x","sex":"공용","price":73000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Pro V1x Left Dash","sex":"공용","price":73000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Pro V1 AIM Performance","sex":"공용","price":73000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Pro V1x AIM Performance","sex":"공용","price":73000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Pro V1 AIM Enhanced","sex":"공용","price":73000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Pro V1 RCT","sex":"공용","price":88000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Pro V1x RCT","sex":"공용","price":88000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"AVX","sex":"공용","price":66000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"AVX AIM","sex":"공용","price":66000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Tour Soft","sex":"공용","price":53000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Tour Soft AIM Performance","sex":"공용","price":53000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Velocity","sex":"공용","price":42000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Velocity AIM Performance","sex":"공용","price":42000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"TruFeel","sex":"공용","price":34000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"TruFeel AIM 360","sex":"공용","price":34000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Pro V1 AIM Enhanced Pink","sex":"공용","price":73000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Pro V1x AIM Enhanced","sex":"공용","price":73000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"},{"brand":"타이틀리스트","cat":"용품","type":"볼","name":"Pro V1x Left Dash RCT","sex":"공용","price":88000,"url":"https://www.titleist.co.kr/golf-balls/","description":"국내 공식 골프볼 목록 표시 가격입니다. 판매 여부와 최신 가격은 공식 목록에서 확인하세요.","source":"https://www.titleist.co.kr/golf-balls/"}]; let catalog=[...new Map([...items,...verifiedLocal].map(p=>[[p.brand,p.type,p.name].join('|'),p])).values()]; const esc=SL.esc, id=p=>[p.brand,p.type,p.name].join('|');
view.innerHTML=SL.pageHead('스토어')+`<section class="slshop"><div class="ss-banner" id="ssbanner"></div><div class="ss-tabs" id="sstabs"></div><input id="ssquery" placeholder="브랜드 · 상품 검색" aria-label="상품 검색"><div id="sssex" class="ss-scroll"></div><div id="sstypes" class="ss-scroll"></div><div id="ssbrands" class="ss-scroll"></div><div id="ssshoe" class="ss-scroll"></div><div class="ss-tools"><span id="sscount"></span><button id="ssguide">ⓘ 구매 팁</button><button id="ssfav">♡ 관심상품</button><select id="sssort"><option value="default">추천순</option><option value="name">이름순</option><option value="low">가격 낮은순</option></select></div><div id="ssguidepanel" hidden></div><div id="ssgrid" class="ss-grid"></div><dialog id="ssdetail"></dialog><button id="ssmore">더 보기</button><a class="btn" href="#/store?c=fit">내 스윙 맞춤 연습용품</a><p class="tiny dim">초기 모델 목록 · 공식 상품 이미지 및 국내 가격은 아직 미연동. 판매 여부는 별도 확인 필요.</p></section>`;
const $=s=>view.querySelector(s), buttons=(list,active,key)=>list.map(x=>`<button data-${key}="${esc(x)}" class="${x===active?'active':''}">${esc(x)}</button>`).join('');
const banners=[['THE PRO SHOP','클럽 컬렉션','클럽'],['GEAR UP','라운드 용품','용품'],['BEYOND THE COURSE','골프 어패럴','어패럴']];
function banner(){const b=banners[slide];$('#ssbanner').innerHTML=`<small>SWING LAB / COLLECTION 0${slide+1}</small><h2>${b[0]}</h2><p>${b[1]}</p><button data-banner="${b[2]}">컬렉션 보기 →</button><div>${banners.map((_,i)=>`<button class="ss-dot ${i===slide?'active':''}" data-slide="${i}" aria-label="배너 ${i+1}"></button>`).join('')}</div>`;}
function guide(){const panel=$('#ssguidepanel');const isBall=cat==='용품'&&type==='볼';const isShoe=cat==='용품'&&type==='골프화';let content='';if(cat==='클럽'){content=clubGuide.map(([t,b,d])=>`<article><h3>${t}</h3><b>${b}</b><p>${d}</p></article>`).join('');}else if(isBall){content=`<div class="ss-balllayers">${[5,4,3,2].map((n,i)=>`<article>${ballDiagram(n)}<h3>${n}피스</h3><p>${['여러 중간층으로 샷별 반응 조절','다층 구조로 거리와 스핀 조절','코어·중간층·커버의 균형','코어와 커버의 단순 구조'][i]}</p></article>`).join('')}</div><p>단면은 개념도입니다. 피스 수만으로 거리, 타감, 성능을 판단할 수 없습니다.</p><div class="ss-scroll">${buttons(['전체',...Object.keys(ballInfo)],guideBrand,'guidebrand')}</div>${Object.entries(ballInfo).filter(([b])=>guideBrand==='전체'||guideBrand===b).map(([b,models])=>`<h3>${b}</h3>${models.map(([n,p,d])=>`<article><b>${n} · ${p?p+'피스':'사양 확인'}</b><p>${d}</p></article>`).join('')}`).join('')}<p>대표 모델의 일반적 특성입니다. 출시 연도별 공식 사양 확인이 필요합니다.</p>`;}else if(isShoe){content='<article><h3>스파이크</h3><p>돌기형 클리트로 잔디 접지력을 확보하는 구조. 교체 가능 여부와 코스 규정을 확인하세요.</p></article><article><h3>스파이크리스</h3><p>밑창 패턴으로 접지력을 확보하며 일상 이동에도 편리한 모델이 많습니다.</p></article>';}else{content='<article><h3>구매 전 확인</h3><p>제품 사양, 사이즈, 공식 판매처, 보증과 반품 조건을 확인하세요.</p></article>';}panel.innerHTML=`<div class="ss-guidehead"><h2>구매 가이드</h2><button id="ssguideclose" aria-label="닫기">✕</button></div>${content}`;}
function filters(){ $('#sstabs').innerHTML=buttons(Object.keys(groups),cat,'cat');$('#sssex').innerHTML=cat==='용품'?'':buttons(['전체','남성','여성'],sex,'sex');$('#sstypes').innerHTML=buttons(['전체',...groups[cat]],type,'type');$('#ssbrands').innerHTML=buttons(['전체',...brands(cat,type)],brand,'brand');$('#ssshoe').innerHTML=cat==='용품'&&type==='골프화'?buttons(['전체','스파이크','스파이크리스','미확인'],shoe,'shoe'):'';if(!$('#ssguidepanel').hidden)guide();}
function render(){let list=catalog.filter(p=>p.cat===cat&&(type!=='골프화'||shoe==='전체'||(shoeTypes[p.name]||'미확인')===shoe)&&(type==='전체'||p.type===type)&&(brand==='전체'||p.brand===brand)&&(sex==='전체'||p.sex===sex||p.sex==='공용')&&(!only||fav.includes(id(p)))&&`${p.brand} ${p.name} ${p.type}`.toLowerCase().includes(query.toLowerCase()));if(sort==='name')list.sort((a,b)=>a.name.localeCompare(b.name));if(sort==='low')list.sort((a,b)=>(a.price??Infinity)-(b.price??Infinity));$('#sscount').textContent=`${list.length} PRODUCTS`;$('#ssfav').classList.toggle('active',only);$('#ssgrid').innerHTML=list.slice(0,limit).map(p=>`<article><div class="ss-photo" role="button" tabindex="0" data-detail="${esc(id(p))}">${p.image?`<img loading="lazy" src="${esc(p.image)}" alt="${esc(p.name)}">`:SL.icon(p.cat==='클럽'?'club':p.type==='볼'?'ball':'bag')}${p.image?'':'<small>이미지 준비 중</small>'}</div><div class="ss-meta"><small>${esc(p.brand)}</small><button data-fav="${esc(id(p))}" aria-label="관심 상품">${fav.includes(id(p))?'♥':'♡'}</button></div><button class="ss-name" data-detail="${esc(id(p))}">${esc(p.name)}</button><small>${esc(p.type)}</small><strong>${p.price==null?'가격 미확인':p.price.toLocaleString()+'원'}</strong></article>`).join('')||'<p class="ss-empty">등록된 상품이 없습니다. 카탈로그 연동 후 추가됩니다.</p>';$('#ssmore').hidden=list.length<=limit;}
function detail(key){const p=catalog.find(x=>id(x)===key);if(!p)return;const url=p.url||official[p.brand];const dialog=$('#ssdetail');dialog.innerHTML=`<button id="ssdetailclose" aria-label="닫기">✕</button><small>${esc(p.brand)}</small><h2>${esc(p.name)}</h2>${p.image?`<img src="${esc(p.image)}" alt="${esc(p.name)}">`:''}<p>${esc(p.type)} · ${esc(p.sex)}</p><strong>${p.price==null?'공식 가격 미확인':p.price.toLocaleString('ko-KR')+'원'}</strong><p>${esc(p.description||'세부 사양은 브랜드 공식 사이트에서 확인하세요.')}</p>${p.source?'<small>공식 목록 확인 가격 · 실시간 가격 아님</small>':''}${url?`<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${p.source?'공식 상품 목록':p.url?'공식 상품 페이지':'브랜드 홈페이지'}</a>`:''}`;dialog.showModal();}
function reset(c){cat=c;type=brand=sex=shoe=guideBrand='전체';limit=40;filters();render();}
view.querySelector('.slshop').addEventListener('click',e=>{const b=e.target.closest('button,[data-detail]');if(!b)return;const d=b.dataset;if(d.detail){detail(d.detail);return;}if(b.id==='ssdetailclose'){$('#ssdetail').close();return;}if(d.cat||d.banner)reset(d.cat||d.banner);else if(d.slide!=null){slide=+d.slide;banner();}else if(d.type){type=d.type;brand=shoe=guideBrand='전체';filters();render();}else if(d.shoe){shoe=d.shoe;filters();render();}else if(d.guidebrand){guideBrand=d.guidebrand;guide();}else if(b.id==='ssguide'){const p=$('#ssguidepanel');p.hidden=!p.hidden;if(!p.hidden){guideBrand=brand in ballInfo?brand:'전체';guide();}}else if(b.id==='ssguideclose'){$('#ssguidepanel').hidden=true;}else if(d.brand){brand=d.brand;filters();render();}else if(d.sex){sex=d.sex;filters();render();}else if(d.fav){fav=fav.includes(d.fav)?fav.filter(x=>x!==d.fav):[...fav,d.fav];try{localStorage.setItem('sl.store.fav',JSON.stringify(fav))}catch(e){}render();}else if(b.id==='ssfav'){only=!only;render();}else if(b.id==='ssmore'){limit+=40;render();}});
$('#ssquery').oninput=e=>{query=e.target.value;limit=40;render()};$('#sssort').onchange=e=>{sort=e.target.value;render()};banner();filters();render();const root=$('.slshop');fetch('store-catalog.json').then(r=>{if(!r.ok)throw Error('catalog');return r.json()}).then(data=>{if(!root.isConnected)return;const safe=u=>typeof u==='string'&&/^https:\/\//i.test(u);const map=new Map(items.map(p=>[id(p),p]));for(const p of (Array.isArray(data.products)?data.products:[])){if(!p||!groups[p.cat]?.includes(p.type)||!brands(p.cat,p.type).includes(p.brand)||typeof p.name!=='string'||!safe(p.url))continue;map.set(id(p),{...p,image:safe(p.image)?p.image:null,price:Number.isFinite(p.price)&&p.price>=0?p.price:null,sex:['남성','여성','공용'].includes(p.sex)?p.sex:'미확인'});}catalog=[...map.values()];render();}).catch(()=>{});const timer=setInterval(()=>{if(!root.isConnected){clearInterval(timer);return;}if(!root.querySelector('.ss-banner:hover')&&!document.hidden){slide=(slide+1)%banners.length;banner();}},5000);
});
})(window.SL);
