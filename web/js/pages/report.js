// AI 분석 & 드릴 (진단 결과 → 원인 → 구간별 진단 → 추천 드릴 → 유튜브)
(function (SL) {
  const spark = `<svg class="spark" viewBox="0 0 120 80" fill="none"><path d="M5 70C30 60 50 30 115 8" stroke="#C6F432" stroke-width="2" stroke-dasharray="3 5"/><circle cx="115" cy="8" r="3" fill="#C6F432"/></svg>`;

  SL.route('report', async (view, params) => {
    let rec = params.id ? await SL.db.get(params.id) : null;
    if (!rec) rec = (await SL.db.all()).find(r => r.diagnosis);
    if (rec) await SL.analyzer.ensureDiag(rec);
    if (!rec || !rec.diagnosis) {
      view.innerHTML = `${SL.pageHead('AI 분석 & 드릴')}<div class="card empty">${SL.icon('ai')}분석된 스윙이 없어요<br>
        <a class="btn primary sm" style="margin-top:14px" href="#/analyze">스윙 영상 올리기</a></div>
        <h2 class="sec">미스샷으로 드릴 찾기</h2><div id="missOnly"></div>`;
      missPicker(SL.$('#missOnly', view), null, SL.settings.hand);
      return;
    }
    const d = rec.diagnosis;
    const userMiss = new Set(rec.userMiss || []);
    view.innerHTML = `${SL.pageHead('AI 분석 & 드릴')}
      <h2 class="sec" style="margin-top:6px"><span class="row">${SL.icon('ai').replace('<svg', '<svg width="18" height="18" style="color:#C6F432"')} AI 분석 결과</span>
</h2>
      <div class="ai-result"><span class="ai-badge">AI</span><div><b>${SL.esc(d.headline)}</b><p>${SL.esc(rec.club || '')} · ${rec.view === 'front' ? '정면' : '측면'} · ${SL.fmtDate(rec.createdAt)}</p></div>${spark}</div>
      ${d.coach ? `<a class="lv-coach" href="#/more"><span class="lv-tag">${SL.esc((SL.analyzer.LEVELS[d.level] || {}).name || '')}</span><p>${SL.esc(d.coach)}</p><em>수준 변경 ›</em></a>` : ''}

      <h2 class="sec">원인 분석</h2>
      <div class="card" style="padding:4px 16px">${d.issues.length ? d.issues.map(i => `
        <div class="cause"><span class="ci ${i.severity >= 2 ? 'bad' : 'warn'}">${SL.icon(i.severity >= 2 ? 'warn' : 'target')}</span>
          <div style="flex:1"><b>${SL.esc(i.title)}</b><p>${SL.esc(i.detail)}</p>
          <button class="badge" data-jump="${i.phase}" style="margin-top:6px">${SL.phaseName(i.phase)} 장면 보기 ›</button></div></div>`).join('')
        : `<div class="cause"><span class="ci">${SL.icon('check')}</span><div><b>뚜렷한 문제가 보이지 않아요</b><p>측정한 항목이 모두 기준 범위 안이에요.</p></div></div>`}</div>
      ${d.allIssues && d.allIssues.length > d.issues.length ? `<p class="tiny muted" style="margin:8px 4px 0">지금 수준에서는 우선순위가 낮은 ${d.allIssues.length - d.issues.length}가지는 빼 두었어요. 수준을 올리면 함께 보여요.</p>` : ''}

      <h2 class="sec">구간별 진단</h2>
      <div class="card phase-list" style="padding:4px 16px">${SL.PHASES.map(p => {
        const n = d.notes[p.key] || { status: 'na', text: '-' };
        return `<div class="ph"><span class="dot ${n.status === 'good' ? '' : n.status}"></span><span class="n">${p.name}</span><span class="d">${SL.esc(n.text)}</span></div>`;
      }).join('')}</div>

      <h2 class="sec">평소 미스샷 <span class="tiny muted">선택하면 드릴에 반영돼요</span></h2>
      <div class="chips" id="miss">${Object.entries(SL.analyzer.MISS).map(([k, v]) => `<button class="chip outline ${userMiss.has(k) ? 'on' : ''}" data-m="${k}">${v}</button>`).join('')}</div>

      <h2 class="sec">추천 드릴</h2>
      <div id="drills"></div>
      <a class="btn light block" id="more" target="_blank" rel="noopener" style="margin-top:14px">${SL.icon('youtube')}관련 영상 더보기</a>
      <h2 class="sec">자세 진단 상세 <span class="tiny muted">문제 부위를 빨갛게 표시해요</span></h2>
      <div id="issueDetail"></div>
      <p class="tiny dim" style="margin-top:10px;text-align:center">관절 인식 기반 자동 진단으로, 촬영 각도·화질에 따라 결과가 달라질 수 있어요.</p>`;

    const renderDrills = () => {
      const list = SL.drills.recommend(d, [...userMiss]);
      SL.$('#drills', view).innerHTML = list.slice(0, 6).map(SL.drills.card).join('');
      SL.yt.enhance(SL.$('#drills', view));
      const kw = [...new Set([...(d.issues.slice(0, 2).map(i => (SL.drills.BY_ISSUE[i.id] || [])[0]?.q).filter(Boolean)), ...[...userMiss].map(m => `골프 ${SL.analyzer.MISS[m]} 교정`)])];
      SL.$('#more', view).href = SL.drills.yt(kw[0] || '골프 스윙 드릴');
    };
    renderDrills();
    SL.$('#miss', view).addEventListener('click', async e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      const m = b.dataset.m; userMiss.has(m) ? userMiss.delete(m) : userMiss.add(m);
      b.classList.toggle('on', userMiss.has(m));
      rec.userMiss = [...userMiss]; await SL.db.put(rec); renderDrills();
    });
    view.addEventListener('click', e => {
      const b = e.target.closest('[data-jump]'); if (!b) return;
      SL.go('analyze', { id: rec.id, p: b.dataset.jump });
    });
    return await SL.renderIssueDetail(SL.$('#issueDetail', view), rec);
  });

  function missPicker(root, _d, hand) {
    const sel = new Set();
    root.innerHTML = `<div class="chips">${Object.entries(SL.analyzer.MISS).map(([k, v]) => `<button class="chip outline" data-m="${k}">${v}</button>`).join('')}</div><div class="list" style="margin-top:8px"></div>`;
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      sel.has(b.dataset.m) ? sel.delete(b.dataset.m) : sel.add(b.dataset.m); b.classList.toggle('on');
      SL.$('.list', root).innerHTML = sel.size ? SL.drills.recommend(null, [...sel]).map(SL.drills.card).join('') : '';
      SL.yt.enhance(root);
    });
  }

  // 드릴 라이브러리 (검색)
  SL.route('drills', (view) => {
    const all = SL.drills.all();
    view.innerHTML = `${SL.pageHead('드릴')}
      <div class="card row" style="padding:0 14px;height:48px">${SL.icon('search').replace('<svg', '<svg width="18" height="18" style="color:#9AA3AE"')}
        <input id="q" placeholder="슬라이스, 템포, 체중이동…" style="flex:1;background:none;border:0;outline:0;height:100%;font-size:15px"></div>
      <div id="list" style="margin-top:6px"></div>`;
    const draw = (q = '') => {
      const s = q.trim();
      const res = all.filter(d => !s || (d.title + d.desc + d.q + (SL.analyzer.MISS[d.cat] || '')).includes(s));
      SL.$('#list', view).innerHTML = res.length ? res.slice(0, 12).map(SL.drills.card).join('') : `<div class="empty">검색 결과가 없어요<br><a class="btn sm" style="margin-top:10px" target="_blank" href="${SL.drills.yt('골프 ' + s + ' 드릴')}">유튜브에서 "${SL.esc(s)}" 찾기</a></div>`;
    };
    let tm; SL.$('#q', view).addEventListener('input', e => { draw(e.target.value); clearTimeout(tm); tm = setTimeout(() => SL.yt.enhance(SL.$('#list', view)), 600); });
    draw(); SL.yt.enhance(SL.$('#list', view));
  });
})(window.SL);

