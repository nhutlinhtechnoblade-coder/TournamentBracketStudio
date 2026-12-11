(() => {
  'use strict';

  const STORAGE_KEY = 'tournament_bracket_studio_v1';
  const CHAMPIONS_KEY = 'tournament_champions_v1';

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
    columns: DEFAULT_COLUMNS.map(c => ({ ...c })),
    teams: [],
    matches: new Map(),
    matchDetails: {},
    champions: [], // [{ id, name, avatar }]
    selectedMatchId: null,
    activeGameIdx: 0,
    pickerTarget: null // { sideIdx, type: 'ban'|'pick', slotIdx }
  };

  const els = {
    tournamentSubtitle: document.getElementById('matches-tournament-subtitle'),
    champCountBadge: document.getElementById('champ-count-badge'),
    btnOpenChampLib: document.getElementById('btn-open-champ-lib'),
    btnPrintMatch: document.getElementById('btn-print-match'),
    matchListCount: document.getElementById('match-list-count'),
    inputSearchMatch: document.getElementById('input-search-match'),
    matchListContainer: document.getElementById('match-list-container'),
    detailEmpty: document.getElementById('match-detail-empty'),
    detailContent: document.getElementById('match-detail-content'),
    detailMatchId: document.getElementById('detail-match-id'),
    detailMatchLabel: document.getElementById('detail-match-label'),
    detailMatchTitle: document.getElementById('detail-match-title'),
    gameTabsList: document.getElementById('game-tabs-list'),
    btnAddGame: document.getElementById('btn-add-game'),
    btnDeleteGame: document.getElementById('btn-delete-game'),
    inpReferee: document.getElementById('inp-referee'),
    inpGameWinner: document.getElementById('inp-game-winner'),
    inpStartTime: document.getElementById('inp-start-time'),
    inpIngameTime: document.getElementById('inp-ingame-time'),
    inpEndTime: document.getElementById('inp-end-time'),
    inpGameNote: document.getElementById('inp-game-note'),
    teamPanel0: document.getElementById('team-panel-0'),
    teamPanel1: document.getElementById('team-panel-1'),
    champLibModal: document.getElementById('champ-lib-modal'),
    btnCloseChampLib: document.getElementById('btn-close-champ-lib'),
    btnDoneChampLib: document.getElementById('btn-done-champ-lib'),
    inputSearchChampLib: document.getElementById('input-search-champ-lib'),
    inputImportChampions: document.getElementById('input-import-champions'),
    btnSeedChampions: document.getElementById('btn-seed-champions'),
    btnClearChampions: document.getElementById('btn-clear-champions'),
    champLibGrid: document.getElementById('champ-lib-grid'),
    champLibStatus: document.getElementById('champ-lib-status'),
    champPickerModal: document.getElementById('champ-picker-modal'),
    champPickerBadge: document.getElementById('champ-picker-badge'),
    champPickerTitle: document.getElementById('champ-picker-title'),
    btnClosePicker: document.getElementById('btn-close-picker'),
    inputSearchPicker: document.getElementById('input-search-picker'),
    btnPickerClearSlot: document.getElementById('btn-picker-clear-slot'),
    btnPickerOpenLib: document.getElementById('btn-picker-open-lib'),
    champPickerGrid: document.getElementById('champ-picker-grid')
  };

  // ---------- Helpers ----------
  function uid(prefix = 'id_') {
    return prefix + Math.random().toString(36).slice(2, 9);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeSearch(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  }

  function formatNowForDatetimeLocal() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function getTeamById(id) {
    if (!id || id === 'BYE') return null;
    return state.teams.find(t => t.id === id) || null;
  }

  function getChampionById(id) {
    if (!id) return null;
    return state.champions.find(c => c.id === id) || null;
  }

  function createEmptyGame() {
    return {
      id: uid('g_'),
      referee: '',
      startTime: '',
      inGameTime: '',
      endTime: '',
      winnerTeamId: '',
      note: '',
      sides: [
        {
          bans: ['', '', '', '', ''],
          picks: Array.from({ length: 5 }, () => ({ champId: '', memberIndex: '' }))
        },
        {
          bans: ['', '', '', '', ''],
          picks: Array.from({ length: 5 }, () => ({ champId: '', memberIndex: '' }))
        }
      ]
    };
  }

  function ensureMatchGames(matchId) {
    if (!state.matchDetails[matchId] || !Array.isArray(state.matchDetails[matchId].games) || !state.matchDetails[matchId].games.length) {
      state.matchDetails[matchId] = { games: [createEmptyGame()] };
    }
    return state.matchDetails[matchId].games;
  }

  // ---------- Storage & Sync ----------
  const syncChannel = typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('tournament_bracket_sync')
    : null;

  function loadTournamentData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      applyTournamentData(data);
    } catch (_) {}
  }

  function applyTournamentData(data) {
    if (!data || !Array.isArray(data.teams)) return;
    state.tournamentName = data.tournamentName || state.tournamentName;
    state.mode = data.mode === 'double' ? 'double' : 'single';
    state.columns = Array.isArray(data.columns) && data.columns.length
      ? data.columns
      : DEFAULT_COLUMNS.map(c => ({ ...c }));
    state.teams = data.teams;
    state.matches = Array.isArray(data.matches) ? new Map(data.matches) : new Map();
    if (data.matchDetails && typeof data.matchDetails === 'object') {
      state.matchDetails = data.matchDetails;
    }

    if (!state.selectedMatchId || !state.matches.has(state.selectedMatchId)) {
      const firstId = state.matches.keys().next().value || null;
      state.selectedMatchId = firstId;
      state.activeGameIdx = 0;
    }
    renderAll();
  }

  function saveTournamentData() {
    try {
      const payload = {
        tournamentName: state.tournamentName,
        mode: state.mode,
        columns: state.columns,
        teams: state.teams,
        matches: Array.from(state.matches.entries()),
        matchDetails: state.matchDetails
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      if (syncChannel) syncChannel.postMessage(payload);
    } catch (_) {}
  }

  function loadChampions() {
    try {
      const raw = localStorage.getItem(CHAMPIONS_KEY);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) state.champions = list;
      }
    } catch (_) {}
    updateChampCount();
  }

  function saveChampions() {
    try {
      localStorage.setItem(CHAMPIONS_KEY, JSON.stringify(state.champions));
    } catch (_) {
      alert('Dung lượng lưu trữ trình duyệt gần đầy, hãy xóa bớt ảnh cũ nếu cần.');
    }
    updateChampCount();
  }

  function updateChampCount() {
    els.champCountBadge.textContent = state.champions.length;
    els.champLibStatus.textContent = `${state.champions.length} tướng trong kho`;
  }

  // ---------- 1:1 Image Crop & Compression ----------
  function cropImageToSquare1x1(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const size = 128;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');

          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

          const dataUrl = canvas.toDataURL('image/webp', 0.85);
          const rawName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
          resolve({
            id: uid('champ_'),
            name: rawName || 'Tướng mới',
            avatar: dataUrl
          });
        };
        img.onerror = reject;
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function createSampleChampionAvatar(name, bg1, bg2) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, bg1);
    grad.addColorStop(1, bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 46, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initials = name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
    ctx.fillText(initials, size / 2, size / 2 + 2);

    return {
      id: uid('champ_'),
      name,
      avatar: canvas.toDataURL('image/png')
    };
  }

  function seedSampleChampions() {
    const samples = [
      ['Florentino', '#2563eb', '#7c3aed'],
      ['Murad', '#d97706', '#b45309'],
      ['Nakroth', '#dc2626', '#991b1b'],
      ['Tulen', '#0284c7', '#1d4ed8'],
      ['Liliana', '#db2777', '#9333ea'],
      ['Raz', '#ea580c', '#c2410c'],
      ['Violet', '#4f46e5', '#2563eb'],
      ['Hayate', '#0d9488', '#0f766e'],
      ['Thane', '#475569', '#1e293b'],
      ['Krizzix', '#16a34a', '#15803d']
    ];
    const existingNames = new Set(state.champions.map(c => normalizeSearch(c.name)));
    samples.forEach(([name, c1, c2]) => {
      if (!existingNames.has(normalizeSearch(name))) {
        state.champions.push(createSampleChampionAvatar(name, c1, c2));
      }
    });
    saveChampions();
    renderChampLibGrid();
  }

  // ---------- Rendering ----------
  function renderAll() {
    const modeLabel = state.mode === 'double' ? 'Nhánh thắng thua' : 'Loại trực tiếp';
    els.tournamentSubtitle.textContent = `${state.tournamentName} • ${modeLabel} (${state.teams.length} đội)`;
    renderMatchList();
    renderMatchDetail();
  }

  function renderMatchList() {
    const query = normalizeSearch(els.inputSearchMatch.value);
    const list = Array.from(state.matches.values());
    els.matchListCount.textContent = `${list.length} trận`;
    els.matchListContainer.innerHTML = '';

    const filtered = list.filter(m => {
      if (!query) return true;
      const t0 = getTeamById(m.slots[0]);
      const t1 = getTeamById(m.slots[1]);
      const hay = normalizeSearch(`${m.id} ${m.label} ${t0 ? t0.name : ''} ${t1 ? t1.name : ''}`);
      return hay.includes(query);
    });

    if (!filtered.length) {
      els.matchListContainer.innerHTML = `<p class="hint-text" style="text-align:center; padding:16px;">Chưa có trận đấu nào khớp tìm kiếm.</p>`;
      return;
    }

    filtered.forEach(m => {
      const t0 = getTeamById(m.slots[0]);
      const t1 = getTeamById(m.slots[1]);
      const name0 = t0 ? t0.name : (m.slots[0] === 'BYE' ? 'BYE' : 'Chờ đội');
      const name1 = t1 ? t1.name : (m.slots[1] === 'BYE' ? 'BYE' : 'Chờ đội');
      const gamesCount = state.matchDetails[m.id]?.games?.length || 0;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'match-nav-item' + (m.id === state.selectedMatchId ? ' active' : '');
      btn.innerHTML = `
        <div class="match-nav-top">
          <span>${escapeHtml(m.label)}</span>
          <span>${m.id}${gamesCount ? ` • ${gamesCount} ván` : ''}</span>
        </div>
        <div class="match-nav-teams">
          <span>${escapeHtml(name0)}</span>
          <span class="match-nav-vs">vs</span>
          <span>${escapeHtml(name1)}</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        state.selectedMatchId = m.id;
        state.activeGameIdx = 0;
        renderMatchList();
        renderMatchDetail();
      });
      els.matchListContainer.appendChild(btn);
    });
  }

  function renderMatchDetail() {
    const match = state.selectedMatchId ? state.matches.get(state.selectedMatchId) : null;
    if (!match) {
      els.detailEmpty.classList.remove('hidden');
      els.detailContent.classList.add('hidden');
      return;
    }

    els.detailEmpty.classList.add('hidden');
    els.detailContent.classList.remove('hidden');

    const t0 = getTeamById(match.slots[0]);
    const t1 = getTeamById(match.slots[1]);
    const name0 = t0 ? t0.name : (match.slots[0] === 'BYE' ? 'BYE' : 'Đang chờ đội');
    const name1 = t1 ? t1.name : (match.slots[1] === 'BYE' ? 'BYE' : 'Đang chờ đội');

    els.detailMatchId.textContent = match.id;
    els.detailMatchLabel.textContent = match.label;
    els.detailMatchTitle.textContent = `${name0} vs ${name1}`;

    const games = ensureMatchGames(match.id);
    if (state.activeGameIdx >= games.length) state.activeGameIdx = games.length - 1;
    const game = games[state.activeGameIdx];

    // Game tabs
    els.gameTabsList.innerHTML = '';
    games.forEach((g, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'game-tab-btn' + (idx === state.activeGameIdx ? ' active' : '');
      btn.textContent = `Ván ${idx + 1}`;
      btn.addEventListener('click', () => {
        state.activeGameIdx = idx;
        renderMatchDetail();
      });
      els.gameTabsList.appendChild(btn);
    });
    els.btnDeleteGame.disabled = games.length <= 1;

    // Referee & Timings
    els.inpReferee.value = game.referee || '';
    els.inpStartTime.value = game.startTime || '';
    els.inpIngameTime.value = game.inGameTime || '';
    els.inpEndTime.value = game.endTime || '';
    els.inpGameNote.value = game.note || '';

    els.inpGameWinner.innerHTML = '<option value="">-- Chưa xác định --</option>';
    [t0, t1].forEach(t => {
      if (!t) return;
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = t.tag ? `[${t.tag}] ${t.name}` : t.name;
      els.inpGameWinner.appendChild(opt);
    });
    els.inpGameWinner.value = game.winnerTeamId || '';

    // Team Side Panels
    renderTeamSidePanel(els.teamPanel0, 0, t0, match.slots[0], game);
    renderTeamSidePanel(els.teamPanel1, 1, t1, match.slots[1], game);
  }

  function renderTeamSidePanel(container, sideIdx, team, rawSlotVal, game) {
    container.innerHTML = '';
    const sideData = game.sides[sideIdx];
    const teamLabel = team
      ? (team.tag ? `[${team.tag}] ${team.name}` : team.name)
      : (rawSlotVal === 'BYE' ? 'BYE (Miễn đấu)' : 'Chưa có đội');

    const members = team && Array.isArray(team.members) ? team.members : [];
    const captain = members.find(m => m.role === 'Đội trưởng') || members[0];
    const captainName = captain ? (captain.name || captain.ign || 'Chưa nhập tên') : 'Chưa có';

    const header = document.createElement('div');
    header.className = 'team-side-header';
    header.innerHTML = `
      <div>
        <h3 class="team-side-title">Đội ${sideIdx + 1}: ${escapeHtml(teamLabel)}</h3>
        <div class="team-side-sub">Đội trưởng: <strong>${escapeHtml(captainName)}</strong> • ${members.length} thành viên</div>
      </div>
      <span class="badge">${sideIdx === 0 ? 'Đội Xanh' : 'Đội Đỏ'}</span>
    `;
    container.appendChild(header);

    // Ban Section
    const banSec = document.createElement('div');
    banSec.className = 'draft-section';
    banSec.innerHTML = `<div class="draft-label ban">🚫 Tướng đã cấm (Ban)</div>`;
    const banRow = document.createElement('div');
    banRow.className = 'ban-slots-row';

    sideData.bans.forEach((champId, slotIdx) => {
      const champ = getChampionById(champId);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'champ-slot-btn is-ban' + (champ ? ' filled' : '');
      btn.title = champ ? `Cấm: ${champ.name} (Nhấn để đổi)` : `Chọn tướng cấm #${slotIdx + 1}`;
      btn.innerHTML = champ
        ? `<img src="${champ.avatar}" alt="${escapeHtml(champ.name)}" class="champ-avatar-1x1" /><span class="champ-slot-name">${escapeHtml(champ.name)}</span>`
        : `<div class="champ-slot-placeholder">+</div><span class="champ-slot-name">Cấm ${slotIdx + 1}</span>`;
      btn.addEventListener('click', () => openChampionPicker(sideIdx, 'ban', slotIdx));
      banRow.appendChild(btn);
    });
    banSec.appendChild(banRow);
    container.appendChild(banSec);

    // Pick Section
    const pickSec = document.createElement('div');
    pickSec.className = 'draft-section';
    pickSec.innerHTML = `<div class="draft-label pick">⚔ Tướng đã chọn (Pick) &amp; Tuyển thủ</div>`;
    const pickList = document.createElement('div');
    pickList.className = 'pick-slots-list';

    sideData.picks.forEach((pickObj, slotIdx) => {
      const champ = getChampionById(pickObj.champId);
      const row = document.createElement('div');
      row.className = 'pick-row';

      const avatarBtn = document.createElement('button');
      avatarBtn.type = 'button';
      avatarBtn.className = 'pick-avatar-btn';
      avatarBtn.title = 'Chọn tướng';
      avatarBtn.innerHTML = champ
        ? `<img src="${champ.avatar}" alt="${escapeHtml(champ.name)}" />`
        : `+`;
      avatarBtn.addEventListener('click', () => openChampionPicker(sideIdx, 'pick', slotIdx));

      const nameBtn = document.createElement('button');
      nameBtn.type = 'button';
      nameBtn.className = 'pick-champ-trigger';
      nameBtn.textContent = champ ? champ.name : `-- Chọn tướng ${slotIdx + 1} --`;
      nameBtn.addEventListener('click', () => openChampionPicker(sideIdx, 'pick', slotIdx));

      const memberSel = document.createElement('select');
      memberSel.className = 'table-input';
      memberSel.innerHTML = '<option value="">-- Tuyển thủ --</option>';
      members.forEach((m, mIdx) => {
        const opt = document.createElement('option');
        opt.value = String(mIdx);
        const label = m.ign ? `${m.ign} (${m.name || 'TV'})` : (m.name || `Thành viên ${mIdx + 1}`);
        opt.textContent = label;
        memberSel.appendChild(opt);
      });
      memberSel.value = pickObj.memberIndex !== undefined ? String(pickObj.memberIndex) : '';
      memberSel.addEventListener('change', e => {
        pickObj.memberIndex = e.target.value;
        saveTournamentData();
      });

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'btn-icon-del';
      clearBtn.title = 'Xóa tướng ô này';
      clearBtn.textContent = '✕';
      clearBtn.addEventListener('click', () => {
        pickObj.champId = '';
        saveTournamentData();
        renderMatchDetail();
      });

      row.append(avatarBtn, nameBtn, memberSel, clearBtn);
      pickList.appendChild(row);
    });
    pickSec.appendChild(pickList);
    container.appendChild(pickSec);

    // Referenced Member Roster Table (Read-only reference from adminlinhxiaolin)
    const details = document.createElement('details');
    details.className = 'ref-roster-details';
    details.open = true;
    details.innerHTML = `<summary>👥 Thông tin thành viên tham chiếu (${members.length} người)</summary>`;

    const wrap = document.createElement('div');
    wrap.className = 'ref-roster-table-wrap';
    if (!members.length) {
      wrap.innerHTML = `<p class="hint-text">Chưa có danh sách thành viên. Hãy nhập ở trang Quản lý nhánh.</p>`;
    } else {
      const table = document.createElement('table');
      table.className = 'members-table';
      const thead = document.createElement('thead');
      const hTr = document.createElement('tr');
      state.columns.forEach(col => {
        const th = document.createElement('th');
        th.textContent = col.label;
        hTr.appendChild(th);
      });
      thead.appendChild(hTr);

      const tbody = document.createElement('tbody');
      members.forEach(m => {
        const tr = document.createElement('tr');
        state.columns.forEach(col => {
          const td = document.createElement('td');
          td.style.padding = '6px 8px';
          const val = m[col.id] || '—';
          if (col.type === 'role' && val === 'Đội trưởng') {
            td.innerHTML = `<span class="captain-pill">Đội trưởng</span>`;
          } else {
            td.textContent = val;
          }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.append(thead, tbody);
      wrap.appendChild(table);
    }
    details.appendChild(wrap);
    container.appendChild(details);
  }

  // ---------- Champion Library Modal ----------
  function openChampLibModal() {
    els.inputSearchChampLib.value = '';
    renderChampLibGrid();
    els.champLibModal.classList.remove('hidden');
  }

  function closeChampLibModal() {
    els.champLibModal.classList.add('hidden');
    renderMatchDetail();
  }

  function renderChampLibGrid() {
    const query = normalizeSearch(els.inputSearchChampLib.value);
    const filtered = state.champions.filter(c => normalizeSearch(c.name).includes(query));
    els.champLibGrid.innerHTML = '';

    if (!filtered.length) {
      els.champLibGrid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:32px; color:var(--text-muted);">Chưa có tướng nào. Nhấn <strong>📷 Import ảnh tướng (1:1)</strong> hoặc <strong>✨ Nạp tướng mẫu</strong>.</div>`;
      return;
    }

    filtered.forEach(champ => {
      const card = document.createElement('div');
      card.className = 'champ-card';

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'champ-card-del';
      delBtn.title = 'Xóa tướng này';
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        const idx = state.champions.findIndex(c => c.id === champ.id);
        if (idx >= 0) state.champions.splice(idx, 1);
        saveChampions();
        renderChampLibGrid();
      });

      const img = document.createElement('img');
      img.className = 'champ-card-img';
      img.src = champ.avatar;
      img.alt = champ.name;

      const nameInp = document.createElement('input');
      nameInp.type = 'text';
      nameInp.className = 'table-input champ-card-name-input';
      nameInp.value = champ.name;
      nameInp.addEventListener('input', e => {
        champ.name = e.target.value;
        saveChampions();
      });

      card.append(delBtn, img, nameInp);
      els.champLibGrid.appendChild(card);
    });
  }

  // ---------- Champion Picker Modal ----------
  function openChampionPicker(sideIdx, type, slotIdx) {
    state.pickerTarget = { sideIdx, type, slotIdx };
    els.champPickerBadge.textContent = type === 'ban' ? `CẤM #${slotIdx + 1}` : `CHỌN #${slotIdx + 1}`;
    els.champPickerTitle.textContent = `Đội ${sideIdx + 1} • ${type === 'ban' ? 'Chọn tướng cấm' : 'Chọn tướng thi đấu'}`;
    els.inputSearchPicker.value = '';
    renderChampPickerGrid();
    els.champPickerModal.classList.remove('hidden');
    setTimeout(() => els.inputSearchPicker.focus(), 50);
  }

  function closeChampionPicker() {
    els.champPickerModal.classList.add('hidden');
    state.pickerTarget = null;
  }

  function renderChampPickerGrid() {
    const query = normalizeSearch(els.inputSearchPicker.value);
    const filtered = state.champions.filter(c => normalizeSearch(c.name).includes(query));
    els.champPickerGrid.innerHTML = '';

    if (!filtered.length) {
      els.champPickerGrid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:32px; color:var(--text-muted);">Không tìm thấy tướng nào. Hãy thử từ khóa khác hoặc bấm <strong>+ Import thêm tướng</strong>.</div>`;
      return;
    }

    filtered.forEach(champ => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'champ-picker-item';
      btn.innerHTML = `
        <img src="${champ.avatar}" alt="${escapeHtml(champ.name)}" class="champ-card-img" />
        <span>${escapeHtml(champ.name)}</span>
      `;
      btn.addEventListener('click', () => {
        if (!state.pickerTarget || !state.selectedMatchId) return;
        const games = ensureMatchGames(state.selectedMatchId);
        const game = games[state.activeGameIdx];
        const { sideIdx, type, slotIdx } = state.pickerTarget;
        if (type === 'ban') {
          game.sides[sideIdx].bans[slotIdx] = champ.id;
        } else {
          game.sides[sideIdx].picks[slotIdx].champId = champ.id;
        }
        saveTournamentData();
        closeChampionPicker();
        renderMatchDetail();
      });
      els.champPickerGrid.appendChild(btn);
    });
  }

  // ---------- Event Listeners ----------
  els.inputSearchMatch.addEventListener('input', renderMatchList);

  els.btnAddGame.addEventListener('click', () => {
    if (!state.selectedMatchId) return;
    const games = ensureMatchGames(state.selectedMatchId);
    games.push(createEmptyGame());
    state.activeGameIdx = games.length - 1;
    saveTournamentData();
    renderMatchList();
    renderMatchDetail();
  });

  els.btnDeleteGame.addEventListener('click', () => {
    if (!state.selectedMatchId) return;
    const games = ensureMatchGames(state.selectedMatchId);
    if (games.length <= 1) return;
    games.splice(state.activeGameIdx, 1);
    state.activeGameIdx = Math.max(0, state.activeGameIdx - 1);
    saveTournamentData();
    renderMatchList();
    renderMatchDetail();
  });

  function bindGameField(inputEl, fieldName) {
    inputEl.addEventListener('input', e => {
      if (!state.selectedMatchId) return;
      const games = ensureMatchGames(state.selectedMatchId);
      games[state.activeGameIdx][fieldName] = e.target.value;
      saveTournamentData();
    });
  }

  bindGameField(els.inpReferee, 'referee');
  bindGameField(els.inpStartTime, 'startTime');
  bindGameField(els.inpIngameTime, 'inGameTime');
  bindGameField(els.inpEndTime, 'endTime');
  bindGameField(els.inpGameNote, 'note');
  els.inpGameWinner.addEventListener('change', e => {
    if (!state.selectedMatchId) return;
    const games = ensureMatchGames(state.selectedMatchId);
    games[state.activeGameIdx].winnerTeamId = e.target.value;
    saveTournamentData();
  });

  document.querySelectorAll('.btn-now').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.target);
      if (!target) return;
      target.value = formatNowForDatetimeLocal();
      target.dispatchEvent(new Event('input'));
    });
  });

  // Champion Library Events
  els.btnOpenChampLib.addEventListener('click', openChampLibModal);
  els.btnCloseChampLib.addEventListener('click', closeChampLibModal);
  els.btnDoneChampLib.addEventListener('click', closeChampLibModal);
  els.inputSearchChampLib.addEventListener('input', renderChampLibGrid);

  els.inputImportChampions.addEventListener('change', async e => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    for (const f of files) {
      try {
        const champ = await cropImageToSquare1x1(f);
        state.champions.push(champ);
      } catch (_) {}
    }
    saveChampions();
    renderChampLibGrid();
    e.target.value = '';
  });

  els.btnSeedChampions.addEventListener('click', seedSampleChampions);
  els.btnClearChampions.addEventListener('click', () => {
    state.champions = [];
    saveChampions();
    renderChampLibGrid();
  });

  // Champion Picker Events
  els.btnClosePicker.addEventListener('click', closeChampionPicker);
  els.inputSearchPicker.addEventListener('input', renderChampPickerGrid);
  els.btnPickerClearSlot.addEventListener('click', () => {
    if (!state.pickerTarget || !state.selectedMatchId) return;
    const games = ensureMatchGames(state.selectedMatchId);
    const game = games[state.activeGameIdx];
    const { sideIdx, type, slotIdx } = state.pickerTarget;
    if (type === 'ban') {
      game.sides[sideIdx].bans[slotIdx] = '';
    } else {
      game.sides[sideIdx].picks[slotIdx].champId = '';
    }
    saveTournamentData();
    closeChampionPicker();
    renderMatchDetail();
  });
  els.btnPickerOpenLib.addEventListener('click', () => {
    closeChampionPicker();
    openChampLibModal();
  });

  els.btnPrintMatch.addEventListener('click', () => window.print());

  // Sync listeners
  if (syncChannel) {
    syncChannel.addEventListener('message', ev => {
      if (ev.data) applyTournamentData(ev.data);
    });
  }
  window.addEventListener('storage', e => {
    if (e.key === STORAGE_KEY && e.newValue) {
      try { applyTournamentData(JSON.parse(e.newValue)); } catch (_) {}
    }
    if (e.key === CHAMPIONS_KEY) {
      loadChampions();
    }
  });

  // Init
  loadChampions();
  loadTournamentData();
  renderAll();
})();
