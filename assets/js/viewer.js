(() => {
  'use strict';

  const STORAGE_KEY = 'tournament_bracket_studio_v1';
  const CLOUD_URL_KEY = 'tournament_cloud_url_v1';
  const DEFAULT_COLUMNS = [
    { id: 'role', label: 'Vai trò', type: 'role' },
    { id: 'name', label: 'Họ và tên', type: 'text' },
    { id: 'mssv', label: 'MSSV', type: 'text' },
    { id: 'className', label: 'Lớp', type: 'text' },
    { id: 'ign', label: 'Tên trong game', type: 'text' },
    { id: 'uid', label: 'UID', type: 'text' }
  ];

  const state = {
    tournamentName: 'GIẢI ĐẤU VÔ ĐỊCH MỞ RỘNG',
    mode: 'single',
    shareShowBracket: true,
    zoom: 1,
    columns: DEFAULT_COLUMNS.map(c => ({ ...c })),
    teams: [],
    matches: new Map(),
    sections: [],
    activeTeamId: null,
    isFromHash: false
  };

  const els = {
    tournamentName: document.getElementById('viewer-tournament-name'),
    subtitle: document.getElementById('viewer-subtitle'),
    syncStatusPill: document.getElementById('sync-status-pill'),
    summaryPill: document.getElementById('viewer-summary-pill'),
    btnViewTeams: document.getElementById('btn-view-teams'),
    btnZoomOut: document.getElementById('btn-zoom-out'),
    btnZoomIn: document.getElementById('btn-zoom-in'),
    btnZoomReset: document.getElementById('btn-zoom-reset'),
    zoomLabel: document.getElementById('zoom-label'),
    btnPrint: document.getElementById('btn-print'),
    bracketCanvas: document.getElementById('bracket-canvas'),
    modal: document.getElementById('viewer-team-modal'),
    modalTitle: document.getElementById('viewer-modal-title'),
    teamNav: document.getElementById('viewer-team-nav'),
    teamSelect: document.getElementById('viewer-team-select'),
    teamName: document.getElementById('viewer-team-name'),
    teamTag: document.getElementById('viewer-team-tag'),
    memberCount: document.getElementById('viewer-member-count'),
    membersThead: document.getElementById('viewer-members-thead'),
    membersTbody: document.getElementById('viewer-members-tbody'),
    btnCloseModal: document.getElementById('btn-close-viewer-modal'),
    btnDoneModal: document.getElementById('btn-done-viewer-modal')
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function nextPow2(n) {
    let p = 2;
    while (p < n) p *= 2;
    return p;
  }

  function decodeShareData(str) {
    let b64 = str.trim().replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function getTeamById(id) {
    if (!id || id === 'BYE') return null;
    return state.teams.find(t => t.id === id) || null;
  }

  function getTeamSeed(id) {
    const idx = state.teams.findIndex(t => t.id === id);
    return idx >= 0 ? idx + 1 : '—';
  }

  function applyData(data, fromHash = false) {
    if (!data || !Array.isArray(data.teams)) return false;
    state.tournamentName = data.tournamentName || 'GIẢI ĐẤU VÔ ĐỊCH MỞ RỘNG';
    state.mode = data.mode === 'double' ? 'double' : 'single';
    state.shareShowBracket = data.shareShowBracket !== false;
    state.columns = Array.isArray(data.columns) && data.columns.length
      ? data.columns
      : DEFAULT_COLUMNS.map(c => ({ ...c }));
    state.teams = data.teams;
    state.matches = Array.isArray(data.matches) ? new Map(data.matches) : new Map();
    state.isFromHash = fromHash;

    buildSectionsFromMatches();
    renderAll();

    if (!els.modal.classList.contains('hidden')) {
      renderViewerModal();
    }
    return true;
  }

  function getCloudUrl() {
    return (localStorage.getItem(CLOUD_URL_KEY) || window.TOURNAMENT_CLOUD_URL || '').trim();
  }

  function loadInitialData() {
    const hash = window.location.hash || '';
    if (hash.startsWith('#data=')) {
      try {
        const data = decodeShareData(hash.slice(6));
        if (applyData(data, true)) {
          els.syncStatusPill.textContent = '🔗 Bản chia sẻ từ link';
          return;
        }
      } catch (_) {
        // Fallback to Cloud / localStorage
      }
    }

    let hasLocal = false;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (applyData(data, false)) {
          els.syncStatusPill.textContent = '🟢 Đồng bộ trực tiếp';
          hasLocal = true;
        }
      }
    } catch (_) {
      // Ignore
    }

    const cloudUrl = getCloudUrl();
    if (cloudUrl) {
      fetch(cloudUrl, { cache: 'no-store' })
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (data && applyData(data, false)) {
            els.syncStatusPill.textContent = '☁️ Đồng bộ từ Cloud';
          } else if (!hasLocal) {
            renderAll();
          }
        })
        .catch(() => {
          if (!hasLocal) renderAll();
        });
      return;
    }

    if (hasLocal) return;

    fetch('assets/data/data.json', { cache: 'no-store' })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data && applyData(data, false)) {
          els.syncStatusPill.textContent = '📄 Dữ liệu công khai';
        } else {
          renderAll();
        }
      })
      .catch(() => renderAll());
  }

  function buildSectionsFromMatches() {
    const sections = [];
    if (state.teams.length < 2 || state.matches.size === 0) {
      state.sections = sections;
      return;
    }

    const size = nextPow2(state.teams.length);
    const numWinRounds = Math.log2(size);

    const winRounds = [];
    for (let r = 1; r <= numWinRounds; r++) {
      const count = size / Math.pow(2, r);
      const ids = [];
      for (let m = 0; m < count; m++) {
        const id = `W-${r}-${m}`;
        if (state.matches.has(id)) ids.push(id);
      }
      if (ids.length) winRounds.push(ids);
    }

    sections.push({
      key: 'winners',
      title: state.mode === 'double' ? 'Nhánh Thắng (Upper Bracket)' : 'Sơ Đồ Loại Trực Tiếp',
      cssClass: 'winners',
      rounds: winRounds
    });

    if (state.mode === 'double') {
      const loserRounds = [];
      const totalLoserRounds = 2 * Math.max(0, numWinRounds - 1);
      for (let lr = 1; lr <= totalLoserRounds; lr++) {
        const ids = [];
        for (const [id, m] of state.matches.entries()) {
          if (m.section === 'losers' && m.round === lr) {
            ids.push(id);
          }
        }
        ids.sort((a, b) => state.matches.get(a).index - state.matches.get(b).index);
        if (ids.length) loserRounds.push(ids);
      }
      if (loserRounds.length) {
        sections.push({
          key: 'losers',
          title: 'Nhánh Thua (Lower Bracket)',
          cssClass: 'losers',
          rounds: loserRounds
        });
      }

      if (state.matches.has('GF-1-0')) {
        sections.push({
          key: 'grand',
          title: 'Chung Kết Tổng (Grand Final)',
          cssClass: 'grand',
          rounds: [['GF-1-0']]
        });
      }
    }

    state.sections = sections;
  }

  function getRoundTitle(sectionKey, roundIndex, totalRounds) {
    if (sectionKey === 'grand') return 'Chung Kết Tổng';
    if (sectionKey === 'winners') {
      if (roundIndex === totalRounds) {
        return state.mode === 'double' ? 'CK Nhánh Thắng' : 'Chung Kết';
      }
      if (roundIndex === totalRounds - 1 && totalRounds >= 2) return 'Bán Kết';
      if (roundIndex === totalRounds - 2 && totalRounds >= 3) return 'Tứ Kết';
      return `Vòng ${roundIndex}`;
    }
    if (sectionKey === 'losers') {
      if (roundIndex === totalRounds) return 'CK Nhánh Thua';
      return `Nhánh Thua • V${roundIndex}`;
    }
    return `Vòng ${roundIndex}`;
  }

  function getChampionTeam() {
    if (!state.sections.length) return null;
    const lastSec = state.sections[state.sections.length - 1];
    const lastRound = lastSec.rounds[lastSec.rounds.length - 1];
    const finalMatch = state.matches.get(lastRound[0]);
    if (!finalMatch || finalMatch.winnerSlot === null) return null;
    return getTeamById(finalMatch.slots[finalMatch.winnerSlot]);
  }

  function renderAll() {
    els.tournamentName.textContent = state.tournamentName;
    const modeLabel = state.mode === 'double' ? 'Nhánh thắng thua' : 'Loại trực tiếp';
    els.subtitle.textContent = `Chế độ: ${modeLabel} • Nhấn vào tên đội để xem hồ sơ thành viên`;
    els.summaryPill.textContent = `${state.teams.length} đội`;

    const canvas = els.bracketCanvas;
    canvas.innerHTML = '';

    if (!state.shareShowBracket) {
      els.subtitle.textContent = 'Sơ đồ thi đấu đang được quản trị viên tạm ẩn';
      canvas.innerHTML = `
        <div class="empty-state">
          <h3>🔒 Sơ đồ thi đấu đang được tạm ẩn</h3>
          <p>Quản trị viên hiện đang ẩn nhánh thi đấu trên trang chia sẻ. Bạn vẫn có thể xem <strong>Danh sách đội thi đấu</strong> ở góc trên.</p>
        </div>
      `;
      return;
    }

    if (state.teams.length < 2 || state.sections.length === 0) {
      canvas.innerHTML = `
        <div class="empty-state">
          <h3>Chưa có dữ liệu sơ đồ thi đấu</h3>
          <p>Quản trị viên chưa thiết lập sơ đồ hoặc chưa có dữ liệu đồng bộ trên trình duyệt này.</p>
        </div>
      `;
      return;
    }

    state.sections.forEach(section => {
      const secEl = document.createElement('div');
      secEl.className = 'bracket-section';

      const header = document.createElement('div');
      header.className = 'section-header';
      header.innerHTML = `<span class="section-title ${section.cssClass}">${section.title}</span>`;
      secEl.appendChild(header);

      const grid = document.createElement('div');
      grid.className = 'bracket-grid';

      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.classList.add('connector-svg');
      grid.appendChild(svg);

      const totalRounds = section.rounds.length;
      section.rounds.forEach((roundMatchIds, rIdx) => {
        const col = document.createElement('div');
        col.className = 'round-col';

        const rTitle = document.createElement('div');
        rTitle.className = 'round-title';
        rTitle.textContent = getRoundTitle(section.key, rIdx + 1, totalRounds);
        col.appendChild(rTitle);

        const matchesWrap = document.createElement('div');
        matchesWrap.className = 'round-matches';

        roundMatchIds.forEach(mId => {
          const match = state.matches.get(mId);
          if (match) matchesWrap.appendChild(createReadOnlyMatchCard(match));
        });

        col.appendChild(matchesWrap);
        grid.appendChild(col);
      });

      if (
        (state.mode === 'single' && section.key === 'winners') ||
        (state.mode === 'double' && section.key === 'grand')
      ) {
        const champCol = document.createElement('div');
        champCol.className = 'round-col';
        champCol.style.minWidth = '230px';

        const cTitle = document.createElement('div');
        cTitle.className = 'round-title';
        cTitle.textContent = 'Vô Địch';
        champCol.appendChild(cTitle);

        const cWrap = document.createElement('div');
        cWrap.className = 'round-matches';
        const champ = getChampionTeam();
        const box = document.createElement('div');
        box.className = 'champion-box';
        box.innerHTML = `
          <div class="champion-trophy">🏆</div>
          <div>
            <div class="champion-label">Nhà Vô Địch</div>
            <div class="champion-name">${champ ? escapeHtml(champ.name) : 'Đang chờ...'}</div>
          </div>
        `;
        cWrap.appendChild(box);
        champCol.appendChild(cWrap);
        grid.appendChild(champCol);
      }

      secEl.appendChild(grid);
      canvas.appendChild(secEl);
    });

    applyZoom();
    requestAnimationFrame(drawAllConnectors);
  }

  function createReadOnlyMatchCard(match) {
    const card = document.createElement('div');
    card.className = 'match-card';
    card.dataset.matchId = match.id;

    const meta = document.createElement('div');
    meta.className = 'match-meta';
    meta.innerHTML = `<span>${escapeHtml(match.label)}</span><span>${match.id}</span>`;
    card.appendChild(meta);

    [0, 1].forEach(slotIdx => {
      const slotTeamId = match.slots[slotIdx];
      const team = getTeamById(slotTeamId);
      const isWinner = match.winnerSlot === slotIdx;
      const isLoser = match.winnerSlot !== null && match.winnerSlot !== slotIdx;

      const row = document.createElement('div');
      row.className = 'match-slot readonly-slot';
      if (isWinner) row.classList.add('winner');
      if (isLoser) row.classList.add('loser');

      const seedEl = document.createElement('div');
      seedEl.className = 'slot-seed';
      seedEl.textContent = team ? getTeamSeed(team.id) : '—';

      const nameEl = document.createElement('button');
      nameEl.type = 'button';
      nameEl.className = 'readonly-team-btn';
      if (team) {
        nameEl.textContent = team.tag ? `[${team.tag}] ${team.name}` : team.name;
        nameEl.title = 'Nhấn để xem thông tin thành viên đội';
        nameEl.addEventListener('click', () => openViewerModal(team.id));
      } else if (slotTeamId === 'BYE') {
        nameEl.textContent = 'BYE (Miễn đấu)';
        nameEl.classList.add('is-bye');
        nameEl.disabled = true;
      } else {
        nameEl.textContent = 'Đang chờ...';
        nameEl.classList.add('is-empty');
        nameEl.disabled = true;
      }

      const scoreEl = document.createElement('div');
      scoreEl.className = 'readonly-score';
      scoreEl.textContent = match.scores && match.scores[slotIdx] !== '' ? match.scores[slotIdx] : '-';

      row.append(seedEl, nameEl, scoreEl);
      card.appendChild(row);
    });

    return card;
  }

  function drawAllConnectors() {
    document.querySelectorAll('.bracket-grid').forEach(grid => {
      const svg = grid.querySelector('.connector-svg');
      if (!svg) return;
      svg.innerHTML = '';

      const gridRect = grid.getBoundingClientRect();
      const scale = state.zoom || 1;
      grid.querySelectorAll('.match-card').forEach(card => {
        const match = state.matches.get(card.dataset.matchId);
        if (!match || !match.nextWinTarget) return;

        const targetCard = grid.querySelector(`.match-card[data-match-id="${match.nextWinTarget.matchId}"]`);
        if (!targetCard) return;

        const r1 = card.getBoundingClientRect();
        const r2 = targetCard.getBoundingClientRect();

        const x1 = (r1.right - gridRect.left) / scale;
        const y1 = (r1.top + r1.height / 2 - gridRect.top) / scale;
        const x2 = (r2.left - gridRect.left) / scale;
        const y2 = (r2.top + r2.height / 2 - gridRect.top) / scale;
        const midX = (x1 + x2) / 2;

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', `M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`);
        path.classList.add('connector-path');
        if (match.winnerSlot !== null) path.classList.add('active');
        svg.appendChild(path);
      });
    });
  }

  function applyZoom() {
    els.bracketCanvas.style.transform = `scale(${state.zoom})`;
    els.zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
  }

  // ---------- Read-Only Team Modal ----------
  function openViewerModal(teamId) {
    if (!state.teams.length) return;
    state.activeTeamId = teamId || state.teams[0].id;
    renderViewerModal();
    els.modal.classList.remove('hidden');
  }

  function closeViewerModal() {
    els.modal.classList.add('hidden');
  }

  function renderViewerModal() {
    els.teamNav.innerHTML = '';
    els.teamSelect.innerHTML = '';

    state.teams.forEach((t, idx) => {
      const count = Array.isArray(t.members) ? t.members.length : 0;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'modal-team-nav-btn' + (t.id === state.activeTeamId ? ' active' : '');
      btn.innerHTML = `
        <span class="modal-team-nav-name">${idx + 1}. ${escapeHtml(t.name)}</span>
        <span class="modal-team-nav-count">${count} TV</span>
      `;
      btn.addEventListener('click', () => {
        state.activeTeamId = t.id;
        renderViewerModal();
      });
      els.teamNav.appendChild(btn);

      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = `${idx + 1}. ${t.name} (${count} thành viên)`;
      els.teamSelect.appendChild(opt);
    });

    const team = getTeamById(state.activeTeamId) || state.teams[0];
    if (!team) return;
    state.activeTeamId = team.id;
    els.teamSelect.value = team.id;

    const members = Array.isArray(team.members) ? team.members : [];
    els.modalTitle.textContent = team.name || 'Thông tin đội';
    els.teamName.textContent = team.name || '—';
    els.teamTag.textContent = team.tag || '—';
    els.memberCount.textContent = `${members.length} người`;

    els.membersThead.innerHTML = '';
    const hTr = document.createElement('tr');
    state.columns.forEach(col => {
      const th = document.createElement('th');
      th.textContent = col.label;
      hTr.appendChild(th);
    });
    els.membersThead.appendChild(hTr);

    els.membersTbody.innerHTML = '';
    if (!members.length) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td colspan="${state.columns.length}" style="text-align:center; padding:18px; color:var(--text-muted);">Đội này chưa cập nhật danh sách thành viên.</td>`;
      els.membersTbody.appendChild(tr);
      return;
    }

    members.forEach(m => {
      const tr = document.createElement('tr');
      state.columns.forEach(col => {
        const td = document.createElement('td');
        td.style.padding = '8px 10px';
        const val = m[col.id] || '—';
        if (col.type === 'role' && val === 'Đội trưởng') {
          td.innerHTML = `<span class="captain-pill">Đội trưởng</span>`;
        } else {
          td.textContent = val;
        }
        tr.appendChild(td);
      });
      els.membersTbody.appendChild(tr);
    });
  }

  // ---------- Events & Live Sync ----------
  els.btnViewTeams.addEventListener('click', () => openViewerModal(state.teams[0]?.id));
  els.btnCloseModal.addEventListener('click', closeViewerModal);
  els.btnDoneModal.addEventListener('click', closeViewerModal);
  els.modal.addEventListener('click', e => {
    if (e.target === els.modal) closeViewerModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !els.modal.classList.contains('hidden')) closeViewerModal();
  });
  els.teamSelect.addEventListener('change', e => {
    state.activeTeamId = e.target.value;
    renderViewerModal();
  });

  els.btnZoomIn.addEventListener('click', () => {
    state.zoom = Math.min(1.6, +(state.zoom + 0.1).toFixed(2));
    applyZoom();
    drawAllConnectors();
  });
  els.btnZoomOut.addEventListener('click', () => {
    state.zoom = Math.max(0.5, +(state.zoom - 0.1).toFixed(2));
    applyZoom();
    drawAllConnectors();
  });
  els.btnZoomReset.addEventListener('click', () => {
    state.zoom = 1;
    applyZoom();
    drawAllConnectors();
  });
  els.btnPrint.addEventListener('click', () => window.print());

  window.addEventListener('resize', drawAllConnectors);

  // Live sync from adminlinhxiaolin.html
  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel('tournament_bracket_sync');
    ch.addEventListener('message', ev => {
      if (ev.data) {
        if (!state.isFromHash) {
          applyData(ev.data, false);
        } else if (typeof ev.data.shareShowBracket === 'boolean') {
          state.shareShowBracket = ev.data.shareShowBracket;
          renderAll();
        }
      }
    });
  }

  window.addEventListener('storage', e => {
    if (e.key === STORAGE_KEY && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        if (!state.isFromHash) {
          applyData(parsed, false);
        } else if (typeof parsed.shareShowBracket === 'boolean') {
          state.shareShowBracket = parsed.shareShowBracket;
          renderAll();
        }
      } catch (_) {}
    }
  });

  loadInitialData();
})();
