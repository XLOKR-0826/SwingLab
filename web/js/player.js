// 스윙 플레이어: 배속(0.25~1x) · 프레임 이동 · 스윙 궤적(백/다운 색 구분) · 스켈레톤 · 구간 점프 · 그리기
(function (SL) {
  const COL_BACK = '#FFC400', COL_DOWN = '#F02424', COL_SKEL = '#C6F432';

  class SwingPlayer {
    constructor(root, rec, url) {
      this.rec = rec; this.url = url; this.speed = 0.5;
      this.showTracer = true; this.showSkel = false; this.showGuide = false;
      this.source = SwingPlayer.hasClub(rec) ? 'club' : 'hands';
      const ph = rec.phases;
      this.el = SL.h(`<div class="sp">
        <div class="sp-stagewrap"><div class="sp-stage">
          <video loop muted playsinline webkit-playsinline preload="auto"${rec.thumb ? ` poster="${rec.thumb}"` : ''}></video>
          <canvas class="ov"></canvas><canvas class="draw"></canvas>
          <div class="sp-hud"><span class="spd">0.5x</span><span class="phn" style="display:none"></span></div>
        </div></div>
        <div class="sp-ctrl">
          <div class="sp-time"><input type="range" min="0" max="1000" value="0" step="1"><span class="t">0:00.00</span></div>
          <div class="sp-main">
            <div class="transport">
              <button class="tbtn" data-a="prev" title="이전 프레임">${SL.icon('prev')}</button>
              <button class="tbtn play" data-a="play">${SL.icon('play')}</button>
              <button class="tbtn" data-a="next" title="다음 프레임">${SL.icon('next')}</button>
            </div>
            <div class="speeds">${[0.25, 0.5, 0.75, 1].map(s => `<button data-s="${s}" class="${s === 0.5 ? 'on' : ''}">${s}x</button>`).join('')}</div>
          </div>
          <div class="pstep ${ph ? '' : 'off'}">
            <button class="pnav" data-pn="-1" aria-label="이전 구간">${SL.icon('back')}</button>
            <div class="pcur" title="좌우로 밀어서 구간 이동">
              <div class="pname"><span class="pno">1/8</span><b>${ph ? '어드레스' : '구간 분석 전'}</b><small>${ph ? ph.t.address.toFixed(2) + 's' : ''}</small></div>
              <div class="pdots">${SL.PHASES.map((p, i) => `<i data-pi="${i}"></i>`).join('')}</div>
            </div>
            <button class="pnav" data-pn="1" aria-label="다음 구간">${SL.icon('chev')}</button>
          </div>
          <div class="toolrow">
            <button class="tool acc on" data-a="tracer" ${rec.frames ? '' : 'disabled'}>${SL.icon('tracer')}궤적</button>
            <button class="tool" data-a="src" ${rec.frames ? '' : 'disabled'}>${this.source === 'club' ? '클럽헤드 β' : '손 경로'}</button>
            <button class="tool" data-a="skel" ${rec.frames ? '' : 'disabled'}>${SL.icon('skeleton')}관절</button>
            <button class="tool guide" data-a="guide" ${rec.frames ? '' : 'disabled'}>${SL.icon('guide')}보조선</button>
            <button class="tool posture" data-a="posture" ${rec.frames ? '' : 'disabled'}>${SL.icon('posture')}머리·척추</button>
            <span class="legend" style="margin-left:auto"><span><i style="background:${COL_BACK}"></i>백스윙</span><span><i style="background:linear-gradient(90deg,#FF8C1A,${COL_DOWN})"></i>다운스윙</span></span>
          </div>
          <div class="draw-tools"></div>
        </div>
      </div>`);
      root.appendChild(this.el);
      this.v = SL.$('video', this.el); this.stage = SL.$('.sp-stage', this.el);
      this.ov = SL.$('canvas.ov', this.el); this.octx = this.ov.getContext('2d');
      this.layer = new SL.DrawLayer(SL.$('canvas.draw', this.el));
      SL.drawToolbar(this.layer, SL.$('.draw-tools', this.el));
      this.range = SL.$('input[type=range]', this.el); this.tEl = SL.$('.t', this.el);
      this.bind(); this.bindPhaseSwipe(); if (rec.phases) this.showPhase(0);
      this.ready = SL.loadVideo(this.v, url).then(async () => {
        this.v.playbackRate = this.speed; this.fit();
        // 긴 영상은 스윙 시작 1초 전부터 보여줌. 시작 프레임을 실제로 디코딩시켜 첫 화면이 검게 남지 않게 함
        const r = this.rec, t = r.t0 > 0.5 ? Math.max(r.t0, r.phases ? r.phases.t.address - 1 : r.t0) : 0.001;
        await Promise.race([SL.seek(this.v, t), new Promise(ok => setTimeout(ok, 2500))]);
        this.v.removeAttribute('poster');      // 썸네일은 로딩 중에만 (탑 장면이라 실제 프레임과 다를 수 있음)
      });
      this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(SL.$('.sp-stagewrap', this.el));
      this.ready.catch(() => this.reload());
      this.v.addEventListener('error', () => this.reload());
      // 몇 초가 지나도 영상 정보조차 못 읽으면(주소가 깨진 경우) 기록에서 영상을 새로 꺼내 다시 연결
      this._tries = 0;
      this._watch = setInterval(() => { if (this.v.readyState < 1) this.reload(); else clearInterval(this._watch); }, 5000);
      // 멈춰 있고 아무것도 안 바뀌면 다시 그리지 않음 (재생이 끊기지 않게 메인 스레드 여유 확보)
      this._touch = 0;
      this.el.addEventListener('pointerdown', () => this._touch = performance.now());
      this.el.addEventListener('pointermove', () => this._touch = performance.now());
      this.el.addEventListener('click', () => this._touch = performance.now());
      const loop = () => {
        const v = this.v, key = [v.currentTime, v.paused, this.ov.width, this.ov.height, this.showTracer, this.showSkel, this.showGuide, this.showPosture, this.source].join('|');
        if (key !== this._key || performance.now() - this._touch < 600) { this._key = key; this.paint(); }
        this.raf = requestAnimationFrame(loop);
      };
      loop();
      this.bindStallGuard();
    }

    bind() {
      this.el.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b || b.disabled) return;
        if (b.dataset.s) this.setSpeed(+b.dataset.s);
        if (b.dataset.p) this.jump(b.dataset.p);
        if (b.dataset.pn) this.stepPhase(+b.dataset.pn);
        const a = b.dataset.a;
        if (a === 'play') this.toggle();
        if (a === 'prev') this.step(-1);
        if (a === 'next') this.step(1);
        if (a === 'tracer') { this.showTracer = !this.showTracer; b.classList.toggle('on', this.showTracer); }
        if (a === 'skel') { this.showSkel = !this.showSkel; b.classList.toggle('on', this.showSkel); }
        if (a === 'guide') this.toggleGuides(b);
        if (a === 'posture') {
          if (!this._post) this._post = SL.posture.build(this.rec.frames, this.rec.phases ? this.rec.phases.idx.address : null, this.rec.slow || 1);
          this.showPosture = !this.showPosture; b.classList.toggle('on', this.showPosture);
          if (this.showPosture && !this._postTip) { this._postTip = 1; SL.toast('점선 = 어드레스 때 위치 · 실선 = 지금 위치'); }
        }
        if (a === 'src') {
          if (!SwingPlayer.hasClub(this.rec)) { SL.toast(this.rec.clubSkipped ? '클럽헤드 인식을 끈 상태로 분석했어요 — MY에서 켜고 다시 올리면 나와요' : this.rec.clubVer ? '클럽헤드를 찾지 못한 영상이에요 — 손 경로로 표시해요' : '예전에 분석한 영상이에요. 다시 올리면 클럽헤드 궤적이 나와요'); return; }
          this.source = this.source === 'club' ? 'hands' : 'club'; b.textContent = this.source === 'club' ? '클럽헤드 β' : '손 경로';
        }
      });
      this.stage.addEventListener('click', (e) => {
        if (this._dragged) { this._dragged = false; return; }
        if (!this.layer.tool && e.target.tagName !== 'BUTTON') this.toggle();
      });
      this.bindGuideDrag();
      this.range.addEventListener('input', () => { this.v.pause(); this.v.currentTime = this.range.value / 1000 * (this.v.duration || 0); });
      this.v.addEventListener('play', () => SL.$('[data-a=play]', this.el).innerHTML = SL.icon('pause'));
      this.v.addEventListener('pause', () => SL.$('[data-a=play]', this.el).innerHTML = SL.icon('play'));
    }

    // 재생 중 디코더가 멈추면(느린 배속에서 가끔 생김) 살짝 밀어서 다시 재생
    bindStallGuard() {
      const v = this.v; let last = -1, since = 0;
      this._stall = setInterval(() => {
        if (v.paused || v.seeking || document.hidden) { last = -1; return; }
        if (v.currentTime === last) {
          if (++since >= 3) { since = 0; const t = v.currentTime; v.currentTime = Math.min(t + 0.002, Math.max(0, (v.duration || 0) - 0.01)); v.play().catch(() => {}); }
        } else { since = 0; last = v.currentTime; }
      }, 500);
    }

    fit() {
      const wrap = SL.$('.sp-stagewrap', this.el), vw = this.v.videoWidth || 9, vh = this.v.videoHeight || 16, ar = vw / vh;
      const W = wrap.clientWidth, maxH = Math.max(260, window.innerHeight * 0.56);
      let w = Math.min(W, maxH * ar), h = w / ar;
      this.stage.style.width = w + 'px'; this.stage.style.height = h + 'px';
      const dpr = window.devicePixelRatio || 1;
      this.ov.width = Math.round(w * dpr); this.ov.height = Math.round(h * dpr);
    }

    // 재생이 거부되면(디코더가 아직 준비 안 됨 등) 지금 위치를 다시 읽어 한 번 더 시도
    toggle() {
      const v = this.v;
      if (!v.paused) { v.pause(); return; }
      if (v.readyState < 1) { this.reload(); SL.toast('영상을 다시 불러오는 중이에요'); return; }
      v.play().catch(async () => {
        try { if (v.readyState < 2) v.load(); await SL.seek(v, v.currentTime || 0.001); await v.play(); }
        catch (_) { SL.toast('영상을 다시 불러오는 중이에요 — 한 번 더 눌러 주세요'); this.reload(); }
      });
    }
    // 영상이 깨지면 같은 주소로 다시 불러와 이어서 보여줌
    reload() {
      const v = this.v, t = v.currentTime, fresh = v.readyState < 1;
      if (this._busy) return;
      if (++this._tries > 4) { clearInterval(this._watch); SL.toast('영상을 읽지 못했어요 — 새로고침 후에도 안 되면 기록을 다시 가져와 주세요'); return; }
      this._busy = 1;
      this.ready = (async () => {
        let src = v.currentSrc || v.src;
        // 처음부터 못 읽었으면 주소 자체가 문제 → 저장된 기록에서 새 주소를 만듦 (메모리 복사본 / 원본을 번갈아 시도)
        if (fresh && this.rec.id) {
          const r = await SL.db.get(this.rec.id);
          if (r && r.blob) src = this._tries % 2 ? URL.createObjectURL(r.blob) : await SL.blobUrlSafe(r);
        }
        await SL.loadVideo(v, src); this.fit();
        await Promise.race([SL.seek(v, t || (this.rec.phases ? this.rec.phases.t.address : 0.001)), new Promise(ok => setTimeout(ok, 2500))]);
        v.removeAttribute('poster');
      })().catch(() => {}).finally(() => { this._busy = 0; });
    }
    setSpeed(s) {
      this.speed = s; this.v.playbackRate = s;
      SL.$$('[data-s]', this.el).forEach(b => b.classList.toggle('on', +b.dataset.s === s));
      SL.$('.spd', this.el).textContent = s + 'x';
    }
    step(d) {
      this.v.pause();
      const fps = this.rec.fps || SL.settings.frameStep || 30;
      this.v.currentTime = SL.clamp(this.v.currentTime + d / fps, 0, Math.max(0, (this.v.duration || 0) - 0.001));
    }
    jump(k) {
      const ph = this.rec.phases; if (!ph) return;
      this.v.pause(); this.v.currentTime = ph.t[k] + 0.001;
      this.showPhase(SL.PHASES.findIndex(p => p.key === k));
    }
    // 구간 이동 바: 지금 보여주는 구간 번호 표시
    showPhase(i) {
      const ph = this.rec.phases; if (!ph || i < 0 || i === this._pi) return;
      this._pi = i; const p = SL.PHASES[i];
      SL.$('.pno', this.el).textContent = `${i + 1}/${SL.PHASES.length}`;
      SL.$('.pname b', this.el).textContent = p.name;
      SL.$('.pname small', this.el).textContent = ph.t[p.key].toFixed(2) + 's';
      SL.$$('.pdots i', this.el).forEach((d, j) => d.classList.toggle('on', j === i));
      SL.$('[data-pn="-1"]', this.el).disabled = i === 0;
      SL.$('[data-pn="1"]', this.el).disabled = i === SL.PHASES.length - 1;
    }
    stepPhase(d) {
      if (!this.rec.phases) return SL.toast('구간 분석이 된 영상에서만 쓸 수 있어요');
      const i = SL.clamp((this._pi ?? 0) + d, 0, SL.PHASES.length - 1);
      this._pi = -1; this.jump(SL.PHASES[i].key);
      const c = SL.$('.pcur', this.el); c.classList.remove('flip-l', 'flip-r'); void c.offsetWidth; c.classList.add(d > 0 ? 'flip-l' : 'flip-r');
    }
    bindPhaseSwipe() {
      const c = SL.$('.pcur', this.el); let x0 = null, moved = false;
      c.addEventListener('pointerdown', e => { x0 = e.clientX; moved = false; c.setPointerCapture(e.pointerId); });
      c.addEventListener('pointermove', e => { if (x0 == null) return; const dx = e.clientX - x0; c.style.transform = `translateX(${SL.clamp(dx, -60, 60) * 0.5}px)`; if (Math.abs(dx) > 8) moved = true; });
      const end = e => {
        if (x0 == null) return; const dx = e.clientX - x0; x0 = null; c.style.transform = '';
        if (Math.abs(dx) > 35) this.stepPhase(dx < 0 ? 1 : -1);
        else if (!moved && this.rec.phases) { const k = SL.PHASES[Math.max(0, this._pi ?? 0)].key; this._pi = -1; this.jump(k); }   // 탭 = 표시된 구간으로
      };
      c.addEventListener('pointerup', end); c.addEventListener('pointercancel', () => { x0 = null; c.style.transform = ''; });
      c.addEventListener('dblclick', e => e.preventDefault());
    }
    get idx() { const f = this.rec.frames; if (!f) return 0; return SL.clamp(Math.round(SL.fi(this.rec, this.v.currentTime)), 0, f.length - 1); }

    paint() {
      const v = this.v, d = v.duration || 0;
      if (d) { if (document.activeElement !== this.range) this.range.value = Math.round(v.currentTime / d * 1000); this.tEl.textContent = `${SL.fmtTime(v.currentTime)} / ${SL.fmtTime(d)}`; }
      const ctx = this.octx, W = this.ov.width, H = this.ov.height, dpr = window.devicePixelRatio || 1;
      ctx.clearRect(0, 0, W, H);
      const fr = this.rec.frames; if (!fr || !fr.length) return;
      const i = this.idx, ph = this.rec.phases;
      // 현재 구간 표시
      const hud = SL.$('.phn', this.el);
      if (ph) {
        let cur = null; SL.PHASES.forEach(p => { if (i >= ph.idx[p.key]) cur = p.key; });
        if (i < ph.idx.address) cur = null;
        if (this._hud !== cur) { this._hud = cur; hud.style.display = cur ? '' : 'none'; if (cur) hud.textContent = SL.phaseName(cur); }
        const ci = SL.PHASES.findIndex(p => p.key === (cur || 'address'));
        this._lastPi = ci;
        if (!v.paused || document.activeElement === this.range) this.showPhase(ci);   // 재생·탐색 중엔 지금 구간을 따라감
      }
      if (this.showGuide && this.rec.guides) SL.guides.draw(ctx, this.rec.guides, W, H, dpr, !this.layer.tool);
      const path = this.path(this.source), fi = SL.clamp(SL.fi(this.rec, v.currentTime), 0, fr.length - 1);
      const at = (x) => { // 프레임 사이 위치까지 보간 → 슬로모에서도 끊기지 않게
        const i0 = Math.floor(x), i1 = Math.min(fr.length - 1, i0 + 1), f = x - i0, p0 = path[i0], p1 = path[i1];
        if (p0 && p1) return [p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f];
        return p0 || null;
      };
      if (this.showTracer) {
        // 경로 → 캔버스 좌표 (끊긴 곳마다 나눔, 너무 가까운 점은 건너뛰어 떨림 제거)
        // 인식 점의 잔떨림을 [1,2,1] 필터 6번으로 다듬음 (양끝 점은 그대로 → 탑·임팩트·현재 위치는 안 밀림)
        const smooth = P => {
          let Q = P;
          for (let pass = 0; pass < 6; pass++) Q = Q.map((p, k) => k === 0 || k === Q.length - 1 ? p
            : [(Q[k - 1][0] + 2 * p[0] + Q[k + 1][0]) / 4, (Q[k - 1][1] + 2 * p[1] + Q[k + 1][1]) / 4]);
          return Q;
        };
        const runs = (a, b) => {
          if (b <= a) return [];
          const pts = []; for (let k = a; k < b; k++) pts.push(path[k]); pts.push(at(b));
          const out = []; let run = [];
          const flush = () => {
            if (run.length > 1) {
              const P = [], minD = 3.5 * dpr;
              run.forEach((p, k) => { const q = [p[0] * W, p[1] * H], l = P[P.length - 1]; if (!l || k === run.length - 1 || Math.hypot(q[0] - l[0], q[1] - l[1]) >= minD) P.push(q); });
              if (P.length > 1) out.push(P.length > 4 ? smooth(P) : P);
            }
            run = [];
          };
          pts.forEach(p => { if (p) run.push(p); else flush(); }); flush();
          return out;
        };
        const mix = (c0, c1, t) => c0.map((v, j) => Math.round(v + (c1[j] - v) * t));
        // 리본: 넓고 옅은 빛 + 가는 심지. 꼬리는 옅고 헤드 쪽으로 갈수록 진하고 두꺼워짐 (Catmull-Rom 곡선)
        // 샷 트레이서 스타일: 굵고 선명한 단색 리본 + 은은한 그림자 (꼬리 쪽만 살짝 가늘고 옅음)
        const ribbon = (P, c0, c1, t0 = 0, t1 = 1) => {
          const n = P.length - 1, parts = Math.min(n, 24), size = Math.ceil(n / parts);
          ctx.lineJoin = 'round';
          for (const pass of [0, 1]) for (let s0 = 0; s0 < n; s0 += size) {
            const s1 = Math.min(n, s0 + size), t = t0 + (t1 - t0) * ((s0 + s1) / 2 / n), c = mix(c0, c1, t), a = 0.8 + 0.2 * t;
            // 조각 사이 겹침이 없도록 이음매는 butt, 양끝만 둥글게
            ctx.lineCap = s0 === 0 || s1 === n ? 'round' : 'butt';
            ctx.beginPath(); ctx.moveTo(P[s0][0], P[s0][1]);
            for (let k = s0; k < s1; k++) {
              const p0 = P[Math.max(0, k - 1)], p1 = P[k], p2 = P[k + 1], p3 = P[Math.min(n, k + 2)];
              ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
            }
            const w = (4.5 + 2.5 * t) * dpr;
            if (pass === 0) { ctx.strokeStyle = `rgba(0,0,0,${0.18 * a})`; ctx.lineWidth = w + 3 * dpr; }   // 밝은 배경에서도 테두리가 보이게
            else { ctx.strokeStyle = `rgba(${c},${a})`; ctx.lineWidth = w; }
            ctx.stroke();
          }
          ctx.lineCap = 'round';
        };
        const BACK = [[255, 236, 90], [255, 196, 0]], DOWN = [[255, 140, 26], [240, 36, 36]];
        if (ph) {
          runs(ph.idx.address, Math.min(fi, ph.idx.top)).forEach(P => ribbon(P, BACK[0], BACK[1]));
          if (fi > ph.idx.top) {
            // 다운스윙: 탑(노랑) → 임팩트(빨강), 임팩트 뒤 팔로스루는 빨강 유지
            const imp = ph.idx.impact;
            runs(ph.idx.top, Math.min(fi, imp)).forEach(P => ribbon(P, DOWN[0], DOWN[1]));
            // 팔로스루 뒤(피니시)는 클럽이 몸 뒤로 넘어가 인식이 흔들리므로 팔로스루까지만 그림
            if (fi > imp) runs(imp, Math.min(fi, ph.idx.follow)).forEach(P => ribbon(P, DOWN[1], DOWN[1], 1, 0.6));
          }
        } else runs(0, fi).forEach(P => ribbon(P, DOWN[0], DOWN[1]));
        const p = at(fi);
        if (p) {
          const x = p[0] * W, y = p[1] * H;
          ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.5 * dpr;
          ctx.beginPath(); ctx.arc(x, y, 4 * dpr, 0, 7); ctx.fill(); ctx.stroke();
        }
        ctx.textBaseline = 'alphabetic';
      }
      if (this.showSkel && fr[i] && fr[i].lm) {
        SwingPlayer.skeleton(ctx, fr[i].lm, W, H, dpr);
        // 진단된 문제 부위: 해당 구간에서 주황 → 문제 장면 근처에서 빨강
        const lm = fr[i].lm, d = this.rec.diagnosis, ph2 = this.rec.phases;
        (d && d.issues || []).forEach(is => {
          if (!is.win || i < is.win[0] || i > is.win[1]) return;
          const col = ph2 && Math.abs(i - ph2.idx[is.phase]) <= 3 ? '#FF3B30' : '#FF8A1F';
          ctx.globalAlpha = 0.8; ctx.strokeStyle = col; ctx.lineWidth = 4 * dpr; ctx.lineCap = 'round'; ctx.shadowColor = col; ctx.shadowBlur = 8 * dpr;
          (is.hl || []).forEach(([a, b]) => { if (!lm[a] || !lm[b] || lm[a][2] < 0.3 || lm[b][2] < 0.3) return; ctx.beginPath(); ctx.moveTo(lm[a][0] * W, lm[a][1] * H); ctx.lineTo(lm[b][0] * W, lm[b][1] * H); ctx.stroke(); });
          ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        });
      }
      if (this.showPosture && this._post) SL.posture.draw(ctx, this._post, fi, W, H, dpr);
    }

    // 손/클럽헤드 좌표를 가우시안으로 다듬은 경로 (정규화 좌표, 없는 프레임은 null)
    path(src) {
      this._paths = this._paths || {};
      if (this._paths[src]) return this._paths[src];
      const fr = this.rec.frames;
      const raw = fr.map(f => {
        if (src === 'club') return f.club ? [f.club[0], f.club[1]] : null;
        if (!f.lm) return null; const a = f.lm[15], b = f.lm[16];
        return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      });
      // 짧은 공백(4프레임 이하) 선형 보간
      for (let i = 0; i < raw.length; i++) {
        if (raw[i]) continue;
        let j = i; while (j < raw.length && !raw[j]) j++;
        if (i > 0 && j < raw.length && j - i <= 4) for (let k = i; k < j; k++) { const r = (k - i + 1) / (j - i + 1); raw[k] = [raw[i - 1][0] + (raw[j][0] - raw[i - 1][0]) * r, raw[i - 1][1] + (raw[j][1] - raw[i - 1][1]) * r]; }
        i = j;
      }
      // 한두 프레임만 튀는 오검출은 중앙값으로 제거 (촘촘한 영상일수록 창을 넓게)
      // 클럽은 분석 때 이미 튄 점을 걸렀고, 임팩트처럼 빠른 순간을 깎지 않도록 중앙값은 손에만
      const mr = src === 'club' ? 0 : (this.rec.slow || 1) > 1 ? 2 : 1, med = raw.map(p => p && p.slice());
      for (let i = 0; i < raw.length; i++) {
        if (!raw[i]) continue;
        const win = []; for (let k = -mr; k <= mr; k++) if (raw[i + k]) win.push(raw[i + k]);
        if (!mr || win.length < 3) continue;
        for (const c of [0, 1]) { const v = win.map(q => q[c]).sort((a, b) => a - b); med[i][c] = v[v.length >> 1]; }
      }
      raw.splice(0, raw.length, ...med);
      // 슬로모션은 프레임이 촘촘해 프레임당 떨림 비중이 커지므로 보정 폭을 배율에 맞춰 넓힘
      const dens = Math.sqrt(SL.clamp(this.rec.slow || 1, 1, 8));
      const sigma = (src === 'club' ? 1.3 : 1.6) * dens, R = Math.ceil(sigma * 2.5);
      const out = raw.map((p, i) => {
        if (!p) return null;
        let sx = 0, sy = 0, sw = 0;
        for (let k = -R; k <= R; k++) { const q = raw[i + k]; if (!q) continue; const w = Math.exp(-(k * k) / (2 * sigma * sigma)); sx += q[0] * w; sy += q[1] * w; sw += w; }
        return [sx / sw, sy / sw];
      });
      return (this._paths[src] = out);
    }

    // 클럽 인식 모델(v0.9~)로 찾은 기록만 클럽헤드 궤적을 씀 (예전 방식 좌표는 오검출이 많음)
    static hasClub(rec) { return !!(rec.clubVer && rec.frames && rec.frames.filter(f => f.club).length >= 6); }

    static skeleton(ctx, lm, W, H, dpr = 1, col = COL_SKEL, alpha = 0.5) {
      ctx.save(); ctx.globalAlpha = alpha;              // 몸이 잘 보이도록 반투명
      ctx.strokeStyle = col; ctx.lineWidth = 2 * dpr; ctx.lineCap = 'round';
      SL.pose.EDGES.forEach(([a, b]) => {
        if (!lm[a] || !lm[b] || lm[a][2] < 0.3 || lm[b][2] < 0.3) return;
        ctx.beginPath(); ctx.moveTo(lm[a][0] * W, lm[a][1] * H); ctx.lineTo(lm[b][0] * W, lm[b][1] * H); ctx.stroke();
      });
      ctx.fillStyle = '#fff';
      [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].forEach(k => {
        if (!lm[k] || lm[k][2] < 0.3) return; ctx.beginPath(); ctx.arc(lm[k][0] * W, lm[k][1] * H, 2.6 * dpr, 0, 7); ctx.fill();
      });
      ctx.restore();
    }

    // ---------- 보조선 ----------
    async toggleGuides(btn) {
      if (this.showGuide) { this.showGuide = false; btn.classList.remove('on'); return; }
      if (this.rec.guides && this.rec.guides.v !== 2) delete this.rec.guides;   // 예전 형식이면 다시 계산
      if (!this.rec.guides) {
        btn.disabled = true; btn.lastChild.textContent = '계산 중…';
        try { await this.computeGuides(); } catch (e) { console.warn(e); }
        btn.disabled = false; btn.lastChild.textContent = '보조선';
        if (!this.rec.guides) { SL.toast('어드레스 자세에서 관절을 찾지 못했어요'); return; }
        const g = this.rec.guides;
        if (g.mode === 'front') SL.toast('어드레스 때 골반 양끝 선이에요 · 백스윙 때 선 밖으로 나가면 스웨이', 3500);
        else SL.toast(g.detected ? '샤프트를 찾아 보조선을 그렸어요 · 흰 점을 끌어 조정할 수 있어요' : '샤프트를 못 찾아 평균 각도로 그렸어요 · 흰 점(공)을 끌어 맞춰 주세요', 3500);
      }
      this.showGuide = true; btn.classList.add('on');
    }

    async computeGuides() {
      const fr = this.rec.frames, ph = this.rec.phases;
      let idx = ph ? ph.idx.address : fr.findIndex(f => f.lm);
      if (idx < 0 || !fr[idx] || !fr[idx].lm) idx = fr.findIndex(f => f.lm);
      if (idx < 0) return;
      const lm = fr[idx].lm, v = this.v, t0 = v.currentTime, wasPlaying = !v.paused;
      v.pause();
      await this.ready;
      await SL.seek(v, fr[idx].t + 0.001);
      const vw = v.videoWidth, vh = v.videoHeight;
      const gw = 540, gh = Math.round(540 * vh / vw), c = document.createElement('canvas');
      c.width = gw; c.height = gh; const cx = c.getContext('2d', { willReadFrequently: true });
      cx.drawImage(v, 0, 0, gw, gh);
      const d = cx.getImageData(0, 0, gw, gh).data, gray = new Uint8Array(gw * gh);
      for (let p = 0, q = 0; p < gray.length; p++, q += 4) gray[p] = (d[q] * 77 + d[q + 1] * 150 + d[q + 2] * 29) >> 8;
      let mask = null;
      try {       // 사람 마스크로 엉덩이 끝 찾기 (8초 넘으면 건너뜀)
        const big = document.createElement('canvas'); big.width = Math.min(720, vw); big.height = Math.round(big.width * vh / vw);
        big.getContext('2d').drawImage(v, 0, 0, big.width, big.height);
        mask = await Promise.race([SL.photoFx.personMask(big), SL.sleep(8000).then(() => null)]);
      } catch (e) { console.warn('mask', e); }
      this.rec.guides = this.rec.view === 'front' ? SL.guides.computeFront(lm, vw / vh, mask)
        : SL.guides.compute(lm, vw / vh, { gray, w: gw, h: gh }, mask);
      await SL.db.put(this.rec);
      v.currentTime = t0; if (wasPlaying) v.play().catch(() => {});
    }

    bindGuideDrag() {
      let drag = null;
      const pos = (e) => { const r = this.stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r]; };
      this.stage.addEventListener('pointerdown', (e) => {
        const g = this.rec.guides; if (!this.showGuide || !g || g.mode === 'front' || this.layer.tool) return;
        const [x, y, r] = pos(e);
        const near = (p) => Math.hypot((p[0] - x) * r.width, (p[1] - y) * r.height) < 26;
        drag = near(g.ball) ? 'ball' : null;
        if (!drag) return;
        e.preventDefault(); this.stage.setPointerCapture(e.pointerId); this.v.pause();
      });
      this.stage.addEventListener('pointermove', (e) => {
        if (!drag) return; e.preventDefault();
        const g = this.rec.guides, [x, y] = pos(e);
        g.ball = [SL.clamp(x, 0, 1), SL.clamp(y, 0, 1)];
      });
      const end = () => { if (!drag) return; drag = null; this._dragged = true; this.rec.guides.edited = true; SL.db.put(this.rec); };
      this.stage.addEventListener('pointerup', end); this.stage.addEventListener('pointercancel', end);
    }

    destroy() { cancelAnimationFrame(this.raf); clearInterval(this._stall); clearInterval(this._watch); this.ro.disconnect(); this.layer.destroy(); this.v.pause(); this.v.removeAttribute('src'); this.v.load(); }
  }
  SL.SwingPlayer = SwingPlayer;
})(window.SL);