// ---------- 자세 진단 상세: 문제 부위를 빨갛게 표시한 영상 + 설명·그림·원인·솔루션 ----------
(function (SL) {
  const RED = '#FF3B30', ORANGE = '#FF8A1F';

  // 영상 위 관절선: 문제 구간이 되면 해당 부위만 주황→빨강으로
  class IssueViewer {
    constructor(root, rec, url) {
      this.rec = rec; this.issue = null;
      this.el = SL.h(`<div class="iv"><div class="iv-stage"><video muted playsinline webkit-playsinline preload="auto" loop></video><canvas></canvas>
        <span class="iv-tag"></span><div class="iv-spd"><button data-sp="0.5" class="on">0.5x</button><button data-sp="0.25">0.25x</button></div>
        <button class="iv-play">${SL.icon('pause')}</button></div></div>`);
      root.appendChild(this.el);
      this.v = SL.$('video', this.el); this.cv = SL.$('canvas', this.el); this.ctx = this.cv.getContext('2d');
      this.ready = SL.loadVideo(this.v, url).then(() => { this.v.playbackRate = this.speed || 0.5; this.fit(); });
      this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(this.el);
      this.speed = 0.5;
      SL.$('.iv-spd', this.el).onclick = (e) => { const b = e.target.closest('[data-sp]'); if (!b) return; this.speed = +b.dataset.sp; this.v.playbackRate = this.speed; SL.$$('.iv-spd button', this.el).forEach(x => x.classList.toggle('on', x === b)); this.tag(); };
      SL.$('.iv-play', this.el).onclick = () => { this.v.paused ? this.v.play().catch(() => {}) : this.v.pause(); };
      this.v.addEventListener('play', () => SL.$('.iv-play', this.el).innerHTML = SL.icon('pause'));
      this.v.addEventListener('pause', () => SL.$('.iv-play', this.el).innerHTML = SL.icon('play'));
      this.v.addEventListener('timeupdate', () => { if (this.seg && this.v.currentTime > this.seg[1]) this.v.currentTime = this.seg[0]; });
      const loop = () => { this.paint(); this.raf = requestAnimationFrame(loop); }; loop();
    }
    fit() {
      const st = SL.$('.iv-stage', this.el), vw = this.v.videoWidth || 9, vh = this.v.videoHeight || 16, ar = vw / vh;
      const W = this.el.clientWidth, maxH = Math.max(280, window.innerHeight * 0.55);
      const w = Math.min(W, maxH * ar), h = w / ar, dpr = window.devicePixelRatio || 1;
      st.style.width = w + 'px'; st.style.height = h + 'px';
      this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    }
    async show(issue) {
      this.issue = issue; await this.ready;
      const fr = this.rec.frames, fps = this.rec.fps || 30;
      const [a, b] = issue.win || [0, fr.length - 1];
      this.seg = [Math.max(0, SL.ft(this.rec, a) - 0.35 * (this.rec.slow || 1)), Math.min(this.v.duration - 0.05, SL.ft(this.rec, b) + 0.35 * (this.rec.slow || 1))];
      this.tag(); this.v.playbackRate = this.speed;
      this.v.currentTime = this.seg[0]; this.v.play().catch(() => {});
    }
    tag() { if (this.issue) SL.$('.iv-tag', this.el).textContent = SL.phaseName(this.issue.phase) + ' 구간'; }
    paint() {
      const ctx = this.ctx, W = this.cv.width, H = this.cv.height, dpr = window.devicePixelRatio || 1;
      ctx.clearRect(0, 0, W, H);
      const fr = this.rec.frames, i = this.issue; if (!fr || !i) return;
      const fi = SL.clamp(Math.round(SL.fi(this.rec, this.v.currentTime)), 0, fr.length - 1), lm = fr[fi] && fr[fi].lm;
      if (!lm) return;
      const [a, b] = i.win || [0, 0], peak = this.rec.phases ? this.rec.phases.idx[i.phase] : a;
      const inWin = fi >= a && fi <= b, col = Math.abs(fi - peak) <= 3 ? RED : ORANGE;
      const hl = new Set((i.hl || []).map(([p, q]) => p + '-' + q));
      const P = (k) => [lm[k][0] * W, lm[k][1] * H], ok = (k) => lm[k] && lm[k][2] > 0.3;
      ctx.lineCap = 'round';
      SL.pose.EDGES.forEach(([p, q]) => {
        if (!ok(p) || !ok(q)) return;
        const on = inWin && (hl.has(p + '-' + q) || hl.has(q + '-' + p));
        ctx.globalAlpha = on ? 0.8 : 0.45;
        ctx.strokeStyle = on ? col : '#fff'; ctx.lineWidth = (on ? 4 : 2) * dpr;
        ctx.shadowColor = on ? col : 'transparent'; ctx.shadowBlur = (on ? 8 : 0) * dpr;
        const A = P(p), B = P(q); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
      });
      // 척추 문제는 어깨 중심-골반 중심 선으로
      if (['posture_loss', 'spine_too_bent', 'spine_upright'].includes(i.id) && inWin && ok(11) && ok(12) && ok(23) && ok(24)) {
        const s = [(lm[11][0] + lm[12][0]) / 2 * W, (lm[11][1] + lm[12][1]) / 2 * H], h = [(lm[23][0] + lm[24][0]) / 2 * W, (lm[23][1] + lm[24][1]) / 2 * H];
        ctx.globalAlpha = 0.8; ctx.strokeStyle = col; ctx.lineWidth = 4 * dpr; ctx.shadowColor = col; ctx.shadowBlur = 8 * dpr; ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(h[0], h[1]); ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.shadowBlur = 0;
      [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].forEach(k => {
        if (!ok(k)) return; const p = P(k), red = inWin && (i.hlJ || []).includes(k);
        ctx.globalAlpha = red ? 0.9 : 0.55;
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p[0], p[1], (red ? 4 : 2.6) * dpr, 0, 7); ctx.fill();
        if (red) { ctx.strokeStyle = col; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.arc(p[0], p[1], 8 * dpr, 0, 7); ctx.stroke(); }
      });
      ctx.globalAlpha = 1;
      if (i.id === 'head_move' && ok(0)) {     // 머리 이동: 어드레스 위치(점선) vs 지금
        const a0 = fr[this.rec.phases ? this.rec.phases.idx.address : 0].lm, r = 0.045 * H;
        if (a0) { ctx.setLineDash([4 * dpr, 4 * dpr]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.arc(a0[0][0] * W, a0[0][1] * H, r, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
        ctx.strokeStyle = inWin ? col : '#fff'; ctx.lineWidth = 3 * dpr; const p = P(0); ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.stroke();
      }
    }
    destroy() { cancelAnimationFrame(this.raf); this.ro.disconnect(); this.v.pause(); this.v.removeAttribute('src'); this.v.load(); }
  }

  const TEMPO = new Set(['tempo_fast', 'tempo_slow']);
  let demoUrls = [];
  // 템포 문제: 그림 대신 좋은 템포 영상 — ① 내 기록 중 3:1에 가장 가까운 스윙 ② 유튜브 투어 프로 템포 영상
  async function tempoDemo(box, rec) {
    demoUrls.forEach(u => URL.revokeObjectURL(u)); demoUrls = [];
    const mine = (await SL.db.all()).filter(r => r.id !== rec.id && r.blob && r.tempo && r.tempo.ratio >= 2.6 && r.tempo.ratio <= 3.4)
      .sort((a, b) => Math.abs(a.tempo.ratio - 3) - Math.abs(b.tempo.ratio - 3))[0];
    const q = '투어 프로 드라이버 스윙 템포 슬로우모션';
    box.innerHTML = `<h3 class="is-h">좋은 템포 영상</h3>
      <div class="tempo-cmp"><div><span class="tiny muted">이번 스윙</span><b class="bad">${rec.tempo ? rec.tempo.ratio : '-'} : 1</b></div><div><span class="tiny muted">목표</span><b class="good">3 : 1</b></div></div>
      ${mine ? `<div class="demo-vid"><video muted playsinline webkit-playsinline loop autoplay></video><span class="iv-tag">내 기록 · 템포 ${mine.tempo.ratio}:1 · ${SL.fmtDate(mine.createdAt).slice(5, 10)}</span></div>` : ''}
      <div class="yt-demo"></div>`;
    if (mine) { const u = URL.createObjectURL(mine.blob); demoUrls.push(u); const v = SL.$('video', box); SL.loadVideo(v, u).then(() => v.play().catch(() => {})).catch(() => {}); }
    const yt = SL.$('.yt-demo', box);
    let v = null;
    if (SL.yt.hasKey()) { try { v = await SL.yt.search(q); } catch (e) {} }
    if (v && /^[\w-]{11}$/.test(v.id)) {
      yt.innerHTML = `<div class="yt-frame"><iframe src="https://www.youtube.com/embed/${v.id}?playsinline=1&rel=0" title="${SL.esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>
        <div class="tiny muted" style="margin-top:6px">${SL.esc(v.channel)} · ${SL.esc(v.title)}</div>`;
    } else {
      yt.innerHTML = `<a class="btn light block" style="margin-top:10px" href="${SL.drills.yt(q)}" target="_blank" rel="noopener">${SL.icon('youtube')}투어 프로 템포 영상 보기</a>
        ${mine ? '' : '<div class="tiny dim" style="margin-top:6px">템포 3:1에 가까운 내 스윙이 기록되면 여기에서 함께 보여 드려요</div>'}`;
    }
  }

  SL.renderIssueDetail = async (root, rec) => {
    const d = rec.diagnosis, issues = (d.issues || []).filter(i => SL.issueLib.get(i.id));
    if (!issues.length) { root.innerHTML = `<div class="card"><b>뚜렷한 자세 문제가 없어요</b><p class="small muted" style="margin-top:4px">측정한 항목이 모두 기준 범위 안이에요.</p></div>`; return () => {}; }
    let k = 0, viewer = null;
    root.innerHTML = `<div class="pstep is-step">
        <button class="pnav" data-ik="-1">${SL.icon('back')}</button>
        <div class="pcur"><div class="pname"><span class="pno"></span><b></b></div><div class="pdots">${issues.map(() => '<i></i>').join('')}</div></div>
        <button class="pnav" data-ik="1">${SL.icon('chev')}</button></div>
      <div class="is-card"></div><div class="is-video"></div><div class="is-body"></div>`;
    const url = SL.blobUrl(rec);
    if (url && rec.frames) viewer = new IssueViewer(SL.$('.is-video', root), rec, url);
    const draw = () => {
      const i = issues[k], t = SL.issueLib.get(i.id);
      SL.$('.pno', root).textContent = `${k + 1}/${issues.length}`; SL.$('.pname b', root).textContent = t.name;
      SL.$$('.pdots i', root).forEach((e, j) => e.classList.toggle('on', j === k));
      SL.$('[data-ik="-1"]', root).disabled = k === 0; SL.$('[data-ik="1"]', root).disabled = k === issues.length - 1;
      SL.$('.is-card', root).innerHTML = `<div class="card is-head">
          <div class="tiny muted">${k === 0 ? '대표 진단' : '추가 진단'} · ${SL.phaseName(i.phase)}</div>
          <div class="is-title">${SL.esc(t.name)}</div>
          <span class="grade ${i.severity >= 2 ? 'r' : 'o'}">${i.severity >= 2 ? '교정이 필요해요' : '조금 아쉬워요'}</span>
        </div>`;
      const drills = (SL.drills.BY_ISSUE[i.id] || []).map(SL.drills.card).join('');
      SL.$('.is-body', root).innerHTML = `
        <h3 class="is-h">문제점 설명</h3><p class="is-p">${SL.esc(t.desc)}</p>
        <p class="is-p small muted">이번 스윙: ${SL.esc(i.detail || '')}</p>
        ${TEMPO.has(i.id) ? '<div class="tempo-demo"></div>' : `<div class="ill one" data-ill="${i.id}" hidden></div>`}
        <h3 class="is-h">문제점 원인과 스윙에 미치는 영향</h3><ul class="is-ul">${t.cause.map(c => `<li>${SL.esc(c)}</li>`).join('')}</ul>
        <h3 class="is-h">문제점 해결을 위한 솔루션</h3><ul class="is-ul">${t.fix.map(c => `<li>${SL.esc(c)}</li>`).join('')}</ul>
        ${drills ? `<div class="small muted" style="margin:10px 0 2px">이 문제에 맞는 드릴</div>${drills}` : ''}`;
      SL.yt.enhance(SL.$('.is-body', root));
      if (TEMPO.has(i.id)) tempoDemo(SL.$('.tempo-demo', root), rec);
      else SL.issueLib.useImages(SL.$('.ill', root), i.id);
      if (viewer) viewer.show(i);
    };
    root.addEventListener('click', e => { const b = e.target.closest('[data-ik]'); if (!b) return; k = SL.clamp(k + +b.dataset.ik, 0, issues.length - 1); draw(); });
    const c = SL.$('.pcur', root); let x0 = null;      // 좌우로 밀어서 다음 문제
    c.addEventListener('pointerdown', e => { x0 = e.clientX; });
    c.addEventListener('pointerup', e => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 35) { k = SL.clamp(k + (dx < 0 ? 1 : -1), 0, issues.length - 1); draw(); } });
    draw();
    return () => { viewer && viewer.destroy(); url && URL.revokeObjectURL(url); demoUrls.forEach(u => URL.revokeObjectURL(u)); demoUrls = []; };
  };
})(window.SL);
