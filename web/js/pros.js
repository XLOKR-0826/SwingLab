// 프로 스윙 찾기: 선수 목록 + 클럽 종류 → 유튜브 영상 검색, 비교 화면에서 유튜브 영상을 일반 영상처럼 다루는 플레이어
// 프로 영상은 앱에 넣지 않고(저작권) 유튜브 공식 임베드로만 재생
(function (SL) {
  // g: 남/여, kr: 한국 선수, lh: 왼손
  SL.PROS = [
    { ko: '스코티 셰플러', en: 'Scottie Scheffler', g: 'M' },
    { ko: '로리 매킬로이', en: 'Rory McIlroy', g: 'M' },
    { ko: '타이거 우즈', en: 'Tiger Woods', g: 'M' },
    { ko: '잰더 쇼플리', en: 'Xander Schauffele', g: 'M' },
    { ko: '콜린 모리카와', en: 'Collin Morikawa', g: 'M' },
    { ko: '루드비그 오베리', en: 'Ludvig Aberg', g: 'M' },
    { ko: '존 람', en: 'Jon Rahm', g: 'M' },
    { ko: '빅토르 호블란', en: 'Viktor Hovland', g: 'M' },
    { ko: '저스틴 토마스', en: 'Justin Thomas', g: 'M' },
    { ko: '브라이슨 디섐보', en: 'Bryson DeChambeau', g: 'M' },
    { ko: '애덤 스콧', en: 'Adam Scott', g: 'M' },
    { ko: '민우 리', en: 'Min Woo Lee', g: 'M' },
    { ko: '어니 엘스', en: 'Ernie Els', g: 'M' },
    { ko: '프레드 커플스', en: 'Fred Couples', g: 'M' },
    { ko: '필 미컬슨', en: 'Phil Mickelson', g: 'M', lh: true },
    { ko: '버바 왓슨', en: 'Bubba Watson', g: 'M', lh: true },
    { ko: '임성재', en: 'Sungjae Im', g: 'M', kr: true },
    { ko: '김주형', en: 'Tom Kim', g: 'M', kr: true },
    { ko: '안병훈', en: 'Byeong Hun An', g: 'M', kr: true },
    { ko: '김시우', en: 'Si Woo Kim', g: 'M', kr: true },
    { ko: '최경주', en: 'KJ Choi', g: 'M', kr: true },
    { ko: '넬리 코다', en: 'Nelly Korda', g: 'F' },
    { ko: '리디아 고', en: 'Lydia Ko', g: 'F' },
    { ko: '지노 티띠꾼', en: 'Jeeno Thitikul', g: 'F' },
    { ko: '안니카 소렌스탐', en: 'Annika Sorenstam', g: 'F' },
    { ko: '찰리 헐', en: 'Charley Hull', g: 'F' },
    { ko: '고진영', en: 'Jin Young Ko', g: 'F', kr: true },
    { ko: '김효주', en: 'Hyo Joo Kim', g: 'F', kr: true },
    { ko: '박인비', en: 'Inbee Park', g: 'F', kr: true },
    { ko: '박성현', en: 'Sung Hyun Park', g: 'F', kr: true },
    { ko: '신지애', en: 'Jiyai Shin', g: 'F', kr: true },
    { ko: '유해란', en: 'Hae Ran Ryu', g: 'F', kr: true },
    { ko: '윤이나', en: 'Yoon Ina', g: 'F', kr: true },
  ];
  // IDs matched against the bundled ESPN tournament records.
  const proIds = {"Scottie Scheffler": "9478", "Tiger Woods": "462", "Xander Schauffele": "10140", "Justin Thomas": "4848", "Tom Kim": "4602673", "Si Woo Kim": "7081", "Nelly Korda": "9012", "Lydia Ko": "7956", "Jeeno Thitikul": "10982", "Charley Hull": "7774", "Hyo Joo Kim": "7913", "Hae Ran Ryu": "10620", "Yoon Ina": "5259423"};
  const wikiNames = {'Ludvig Aberg':'Ludvig Åberg','Annika Sorenstam':'Annika Sörenstam','Jeeno Thitikul':'Atthaya Thitikul','KJ Choi':'K. J. Choi','Tom Kim':'Kim Joo-hyung','Yoon Ina':'Yoon Ina (golfer)'};
  const portrait = p => `<div class="th ph pro-portrait" data-person="${SL.esc(p.en)}">${SL.icon('club')}</div>`;
  const portraitCache = new Map();
  async function wikiPortrait(name) {
    const title = wikiNames[name] || name;
    const u = new URL('https://en.wikipedia.org/w/api.php');
    Object.entries({action:'query',titles:title,redirects:'1',prop:'pageimages|description',piprop:'thumbnail',pithumbsize:'240',format:'json',origin:'*'}).forEach(([k,v])=>u.searchParams.set(k,v));
    const r=await fetch(u); if(!r.ok) return '';
    const j=await r.json(); const page=Object.values(j.query?.pages||{})[0];
    return /golf/i.test(page?.description||'') ? page.thumbnail?.source||'' : '';
  }
  function tryPortrait(el,url) {
    return new Promise(resolve=>{if(!url||!el.isConnected)return resolve(false);const im=new Image();im.alt='';im.className='player-photo';im.width=58;im.height=58;im.referrerPolicy='no-referrer';im.onload=()=>{if(el.isConnected)el.append(im);resolve(true);};im.onerror=()=>resolve(false);im.src=url;});
  }
  async function fillPortraits(root) {
    for (const el of root.querySelectorAll('.pro-portrait[data-person]')) {
      if(el.dataset.loading)continue;el.dataset.loading='1';
      (async()=>{const name=el.dataset.person;const id=proIds[name];
        if(id && await tryPortrait(el,`https://a.espncdn.com/i/headshots/golf/players/full/${id}.png`))return;
        if(!portraitCache.has(name))portraitCache.set(name,wikiPortrait(name).catch(()=>''));
        await tryPortrait(el,await portraitCache.get(name));
      })();
    }
  }
  // 클럽 종류 → 검색어
  SL.PRO_CLUBS = [
    { k: 'driver', ko: '드라이버', q: 'driver' },
    { k: 'wood', ko: '우드', q: 'fairway wood 3 wood' },
    { k: 'hybrid', ko: '유틸', q: 'hybrid' },
    { k: 'long', ko: '롱아이언', q: 'long iron 4 iron' },
    { k: 'short', ko: '숏아이언', q: '8 iron' },
    { k: 'wedge', ko: '웨지', q: 'wedge' },
  ];
  const VIEWQ = { side: 'down the line', front: 'face on' };
  SL.proQuery = (pro, club, view) => `${pro.en || pro.ko} ${club.q} swing slow motion ${VIEWQ[view] || ''}`.trim();

  // 최근 고른 프로 영상 / 영상별로 표시해 둔 구간 위치 (이 기기에만 저장)
  const LS = { recent: 'sl-pro-recent', marks: 'sl-pro-marks' };
  const load = k => { try { return JSON.parse(localStorage.getItem(k) || '') || null; } catch (e) { return null; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  SL.proStore = {
    recent: () => load(LS.recent) || [],
    addRecent(it) { const l = SL.proStore.recent().filter(x => x.id !== it.id); l.unshift(it); save(LS.recent, l.slice(0, 8)); },
    marks: id => (load(LS.marks) || {})[id] || {},
    setMark(id, phase, t) { const all = load(LS.marks) || {}; (all[id] = all[id] || {})[phase] = +t.toFixed(3); save(LS.marks, all); },
  };

  // ---------- 유튜브 플레이어를 <video>처럼 쓰기 ----------
  let apiP = null;
  const ytApi = () => apiP || (apiP = new Promise((ok, no) => {
    if (window.YT && YT.Player) return ok(YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev && prev(); ok(YT); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { apiP = null; no(new Error('유튜브 플레이어를 불러오지 못했어요')); };
    document.head.appendChild(s);
    setTimeout(() => { if (!(window.YT && YT.Player)) { apiP = null; no(new Error('유튜브 연결이 느려요. 다시 시도해 주세요')); } }, 15000);
  }));

  SL.YTVideo = class {
    constructor(host, id, start = 0) {
      this.id = id; this.ev = {}; this._rate = 1; this._paused = true; this._t = start; this._dur = 0;
      host.innerHTML = '<div class="ytp"></div>';
      this.ready = ytApi().then(YT => new Promise(ok => {
        this.p = new YT.Player(SL.$('.ytp', host), {
          host: 'https://www.youtube-nocookie.com', videoId: id, width: '100%', height: '100%',
          playerVars: { playsinline: 1, controls: 0, rel: 0, modestbranding: 1, mute: 1, start: Math.floor(start), disablekb: 1, iv_load_policy: 3 },
          events: {
            onError: e => SL.toast([101, 150].includes(e.data) ? '이 영상은 유튜브 밖에서 재생할 수 없게 막혀 있어요. 다른 영상을 골라 주세요' : '유튜브 영상을 재생하지 못했어요', 3500),
            onReady: () => { this._dur = this.p.getDuration() || 0; this.p.mute(); ok(this); },
            onStateChange: e => {
              if (e.data === 0) { this.p.seekTo(0, true); this.p.playVideo(); return; }   // 반복 재생
              if (e.data === -1 || e.data === 5) return;          // 준비 중 상태는 무시
              this.setPaused(!(e.data === 1 || e.data === 3));     // 재생 중·불러오는 중 = 재생
              this._dur = this.p.getDuration() || this._dur;
            },
          },
        });
      }));
      this.timer = setInterval(() => { if (this.p && this.p.getCurrentTime) { this._t = this.p.getCurrentTime(); this.emit('timeupdate'); } }, 120);
    }
    on(k, f) { (this.ev[k] = this.ev[k] || []).push(f); }
    addEventListener(k, f) { this.on(k, f); }
    emit(k) { (this.ev[k] || []).forEach(f => f()); }
    get paused() { return this._paused; }
    get duration() { return this._dur; }
    get currentTime() { return this._t; }
    set currentTime(t) { this._t = t; if (this.p && this.p.seekTo) this.p.seekTo(Math.max(0, t), true); }
    get playbackRate() { return this._rate; }
    set playbackRate(r) { this._rate = r; if (this.p && this.p.setPlaybackRate) this.p.setPlaybackRate(r); }
    setPaused(v) { if (this._paused === v) return; this._paused = v; this.emit(v ? 'pause' : 'play'); }
    play() { this.setPaused(false); return this.ready.then(() => { this.p.setPlaybackRate(this._rate); this.p.playVideo(); }); }
    pause() { if (this.p && this.p.pauseVideo) this.p.pauseVideo(); this.setPaused(true); }
    destroy() { clearInterval(this.timer); try { this.p && this.p.destroy(); } catch (e) {} }
  };

  // ---------- 프로 찾기 시트 ----------
  // onPick({ id, title, channel, thumb, pro, club, view })
  SL.pickPro = (onPick, { view = 'side' } = {}) => {
    const st = { q: '', f: 'all', pro: null, club: SL.PRO_CLUBS[0], view };
    SL.sheet(`<div id="pp"></div>`, (sh, close) => {
      const root = SL.$('#pp', sh);
      const done = it => { SL.proStore.addRecent(it); close(); onPick(it); };
      const recentHtml = () => {
        const r = SL.proStore.recent(); if (!r.length) return '';
        return `<div class="small muted" style="margin:14px 0 6px">최근 본 프로 영상</div>
          <div class="chips">${r.map((x, i) => `<button class="chip" data-recent="${i}">${SL.esc(x.pro)} · ${SL.esc(x.club)}</button>`).join('')}</div>`;
      };
      const listStep = () => {
        const q = st.q.trim().toLowerCase();
        const list = SL.PROS.filter(p => (st.f === 'all' || (st.f === 'kr' && p.kr) || (st.f === 'intl' && !p.kr) || st.f === p.g)
          && (!q || p.ko.replace(/\s/g, '').includes(q.replace(/\s/g, '')) || p.en.toLowerCase().includes(q)));
        root.innerHTML = `<h3>프로 스윙 찾기</h3>
          <input class="input" id="pq" placeholder="선수 이름 (한글/영문)" value="${SL.esc(st.q)}" autocomplete="off">
          <div class="chips" id="pf" style="margin-top:10px">${[['all', '전체'], ['kr', '한국'], ['intl', '해외'], ['M', '남자'], ['F', '여자']].map(([k, n]) => `<button class="chip ${st.f === k ? 'on' : ''}" data-f="${k}">${n}</button>`).join('')}</div>
          ${recentHtml()}
          <div id="plist" style="margin-top:6px">${list.map(p => `<div class="rec" data-pro="${SL.PROS.indexOf(p)}" style="cursor:pointer;margin-top:8px">
              ${portrait(p)}
              <div class="meta"><b>${SL.esc(p.ko)}</b><span>${SL.esc(p.en)}${p.lh ? ' · 왼손' : ''}</span></div></div>`).join('')}
            ${q && !list.length ? `<div class="rec" data-free="1" style="cursor:pointer;margin-top:8px"><div class="th ph">${SL.icon('search') || ''}</div>
              <div class="meta"><b>"${SL.esc(st.q)}" 로 찾기</b><span>목록에 없는 선수</span></div></div>` : ''}</div>
          <div class="small muted" style="margin:18px 0 6px">유튜브 주소로 직접 넣기</div>
          <div class="row"><input class="input" id="purl" placeholder="https://youtu.be/..." style="flex:1" autocomplete="off"><button class="btn sm primary" id="pgo">열기</button></div>`;
        fillPortraits(root);
        const inp = SL.$('#pq', root);
        inp.addEventListener('input', () => { st.q = inp.value; const pos = inp.selectionStart; listStep(); const n = SL.$('#pq', root); n.focus(); n.setSelectionRange(pos, pos); });
        SL.$('#pgo', root).onclick = () => {
          const id = SL.yt.idOf(SL.$('#purl', root).value);
          if (!id) return SL.toast('유튜브 주소를 확인해 주세요');
          done({ id, title: '', channel: '', thumb: '', pro: '직접 입력', club: '', view: st.view });
        };
      };
      const clubStep = async () => {
        const p = st.pro;
        root.innerHTML = `<div class="row" style="align-items:center;margin-bottom:8px"><button class="tbtn" data-back="1">${SL.icon('back') || '‹'}</button>${portrait(p)}<h3 style="margin:0">${SL.esc(p.ko)}</h3></div>
          <div class="small muted" style="margin-bottom:6px">클럽</div>
          <div class="chips" id="pc">${SL.PRO_CLUBS.map(c => `<button class="chip ${st.club.k === c.k ? 'on' : ''}" data-c="${c.k}">${c.ko}</button>`).join('')}</div>
          <div class="small muted" style="margin:12px 0 6px">촬영 방향</div>
          <div class="seg" id="pv"><button data-v="side" class="${st.view === 'side' ? 'on' : ''}">측면 (뒤에서)</button><button data-v="front" class="${st.view === 'front' ? 'on' : ''}">정면</button></div>
          <div id="pres" style="margin-top:12px"></div>`;
        fillPortraits(root);
        const res = SL.$('#pres', root), q = SL.proQuery(p, st.club, st.view);
        const ytLink = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
        if (!SL.yt.hasKey()) {
          res.innerHTML = `<div class="small muted" style="line-height:1.6">앱 안에서 영상 목록을 보려면 MY → 유튜브 API 키가 필요해요.<br>지금은 유튜브에서 찾은 뒤 주소를 붙여 넣을 수 있어요.</div>
            <a class="btn sm block" style="margin-top:10px" href="${ytLink}" target="_blank" rel="noopener">유튜브에서 "${SL.esc(p.ko)} ${st.club.ko}" 찾기</a>
            <div class="row" style="margin-top:10px"><input class="input" id="purl2" placeholder="찾은 영상 주소 붙여넣기" style="flex:1"><button class="btn sm primary" id="pgo2">열기</button></div>`;
          SL.$('#pgo2', res).onclick = () => {
            const id = SL.yt.idOf(SL.$('#purl2', res).value); if (!id) return SL.toast('유튜브 주소를 확인해 주세요');
            done({ id, title: '', channel: '', thumb: '', pro: p.ko, club: st.club.ko, view: st.view });
          };
          return;
        }
        res.innerHTML = '<div class="small muted">영상 찾는 중…</div>';
        try {
          const items = await SL.yt.list(q, { n: 8 });
          if (st.pro !== p) return;
          res.innerHTML = items && items.length ? items.map((v, i) => `<div class="rec" data-v="${i}" style="cursor:pointer;margin-top:8px">
              <div class="th" style="background:#000 url('${/^https:\/\/i\d?\.ytimg\.com\//.test(v.thumb) ? v.thumb : ''}') center/cover"></div>
              <div class="meta"><b style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${SL.esc(v.title)}</b><span>${SL.esc(v.channel)}</span></div></div>`).join('')
            + `<a class="small muted" style="display:block;margin-top:12px" href="${ytLink}" target="_blank" rel="noopener">원하는 영상이 없으면 유튜브에서 더 보기 →</a>`
            : `<div class="empty">영상을 못 찾았어요</div><a class="btn sm block" href="${ytLink}" target="_blank" rel="noopener">유튜브에서 찾기</a>`;
          res.onclick = e => { const r = e.target.closest('[data-v]'); if (!r) return; const v = items[+r.dataset.v]; done({ ...v, pro: p.ko, club: st.club.ko, view: st.view }); };
        } catch (e) {
          res.innerHTML = `<div class="small muted">${e.status === 403 ? '유튜브 API 키 또는 하루 사용량을 확인해 주세요' : '영상 목록을 불러오지 못했어요'}</div>
            <a class="btn sm block" style="margin-top:10px" href="${ytLink}" target="_blank" rel="noopener">유튜브에서 찾기</a>`;
        }
      };
      root.addEventListener('click', e => {
        const b = e.target.closest('button,[data-pro],[data-free]'); if (!b) return;
        if (b.dataset.f) { st.f = b.dataset.f; listStep(); }
        else if (b.dataset.pro != null) { st.pro = SL.PROS[+b.dataset.pro]; clubStep(); }
        else if (b.dataset.free) { st.pro = { ko: st.q.trim(), en: st.q.trim() }; clubStep(); }
        else if (b.dataset.recent != null) done(SL.proStore.recent()[+b.dataset.recent]);
        else if (b.dataset.back) { st.pro = null; listStep(); }
        else if (b.dataset.c) { st.club = SL.PRO_CLUBS.find(c => c.k === b.dataset.c); clubStep(); }
        else if (b.closest('#pv') && b.dataset.v) { st.view = b.dataset.v; clubStep(); }
      });
      listStep();
    });
  };
})(window.SL);
