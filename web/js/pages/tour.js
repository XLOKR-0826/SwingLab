// 대회 LIVE: 투어별 대회 카드 + 리더보드(관심 선수 상단 고정) + 선수 스코어카드·프로필 + 시즌 일정(예정/완료)
(function (SL) {
  const LS = { ev: 'sl-tour-fav', pl: 'sl-tour-players' };
  const getL = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } };
  const setL = (k, l) => { try { localStorage.setItem(k, JSON.stringify(l)); } catch (e) {} };
  const API = "https://swinglab-api.king030826.workers.dev/";
  const api = async (tour, year) => { const u = new URL(API); u.searchParams.set("tour", tour.toLowerCase()); if(year) u.searchParams.set("year", year); try { const r = await fetch(u, {signal: AbortSignal.timeout(12000)}); if(!r.ok) throw Error("HTTP " + r.status); return await r.json(); } catch(e) { const saved=window.SL_TOUR_SNAPSHOT?.[tour.toLowerCase()]; if(saved && (!year || year==="2026")) return {...saved, snapshot:true}; throw e; } };
  const DAY = 864e5, W = ['일', '월', '화', '수', '목', '금', '토'];
  const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const fmtD = (d) => `${d.getMonth() + 1}.${d.getDate()}(${W[d.getDay()]})`;
  const money = (v, cur) => (v ? (cur === '$' ? `$${parseFloat((v / 1e6).toFixed(2))}M` : `${v}억 원`) : '');
  const yt = (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

  // 앱 일정 데이터 → 대회 목록
  const expand = (key) => {
    const T = SL.TOURS[key];
    return T.events.map((r, i) => {
      const [s, e, n, c, l, tag, purse] = r, y = T.season;
      return { id: `${key}-${y}-${i}`, tour: key, st: new Date(y, +s.slice(0, 2) - 1, +s.slice(3)), en: new Date(y, +e.slice(0, 2) - 1, +e.slice(3)), n, c, l, tag: tag || '', purse };
    });
  };
  const status = (ev, now) => (now < ev.st ? 'up' : now > ev.en ? 'done' : 'live');

  // 대회 원형 마크: 공식 로고(상표)는 쓰지 않고 대회 이름 머리글자로 만든 엠블럼
  const STOP = /^(the|of|in|at|by|and|for|presented|pres\.?|championship|classic|open|invitational|tournament|cup)$/i;
  const mono = (name) => {
    const n = name.replace(/\s*\(.*\)$/, '');
    if (/[가-힣]/.test(n)) return n.replace(/\s/g, '').slice(0, 2);
    const w = n.replace(/[^A-Za-z0-9&' ]/g, ' ').split(/\s+/).filter(Boolean);
    const key = w.filter(x => !STOP.test(x));
    const src = key.length ? key : w;
    return (src.length === 1 ? src[0].slice(0, 3) : src.slice(0, 3).map(x => /^\d/.test(x) ? x : x[0]).join('')).toUpperCase();
  };
  const eventImages = new Map(), eventThumbs = new Map();
  const details = new Map();
  const videos = new Map();
  const videoLookup = async (tour, name, year) => {
    const k = `${tour}|${year}|${name}`;
    if (!videos.has(k)) videos.set(k, (async () => {
      const q = `${tour} ${name} ${year} highlights`;
      try {
        const u = new URL(API); u.search = new URLSearchParams({action:'video',tour:tour.toLowerCase(),name,year});
        const r = await fetch(u,{signal:AbortSignal.timeout(10000)});
        if(r.ok){const v=await r.json(); if(v.video?.id && v.video?.thumb) return v.video;}
      } catch {}
      try { if(SL.yt?.hasKey()) return await SL.yt.search(q); } catch {}
      return null;
    })());
    return videos.get(k);
  };
  const logoFields = o => [o?.imageGameLogo,o?.gameLogoUrl,o?.gameLogo,o?.logo,o?.logos?.[0],o?.tournamentLogo].map(imageURL).find(Boolean);
  const eventMeta = (e) => { const c=e.competitions?.[0]||{}, cs=e.courses?.[0]||{}, v=c.venue||e.venue||{}, ad=v.address||cs.address||{}, w=c.competitors?.find(p=>p.winner===true); return {course:v.fullName||v.name||c.course?.name||e.course?.name||cs.name||"",location:[ad.city,ad.state||ad.country].filter(Boolean).join(", "),prize:e.purse?.value||c.purse?.value||e.purse||c.purse||null,winner:w?.athlete?.displayName||""}; };
  const eventDetail = async (lg,id) => { const k=lg+id; if(!details.has(k)) details.set(k,fetch(`https://sports.core.api.espn.com/v2/sports/golf/leagues/${lg}/events/${encodeURIComponent(id)}?lang=en&region=us`,{signal:AbortSignal.timeout(9000)}).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).catch(()=>null)); return details.get(k); };
  // 우승자: 끝난 대회의 1위(order 1) 선수 — 이름은 선수 정보 주소를 한 번 더 읽어서 가져옴
  const athletes = new Map();
  const winnerOf = async (e) => {
    const w = (e?.competitions?.[0]?.competitors || []).find(x => x.order === 1); if (!w) return null;
    const ref = w.athlete?.$ref ? w.athlete.$ref.replace(/^http:/, 'https:') : '';
    let name = w.athlete?.displayName || '';
    if (!name && ref) { if (!athletes.has(ref)) athletes.set(ref, fetch(ref, { signal: AbortSignal.timeout(9000) }).then(r => r.ok ? r.json() : null).catch(() => null)); const a = await athletes.get(ref); name = a?.displayName || ''; }
    return name ? { name, prize: Number(w.earnings) || 0 } : null;
  };
  const thumb = o => [o?.thumbnail,o?.thumbnailUrl,o?.imageUrl,o?.images?.[0],o?.courseImage,o?.gameImage].map(imageURL).find(Boolean) || "";
  const imageURL = (v) => { const u = typeof v === 'string' ? v : v && (v.href || v.url); return typeof u === 'string' && /^https:\/\//i.test(u) ? u : ''; };
  const sourceImage = (o) => o && [o.imageGameLogo, o.imageMember, o.imagePlayer, o.memberImage, o.memberImg, o.winnerImg, o.imageProfile, o.profileImg,o.headshot, o.logo, o.image, o.profileImageUrl, o.profilePhotoUrl, o.photoUrl, o.logoUrl, o.gameLogoUrl, o.gameLogo, o.profileImage, o.profilePhoto, o.imageMemberUrl, o.memberPhoto, o.memberPhotoUrl, o.playerImage, o.playerImageUrl, o.photo, o.imageUrl, o.logos && o.logos[0]].map(imageURL).find(Boolean) || '';
  const sponsors = [
    ['American Express','americanexpress.com'],['AT&T','att.com'],['WM Phoenix','wm.com'],['Genesis','genesis.com'],['제네시스','genesis.com'],['Cognizant','cognizant.com'],['Cadillac','cadillac.com'],['Texas Children','texaschildrens.org'],['Valero','valero.com'],['RBC','rbc.com'],['Zurich','zurich.com'],['CJ CUP','cj.net'],['Valspar','valspar.com'],['Truist','truist.com'],['ONEflight','oneflight.net'],['Charles Schwab','schwab.com'],['Travelers','travelers.com'],['John Deere','deere.com'],['ISCO','isco-pipe.com'],['3M Open','3m.com'],['Sompo','sompo-hd.com'],['Raymond James','raymondjames.com'],['FedEx','fedex.com'],['BMW','bmw.com'],['Hilton','hiltongrandvacations.com'],['Honda','honda.com'],['HSBC','hsbc.com'],['Futu','futuholdings.com'],['LOTTE','lotte.co.kr'],['Ford','ford.com'],['Fortinet','fortinet.com'],['JM Eagle','jmeagle.com'],['셰브론','chevron.com'],['Mizuho','mizuhogroup.com'],['ShopRite','shoprite.com'],['Meijer','meijer.com'],['KPMG','kpmg.com'],['에비앙','evian.com'],['AIG','aig.com'],['CPKC','cpkcr.com'],['FM Championship','fm.com'],['Hanwha','hanwha.com'],['The Standard','standard.com'],['Walmart','walmart.com'],['Dow','dow.com'],['Buick','buick.com'],['Maybank','maybank.com'],['CME Group','cmegroup.com'],['마스터스','masters.com'],['PGA 챔피언십','pgachampionship.com'],['US 오픈','usopen.com'],['US 여자오픈','uswomensopen.com'],['디 오픈','theopen.com'],['THE PLAYERS','theplayers.com'],['Arnold Palmer','arnoldpalmerinvitational.com'],['Memorial Tournament','thememorialtournament.com'],['TOUR Championship','tourchampionship.com'],['ANNIKA','theannika.com']
  ];
  // 2026 PGA 대회 마크 (img/events/01~49.webp) — 대회 이름 일부로 찾음
  const PGA_MARKS = ['sony open','american express','farmers insurance','wm phoenix','pebble beach','genesis invitational','cognizant','arnold palmer','puerto rico','players championship','valspar','houston open','valero','masters','rbc heritage','zurich','cadillac','truist','myrtle beach','pga championship','cj cup','charles schwab','memorial','canadian open','u.s. open','travelers','john deere','scottish open','isco','the open','corales','3m open','rocket','wyndham championship','st. jude','bmw championship','tour championship','biltmore','presidents cup','bank of utah','baycurrent','bermuda','mexico open','world wide technology','austin championship','rsm','hero world','q-school','grant thornton'];
  let markTour = 'PGA';
  const pgaMark = (n) => {
    if (markTour !== 'PGA') return '';
    const t = n.toLowerCase().trim();
    const i = t === 'the open' || t.startsWith('the open championship') ? 29 : PGA_MARKS.findIndex((k, j) => j !== 29 && t.includes(k));
    return i < 0 ? '' : 'img/events/' + String(i + 1).padStart(2, '0') + '.webp';
  };
  const emblem = (name, tag) => {
    const n = name.replace(/\s*\(.*\)$/, '');
    const sponsor = sponsors.find(([label]) => n.toLowerCase().includes(label.toLowerCase()));
    const own = getImg('ev', n), mark = own ? '' : pgaMark(n);
    const im = own || mark || eventImages.get(name) || '';
    return `<span class="emb ${tag || ''}" style="position:relative;overflow:hidden"><span>${im?'': SL.esc(mono(n))}</span>${im ? `<img class="event-logo${mark && im === mark ? ' mark' : ''}" src="${SL.esc(im)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`;
  };

  // ---------- ESPN 공개 스코어 데이터 (PGA·LPGA) ----------
  const ESPN = { PGA: 'pga', LPGA: 'lpga' };
  const num = (x) => (x == null || x === '' || x === '-' ? null : x === 'E' ? 0 : parseInt(x, 10));
  SL.tourLive = async (key, date) => {
    const lg = ESPN[key]; if (!lg) return null;
    const j = date && date.length === 8 ? await fetch(`https://site.api.espn.com/apis/site/v2/sports/golf/${lg}/scoreboard?dates=${date}`).then(r => {if(!r.ok) throw Error('HTTP '+r.status); return r.json();}) : await api(key, date), ev = (j.events || [])[0];
    const cal = ((j.leagues || [])[0] || {}).calendar || [];
    cal.forEach(c => { const u = sourceImage(c); if(u) eventImages.set(c.label, u); });
    if(ev && sourceImage(ev)) eventImages.set(ev.name, sourceImage(ev));
    if(ev && thumb(ev)) eventThumbs.set(ev.name,thumb(ev));
    if(ev){ const h=ev.competitions?.[0]?.highlights?.[0]||ev.highlights?.[0]; const u=imageURL(h?.thumbnail)||imageURL(h?.images?.[0]); if(u)eventThumbs.set(ev.name,u); }
    if (!ev) return { calendar: cal };
    const comp = (ev.competitions || [])[0] || {}, cst = comp.status || {}, st = (ev.status && ev.status.type) || cst.type || {};
    const round = cst.period || Math.max(0, ...(comp.competitors || []).map(c => (c.linescores || []).filter(l => l.value).length));
    const players = (comp.competitors || []).map(c => {
      const a = c.athlete || {}, rounds = (c.linescores || []).map(l => ({
        r: l.period, strokes: l.value || null, rel: l.displayValue || '',
        holes: (l.linescores || l.holes || []).map(h => ({ h: Number(h.period), s: h.value, rel: num(h.scoreType && h.scoreType.displayValue) })),
      }));
      const cur = rounds.find(x => x.r === round);
      return { id: String(c.id || ''), order: c.order || 999, name: a.shortName || a.displayName || '', full: a.displayName || a.fullName || '',
        photo: sourceImage(a), flag: (a.flag && a.flag.href) || '', country: (a.flag && a.flag.alt) || '', total: c.score || '', tv: num(c.score),
        today: cur && cur.rel ? cur.rel : '-', rounds };
    }).sort((a, b) => a.order - b.order);
    players.forEach(p => {   // 공동 순위
      const same = players.filter(q => q.tv != null && q.tv === p.tv).length, first = players.findIndex(q => q.tv === p.tv);
      p.pos = p.tv == null ? '-' : (same > 1 ? 'T' : '') + (first + 1);
    });
    const state = st.state || (cst.type && cst.type.state) || (new Date(ev.endDate) < new Date() ? 'post' : 'pre');
    return { id: ev.id, name: ev.name, start: new Date(ev.date), end: new Date(ev.endDate), state, round, players, course:eventMeta(ev).course, calendar: cal, lg, snapshot: !!j.snapshot };
  };
  // ---------- KPGA 공식 데이터 (api.kpga.co.kr, KPGA 투어 tourId 11) ----------
  const KP = 'https://api.kpga.co.kr';
  const kj = async (path) => { const r = await fetch(KP + path); if (!r.ok) throw new Error('HTTP ' + r.status); const t = await r.text(); return t ? JSON.parse(t) : null; };
  const d8 = (x) => { const a=String(x||'').match(/^(\d{4})[-.]?(\d{2})[-.]?(\d{2})/); return a ? new Date(+a[1],+a[2]-1,+a[3]) : null; };
  const sgn = (v) => (v == null || v === '' ? '' : +v === 0 ? 'E' : (+v > 0 ? '+' : '') + (+v));
  SL.kpga = {
    games: async (year) => (await api("KPGA", year)) || [],
    board: async (gameId) => {
      const g = gameId ? await kj(`/game/${gameId}?`) : await kj('/game/onLiveLeaderboardGame?');
      if (!g || !g.gameId) return null;
      if(sourceImage(g)) eventImages.set(g.gameName, sourceImage(g));
      const cr = await kj(`/game/course-round?gameId=${g.gameId}`), course = (cr && cr.courseList || [])[0];
      if (!course) return null;
      const lb = await kj(`/leaderboard/game/${g.gameId}/${course.regionGroupCourseId}?`) || {};
      const rl = (cr.roundList || []), round = +(lb.roundNo || (rl.filter(r => r.roundState === '3' || r.currentRoundYn === 'Y').pop() || {}).roundNo || 1);
      const players = (lb.scores || []).map((x, i) => {
        const dq = x.exceptionTypeNm || (x.gameGiveupYn === 'Y' ? '기권' : '');
        const rounds = [1, 2, 3, 4].map(r => ({ r, strokes: x[`rnd${r}SumPar`] && +x[`rnd${r}SumPar`] ? +x[`rnd${r}SumPar`] : null, rel: '', holes: null }));
        return { id: x.memberId, photo: sourceImage(x), order: i, name: x.krName || x.userName || '', full: x.userName || x.krName || '',
          en: [x.enFirstName, x.enLastName].filter(Boolean).join(' '), flag: '', country: x.nationCode || '', nat: x.nationCode || '',
          total: dq ? dq : sgn(x.accuSumUnderpar), tv: dq ? null : (x.accuSumUnderpar === '' || x.accuSumUnderpar == null ? null : +x.accuSumUnderpar),
          today: dq ? '-' : sgn(x.udparSumTot) || '-', thru: x.nowHole || '', rank: x.roundRanking, rounds };
      });
      // 순위: API 순위를 쓰고, 같은 점수가 여럿이면 T 표시
      players.forEach(p => {
        if (p.tv == null) { p.pos = p.total || '-'; return; }
        const same = players.filter(q => q.tv === p.tv).length, first = players.findIndex(q => q.tv === p.tv);
        p.pos = (same > 1 ? 'T' : '') + (p.rank || first + 1);
      });
      const state = g.gameOpenStatus === 'after' || g.isGameEnding === 'Y' ? 'post' : g.gameOpenStatus === 'ing' ? 'in' : 'pre';
      return { src: 'kpga', id: g.gameId, name: g.gameName, start: d8(g.gameOpenDate), end: d8(g.gameCloseDate), state, round, players,
        course: g.gameCourseName || course.golfclubName, gid: g.gameId };
    },
    // 홀별 점수 (라운드 하나)
    holes: async (gameId, round, memberId) => {
      const d = await kj(`/leaderboard/detail/game/${gameId}/round/${round}/member/${memberId}?`), gp = d && d.gamePoint;
      if (!gp) return null;
      const holes = Array.from({ length: 18 }, (_, i) => {
        const s = gp[`score${i + 1}`], par = gp[`holePar${i + 1}`];
        return { h: i + 1, s: s ? +s : null, rel: s && par ? +s - +par : null, par: par ? +par : null };
      });
      return { holes, stats: d.averageRecord || null };
    },
    player: async (memberId) => {
      const [a, g, res] = await Promise.all([kj(`/association/player/${memberId}?`), kj(`/player/genesisGrade?tourId=11&memberId=${memberId}`).catch(() => null),
        kj(`/player/gameResult?tourId=11&memberId=${memberId}&gameType=M&year=${new Date().getFullYear()}`).catch(() => null)]);
      return { a, g, res };
    },
  };

  // 사용자가 직접 넣는 이미지 (대회 마크·선수 사진) — 이 기기 브라우저에만 저장, 저장소(GitHub)에는 올라가지 않음
  const IMG = 'sl-tour-img:';
  const imgKey = (kind, id) => IMG + kind + ':' + String(id).toLowerCase().replace(/\s+/g, ' ').trim();
  const getImg = (kind, id) => { try { return localStorage.getItem(imgKey(kind, id)); } catch (e) { return null; } };
  const pickImg = (kind, id, done) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return;
      const im = new Image(); im.onload = () => {
        const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
        const k = Math.min(S / im.width, S / im.height), w = im.width * k, h = im.height * k;
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); x.drawImage(im, (S - w) / 2, (S - h) / 2, w, h);
        try { localStorage.setItem(imgKey(kind, id), c.toDataURL('image/jpeg', 0.85)); SL.toast('이미지를 넣었어요 (이 기기에만 저장)'); } catch (e) { SL.toast('저장 공간이 부족해요'); }
        URL.revokeObjectURL(im.src); done && done();
      };
      im.src = URL.createObjectURL(f);
    };
    inp.click();
  };
  const delImg = (kind, id) => { try { localStorage.removeItem(imgKey(kind, id)); } catch (e) {} };

  SL.athlete = async (lg, id) => {
    const r = await fetch(`https://site.web.api.espn.com/apis/common/v3/sports/golf/${lg}/athletes/${encodeURIComponent(id)}`);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return (await r.json()).athlete || null;
  };
  // 언더 빨강 · 오버 파랑 · 이븐 흰색
  const sc = (x) => { const v = num(x); return v == null || isNaN(v) ? '' : v < 0 ? 'under' : v > 0 ? 'over' : 'even'; };
  const ymd = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

  const HAS_LIVE = (k) => !!ESPN[k] || k === 'KPGA';

  SL.route('tour', (view, params) => {
    let key = params.t && SL.TOURS[params.t] ? params.t : (SL.settings.tour || 'PGA'), filter = 'all', tab = 'all';
    let season = '2026', schedules = {}, live = {}, picked = null, timer = null, showAll = false;
    view.innerHTML = `${SL.pageHead('대회 LIVE')}
      <div class="seg light" id="tours">${Object.keys(SL.TOURS).map(t => `<button data-t="${t}">${t}</button>`).join('')}</div>
      <div id="tlive"></div><div id="tbody"></div>`;
    const body = SL.$('#tbody', view), liveEl = SL.$('#tlive', view);
    const L = () => (picked && picked.key === key ? picked.data : live[key]);

    const hero = (o) => `<div class="thero" data-title="${SL.esc(o.title)}" ${o.ev ? `data-ev="${o.ev}"` : ''}>
        <svg class="thbg" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2a3a"/><stop offset="1" stop-color="#0d1410"/></linearGradient>
          <linearGradient id="fw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f7d32"/><stop offset="1" stop-color="#1d4019"/></linearGradient></defs>
          <rect width="400" height="200" fill="url(#sky)"/><path d="M0 120 Q80 95 170 108 T400 100 V200 H0Z" fill="#17301a"/>
          <path d="M0 150 Q120 118 230 128 T400 122 V200 H0Z" fill="url(#fw)"/><ellipse cx="290" cy="128" rx="46" ry="9" fill="#5fae47" opacity=".9"/>
          <path d="M296 126 V92" stroke="#eee" stroke-width="1.6"/><path d="M296 92 l14 5 -14 5Z" fill="#C6FF00"/></svg>
        ${eventThumbs.get(o.title) ? `<img class="tour-thumb" src="${SL.esc(eventThumbs.get(o.title))}" alt="" onerror="this.remove()">` : ""}<div class="thshade"></div>
        <div class="thtop"><span class="thtour">${SL.TOURS[key].name.replace(' 투어', ' TOUR')}</span>${o.badge || ''}</div>
        <div class="thinfo">${o.title ? `<button class="thmark" data-mark="${SL.esc(o.title)}" aria-label="대회 마크 이미지">${emblem(o.title)}</button>` : ''}<div><b>${SL.esc(o.title)}</b><span>${SL.esc(o.sub)}</span></div></div>
        <a class="thplay" href="${o.play}" target="_blank" rel="noopener" aria-label="영상 보기">${SL.icon('play')}</a></div>`;

    // 선수 동그라미: 직접 넣은 사진 > 국기 > 국가코드
    const avatar = (p, size) => {
      const im = getImg('pl', `${key}:${p.id}`) || p.photo || (ESPN[key] && /^\d+$/.test(p.id) ? `https://a.espncdn.com/i/headshots/golf/players/full/${p.id}.png` : '');
      return `<span class="av ${size}" style="position:relative"><span aria-label="기본 선수 이미지">●</span>${im ? `<img class="player-photo" src="${SL.esc(im)}" alt="${SL.esc(p.name)}" loading="lazy" onerror="this.remove()">` : ''}</span>`;
    };
    const row = (p, favs, isLive) => `<div class="lbr" data-pl="${SL.esc(p.id)}">
        <button class="pstar ${favs.includes(p.id) ? 'on' : ''}" data-pfav="${SL.esc(p.id)}" aria-label="관심 선수">★</button>
        <span class="ps">${SL.esc(p.pos)}</span>
        <span class="pl">${avatar(p, 'sm')}<b>${SL.esc(p.name)}</b>${p.thru && p.thru !== 'F' ? `<em class="thru">${SL.esc(p.thru)}H</em>` : ''}</span>
        <span class="pill ${sc(p.total)}">${SL.esc(p.total || '-')}</span><span class="sc ${sc(p.today)}">${SL.esc(p.today)}</span></div>`;

    const renderLive = () => {
      markTour = key;
      const T = SL.TOURS[key], D = season === "2026" || picked ? L() : null, d0 = day0(new Date());
      const evs = (Array.isArray(schedules[key+season]) ? schedules[key+season] : []).map(c=>({id:c.gid,n:c.label,st:c.startDate,en:c.endDate,c:c.course||''}));
      const next = evs.find(e => status(e, d0) === 'live') || evs.find(e => status(e, d0) === 'up') || evs[evs.length-1];
      let h = picked && picked.key === key ? `<button class="btn sm" id="backlive" style="margin-top:12px">‹ 현재 대회로</button>` : '';
      if (D && D.players && D.players.length && D.state !== 'pre') {
        const isLive = D.state === 'in', favs = getL(LS.pl);
        h += hero({ title: D.name, sub: (isLive ? `Round ${D.round}` : `최종 결과 · ${fmtD(D.start)} ~ ${fmtD(D.end)}`) + (D.course ? ` · ${D.course}` : ''),
          badge: D.snapshot ? '<span class="donebadge">저장 기록</span>' : isLive ? '<span class="livebadge">● LIVE</span>' : '<span class="donebadge">종료</span>', play: yt(`${D.name} ${D.start.getFullYear()} ${isLive ? 'live' : 'highlights'}`) });
        const mine = D.players.filter(p => favs.includes(p.id)), list = showAll ? D.players : D.players.slice(0, 10);
        const headRow = `<div class="lbh"><span></span><span>순위</span><span>선수</span><span>합계</span><span>${isLive ? '오늘' : `R${D.round}`}</span></div>`;
        h += `<div class="row" style="justify-content:space-between;margin:20px 2px 8px"><b style="font-size:16px">리더보드</b><span class="tiny muted">${D.snapshot ? '저장된 기록' : '조회 시점 기록'} 선수를 누르면 스코어카드</span></div>
          <div class="lbt">${headRow}
            ${mine.length ? `<div class="lbsec">My Leaderboard</div>${mine.map(p => row(p, favs, isLive)).join('')}<div class="lbsec">Full Leaderboard</div>` : ''}
            ${list.map(p => row(p, favs, isLive)).join('')}</div>
          ${D.players.length > 10 ? `<button class="btn sm block" id="lball" style="margin-top:8px">${showAll ? '접기' : `전체 ${D.players.length}명 보기`}</button>` : ''}
          <p class="tiny dim" style="margin-top:6px">★ 누른 선수는 맨 위에 고정돼요</p>`;
      } else if (next) {
        const isLive = status(next, d0) === 'live', dd = Math.round((next.st - d0) / DAY);
        h += hero({ ev: next.id, title: next.n, sub: `${fmtD(next.st)} ~ ${fmtD(next.en)} · ${next.c}`,
          badge: isLive ? '<span class="livebadge">● LIVE</span>' : dd<0 ? '<span class="donebadge">종료</span>' : `<span class="ddbadge">D-${dd}</span>`, play: yt(`${next.n.replace(/\s*\(.*\)$/, '')} highlights`) });
        h += `<div class="lbempty">${HAS_LIVE(key) ? (D === undefined ? '리더보드 불러오는 중…' : D === false ? '리더보드를 불러오지 못했어요. 잠시 후 다시 열어 주세요.' : '대회가 시작되면 여기에 리더보드가 나와요.') : `${T.name} 리더보드는 아직 지원하지 않아요.`}</div>`;
      } else if (!T.events.length) {
        h += hero({ title: '', sub: '', badge: '', play: yt(`${T.name} highlights`) }).replace('<div class="thinfo">', `<div class="thinfo"><div><b>${season} ${T.name}</b><span>일정 및 경기 결과는 아래에서 확인</span></div>`);
        if (HAS_LIVE(key)) h += `<div class="lbempty">${D === undefined ? '리더보드 불러오는 중…' : D === false ? '리더보드를 불러오지 못했어요' : '진행 중인 대회가 없어요'}</div>`;
      }
      liveEl.innerHTML = h;
      const card = liveEl.querySelector('.thero[data-title]');
      const title = card?.dataset.title;
      const year = String((title && D && D.name === title && D.start instanceof Date && !isNaN(D.start) ? D.start.getFullYear() : next?.st?.getFullYear()) || season);
      if(title) videoLookup(key,title,year).then(v=>{
        if(!v || !card.isConnected || !/^[\w-]{11}$/.test(v.id)) return;
        const base = `https://i.ytimg.com/vi/${v.id}/`;
        const candidates = [...new Set([base+'maxresdefault.jpg', base+'sddefault.jpg', base+'hqdefault.jpg', imageURL(v.thumb)].filter(Boolean))];
        const tryImage = (i) => {
          if (!card.isConnected || i >= candidates.length) return;
          const img = document.createElement('img');
          img.className = 'tour-thumb'; img.alt = '대회 영상 썸네일';
          img.onerror = () => tryImage(i+1);
          img.onload = () => {
            if (!card.isConnected) return;
            // YouTube can return a tiny placeholder with HTTP 200.
            if (img.naturalWidth < 320 || img.naturalHeight < 180) return tryImage(i+1);
            card.querySelector('.tour-thumb')?.remove();
            card.insertBefore(img, card.querySelector('.thshade'));
            const play = card.querySelector('.thplay');
            if (play) play.href = 'https://www.youtube.com/watch?v='+v.id;
          };
          img.src = candidates[i];
        };
        tryImage(0);
      });
    };

    const renderList = () => {
      markTour = key;
      SL.$$('#tours button', view).forEach(b => b.classList.toggle('on', b.dataset.t === key));
      const T = SL.TOURS[key], now = day0(new Date()), fv = getL(LS.ev);
      const list = schedules[key + season];
      body.innerHTML = `<div class="utabs" id="utab"><button data-u="all" class="${tab==='all'?'on':''}">전체</button><button data-u="up" class="${tab==='up'?'on':''}">예정</button><button data-u="done" class="${tab==='done'?'on':''}">완료</button></div>` + (list === undefined ? '<div class="lbempty">일정 불러오는 중…</div>' : list === false ? '<div class="lbempty">일정 요청 실패 · 잠시 후 다시 열어 주세요.</div>' : (() => {
        const shown = list.filter(c => tab === 'all' || (tab === 'done' ? c.endDate < now : c.endDate >= now));
        return `<p class="small muted">${season} ${key} · ${shown.length}개 대회</p>` + (shown.length ? shown.map(c => `<article class="schedule-row" ${c.endDate < now && key!=='KLPGA' ? `data-done="${SL.esc(ESPN[key] ? ymd(c.startDate) : c.gid || ymd(c.startDate))}"` : ''}><div class="schedule-info"><span class="schedule-date">${fmtD(c.startDate)} – ${fmtD(c.endDate)}</span><b>${SL.esc(c.label)}${c.endDate < now && key!=='KLPGA'?' ›':''}</b><span>${SL.esc(c.course || '')}</span>${c.location?`<span>${SL.esc(c.location)}</span>`:''}${key==='KLPGA'?`<a href="${T.site}" target="_blank" rel="noopener">공식 경기 결과 ↗</a>`:''}</div><div class="schedule-logo">${emblem(c.label)}</div><div class="schedule-results"><div><small>PURSE</small><strong>${Number(c.prize)>0? (ESPN[key]?'$':'₩')+Number(c.prize).toLocaleString():'—'}</strong></div><div><small>WINNER</small><strong>${SL.esc(c.winner||'—')}</strong>${c.winnerPrize?`<span class="wprize">$${Number(c.winnerPrize).toLocaleString()}</span>`:''}</div></div></article>`).join('') : '<div class="lbempty">해당 시즌에 표시할 대회가 없어요.</div>') + `<a class="btn block" href="${T.site}" target="_blank" rel="noopener">공식 사이트</a>`;
      })());

    };
    const render = () => { renderLive(); renderList(); };

    const loadLive = async () => {
      const k = key, y = season, cacheKey = k+y;
      try {
        let j = await api(k,y);
        if(ESPN[k] && !j.leagues?.[0]?.calendar?.length) j=await api(k);
        let cal;
        const raw = Array.isArray(j) ? j : (j.gameList || j.data || j.leagues?.[0]?.calendar || []);
        raw.forEach(g=>{const n=g.gameName||g.gameTitle||g.label||g.enName; if(thumb(g)) eventThumbs.set(n,thumb(g)); const u=[g.imageGameLogo,g.gameLogoUrl,g.gameLogo,g.logo,g.logos?.[0]].map(imageURL).find(Boolean); if(u) eventImages.set(g.gameName||g.gameTitle||g.label||g.enName,u);});
        if(k==='KPGA') cal = (Array.isArray(j)?j:(j.gameList||j.data||[])).filter(g=>g.gameCancelYn!=='Y').map(g=>({gid:g.gameId,label:g.gameName||g.enName,startDate:d8(g.gameOpenDate),endDate:d8(g.gameCloseDate),winner:g.winnerName||g.winnerEnName,winnerPhoto:sourceImage({winnerImg:g.winnerImg,imageProfile:g.winnerImage,imageMember:g.winnerImageMember}),course:g.gameCourseName||g.gameCourseEnName,prize:g.gamePrize}));
        else if(k==='KLPGA') cal = (j.gameList||[]).map(g=>({gid:g.gameCode,label:g.gameTitle||g.gameEngTitle,startDate:d8(g.startDate),endDate:d8(g.endDate),winner:g.winnerName,winnerPhoto:sourceImage({winnerImg:g.winnerImg}),course:g.courseText,prize:g.prizeMoney}));
        else { const saved=window.SL_TOUR_SNAPSHOT?.[ESPN[k]]; const calendar=[...(saved?.leagues?.[0]?.calendar||[]),...(j.leagues?.[0]?.calendar||[])]; const unique=new Map(calendar.map(g=>[g.id,g])); const events=[...(saved?.events||[]),...(j.events||[])]; cal=[...unique.values()].map(g=>({gid:g.id,label:g.label,startDate:new Date(g.startDate),endDate:new Date(g.endDate),...eventMeta(events.findLast(e=>e.id===g.id)||{})})); }
        schedules[cacheKey] = cal.filter(c=>c.startDate && c.endDate && c.startDate.getFullYear()===Number(y)).sort((a,b)=>a.startDate-b.startDate);
      } catch(e) { schedules[cacheKey]=false; }
      if(k===key && y===season) render();
      if(ESPN[k] && Array.isArray(schedules[cacheKey])) {
        const rows=schedules[cacheKey]; let i=0;
        Promise.all(Array.from({length:4},async()=>{while(i<rows.length){const c=rows[i++];const e=await eventDetail(ESPN[k],c.gid);if(!e)continue;const m=eventMeta(e);for(const f of Object.keys(m))if(m[f] && (f!=="prize"||Number.isFinite(Number(m[f]))))c[f]=m[f];if(!c.winner && c.endDate<day0(new Date())){const w=await winnerOf(e);if(w){c.winner=w.name;if(w.prize)c.winnerPrize=w.prize;}}const logo=logoFields(e);if(logo)eventImages.set(c.label,logo);const t=thumb(e);if(t)eventThumbs.set(c.label,t);if(k===key&&y===season)renderList();}})).catch(()=>{});
      }
      try { if(k==='KPGA') live[k]=await SL.kpga.board(); else if(ESPN[k]) live[k]=await SL.tourLive(k); else live[k]=null; } catch(e) {live[k]=false;}
      if(k===key && y===season) render();
      if(k==='KPGA' && live[k]?.players) hydratePhotos(live[k]);
    };
    const hydratePhotos = async (board) => {
      const queue=board.players.filter(p=>!p.photo); let i=0;
      await Promise.all(Array.from({length:4},async()=>{while(i<queue.length){const p=queue[i++];try{const a=await kj(`/association/player/${encodeURIComponent(p.id)}?`);p.photo=sourceImage(a?.member)||sourceImage(a?.player)||sourceImage(a?.data?.member)||sourceImage(a?.data)||sourceImage(a);if(p.photo && key==='KPGA' && L()===board) renderLive();}catch{}}}));
    };
    const openDone = async (date) => {
      const k = key; picked = { key: k, data: undefined }; renderLive(); window.scrollTo({ top: 0, behavior: 'smooth' });
      try { picked.data = k === 'KPGA' ? await SL.kpga.board(date) : await SL.tourLive(k, date); } catch (e) { picked.data = false; SL.toast('대회 결과를 불러오지 못했어요'); }
      showAll = false; renderLive(); if(k==='KPGA' && picked?.data?.players) hydratePhotos(picked.data);
    };

    // ---------- 선수 상세: 스코어카드(라운드·홀별) + 프로필 ----------
    const holeCell = (h) => {
      if (!h || h.s == null) return '<td></td>';
      const r = h.rel, cls = r == null ? '' : r <= -2 ? 'eagle' : r === -1 ? 'birdie' : r === 1 ? 'bogey' : r >= 2 ? 'dbogey' : '';
      return `<td><span class="hs ${cls}">${h.s}</span></td>`;
    };
    const card = (rd) => {
      const hs = Array.from({ length: 18 }, (_, i) => rd.holes.find(h => h.h === i + 1));
      const par = hs.map(h => (h && h.s != null && h.rel != null ? h.s - h.rel : null));
      const sum = (a, b) => { const v = hs.slice(a, b).filter(Boolean).map(h => h.s); return v.length ? v.reduce((x, y) => x + y, 0) : ''; };
      const psum = (a, b) => { const v = par.slice(a, b).filter(x => x != null); return v.length === b - a ? v.reduce((x, y) => x + y, 0) : ''; };
      const half = (a, b, lab) => `<table class="scard"><tr class="hh"><th>HOLE</th>${hs.slice(a, b).map((_, i) => `<th>${a + i + 1}</th>`).join('')}<th>${lab}</th></tr>
        <tr class="pp"><th>PAR</th>${par.slice(a, b).map(p => `<td>${p ?? ''}</td>`).join('')}<td>${psum(a, b)}</td></tr>
        <tr><th>R${rd.r}</th>${hs.slice(a, b).map(holeCell).join('')}<td><b>${sum(a, b)}</b></td></tr></table>`;
      return half(0, 9, 'OUT') + half(9, 18, 'IN') + `<div class="small muted" style="margin-top:8px">합계 ${rd.strokes || sum(0, 18)}타 (${SL.esc(rd.rel || '-')})</div>
        <div class="legend"><i class="hs eagle">3</i>이글 <i class="hs birdie">3</i>버디 <i class="hs bogey">5</i>보기 <i class="hs dbogey">6</i>더블+</div>`;
    };
    const openPlayer = (pid) => {
      const D = L(); if (!D || !D.players) return;
      const p = D.players.find(x => x.id === pid); if (!p) return;
      const isK = D.src === 'kpga';
      const has = (r) => r && (!!r.strokes || (r.holes && r.holes.some(h => h.s != null))); 
      const played = p.rounds.filter(has);
      let rsel = played.length ? played[played.length - 1].r : 1, ptab = 'card', prof = null, loading = false;
      SL.sheet(`<div id="pp"></div>`, (sh) => {
        const root = SL.$('#pp', sh);
        const draw = () => {
          const favs = getL(LS.pl), rd = p.rounds.find(r => r.r === rsel), myImg = getImg('pl', `${key}:${p.id}`);
          root.innerHTML = `<div class="phead">
              <button class="pavbtn" data-photo="1" aria-label="선수 사진">${avatar(p, 'lg')}<span class="pcam">${SL.icon('camera')}</span></button>
              <div style="flex:1;min-width:0"><b class="pn">${SL.esc(p.full || p.name)}</b><span class="small muted">${SL.esc(p.en || p.country)} · ${SL.esc(D.name)}</span>
                <div class="row" style="gap:8px;margin-top:6px"><span class="small">${SL.esc(p.pos)}${/^T?\d+$/.test(p.pos) ? '위' : ''}</span><span class="pill ${sc(p.total)}">${SL.esc(p.total || '-')}</span>${p.thru ? `<span class="small muted">Thru ${SL.esc(p.thru)}</span>` : ''}</div></div>
              <button class="pstar big ${favs.includes(p.id) ? 'on' : ''}" data-pfav="${SL.esc(p.id)}">★</button></div>
            ${myImg ? '<button class="tiny dim" data-photodel="1" style="background:none;border:0;margin-top:4px;padding:0">넣은 사진 지우기</button>' : ''}
            <div class="utabs" style="margin-top:12px"><button data-pt="card" class="${ptab === 'card' ? 'on' : ''}">스코어카드</button><button data-pt="prof" class="${ptab === 'prof' ? 'on' : ''}">선수 프로필</button></div>
            <div id="ppb" style="margin-top:12px"></div>`;
          const b = SL.$('#ppb', root);
          if (ptab === 'card') {
            const rbar = `<div class="rbtns">${[1, 2, 3, 4].map(r => `<button data-r="${r}" class="${r === rsel ? 'on' : ''}" ${has(p.rounds.find(x => x.r === r)) ? '' : 'disabled'}>${r}R</button>`).join('')}
              <span class="small muted" style="margin-left:auto">${p.rounds.map(r => r.strokes ? `R${r.r} ${r.strokes}` : '').filter(Boolean).join(' · ')}</span></div>`;
            if (isK && rd && rd.strokes && rd.holes == null) {
              b.innerHTML = rbar + '<div class="lbempty">홀별 기록 불러오는 중…</div>';
              if (!loading) { loading = true; SL.kpga.holes(D.id, rsel, p.id).then(x => { rd.holes = x ? x.holes : []; rd.stats = x && x.stats; const t = rd.holes.reduce((a, h) => a + (h.rel || 0), 0); rd.rel = sgn(t); })
                .catch(() => { rd.holes = []; }).finally(() => { loading = false; draw(); }); }
              return;
            }
            const st = rd && rd.stats;
            b.innerHTML = rbar + (rd && rd.holes && rd.holes.length ? `<div class="scwrap">${card(rd)}</div>` : '<div class="lbempty">이 라운드 홀별 기록이 없어요</div>')
              + (st ? `<div class="grid3" style="margin-top:10px"><div class="card st"><span class="tiny muted">페어웨이 안착</span><b>${(+st.fairwayRate).toFixed(1)}%</b></div>
                  <div class="card st"><span class="tiny muted">그린 적중</span><b>${(+st.greenInRate).toFixed(1)}%</b></div><div class="card st"><span class="tiny muted">평균 퍼트</span><b>${(+st.avgPuttRate).toFixed(2)}</b></div></div>` : '');
          } else {
            if (prof === null) { b.innerHTML = '<div class="lbempty">프로필 불러오는 중…</div>';
              (isK ? SL.kpga.player(p.id) : SL.athlete(D.lg, p.id)).then(a => { prof = a || false; const photo = sourceImage(isK ? a && a.a && a.a.member : a); if(photo) { p.photo = photo; renderLive(); } if (ptab === 'prof') draw(); }).catch(() => { prof = false; if (ptab === 'prof') draw(); }); return; }
            if (!prof) { b.innerHTML = '<div class="lbempty">프로필을 불러오지 못했어요</div>'; return; }
            b.innerHTML = isK ? kpgaProfile(prof, p) : espnProfile(prof);
          }
        };
        root.addEventListener('click', e => {
          const r = e.target.closest('[data-r]'); if (r && !r.disabled) { rsel = +r.dataset.r; draw(); return; }
          const t = e.target.closest('[data-pt]'); if (t) { ptab = t.dataset.pt; draw(); return; }
          const f = e.target.closest('[data-pfav]'); if (f) { togglePl(f.dataset.pfav); draw(); return; }
          if (e.target.closest('[data-photo]')) { pickImg('pl', `${key}:${p.id}`, () => { draw(); renderLive(); }); return; }
          if (e.target.closest('[data-photodel]')) { delImg('pl', `${key}:${p.id}`); draw(); renderLive(); }
        });
        draw();
      });
    };
    const infoRows = (rows) => `<div class="card">${rows.filter(r => r[1]).map(([k, v]) => `<div class="list-row"><span>${k}</span><b>${SL.esc(String(v))}</b></div>`).join('')}</div>`;
    const espnProfile = (a) => {
      const stats = (a.statsSummary && a.statsSummary.statistics) || [];
      const SN = { scoringAverage: '평균 타수', amount: '시즌 상금', cupPoints: '포인트', cupRank: '포인트 순위' };
      return infoRows([['국적', a.citizenship], ['나이', a.age ? `${a.age}세 (${a.displayDOB || ''})` : ''], ['출생지', a.displayBirthPlace], ['키 / 몸무게', [a.displayHeight, a.displayWeight].filter(Boolean).join(' / ')],
          ['스윙', a.hand && a.hand.displayValue === 'Left' ? '왼손' : a.hand ? '오른손' : ''], ['프로 전향', a.turnedPro], ['투어 데뷔', a.debutYear], ['대학', a.college && a.college.name]])
        + (stats.length ? `<div class="small muted" style="margin:14px 2px 6px">${SL.esc((a.statsSummary.displayName || '').replace('season stats', '시즌 기록'))}</div>
          <div class="grid3">${stats.map(s => `<div class="card st"><span class="tiny muted">${SN[s.name] || s.displayName || s.name}</span><b>${SL.esc(s.displayValue)}</b>${s.rank ? `<span class="tiny dim">${s.rank}위</span>` : ''}</div>`).join('')}</div>` : '')
        + profBtns(a.displayName) + '<p class="tiny dim" style="margin-top:8px">프로필: ESPN 공개 데이터</p>';
    };
    const kpgaProfile = (x, p) => {
      const m = (x.a && x.a.member) || {}, c = (x.a && x.a.chart) || {}, g = x.g || {}, res = Array.isArray(x.res) ? x.res : [];
      const dob = m.profileDob ? `${m.profileDob.slice(0, 4)}.${m.profileDob.slice(4, 6)}.${m.profileDob.slice(6, 8)}` : '';
      const age = m.profileDob ? new Date().getFullYear() - +m.profileDob.slice(0, 4) - (new Date() < new Date(new Date().getFullYear(), +m.profileDob.slice(4, 6) - 1, +m.profileDob.slice(6, 8)) ? 1 : 0) : '';
      const ST = [['평균 타수', c.avgStroke && (+c.avgStroke).toFixed(2), c.avgStrokeRank], ['드라이브 거리', c.driveDistance && (+c.driveDistance).toFixed(1) + 'yd', c.driveDistanceRank],
        ['페어웨이 안착', c.fairway && (+c.fairway).toFixed(1) + '%', c.fairwayRank], ['그린 적중', c.green && (+c.green).toFixed(1) + '%', c.greenRank],
        ['평균 퍼트', c.avgPutting && (+c.avgPutting).toFixed(2), c.avgPuttingRank], ['라운드당 버디', c.avgBirdy && (+c.avgBirdy).toFixed(2), c.avgBirdyRank]].filter(r => r[1]);
      return infoRows([['국적', m.nationCodeValue], ['영문', m.enName && m.enName.replace(/\s+/g, ' ')], ['나이', age ? `${age}세 (${dob})` : ''], ['출신', m.profileHome],
          ['키 / 몸무게', m.profileHeight ? `${m.profileHeight}cm / ${m.profileWeight}kg` : ''], ['투어 입회', m.tourProAdmissionDate], ['데뷔', m.debut], ['KPGA 투어 우승', m.winCnt != null ? `${m.winCnt}회` : ''], ['사용 볼', [m.mgBallName, m.mgBallSe].filter(Boolean).join(' ')]])
        + `<div class="grid3" style="margin-top:10px">${[['제네시스 포인트', g.genesisPoint && Math.round(g.genesisPoint.point).toLocaleString(), g.genesisPoint && g.genesisPoint.rank],
            ['상금', g.genesisPrize && g.genesisPrize.amt ? Math.round(g.genesisPrize.amt / 1e4).toLocaleString() + '만원' : '', g.genesisPrize && g.genesisPrize.rank]].filter(r => r[1])
            .map(([k, v, r]) => `<div class="card st"><span class="tiny muted">${k}</span><b>${v}</b>${r ? `<span class="tiny dim">${r}위</span>` : ''}</div>`).join('')}</div>`
        + (ST.length ? `<div class="small muted" style="margin:14px 2px 6px">시즌 기록</div><div class="grid3">${ST.map(([k, v, r]) => `<div class="card st"><span class="tiny muted">${k}</span><b>${v}</b>${r ? `<span class="tiny dim">${r}위</span>` : ''}</div>`).join('')}</div>` : '')
        + (res.length ? `<div class="small muted" style="margin:14px 2px 6px">${new Date().getFullYear()} 대회 기록</div><div class="card" style="padding:4px 14px">${res.slice(0, 12).map(r => `<div class="list-row"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${SL.esc(r.gameName)}</span><b style="margin-left:8px">${SL.esc(r.gameTieRanking || '-')}</b><span class="sc ${sc(sgn(r.gameUnderPar))}" style="width:40px;text-align:right">${SL.esc(sgn(r.gameUnderPar) || '-')}</span></div>`).join('')}</div>` : '')
        + profBtns(m.enName || p.name) + '<p class="tiny dim" style="margin-top:8px">프로필·기록: KPGA 공식 데이터</p>';
    };
    const profBtns = (name) => `<div class="grid2" style="margin-top:12px"><a class="btn sm" href="${yt(`${name} 골프 스윙`)}" target="_blank" rel="noopener">${SL.icon('youtube')}스윙 영상</a><a class="btn sm" href="#/compare">내 스윙과 비교</a></div>`;
    const togglePl = (id) => { const l = getL(LS.pl), i = l.indexOf(id); if (i >= 0) l.splice(i, 1); else l.push(id); setL(LS.pl, l); SL.toast(i >= 0 ? '관심 선수에서 뺐어요' : '관심 선수로 추가했어요 — 리더보드 맨 위에 고정돼요'); renderLive(); };

    const detail = (id) => {
      const e = expand(key).find(x => x.id === id); if (!e) return;
      const T = SL.TOURS[key];
      SL.sheet(`<div class="row" style="gap:12px;align-items:center">${emblem(e.n, e.tag)}<h3 style="margin:0">${SL.esc(e.n)}</h3></div>
        <div class="card" style="margin-top:12px">
          <div class="list-row"><span>일정</span><b>${fmtD(e.st)} ~ ${fmtD(e.en)}</b></div>
          <div class="list-row"><span>코스</span><b style="text-align:right">${SL.esc(e.c)}</b></div>
          <div class="list-row"><span>장소</span><b>${SL.esc(e.l)}</b></div>
          ${e.tag ? `<div class="list-row"><span>구분</span><b>${SL.TOUR_TAGS[e.tag]}</b></div>` : ''}
          ${e.purse ? `<div class="list-row"><span>총상금</span><b>${money(e.purse, T.cur)}</b></div>` : ''}</div>
        <div class="grid2" style="margin-top:12px"><a class="btn sm" href="${T.site}" target="_blank" rel="noopener">공식 일정 보기</a>
          <a class="btn sm" href="${yt(`${e.n.replace(/\s*\(.*\)$/, '')} highlights`)}" target="_blank" rel="noopener">${SL.icon('youtube')}하이라이트</a></div>
        <button class="btn sm block" style="margin-top:10px" id="dimg">${getImg('ev', e.n.replace(/\s*\(.*\)$/, '')) ? '대회 마크 이미지 바꾸기' : '대회 마크 이미지 넣기 (이 기기에만 저장)'}</button>
        <button class="btn primary block" style="margin-top:10px" id="dfav">${getL(LS.ev).includes(id) ? '관심 대회에서 빼기' : '★ 관심 대회에 추가'}</button>`,
      (sh, close) => { SL.$('#dfav', sh).onclick = () => { toggleEv(id); close(); }; SL.$('#dimg', sh).onclick = () => { close(); pickImg('ev', e.n.replace(/\s*\(.*\)$/, ''), render); }; });
    };
    const toggleEv = (id) => { const l = getL(LS.ev), i = l.indexOf(id); if (i >= 0) l.splice(i, 1); else l.push(id); setL(LS.ev, l); SL.toast(i >= 0 ? '관심 대회에서 뺐어요' : '관심 대회에 추가했어요'); renderList(); };

    view.addEventListener('click', e => {
      
      const t = e.target.closest('#tours button'); if (t) { key = t.dataset.t; filter = 'all'; tab = 'all'; showAll = false; picked = null; SL.settings.tour = key; SL.saveSettings(); render(); loadLive(); return; }
      if (e.target.closest('#backlive')) { picked = null; showAll = false; renderLive(); return; }
      if (e.target.closest('#lball')) { showAll = !showAll; renderLive(); return; }
      if (e.target.closest('.thplay')) return;
      const mk = e.target.closest('[data-mark]'); if (mk) { const n = mk.dataset.mark.replace(/\s*\(.*\)$/, '');
        if (getImg('ev', n)) { if (confirm('넣어 둔 대회 마크 이미지를 지울까요?')) { delImg('ev', n); render(); } } else pickImg('ev', n, render); return; }
      const pf = e.target.closest('[data-pfav]'); if (pf) { togglePl(pf.dataset.pfav); return; }
      const pl = e.target.closest('[data-pl]'); if (pl) { openPlayer(pl.dataset.pl); return; }
      const u = e.target.closest('[data-u]'); if (u) { tab = u.dataset.u; renderList(); return; }
      const dn = e.target.closest('[data-done]'); if (dn) { openDone(dn.dataset.done); return; }
      const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; renderList(); return; }
      const s = e.target.closest('[data-fav]'); if (s) { toggleEv(s.dataset.fav); return; }
      const ev = e.target.closest('[data-ev]'); if (ev) detail(ev.dataset.ev);
    });
    render(); loadLive();
    return () => clearTimeout(timer);
  });
})(window.SL);
