// 대회 정보: 투어별 시즌 일정, 다음 대회, 관심 대회, 공식 사이트·하이라이트 바로가기
(function (SL) {
  const FAV = 'sl-tour-fav';
  const favs = () => { try { return JSON.parse(localStorage.getItem(FAV) || '[]'); } catch (e) { return []; } };
  const setFavs = (l) => { try { localStorage.setItem(FAV, JSON.stringify(l)); } catch (e) {} };
  const DAY = 864e5;
  const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const W = ['일', '월', '화', '수', '목', '금', '토'];

  const expand = (key) => {
    const T = SL.TOURS[key];
    return T.events.map((r, i) => {
      const [s, e, n, c, l, tag, purse] = r, y = T.season;
      const st = new Date(y, +s.slice(0, 2) - 1, +s.slice(3)), en = new Date(y, +e.slice(0, 2) - 1, +e.slice(3));
      return { id: `${key}-${y}-${i}`, tour: key, st, en, n, c, l, tag: tag || '', purse };
    });
  };
  const status = (ev, now) => (now < ev.st ? 'up' : now > ev.en ? 'done' : 'live');
  const fmtD = (d) => `${d.getMonth() + 1}.${d.getDate()}(${W[d.getDay()]})`;
  const money = (v, cur) => (v ? (cur === '$' ? `$${parseFloat((v / 1e6).toFixed(2))}M` : `${v}억 원`) : '');

  // ---------- 리더보드: ESPN 공개 스코어 데이터 (PGA·LPGA만 제공) ----------
  const ESPN = { PGA: 'pga', LPGA: 'lpga' };
  const parseScore = (x) => (x == null || x === '' ? null : x === 'E' ? 0 : parseInt(x, 10));
  SL.tourLive = async (key) => {
    const lg = ESPN[key]; if (!lg) return null;
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/golf/${lg}/scoreboard`, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(), ev = (j.events || [])[0]; if (!ev) return null;
    const comp = (ev.competitions || [])[0] || {}, st = (ev.status && ev.status.type) || {};
    const round = (ev.status && ev.status.period) || Math.max(0, ...(comp.competitors || []).map(c => (c.linescores || []).length));
    const players = (comp.competitors || []).map(c => {
      const ls = (c.linescores || []).find(l => l.period === round) || null;
      return { order: c.order || 999, name: (c.athlete && (c.athlete.shortName || c.athlete.displayName)) || '',
        full: (c.athlete && c.athlete.displayName) || '', flag: (c.athlete && c.athlete.flag && c.athlete.flag.href) || '',
        country: (c.athlete && c.athlete.flag && c.athlete.flag.alt) || '', total: c.score || '', tv: parseScore(c.score),
        today: ls && ls.displayValue ? ls.displayValue : '-' };
    }).sort((a, b) => a.order - b.order);
    // 공동 순위 (T2 등)
    players.forEach((p, i) => {
      const same = players.filter(q => q.tv != null && q.tv === p.tv);
      const first = players.findIndex(q => q.tv === p.tv);
      p.pos = p.tv == null ? '-' : (same.length > 1 ? 'T' : '') + (first + 1);
    });
    return { name: ev.name, start: new Date(ev.date), end: new Date(ev.endDate), state: st.state, desc: st.description || '', round, players };
  };
  const scoreCls = (x) => { const v = parseScore(x); return v == null || isNaN(v) ? '' : v < 0 ? 'under' : v > 0 ? 'over' : ''; };

  SL.route('tour', (view, params) => {
    let key = params.t && SL.TOURS[params.t] ? params.t : (SL.settings.tour || 'PGA'), filter = 'all';
    view.innerHTML = `${SL.pageHead('대회 LIVE')}
      <div class="seg light" id="tours">${Object.keys(SL.TOURS).map(t => `<button data-t="${t}">${t}</button>`).join('')}</div>
      <div id="tlive"></div>
      <div id="tbody"></div>`;
    const body = SL.$('#tbody', view), liveEl = SL.$('#tlive', view);
    let live = {}, timer = null, showAll = false;

    const hero = (o) => `<div class="thero" ${o.ev ? `data-ev="${o.ev}"` : ''}>
        <svg class="thbg" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2a3a"/><stop offset="1" stop-color="#0d1410"/></linearGradient>
          <linearGradient id="fw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f7d32"/><stop offset="1" stop-color="#1d4019"/></linearGradient></defs>
          <rect width="400" height="200" fill="url(#sky)"/>
          <path d="M0 120 Q80 95 170 108 T400 100 V200 H0Z" fill="#17301a"/>
          <path d="M0 150 Q120 118 230 128 T400 122 V200 H0Z" fill="url(#fw)"/>
          <ellipse cx="290" cy="128" rx="46" ry="9" fill="#5fae47" opacity=".9"/>
          <path d="M296 126 V92" stroke="#eee" stroke-width="1.6"/><path d="M296 92 l14 5 -14 5Z" fill="#C6FF00"/>
        </svg>
        <div class="thshade"></div>
        <div class="thtop"><span class="thtour">${SL.TOURS[key].name.replace(' 투어', ' TOUR')}</span>${o.badge || ''}</div>
        <div class="thinfo"><b>${SL.esc(o.title)}</b><span>${SL.esc(o.sub)}</span></div>
        <a class="thplay" href="${o.play}" target="_blank" rel="noopener" aria-label="영상 보기">${SL.icon('play')}</a>
      </div>`;

    const renderLive = () => {
      const T = SL.TOURS[key], L = live[key], now = new Date();
      const evs = T.events.length ? expand(key) : [], d0 = day0(now);
      const next = evs.find(e => status(e, d0) === 'live') || evs.find(e => status(e, d0) === 'up');
      const yt = (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
      let h = '';
      if (L && L.players && L.players.length && L.state !== 'pre') {
        const isLive = L.state === 'in';
        h += hero({ title: L.name, sub: isLive ? `Round ${L.round}` : `최종 결과 · ${fmtD(L.end)}`,
          badge: isLive ? '<span class="livebadge">● LIVE</span>' : '<span class="donebadge">종료</span>', play: yt(`${L.name} ${isLive ? 'live' : 'highlights'}`) });
        const list = showAll ? L.players : L.players.slice(0, 10);
        h += `<div class="row" style="justify-content:space-between;margin:20px 2px 8px"><b style="font-size:16px">리더보드</b><span class="tiny muted">${isLive ? '1분마다 갱신' : ''}</span></div>
          <div class="lbt"><div class="lbh"><span>순위</span><span>선수</span><span>합계</span><span>${isLive ? '오늘' : `R${L.round}`}</span></div>
          ${list.map(p => `<div class="lbr"><span class="ps">${SL.esc(p.pos)}</span>
            <span class="pl">${/^https:\/\//.test(p.flag) ? `<img src="${SL.esc(p.flag)}" alt="${SL.esc(p.country)}" loading="lazy">` : '<i></i>'}<b>${SL.esc(p.name)}</b></span>
            <span class="sc ${scoreCls(p.total)}">${SL.esc(p.total || '-')}</span><span class="sc ${scoreCls(p.today)}">${SL.esc(p.today)}</span></div>`).join('')}</div>
          ${L.players.length > 10 ? `<button class="btn sm block" id="lball" style="margin-top:8px">${showAll ? '접기' : `전체 ${L.players.length}명 보기`}</button>` : ''}
          <p class="tiny dim" style="margin-top:6px">스코어: ESPN 공개 데이터 · 실제 중계와 약간 차이가 날 수 있어요</p>`;
      } else if (next) {
        const isLive = status(next, d0) === 'live', dd = Math.round((next.st - d0) / DAY);
        h += hero({ ev: next.id, title: next.n, sub: `${fmtD(next.st)} ~ ${fmtD(next.en)} · ${next.c}`,
          badge: isLive ? '<span class="livebadge">● LIVE</span>' : `<span class="ddbadge">D-${dd}</span>`, play: yt(`${next.n.replace(/\s*\(.*\)$/, '')} highlights`) });
        h += `<div class="lbempty">${ESPN[key] ? (L === undefined ? '리더보드 불러오는 중…' : L === false ? '리더보드를 불러오지 못했어요. 잠시 후 다시 열어 주세요.' : '대회가 시작되면 여기에 리더보드가 나와요.') : `${T.name} 리더보드는 아직 지원하지 않아요.`}</div>`;
      } else if (!T.events.length) {
        h += hero({ title: `${T.season} ${T.name}`, sub: '시즌 일정 발표 전', badge: '', play: yt(`${T.name} highlights`) });
      }
      liveEl.innerHTML = h;
    };

    const loadLive = async () => {
      if (!ESPN[key]) { renderLive(); return; }
      const k = key;
      try { live[k] = (await SL.tourLive(k)) || null; } catch (e) { console.warn('live', e); live[k] = false; }
      if (k === key) renderLive();
      clearTimeout(timer);
      if (live[k] && live[k].state === 'in') timer = setTimeout(loadLive, 60000);
    };

    const render = () => {
      SL.$$('#tours button', view).forEach(b => b.classList.toggle('on', b.dataset.t === key));
      const T = SL.TOURS[key], now = day0(new Date()), fv = favs();
      renderLive();
      if (!T.events.length) {
        body.innerHTML = `<div class="soon-hero" style="margin-top:14px"><span class="tag">${T.season} 시즌</span><h2>${T.name}</h2>
            <p>${SL.esc(T.pending)}</p><p>발표되면 앱 업데이트로 추가할게요.</p></div>
          <a class="btn block" style="margin-top:12px" href="${T.site}" target="_blank" rel="noopener">${T.name} 공식 사이트</a>`;
        return;
      }
      const evs = expand(key);
      const next = evs.find(e => status(e, now) === 'live') || evs.find(e => status(e, now) === 'up');
      const shown = evs.filter(e => filter === 'all' || (filter === 'fav' ? fv.includes(e.id) : filter === 'major' ? (e.tag === 'major' || e.tag === 'players') : status(e, now) !== 'done'));
      let month = -1;
      const rows = shown.map(e => {
        const head = e.st.getMonth() !== month ? `<div class="small muted" style="margin:16px 2px 6px">${e.st.getMonth() + 1}월</div>` : '';
        month = e.st.getMonth();
        const stt = status(e, now);
        return `${head}<div class="ev ${stt}" data-ev="${e.id}">
          <div class="evd"><b>${e.st.getDate()}</b><span>${W[e.st.getDay()]}</span></div>
          <div class="evm"><b>${SL.esc(e.n)}</b><span>${SL.esc(e.c)} · ${SL.esc(e.l)}</span>
            <div class="evt">${e.tag ? `<em class="tg ${e.tag}">${SL.TOUR_TAGS[e.tag]}</em>` : ''}${stt === 'live' ? '<em class="tg live">진행 중</em>' : stt === 'done' ? '<em class="tg done">종료</em>' : ''}${e.purse ? `<em class="tg">${money(e.purse, T.cur)}</em>` : ''}</div></div>
          <button class="star ${fv.includes(e.id) ? 'on' : ''}" data-fav="${e.id}" aria-label="관심 대회">★</button></div>`;
      }).join('');
      const dd = next ? Math.round((next.st - now) / DAY) : null;
      body.innerHTML = `
        <div class="row" style="justify-content:space-between;margin-top:24px"><b style="font-size:15px">${T.season} ${T.name}</b><span class="small muted">${evs.length}개 대회</span></div>
        <div class="chips" id="tf" style="margin-top:8px">${[['all', '전체'], ['up', '남은 대회'], ['major', '메이저'], ['fav', `관심 대회 ${fv.filter(x => x.startsWith(key)).length || ''}`]].map(([k, n]) => `<button class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${n}</button>`).join('')}</div>
        ${rows || `<div class="empty" style="margin-top:16px">${filter === 'fav' ? '★를 눌러 관심 대회를 추가해 보세요' : '대회가 없어요'}</div>`}
        <p class="tiny dim" style="margin-top:18px;line-height:1.6">${SL.esc(T.note)}. 일정·코스·상금은 변경될 수 있으니 <a href="${T.site}" target="_blank" rel="noopener" style="text-decoration:underline">공식 사이트</a>에서 확인하세요.</p>`;
    };

    const detail = (id) => {
      const e = expand(key).find(x => x.id === id); if (!e) return;
      const T = SL.TOURS[key], q = `${e.n.replace(/\s*\(.*\)$/, '')} ${T.season} highlights`;
      SL.sheet(`<h3>${SL.esc(e.n)}</h3>
        <div class="card" style="margin-top:6px">
          <div class="list-row"><span>일정</span><b>${fmtD(e.st)} ~ ${fmtD(e.en)}</b></div>
          <div class="list-row"><span>코스</span><b style="text-align:right">${SL.esc(e.c)}</b></div>
          <div class="list-row"><span>장소</span><b>${SL.esc(e.l)}</b></div>
          ${e.tag ? `<div class="list-row"><span>구분</span><b>${SL.TOUR_TAGS[e.tag]}</b></div>` : ''}
          ${e.purse ? `<div class="list-row"><span>총상금</span><b>${money(e.purse, T.cur)}</b></div>` : ''}
        </div>
        <div class="grid2" style="margin-top:12px">
          <a class="btn sm" href="${T.site}" target="_blank" rel="noopener">공식 일정 보기</a>
          <a class="btn sm" href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}" target="_blank" rel="noopener">${SL.icon('youtube')}하이라이트</a>
        </div>
        <button class="btn primary block" style="margin-top:10px" id="dfav">${favs().includes(id) ? '관심 대회에서 빼기' : '★ 관심 대회에 추가'}</button>`,
      (sh, close) => { SL.$('#dfav', sh).onclick = () => { toggleFav(id); close(); }; });
    };
    const toggleFav = (id) => {
      const l = favs(), i = l.indexOf(id);
      if (i >= 0) l.splice(i, 1); else l.push(id);
      setFavs(l); SL.toast(i >= 0 ? '관심 대회에서 뺐어요' : '관심 대회에 추가했어요'); render();
    };

    view.addEventListener('click', e => {
      const t = e.target.closest('#tours button'); if (t) { key = t.dataset.t; filter = 'all'; showAll = false; SL.settings.tour = key; SL.saveSettings(); render(); if (live[key] === undefined) loadLive(); return; }
      if (e.target.closest('#lball')) { showAll = !showAll; renderLive(); return; }
      if (e.target.closest('.thplay')) return;
      const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; render(); return; }
      const s = e.target.closest('[data-fav]'); if (s) { toggleFav(s.dataset.fav); return; }
      const ev = e.target.closest('[data-ev]'); if (ev) detail(ev.dataset.ev);
    });
    render(); loadLive();
    return () => clearTimeout(timer);
  });
})(window.SL);
