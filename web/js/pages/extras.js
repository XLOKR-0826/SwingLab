// 추후 기능 페이지(샷데이터·대회·스토어) + 더보기(설정)
(function (SL) {
  SL.route('shotdata', async (view) => {
    const all = (await SL.db.all()).filter(r => r.shot);
    const avg = (arr) => arr.length ? +(arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1) : null;
    // 클럽별 평균 (정면 영상의 볼 스피드·발사각·캐리)
    const byClub = {};
    all.forEach(r => { const s = r.shot, k = r.club || '기타'; (byClub[k] = byClub[k] || []).push(s); });
    const rows = Object.entries(byClub).map(([club, ss]) => {
      const pick = f => ss.map(s => s[f]).filter(v => v != null);
      const bs = pick('ballSpeed'), la = pick('launch'), ca = pick('carry'), hs = pick('headSpeed'), dr = pick('startDir');
      return `<tr><td>${SL.esc(club)}</td><td>${ss.length}</td><td>${avg(bs) ?? '-'}</td><td>${avg(la) ?? '-'}</td><td>${avg(hs) ?? '-'}</td><td>${avg(ca) != null ? Math.round(avg(ca)) : '-'}</td><td>${avg(dr) == null ? '-' : (avg(dr) > 0 ? 'R' : 'L') + Math.abs(avg(dr))}</td></tr>`;
    }).join('');
    const items = [
      ['a', '스윙', '템포 · 백스윙/다운스윙 시간 · 머리 이동 · 스웨이 · 어깨/골반 회전(정면)', '모든 영상'],
      ['b', '볼·클럽', '볼 스피드 · 발사각 · 헤드 스피드 · 스매시 팩터 (정면) / 출발 방향 · 클럽 궤도 (후방)', '240fps 슬로모션'],
      ['c', '비거리', '캐리 · 최고 높이 — 볼 스피드와 발사각에 클럽별 평균 스핀을 넣어 계산한 추정치', '정면 슬로모션'],
    ];
    view.innerHTML = `${SL.pageHead('샷 데이터')}
      <div class="soon-hero"><span class="tag">카메라 측정</span><h2>휴대폰 슬로모션으로 재는 샷 데이터</h2>
        <p>볼 지름(42.67mm)을 화면 속 자로 써서 따로 보정 없이 속도와 각도를 계산해요. 스핀·페이스 각도는 카메라로 잴 수 없어 넣지 않았어요.</p></div>
      <a class="btn primary block" style="margin-top:14px" href="#/analyze">${SL.icon('upload')}슬로모션 영상 올리기</a>
      <h2 class="sec">측정 항목</h2>
      <div class="card" style="padding:4px 16px">${items.map(([k, a, b, c]) => `<div class="cause"><span class="ci"><i class="sd-dot ${k}" style="width:10px;height:10px"></i></span><div><b>${a} <span class="tiny muted">${c}</span></b><p>${b}</p></div></div>`).join('')}</div>
      <h2 class="sec">촬영 방법</h2>
      <div class="card">
        <div class="tip"><i>1</i>삼각대 고정, 카메라 앱 '슬로모'(240fps)</div>
        <div class="tip"><i>2</i>정면: 허리 높이, 볼에서 3m 정도 떨어져 몸과 볼이 다 보이게</div>
        <div class="tip"><i>3</i>후방: 볼 뒤 타깃 라인 위, 볼이 날아가는 쪽이 화면 위쪽으로</div>
        <div class="tip"><i>4</i>업로드할 때 '슬로모 240fps'와 촬영 방향을 꼭 골라 주세요</div>
      </div>
      <h2 class="sec">클럽별 평균</h2>
      ${all.length ? `<div class="card"><table class="t"><tr><th>클럽</th><th>샷</th><th>볼 m/s</th><th>발사각</th><th>헤드 m/s</th><th>캐리 m</th><th>방향°</th></tr>${rows}</table>
        <p class="tiny muted" style="margin-top:8px">캐리는 추정치예요.</p></div>
        <div style="margin-top:10px">${all.slice(0, 10).map(SL.recCard).join('')}</div>`
        : `<div class="empty">${SL.icon('chart')}아직 측정한 샷이 없어요</div>`}`;
  });

  // 처음 쓸 때 한 번: 실력 수준 고르기 (진단 기준·피드백 개수·코칭 문구가 달라짐)
  SL.levelSheet = (onDone) => SL.sheet(`<h3 style="margin:4px 0 4px">골프 실력을 알려 주세요</h3>
      <p class="small muted" style="margin-bottom:12px">수준에 맞춰 진단 기준과 피드백 개수를 바꿔요. MY에서 언제든 바꿀 수 있어요.</p>
      <div class="lv-pick">${Object.entries(SL.analyzer.LEVELS).map(([k, v]) => `<button data-l="${k}"><b>${v.name}</b><span>${v.desc}</span></button>`).join('')}</div>`,
    (sheet, close) => sheet.addEventListener('click', e => {
      const b = e.target.closest('[data-l]'); if (!b) return;
      SL.settings.level = b.dataset.l; SL.saveSettings(); close();
      SL.toast(`${SL.analyzer.LEVELS[b.dataset.l].name} 기준으로 맞췄어요`); onDone && onDone();
    }));

  SL.route('more', async (view) => {
    const s = SL.settings;
    view.innerHTML = `<header class="pagehead left" style="margin:0 0 8px"><h1 style="font-size:22px">MY</h1></header>
      <div class="card">
        <div class="list-row"><span>이름</span><input id="nm" value="${SL.esc(s.name)}" style="background:none;border:0;text-align:right;color:var(--sub);outline:0;width:50%"></div>
        <div class="list-row" style="flex-direction:column;align-items:flex-start;gap:10px"><span>내 수준</span><div class="chips" id="lvl" style="margin:0;flex-wrap:wrap;overflow:visible;width:100%">${Object.entries(SL.analyzer.LEVELS).map(([k, v]) => `<button class="chip ${s.level === k ? 'on' : ''}" data-l="${k}">${v.name}</button>`).join('')}</div></div>
        <div class="list-row"><span>스윙 방향</span><div class="seg" id="hand" style="width:170px"><button data-h="right" class="${s.hand === 'right' ? 'on' : ''}">오른손</button><button data-h="left" class="${s.hand === 'left' ? 'on' : ''}">왼손</button></div></div>
        <div class="list-row"><span>분석 프레임</span><div class="seg" id="fps" style="width:170px"><button data-f="30" class="${s.analysisFps == 30 ? 'on' : ''}">30fps</button><button data-f="60" class="${s.analysisFps == 60 ? 'on' : ''}">60fps</button></div></div>
        <div class="list-row"><span>클럽헤드 인식</span><div class="seg" id="club" style="width:170px"><button data-c="on" class="${SL.clubOn() ? 'on' : ''}">켜기</button><button data-c="off" class="${SL.clubOn() ? '' : 'on'}">끄기</button></div></div>
      </div>
      <p class="tiny dim" style="margin:8px 4px 0">60fps는 더 정밀하지만 분석 시간이 2배 걸려요.<br>클럽헤드 인식은 메모리를 많이 써서 폰에서는 기본으로 꺼져 있어요. 끄면 궤적은 손 경로로, 헤드 스피드·클럽 궤도는 빠져요.</p>
      <h2 class="sec">유튜브 연결</h2>
      <div class="card">
        <div class="small muted" style="margin-bottom:8px">YouTube Data API 키를 넣으면 추천 드릴에 실제 영상 썸네일·제목이 표시돼요. 키는 이 기기에만 저장돼요.</div>
        <input class="input" id="ytk" autocomplete="off" spellcheck="false" placeholder="AIza로 시작하는 키" value="${SL.esc(s.ytKey || '')}">
        <div class="grid2" style="margin-top:10px"><button class="btn sm" id="ytSave">저장</button><button class="btn sm primary" id="ytTest">연결 테스트</button></div>
        <div class="tiny muted" id="ytMsg" style="margin-top:8px"></div>
      </div>
      <div class="card" style="margin-top:14px">
        <a class="list-row" href="#/shotdata"><span>샷 데이터</span><span class="r">${SL.icon('chev').replace('<svg', '<svg width="16" height="16"')}</span></a>
        <button class="list-row" id="homePhoto" style="width:100%">
          <span>홈 사진 바꾸기</span><span class="r">${SL.icon('chev').replace('<svg', '<svg width="16" height="16"')}</span></button>
        <a class="list-row" href="#/tour"><span>대회 정보 (준비중)</span><span class="r">${SL.icon('chev').replace('<svg', '<svg width="16" height="16"')}</span></a>
        <a class="list-row" href="#/store"><span>스토어 (준비중)</span><span class="r">${SL.icon('chev').replace('<svg', '<svg width="16" height="16"')}</span></a>
        <a class="list-row" href="#/drills"><span>드릴 라이브러리</span><span class="r">${SL.icon('chev').replace('<svg', '<svg width="16" height="16"')}</span></a>
        <div class="list-row"><span>저장 공간</span><span class="r" id="usage">-</span></div>
        <button class="list-row" id="wipe" style="width:100%;color:var(--red)">모든 기록 삭제</button>
      </div>
      <p class="tiny dim" style="margin-top:16px;text-align:center">SwingLab v${SL.VERSION} · 영상은 이 기기 브라우저에만 저장돼요</p>`;
    SL.$('#nm', view).addEventListener('change', e => { s.name = e.target.value.trim() || '사용자'; SL.saveSettings(); SL.toast('저장했어요'); });
    SL.$('#hand', view).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; s.hand = b.dataset.h; SL.saveSettings(); SL.$$('#hand button', view).forEach(x => x.classList.toggle('on', x === b)); });
    SL.$('#lvl', view).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; s.level = b.dataset.l; SL.saveSettings(); SL.$$('#lvl button', view).forEach(x => x.classList.toggle('on', x === b)); SL.toast(`${SL.analyzer.LEVELS[s.level].name} 기준으로 진단과 피드백을 맞췄어요`); });
    SL.$('#club', view).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; s.clubDetect = b.dataset.c; SL.saveSettings(); SL.$$('#club button', view).forEach(x => x.classList.toggle('on', x === b)); if (b.dataset.c === 'on' && SL.isPhone) SL.toast('폰에서는 분석 중 새로고침될 수 있어요. 그러면 자동으로 다시 꺼져요', 3500); });
    SL.$('#fps', view).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; s.analysisFps = +b.dataset.f; SL.saveSettings(); SL.$$('#fps button', view).forEach(x => x.classList.toggle('on', x === b)); });
    const ytSave = () => { s.ytKey = SL.$('#ytk', view).value.trim(); SL.saveSettings(); SL.yt.clearCache(); };
    SL.$('#ytSave', view).onclick = () => { ytSave(); SL.toast(s.ytKey ? '키를 저장했어요' : '키를 지웠어요'); };
    SL.$('#ytTest', view).onclick = async () => {
      ytSave(); const m = SL.$('#ytMsg', view);
      if (!s.ytKey) { m.textContent = '키를 먼저 입력해 주세요'; return; }
      m.textContent = '확인 중…';
      try { const v = await SL.yt.search('골프 스윙 드릴', { force: true }); m.textContent = v ? `연결 성공 — "${v.title}"` : '연결됐지만 결과가 없어요'; }
      catch (e) { m.textContent = '실패: ' + e.message; }
    };
    SL.$('#homePhoto', view).onclick = () => SL.editHomePhoto();
    SL.$('#wipe', view).onclick = async () => { if (confirm('저장된 모든 스윙 영상과 분석을 삭제할까요? 되돌릴 수 없어요.')) { await SL.db.clear(); SL.toast('모두 삭제했어요'); } };
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => SL.$('#usage', view).textContent = `${(e.usage / 1e6).toFixed(1)}MB 사용`).catch(() => {});
  });
})(window.SL);
