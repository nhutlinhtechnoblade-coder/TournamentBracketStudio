(() => {
      'use strict';

      const STORAGE_KEY = 'tournament_bracket_studio_v1';

      const DEFAULT_TEAMS = [
            {
                  id: 't1', name: 'Sài Gòn Phantom', tag: 'SGP',
                  members: [
                        { role: 'Đội trưởng', name: 'Nguyễn Văn An', mssv: '21110001', className: '21DTH1', ign: 'SGP.LaiBang', uid: '100200301' },
                        { role: 'Thành viên', name: 'Trần Minh Bảo', mssv: '21110002', className: '21DTH1', ign: 'SGP.Fish', uid: '100200302' }
                  ]
            },
            {
                  id: 't2', name: 'GAM Esports', tag: 'GAM',
                  members: [
                        { role: 'Đội trưởng', name: 'Lê Hoàng Duy', mssv: '21110011', className: '21DTH2', ign: 'GAM.Levi', uid: '100200401' }
                  ]
            },
            { id: 't3', name: 'Team Flash', tag: 'FL', members: [] },
            { id: 't4', name: 'V Gaming', tag: 'VGM', members: [] },
            { id: 't5', name: 'Team Secret', tag: 'TS', members: [] },
            { id: 't6', name: 'Cerberus Esports', tag: 'CES', members: [] },
            { id: 't7', name: 'SBTC Esports', tag: 'SE', members: [] },
            { id: 't8', name: 'Vikings Esports', tag: 'VKE', members: [] }
      ];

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
            mode: 'single', // 'single' | 'double'
            autoSync: true,
            zoom: 1,
            activeModalTeamId: null,
            columns: DEFAULT_COLUMNS.map(c => ({ ...c })),
            teams: DEFAULT_TEAMS.map(t => ({ ...t, members: t.members.map(m => ({ ...m })) })),
            matches: new Map(), // id -> match object
            sections: [] // [{ key, title, cssClass, rounds: [[matchId, ...]] }]
      };

      // DOM refs
      const els = {
            btnModeSingle: document.getElementById('btn-mode-single'),
            btnModeDouble: document.getElementById('btn-mode-double'),
            btnToggleSidebar: document.getElementById('btn-toggle-sidebar'),
            btnExportJson: document.getElementById('btn-export-json'),
            btnCopyShareLink: document.getElementById('btn-copy-share-link'),
            inputImportJson: document.getElementById('input-import-json'),
            btnPrint: document.getElementById('btn-print'),
            sidebar: document.getElementById('sidebar'),
            teamCountBadge: document.getElementById('team-count-badge'),
            chkAutoSync: document.getElementById('chk-auto-sync'),
            btnAddTeam: document.getElementById('btn-add-team'),
            btnShuffle: document.getElementById('btn-shuffle'),
            btnSortSeed: document.getElementById('btn-sort-seed'),
            selectPreset: document.getElementById('select-preset'),
            txtBulkPaste: document.getElementById('txt-bulk-paste'),
            btnApplyPaste: document.getElementById('btn-apply-paste'),
            btnClearTeams: document.getElementById('btn-clear-teams'),
            teamTbody: document.getElementById('team-tbody'),
            btnGenerate: document.getElementById('btn-generate'),
            inputTournamentName: document.getElementById('input-tournament-name'),
            bracketSummary: document.getElementById('bracket-summary'),
            btnResetResults: document.getElementById('btn-reset-results'),
            btnZoomOut: document.getElementById('btn-zoom-out'),
            btnZoomIn: document.getElementById('btn-zoom-in'),
            btnZoomReset: document.getElementById('btn-zoom-reset'),
            zoomLabel: document.getElementById('zoom-label'),
            bracketCanvas: document.getElementById('bracket-canvas'),
            teamModal: document.getElementById('team-modal'),
            btnOpenTeamEditor: document.getElementById('btn-open-team-editor'),
            modalTeamTitle: document.getElementById('modal-team-title'),
            modalTeamNav: document.getElementById('modal-team-nav'),
            modalTeamSelect: document.getElementById('modal-team-select'),
            btnModalNewTeam: document.getElementById('btn-modal-new-team'),
            modalTeamName: document.getElementById('modal-team-name'),
            modalTeamTag: document.getElementById('modal-team-tag'),
            modalMemberCount: document.getElementById('modal-member-count'),
            modalMembersThead: document.getElementById('modal-members-thead'),
            modalMembersTbody: document.getElementById('modal-members-tbody'),
            btnCloseModal: document.getElementById('btn-close-modal'),
            btnDoneModal: document.getElementById('btn-done-modal'),
            btnAddColumn: document.getElementById('btn-add-column'),
            btnAddMember: document.getElementById('btn-add-member'),
            btnToggleMemberPaste: document.getElementById('btn-toggle-member-paste'),
            memberPastePanel: document.getElementById('member-paste-panel'),
            txtMemberPaste: document.getElementById('txt-member-paste'),
            btnApplyMemberPaste: document.getElementById('btn-apply-member-paste'),
            btnCancelMemberPaste: document.getElementById('btn-cancel-member-paste')
      };

      const syncChannel = typeof BroadcastChannel !== 'undefined'
            ? new BroadcastChannel('tournament_bracket_sync')
            : null;

      function buildPayload() {
            return {
                  tournamentName: state.tournamentName,
                  mode: state.mode,
                  columns: state.columns,
                  teams: state.teams,
                  matches: Array.from(state.matches.entries())
            };
      }

      function encodeShareData(obj) {
            const json = JSON.stringify(obj);
            const bytes = new TextEncoder().encode(json);
            let binary = '';
            for (let i = 0; i < bytes.length; i++) {
                  binary += String.fromCharCode(bytes[i]);
            }
            return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      }

      function saveState() {
            try {
                  const payload = buildPayload();
                  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
                  if (syncChannel) syncChannel.postMessage(payload);
            } catch (_) {
                  // Ignore storage quota errors
            }
      }

      function loadState() {
            try {
                  const raw = localStorage.getItem(STORAGE_KEY);
                  if (!raw) return false;
                  const data = JSON.parse(raw);
                  if (!Array.isArray(data.teams)) return false;
                  state.tournamentName = data.tournamentName || state.tournamentName;
                  state.mode = data.mode === 'double' ? 'double' : 'single';
                  if (Array.isArray(data.columns) && data.columns.length > 0) {
                        state.columns = data.columns.map(c => ({
                              id: c.id || uid(),
                              label: c.label || 'Cột',
                              type: c.type === 'role' ? 'role' : 'text'
                        }));
                  }
                  state.teams = data.teams.map(t => ({
                        id: t.id || uid(),
                        name: t.name || '',
                        tag: t.tag || '',
                        members: Array.isArray(t.members) ? t.members : []
                  }));
                  if (Array.isArray(data.matches)) {
                        state.matches = new Map(data.matches);
                  }
                  return true;
            } catch (_) {
                  return false;
            }
      }

      // ---------- Helpers ----------
      function uid() {
            return 't_' + Math.random().toString(36).slice(2, 9);
      }

      function makeTag(name, index) {
            const clean = (name || '').trim();
            if (!clean) return `T${index + 1}`;
            const words = clean.split(/\s+/).filter(Boolean);
            if (words.length >= 2) {
                  return words.slice(0, 3).map(w => w[0]).join('').toUpperCase();
            }
            return clean.slice(0, 3).toUpperCase();
      }

      function nextPow2(n) {
            let p = 2;
            while (p < n) p *= 2;
            return p;
      }

      // Standard tournament seed order: e.g. 8 -> [1,8,4,5,2,7,3,6]
      function generateSeedOrder(size) {
            let order = [1, 2];
            while (order.length < size) {
                  const nextSize = order.length * 2 + 1;
                  const expanded = [];
                  for (const s of order) {
                        expanded.push(s, nextSize - s);
                  }
                  order = expanded;
            }
            return order;
      }

      function getTeamById(id) {
            if (!id || id === 'BYE') return null;
            return state.teams.find(t => t.id === id) || null;
      }

      function getTeamSeed(id) {
            const idx = state.teams.findIndex(t => t.id === id);
            return idx >= 0 ? idx + 1 : '—';
      }

      // ---------- Team Table Rendering & Events ----------
      function renderTeamTable() {
            els.teamCountBadge.textContent = `${state.teams.length} đội`;
            els.teamTbody.innerHTML = '';

            state.teams.forEach((team, idx) => {
                  const tr = document.createElement('tr');

                  const tdSeed = document.createElement('td');
                  tdSeed.className = 'seed-cell';
                  tdSeed.textContent = idx + 1;

                  const tdName = document.createElement('td');
                  const nameInput = document.createElement('input');
                  nameInput.type = 'text';
                  nameInput.className = 'table-input';
                  nameInput.value = team.name;
                  nameInput.placeholder = `Tên đội ${idx + 1}`;
                  nameInput.addEventListener('input', e => {
                        team.name = e.target.value;
                        if (state.autoSync) {
                              refreshSelectOptionsOnly();
                        }
                  });
                  nameInput.addEventListener('change', () => {
                        if (state.autoSync) rebuildAndRenderBracket(true);
                  });
                  tdName.appendChild(nameInput);

                  const tdTag = document.createElement('td');
                  const tagInput = document.createElement('input');
                  tagInput.type = 'text';
                  tagInput.className = 'table-input tag-input';
                  tagInput.maxLength = 5;
                  tagInput.value = team.tag;
                  tagInput.addEventListener('input', e => {
                        team.tag = e.target.value.toUpperCase();
                        saveState();
                        if (state.autoSync) refreshSelectOptionsOnly();
                  });
                  tdTag.appendChild(tagInput);

                  const tdInfo = document.createElement('td');
                  const infoBtn = document.createElement('button');
                  infoBtn.type = 'button';
                  infoBtn.className = 'btn-team-info';
                  const mCount = Array.isArray(team.members) ? team.members.length : 0;
                  infoBtn.title = 'Xem & sửa thông tin đội thi đấu';
                  infoBtn.textContent = `👁 ${mCount}`;
                  infoBtn.addEventListener('click', () => openTeamModal(team.id));
                  tdInfo.appendChild(infoBtn);

                  const tdDel = document.createElement('td');
                  const delBtn = document.createElement('button');
                  delBtn.className = 'btn-icon-del';
                  delBtn.title = 'Xóa đội này';
                  delBtn.textContent = '✕';
                  delBtn.addEventListener('click', () => {
                        state.teams.splice(idx, 1);
                        renderTeamTable();
                        saveState();
                        if (state.autoSync) rebuildAndRenderBracket(false);
                  });
                  tdDel.appendChild(delBtn);

                  tr.append(tdSeed, tdName, tdTag, tdInfo, tdDel);
                  els.teamTbody.appendChild(tr);
            });
      }

      function addTeam(name = '', tag = '') {
            const idx = state.teams.length;
            const finalName = name || `Đội ${idx + 1}`;
            state.teams.push({
                  id: uid(),
                  name: finalName,
                  tag: tag || makeTag(finalName, idx),
                  members: []
            });
            renderTeamTable();
            saveState();
            if (state.autoSync) rebuildAndRenderBracket(false);
      }

      function loadPreset(count) {
            const names = [
                  'Sài Gòn Phantom', 'GAM Esports', 'Team Flash', 'V Gaming',
                  'Team Secret', 'Cerberus Esports', 'SBTC Esports', 'Vikings Esports',
                  'Box Gaming', 'Heavy', 'HQ Esports', 'Tân Voi Gaming',
                  'FPT Flash', 'One Star', 'Black Sarus', 'TDT Esports'
            ];
            state.teams = Array.from({ length: count }, (_, i) => ({
                  id: uid(),
                  name: names[i] || `Đội ${i + 1}`,
                  tag: makeTag(names[i] || `Đội ${i + 1}`, i),
                  members: []
            }));
            renderTeamTable();
            saveState();
            rebuildAndRenderBracket(false);
      }

      // ---------- Bracket Construction ----------
      function rebuildAndRenderBracket(preserveResults = false) {
            const prevMatches = preserveResults ? state.matches : new Map();
            const matches = new Map();
            const sections = [];

            if (state.teams.length < 2) {
                  state.matches = matches;
                  state.sections = sections;
                  renderBracket();
                  return;
            }

            const size = nextPow2(state.teams.length);
            const numWinRounds = Math.log2(size);
            const seedOrder = generateSeedOrder(size);

            // 1. Winners Bracket
            const winRounds = [];
            for (let r = 1; r <= numWinRounds; r++) {
                  const count = size / Math.pow(2, r);
                  const roundIds = [];
                  for (let m = 0; m < count; m++) {
                        const id = `W-${r}-${m}`;
                        let sources;
                        if (r === 1) {
                              const s0 = seedOrder[m * 2] - 1;
                              const s1 = seedOrder[m * 2 + 1] - 1;
                              sources = [
                                    { type: 'seed', seedIndex: s0 },
                                    { type: 'seed', seedIndex: s1 }
                              ];
                        } else {
                              sources = [
                                    { type: 'winner', matchId: `W-${r - 1}-${m * 2}` },
                                    { type: 'winner', matchId: `W-${r - 1}-${m * 2 + 1}` }
                              ];
                        }

                        const initialSlots = sources.map(src => {
                              if (src.type === 'seed') {
                                    const team = state.teams[src.seedIndex];
                                    return team ? team.id : 'BYE';
                              }
                              return '';
                        });

                        const prev = prevMatches.get(id);
                        matches.set(id, {
                              id,
                              section: 'winners',
                              round: r,
                              index: m,
                              label: r === numWinRounds
                                    ? (state.mode === 'double' ? 'Chung kết Nhánh thắng' : 'Chung kết')
                                    : `Nhánh thắng • Vòng ${r} #${m + 1}`,
                              sources,
                              slots: prev && r > 1 ? [...prev.slots] : initialSlots,
                              scores: prev ? [...prev.scores] : ['', ''],
                              winnerSlot: prev ? prev.winnerSlot : null,
                              nextWinTarget: null,
                              nextLoseTarget: null
                        });
                        roundIds.push(id);
                  }
                  winRounds.push(roundIds);
            }

            // Link Winners nextWinTarget
            for (let r = 1; r < numWinRounds; r++) {
                  const count = size / Math.pow(2, r);
                  for (let m = 0; m < count; m++) {
                        const match = matches.get(`W-${r}-${m}`);
                        match.nextWinTarget = { matchId: `W-${r + 1}-${Math.floor(m / 2)}`, slot: m % 2 };
                  }
            }

            sections.push({
                  key: 'winners',
                  title: state.mode === 'double' ? 'Nhánh Thắng (Upper Bracket)' : 'Sơ Đồ Loại Trực Tiếp',
                  cssClass: 'winners',
                  rounds: winRounds
            });

            // 2. Double Elimination: Losers Bracket + Grand Final
            if (state.mode === 'double') {
                  const loserRounds = [];
                  if (numWinRounds >= 2) {
                        const totalLoserRounds = 2 * (numWinRounds - 1);
                        let prevLoserRoundIds = [];

                        // L1: receives losers from W1
                        const l1Count = size / 4;
                        const l1Ids = [];
                        for (let m = 0; m < l1Count; m++) {
                              const id = `L-1-${m}`;
                              const wId0 = `W-1-${m * 2}`;
                              const wId1 = `W-1-${m * 2 + 1}`;
                              const sources = [
                                    { type: 'loser', matchId: wId0 },
                                    { type: 'loser', matchId: wId1 }
                              ];
                              matches.get(wId0).nextLoseTarget = { matchId: id, slot: 0 };
                              matches.get(wId1).nextLoseTarget = { matchId: id, slot: 1 };

                              const prev = prevMatches.get(id);
                              matches.set(id, {
                                    id,
                                    section: 'losers',
                                    round: 1,
                                    index: m,
                                    label: `Nhánh thua • Vòng 1 #${m + 1}`,
                                    sources,
                                    slots: prev ? [...prev.slots] : ['', ''],
                                    scores: prev ? [...prev.scores] : ['', ''],
                                    winnerSlot: prev ? prev.winnerSlot : null,
                                    nextWinTarget: null,
                                    nextLoseTarget: null
                              });
                              l1Ids.push(id);
                        }
                        loserRounds.push(l1Ids);
                        prevLoserRoundIds = l1Ids;

                        let winDropRound = 2;
                        for (let lr = 2; lr <= totalLoserRounds; lr++) {
                              const isDropRound = lr % 2 === 0;
                              const lrIds = [];

                              if (isDropRound) {
                                    // Same match count as prevLoserRoundIds; each pairs winner(prevL) vs loser(W_winDropRound)
                                    const count = prevLoserRoundIds.length;
                                    for (let m = 0; m < count; m++) {
                                          const id = `L-${lr}-${m}`;
                                          const prevLId = prevLoserRoundIds[m];
                                          // Reverse drop order to avoid immediate rematches
                                          const dropIdx = count - 1 - m;
                                          const dropWId = `W-${winDropRound}-${dropIdx}`;

                                          const sources = [
                                                { type: 'winner', matchId: prevLId },
                                                { type: 'loser', matchId: dropWId }
                                          ];
                                          matches.get(prevLId).nextWinTarget = { matchId: id, slot: 0 };
                                          matches.get(dropWId).nextLoseTarget = { matchId: id, slot: 1 };

                                          const prev = prevMatches.get(id);
                                          matches.set(id, {
                                                id,
                                                section: 'losers',
                                                round: lr,
                                                index: m,
                                                label: lr === totalLoserRounds
                                                      ? 'Chung kết Nhánh thua'
                                                      : `Nhánh thua • Vòng ${lr} #${m + 1}`,
                                                sources,
                                                slots: prev ? [...prev.slots] : ['', ''],
                                                scores: prev ? [...prev.scores] : ['', ''],
                                                winnerSlot: prev ? prev.winnerSlot : null,
                                                nextWinTarget: null,
                                                nextLoseTarget: null
                                          });
                                          lrIds.push(id);
                                    }
                                    winDropRound++;
                              } else {
                                    // Halving round: winner(prevL[2m]) vs winner(prevL[2m+1])
                                    const count = prevLoserRoundIds.length / 2;
                                    for (let m = 0; m < count; m++) {
                                          const id = `L-${lr}-${m}`;
                                          const lId0 = prevLoserRoundIds[m * 2];
                                          const lId1 = prevLoserRoundIds[m * 2 + 1];
                                          const sources = [
                                                { type: 'winner', matchId: lId0 },
                                                { type: 'winner', matchId: lId1 }
                                          ];
                                          matches.get(lId0).nextWinTarget = { matchId: id, slot: 0 };
                                          matches.get(lId1).nextWinTarget = { matchId: id, slot: 1 };

                                          const prev = prevMatches.get(id);
                                          matches.set(id, {
                                                id,
                                                section: 'losers',
                                                round: lr,
                                                index: m,
                                                label: `Nhánh thua • Vòng ${lr} #${m + 1}`,
                                                sources,
                                                slots: prev ? [...prev.slots] : ['', ''],
                                                scores: prev ? [...prev.scores] : ['', ''],
                                                winnerSlot: prev ? prev.winnerSlot : null,
                                                nextWinTarget: null,
                                                nextLoseTarget: null
                                          });
                                          lrIds.push(id);
                                    }
                              }

                              loserRounds.push(lrIds);
                              prevLoserRoundIds = lrIds;
                        }

                        sections.push({
                              key: 'losers',
                              title: 'Nhánh Thua (Lower Bracket)',
                              cssClass: 'losers',
                              rounds: loserRounds
                        });
                  }

                  // Grand Final
                  const winFinalId = `W-${numWinRounds}-0`;
                  const loseFinalId = loserRounds.length
                        ? loserRounds[loserRounds.length - 1][0]
                        : null;

                  const gfSources = loseFinalId
                        ? [
                              { type: 'winner', matchId: winFinalId },
                              { type: 'winner', matchId: loseFinalId }
                        ]
                        : [
                              { type: 'winner', matchId: winFinalId },
                              { type: 'loser', matchId: winFinalId }
                        ];

                  const gfId = 'GF-1-0';
                  matches.get(winFinalId).nextWinTarget = { matchId: gfId, slot: 0 };
                  if (loseFinalId) {
                        matches.get(loseFinalId).nextWinTarget = { matchId: gfId, slot: 1 };
                  } else {
                        matches.get(winFinalId).nextLoseTarget = { matchId: gfId, slot: 1 };
                  }

                  const prevGf = prevMatches.get(gfId);
                  matches.set(gfId, {
                        id: gfId,
                        section: 'grand',
                        round: 1,
                        index: 0,
                        label: 'Chung Kết Tổng (Grand Final)',
                        sources: gfSources,
                        slots: prevGf ? [...prevGf.slots] : ['', ''],
                        scores: prevGf ? [...prevGf.scores] : ['', ''],
                        winnerSlot: prevGf ? prevGf.winnerSlot : null,
                        nextWinTarget: null,
                        nextLoseTarget: null
                  });

                  sections.push({
                        key: 'grand',
                        title: 'Chung Kết Tổng (Grand Final)',
                        cssClass: 'grand',
                        rounds: [[gfId]]
                  });
            }

            state.matches = matches;
            state.sections = sections;

            // Auto-resolve Round 1 BYEs
            autoResolveByes();
            renderBracket();
      }

      function autoResolveByes() {
            let changed = true;
            let guard = 0;
            while (changed && guard < 20) {
                  changed = false;
                  guard++;
                  for (const match of state.matches.values()) {
                        const s0 = match.slots[0];
                        const s1 = match.slots[1];
                        if (match.winnerSlot === null) {
                              if (s0 && s0 !== 'BYE' && s1 === 'BYE') {
                                    setMatchWinner(match.id, 0, true);
                                    changed = true;
                              } else if (s1 && s1 !== 'BYE' && s0 === 'BYE') {
                                    setMatchWinner(match.id, 1, true);
                                    changed = true;
                              }
                        }
                  }
            }
      }

      function setMatchWinner(matchId, slotIdx, silent = false) {
            const match = state.matches.get(matchId);
            if (!match) return;

            const winTeamId = match.slots[slotIdx];
            if (!winTeamId || winTeamId === 'BYE') return;

            const loseSlot = slotIdx === 0 ? 1 : 0;
            const loseTeamId = match.slots[loseSlot] || '';

            // Toggle off if clicking the same winner again (manual click)
            if (!silent && match.winnerSlot === slotIdx) {
                  match.winnerSlot = null;
                  if (match.nextWinTarget) {
                        const target = state.matches.get(match.nextWinTarget.matchId);
                        if (target) target.slots[match.nextWinTarget.slot] = '';
                  }
                  if (match.nextLoseTarget) {
                        const target = state.matches.get(match.nextLoseTarget.matchId);
                        if (target) target.slots[match.nextLoseTarget.slot] = '';
                  }
                  renderBracket();
                  return;
            }

            match.winnerSlot = slotIdx;

            if (match.nextWinTarget) {
                  const target = state.matches.get(match.nextWinTarget.matchId);
                  if (target) {
                        target.slots[match.nextWinTarget.slot] = winTeamId;
                  }
            }
            if (match.nextLoseTarget) {
                  const target = state.matches.get(match.nextLoseTarget.matchId);
                  if (target) {
                        target.slots[match.nextLoseTarget.slot] = loseTeamId || 'BYE';
                  }
            }

            if (!silent) {
                  autoResolveByes();
                  renderBracket();
            }
      }

      // Collect all teams belonging to the branch feeding into (match, slotIdx)
      function getBranchCandidateTeams(match, slotIdx) {
            const src = match.sources[slotIdx];
            if (!src) return [...state.teams];

            // Round 1 of Winners: allow choosing any team from the tournament table
            if (src.type === 'seed') {
                  return [...state.teams];
            }

            const visited = new Set();
            const teamIds = new Set();

            function collectFromMatch(mId) {
                  if (!mId || visited.has(mId)) return;
                  visited.add(mId);
                  const m = state.matches.get(mId);
                  if (!m) return;

                  m.slots.forEach(tid => {
                        if (tid && tid !== 'BYE') teamIds.add(tid);
                  });
                  m.sources.forEach(s => {
                        if (s.matchId) collectFromMatch(s.matchId);
                  });
            }

            collectFromMatch(src.matchId);

            const list = [];
            for (const t of state.teams) {
                  if (teamIds.has(t.id)) list.push(t);
            }
            return list;
      }

      // ---------- Bracket Rendering ----------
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
            if (state.sections.length === 0) return null;
            const lastSection = state.sections[state.sections.length - 1];
            const lastRound = lastSection.rounds[lastSection.rounds.length - 1];
            const finalMatch = state.matches.get(lastRound[0]);
            if (!finalMatch || finalMatch.winnerSlot === null) return null;
            return getTeamById(finalMatch.slots[finalMatch.winnerSlot]);
      }

      function renderBracket() {
            const canvas = els.bracketCanvas;
            canvas.innerHTML = '';

            if (state.teams.length < 2) {
                  els.bracketSummary.textContent = 'Cần ít nhất 2 đội';
                  canvas.innerHTML = `
        <div class="empty-state">
          <h3>Chưa đủ đội để vẽ sơ đồ</h3>
          <p>Hãy thêm ít nhất 2 đội ở bảng bên trái hoặc chọn một mẫu nhanh (4, 8, 16 đội).</p>
        </div>
      `;
                  return;
            }

            const size = nextPow2(state.teams.length);
            const numWinRounds = Math.log2(size);
            const modeLabel = state.mode === 'double' ? 'Nhánh thắng thua' : 'Loại trực tiếp';
            els.bracketSummary.textContent = `${state.teams.length} đội • ${modeLabel} • ${numWinRounds} vòng chính`;

            state.sections.forEach(section => {
                  const secEl = document.createElement('div');
                  secEl.className = 'bracket-section';
                  secEl.dataset.section = section.key;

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
                              matchesWrap.appendChild(createMatchCard(match));
                        });

                        col.appendChild(matchesWrap);
                        grid.appendChild(col);
                  });

                  // If this is the final section (single: winners, double: grand), add Champion box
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
            saveState();
            requestAnimationFrame(drawAllConnectors);
      }

      function escapeHtml(str) {
            return String(str)
                  .replace(/&/g, '&amp;')
                  .replace(/</g, '&lt;')
                  .replace(/>/g, '&gt;')
                  .replace(/"/g, '&quot;');
      }

      function createMatchCard(match) {
            const card = document.createElement('div');
            card.className = 'match-card';
            card.dataset.matchId = match.id;

            const meta = document.createElement('div');
            meta.className = 'match-meta';
            meta.innerHTML = `<span>${match.label}</span><span>${match.id}</span>`;
            card.appendChild(meta);

            [0, 1].forEach(slotIdx => {
                  const slotTeamId = match.slots[slotIdx];
                  const isWinner = match.winnerSlot === slotIdx;
                  const isLoser = match.winnerSlot !== null && match.winnerSlot !== slotIdx;

                  const row = document.createElement('div');
                  row.className = 'match-slot';
                  if (isWinner) row.classList.add('winner');
                  if (isLoser) row.classList.add('loser');

                  const seedEl = document.createElement('div');
                  seedEl.className = 'slot-seed';
                  seedEl.textContent = slotTeamId && slotTeamId !== 'BYE' ? getTeamSeed(slotTeamId) : '—';

                  const select = document.createElement('select');
                  select.className = 'slot-select';
                  if (slotTeamId === 'BYE') select.classList.add('is-bye');
                  select.dataset.matchId = match.id;
                  select.dataset.slotIdx = slotIdx;

                  populateSlotSelect(select, match, slotIdx);

                  select.addEventListener('change', e => {
                        const val = e.target.value;
                        match.slots[slotIdx] = val;
                        if (match.winnerSlot === slotIdx && (!val || val === 'BYE')) {
                              match.winnerSlot = null;
                        }
                        // If user directly changes winner slot's team, update downstream if already won
                        if (match.winnerSlot === slotIdx) {
                              setMatchWinner(match.id, slotIdx, true);
                        }
                        autoResolveByes();
                        renderBracket();
                  });

                  const scoreInput = document.createElement('input');
                  scoreInput.type = 'number';
                  scoreInput.min = '0';
                  scoreInput.className = 'slot-score';
                  scoreInput.placeholder = '-';
                  scoreInput.value = match.scores[slotIdx];
                  scoreInput.addEventListener('input', e => {
                        match.scores[slotIdx] = e.target.value;
                        const s0 = parseFloat(match.scores[0]);
                        const s1 = parseFloat(match.scores[1]);
                        if (!Number.isNaN(s0) && !Number.isNaN(s1) && s0 !== s1) {
                              const autoWin = s0 > s1 ? 0 : 1;
                              if (match.slots[autoWin] && match.slots[autoWin] !== 'BYE') {
                                    setMatchWinner(match.id, autoWin, false);
                              }
                        }
                  });

                  const winBtn = document.createElement('button');
                  winBtn.type = 'button';
                  winBtn.className = 'slot-win-btn' + (isWinner ? ' active' : '');
                  winBtn.title = 'Chọn đội này thắng';
                  winBtn.textContent = '✓';
                  winBtn.disabled = !slotTeamId || slotTeamId === 'BYE';
                  winBtn.addEventListener('click', () => {
                        setMatchWinner(match.id, slotIdx, false);
                  });

                  row.append(seedEl, select, scoreInput, winBtn);
                  card.appendChild(row);
            });

            return card;
      }

      function populateSlotSelect(select, match, slotIdx) {
            const currentVal = match.slots[slotIdx] || '';
            const candidates = getBranchCandidateTeams(match, slotIdx);

            select.innerHTML = '';

            const emptyOpt = document.createElement('option');
            emptyOpt.value = '';
            emptyOpt.textContent = match.round === 1 && match.section === 'winners'
                  ? '-- Chọn đội --'
                  : '-- Chờ đội thuộc nhánh --';
            select.appendChild(emptyOpt);

            const byeOpt = document.createElement('option');
            byeOpt.value = 'BYE';
            byeOpt.textContent = 'BYE (Miễn đấu)';
            select.appendChild(byeOpt);

            const seen = new Set();
            candidates.forEach(t => {
                  seen.add(t.id);
                  const opt = document.createElement('option');
                  opt.value = t.id;
                  opt.textContent = t.tag ? `[${t.tag}] ${t.name}` : t.name;
                  select.appendChild(opt);
            });

            // Keep current value visible even if team was moved
            if (currentVal && currentVal !== 'BYE' && !seen.has(currentVal)) {
                  const t = getTeamById(currentVal);
                  if (t) {
                        const opt = document.createElement('option');
                        opt.value = t.id;
                        opt.textContent = t.tag ? `[${t.tag}] ${t.name}` : t.name;
                        select.appendChild(opt);
                  }
            }

            select.value = currentVal;
      }

      function refreshSelectOptionsOnly() {
            document.querySelectorAll('.slot-select').forEach(sel => {
                  const m = state.matches.get(sel.dataset.matchId);
                  const sIdx = Number(sel.dataset.slotIdx);
                  if (m) populateSlotSelect(sel, m, sIdx);
            });
      }

      // ---------- SVG Connectors ----------
      function drawAllConnectors() {
            const grids = document.querySelectorAll('.bracket-grid');
            grids.forEach(grid => {
                  const svg = grid.querySelector('.connector-svg');
                  if (!svg) return;
                  svg.innerHTML = '';

                  const gridRect = grid.getBoundingClientRect();
                  const scale = state.zoom || 1;
                  const cards = grid.querySelectorAll('.match-card');

                  cards.forEach(card => {
                        const matchId = card.dataset.matchId;
                        const match = state.matches.get(matchId);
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
                        if (match.winnerSlot !== null) {
                              path.classList.add('active');
                        }
                        svg.appendChild(path);
                  });
            });
      }

      function applyZoom() {
            els.bracketCanvas.style.transform = `scale(${state.zoom})`;
            els.zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
      }

      // ---------- Team Detail Modal & Excel Parsers ----------
      function isHeaderRow(cols) {
            const joined = cols.join(' ').toLowerCase();
            return (
                  joined.includes('mssv') ||
                  joined.includes('tên trong game') ||
                  joined.includes('tên đội') ||
                  (joined.includes('họ tên') && joined.includes('lớp'))
            );
      }

      function splitRowCols(line) {
            if (line.includes('\t')) return line.split('\t').map(c => c.trim());
            if (line.includes(';')) return line.split(';').map(c => c.trim());
            return line.split(',').map(c => c.trim());
      }

      function normalizeRole(raw, index) {
            const low = (raw || '').toLowerCase();
            if (low.includes('trưởng') || low === 'captain' || low === 'c') return 'Đội trưởng';
            if (low.includes('thành viên') || low === 'member') return 'Thành viên';
            return index === 0 ? 'Đội trưởng' : 'Thành viên';
      }

      function parseMembersFromText(rawText) {
            const lines = rawText.split(/\r?\n/).map(l => l.trimEnd()).filter(l => l.trim());
            if (!lines.length) return [];

            let rows = lines.map(splitRowCols);
            let headerRow = null;
            if (rows.length && isHeaderRow(rows[0])) {
                  headerRow = rows[0];
                  rows = rows.slice(1);
            }
            if (!rows.length) return [];

            const maxCols = Math.max(...rows.map(r => r.length));
            const hasRoleCol = state.columns.some(c => c.id === 'role');
            const firstIsRole = rows.some(r => {
                  const low = (r[0] || '').toLowerCase();
                  return low.includes('đội trưởng') || low.includes('thành viên') || low === 'captain';
            });

            // If pasted data has more columns than current schema, auto-add extra columns
            const effectiveOffset = (hasRoleCol && !firstIsRole && maxCols === state.columns.length - 1) ? 1 : 0;
            const neededCols = maxCols + effectiveOffset;
            while (state.columns.length < neededCols) {
                  const idx = state.columns.length;
                  const headerLabel = headerRow && headerRow[idx - effectiveOffset]
                        ? headerRow[idx - effectiveOffset]
                        : `Cột ${idx + 1}`;
                  state.columns.push({ id: 'col_' + uid(), label: headerLabel, type: 'text' });
            }

            return rows.map((cols, rowIdx) => {
                  const member = {};
                  state.columns.forEach((col, colIdx) => {
                        if (effectiveOffset === 1 && colIdx === 0) {
                              member[col.id] = rowIdx === 0 ? 'Đội trưởng' : 'Thành viên';
                        } else {
                              const val = cols[colIdx - effectiveOffset] || '';
                              member[col.id] = col.type === 'role' ? normalizeRole(val, rowIdx) : val;
                        }
                  });
                  return member;
            });
      }

      function addMemberColumn(label = 'Cột mới') {
            const newCol = { id: 'col_' + uid(), label, type: 'text' };
            state.columns.push(newCol);
            saveState();
            renderModalContent();
            // Focus the newly added column header input for quick renaming
            const inputs = els.modalMembersThead.querySelectorAll('.col-header-input');
            const last = inputs[inputs.length - 1];
            if (last) {
                  last.focus();
                  last.select();
            }
      }

      function deleteMemberColumn(colIdx) {
            if (state.columns.length <= 1) return;
            const [removed] = state.columns.splice(colIdx, 1);
            if (removed) {
                  state.teams.forEach(t => {
                        if (Array.isArray(t.members)) {
                              t.members.forEach(m => { delete m[removed.id]; });
                        }
                  });
            }
            saveState();
            renderModalContent();
      }

      function openTeamModal(teamId) {
            if (!teamId && state.teams.length > 0) {
                  teamId = state.teams[0].id;
            }
            if (!teamId && state.teams.length === 0) {
                  addTeam('Đội 1', 'D1');
                  teamId = state.teams[0].id;
            }
            const team = getTeamById(teamId);
            if (!team) return;
            if (!Array.isArray(team.members)) team.members = [];
            state.activeModalTeamId = teamId;
            els.memberPastePanel.classList.add('hidden');
            els.txtMemberPaste.value = '';
            renderModalContent();
            els.teamModal.classList.remove('hidden');
      }

      function closeTeamModal() {
            els.teamModal.classList.add('hidden');
            state.activeModalTeamId = null;
            renderTeamTable();
            if (state.autoSync) refreshSelectOptionsOnly();
            saveState();
      }

      function renderModalNav() {
            els.modalTeamNav.innerHTML = '';
            els.modalTeamSelect.innerHTML = '';

            state.teams.forEach((t, idx) => {
                  const count = Array.isArray(t.members) ? t.members.length : 0;

                  // Left sidebar nav item
                  const btn = document.createElement('button');
                  btn.type = 'button';
                  btn.className = 'modal-team-nav-btn' + (t.id === state.activeModalTeamId ? ' active' : '');
                  btn.innerHTML = `
        <span class="modal-team-nav-name">${idx + 1}. ${escapeHtml(t.name || 'Chưa đặt tên')}</span>
        <span class="modal-team-nav-count">${count} TV</span>
      `;
                  btn.addEventListener('click', () => {
                        state.activeModalTeamId = t.id;
                        renderModalContent();
                  });
                  els.modalTeamNav.appendChild(btn);

                  // Top dropdown option
                  const opt = document.createElement('option');
                  opt.value = t.id;
                  opt.textContent = `${idx + 1}. ${t.name || 'Chưa đặt tên'} (${count} thành viên)`;
                  els.modalTeamSelect.appendChild(opt);
            });

            if (state.activeModalTeamId) {
                  els.modalTeamSelect.value = state.activeModalTeamId;
            }
      }

      function renderModalHeaders() {
            els.modalMembersThead.innerHTML = '';
            const tr = document.createElement('tr');

            state.columns.forEach((col, colIdx) => {
                  const th = document.createElement('th');
                  th.className = 'col-header-cell';

                  const box = document.createElement('div');
                  box.className = 'col-header-box';

                  const inp = document.createElement('input');
                  inp.type = 'text';
                  inp.className = 'col-header-input';
                  inp.value = col.label;
                  inp.title = 'Nhấn để đổi tên cột';
                  inp.addEventListener('input', e => {
                        col.label = e.target.value;
                        saveState();
                  });

                  const delBtn = document.createElement('button');
                  delBtn.type = 'button';
                  delBtn.className = 'btn-del-col';
                  delBtn.title = 'Xóa cột này';
                  delBtn.textContent = '✕';
                  delBtn.disabled = state.columns.length <= 1;
                  delBtn.addEventListener('click', () => deleteMemberColumn(colIdx));

                  box.append(inp, delBtn);
                  th.appendChild(box);
                  tr.appendChild(th);
            });

            const addTh = document.createElement('th');
            addTh.className = 'btn-add-col-th';
            const addBtn = document.createElement('button');
            addBtn.type = 'button';
            addBtn.className = 'btn-add-col-inline';
            addBtn.title = 'Thêm cột mới';
            addBtn.textContent = '+ Cột';
            addBtn.addEventListener('click', () => addMemberColumn());
            addTh.appendChild(addBtn);
            tr.appendChild(addTh);

            els.modalMembersThead.appendChild(tr);
      }

      function renderModalContent() {
            const team = getTeamById(state.activeModalTeamId);
            if (!team) return;
            if (!Array.isArray(team.members)) team.members = [];

            els.modalTeamTitle.textContent = team.name || 'Thông tin đội';
            els.modalTeamName.value = team.name || '';
            els.modalTeamTag.value = team.tag || '';
            els.modalMemberCount.textContent = `${team.members.length} người`;

            renderModalNav();
            renderModalHeaders();
            els.modalMembersTbody.innerHTML = '';

            if (team.members.length === 0) {
                  const tr = document.createElement('tr');
                  tr.innerHTML = `<td colspan="${state.columns.length + 1}" style="text-align:center; padding:18px; color:var(--text-muted);">Chưa có thành viên. Nhấn <strong>+ Thêm dòng</strong> hoặc <strong>📋 Dán từ Excel</strong>.</td>`;
                  els.modalMembersTbody.appendChild(tr);
                  return;
            }

            team.members.forEach((member, idx) => {
                  const tr = document.createElement('tr');

                  state.columns.forEach(col => {
                        const td = document.createElement('td');
                        if (col.type === 'role') {
                              const roleSel = document.createElement('select');
                              const curRole = member[col.id] || (idx === 0 ? 'Đội trưởng' : 'Thành viên');
                              roleSel.className = 'role-select' + (curRole === 'Đội trưởng' ? ' is-captain' : '');
                              ['Đội trưởng', 'Thành viên'].forEach(r => {
                                    const opt = document.createElement('option');
                                    opt.value = r;
                                    opt.textContent = r;
                                    roleSel.appendChild(opt);
                              });
                              roleSel.value = curRole;
                              roleSel.addEventListener('change', e => {
                                    member[col.id] = e.target.value;
                                    roleSel.classList.toggle('is-captain', member[col.id] === 'Đội trưởng');
                                    saveState();
                              });
                              td.appendChild(roleSel);
                        } else {
                              const inp = document.createElement('input');
                              inp.type = 'text';
                              inp.className = 'table-input';
                              inp.placeholder = col.label;
                              inp.value = member[col.id] || '';
                              inp.addEventListener('input', e => {
                                    member[col.id] = e.target.value;
                                    saveState();
                              });
                              td.appendChild(inp);
                        }
                        tr.appendChild(td);
                  });

                  const tdDel = document.createElement('td');
                  const delBtn = document.createElement('button');
                  delBtn.type = 'button';
                  delBtn.className = 'btn-icon-del';
                  delBtn.title = 'Xóa dòng này';
                  delBtn.textContent = '✕';
                  delBtn.addEventListener('click', () => {
                        team.members.splice(idx, 1);
                        saveState();
                        renderModalContent();
                        renderTeamTable();
                  });
                  tdDel.appendChild(delBtn);

                  tr.appendChild(tdDel);
                  els.modalMembersTbody.appendChild(tr);
            });
      }

      function applyBulkPasteFromExcel(rawText) {
            const lines = rawText.split(/\r?\n/).map(l => l.trimEnd()).filter(l => l.trim());
            if (!lines.length) return;

            let rows = lines.map(splitRowCols);
            if (rows.length && isHeaderRow(rows[0])) {
                  rows = rows.slice(1);
            }
            if (!rows.length) return;

            const isMultiColMembers = rows.some(r => r.length >= 3);

            if (!isMultiColMembers) {
                  state.teams = rows.map((parts, i) => {
                        const name = parts[0] || `Đội ${i + 1}`;
                        const tag = parts[1] ? parts[1].toUpperCase().slice(0, 5) : makeTag(name, i);
                        return { id: uid(), name, tag, members: [] };
                  });
            } else {
                  const teamMap = new Map();
                  rows.forEach(cols => {
                        const teamName = cols[0] || 'Đội chưa đặt tên';
                        const key = teamName.toLowerCase();
                        if (!teamMap.has(key)) {
                              teamMap.set(key, {
                                    id: uid(),
                                    name: teamName,
                                    tag: makeTag(teamName, teamMap.size),
                                    members: []
                              });
                        }
                        const team = teamMap.get(key);
                        const col1Low = (cols[1] || '').toLowerCase();
                        const hasRoleCol =
                              cols.length >= 7 ||
                              col1Low.includes('đội trưởng') ||
                              col1Low.includes('thành viên') ||
                              col1Low === 'captain';

                        if (hasRoleCol) {
                              team.members.push({
                                    role: normalizeRole(cols[1], team.members.length),
                                    name: cols[2] || '',
                                    mssv: cols[3] || '',
                                    className: cols[4] || '',
                                    ign: cols[5] || '',
                                    uid: cols[6] || ''
                              });
                        } else {
                              team.members.push({
                                    role: team.members.length === 0 ? 'Đội trưởng' : 'Thành viên',
                                    name: cols[1] || '',
                                    mssv: cols[2] || '',
                                    className: cols[3] || '',
                                    ign: cols[4] || '',
                                    uid: cols[5] || ''
                              });
                        }
                  });
                  state.teams = Array.from(teamMap.values());
            }

            renderTeamTable();
            saveState();
            rebuildAndRenderBracket(false);
      }

      // ---------- Event Listeners ----------
      els.btnModeSingle.addEventListener('click', () => {
            if (state.mode === 'single') return;
            state.mode = 'single';
            els.btnModeSingle.classList.add('active');
            els.btnModeSingle.setAttribute('aria-selected', 'true');
            els.btnModeDouble.classList.remove('active');
            els.btnModeDouble.setAttribute('aria-selected', 'false');
            rebuildAndRenderBracket(false);
      });

      els.btnModeDouble.addEventListener('click', () => {
            if (state.mode === 'double') return;
            state.mode = 'double';
            els.btnModeDouble.classList.add('active');
            els.btnModeDouble.setAttribute('aria-selected', 'true');
            els.btnModeSingle.classList.remove('active');
            els.btnModeSingle.setAttribute('aria-selected', 'false');
            rebuildAndRenderBracket(false);
      });

      els.btnToggleSidebar.addEventListener('click', () => {
            els.sidebar.classList.toggle('collapsed');
            setTimeout(drawAllConnectors, 220);
      });

      els.chkAutoSync.addEventListener('change', e => {
            state.autoSync = e.target.checked;
      });

      els.btnAddTeam.addEventListener('click', () => addTeam());

      els.btnShuffle.addEventListener('click', () => {
            for (let i = state.teams.length - 1; i > 0; i--) {
                  const j = Math.floor(Math.random() * (i + 1));
                  [state.teams[i], state.teams[j]] = [state.teams[j], state.teams[i]];
            }
            renderTeamTable();
            rebuildAndRenderBracket(false);
      });

      els.btnSortSeed.addEventListener('click', () => {
            state.teams.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
            renderTeamTable();
            rebuildAndRenderBracket(false);
      });

      els.selectPreset.addEventListener('change', e => {
            const val = Number(e.target.value);
            if (val) {
                  loadPreset(val);
                  e.target.value = '';
            }
      });

      els.btnApplyPaste.addEventListener('click', () => {
            applyBulkPasteFromExcel(els.txtBulkPaste.value);
      });

      // Modal events
      els.btnOpenTeamEditor.addEventListener('click', () => {
            openTeamModal(state.teams[0]?.id);
      });
      els.modalTeamSelect.addEventListener('change', e => {
            state.activeModalTeamId = e.target.value;
            renderModalContent();
      });
      els.btnModalNewTeam.addEventListener('click', () => {
            addTeam();
            const newest = state.teams[state.teams.length - 1];
            if (newest) {
                  state.activeModalTeamId = newest.id;
                  renderModalContent();
                  els.modalTeamName.focus();
                  els.modalTeamName.select();
            }
      });
      els.btnAddColumn.addEventListener('click', () => addMemberColumn());
      els.btnCloseModal.addEventListener('click', closeTeamModal);
      els.btnDoneModal.addEventListener('click', closeTeamModal);
      els.teamModal.addEventListener('click', e => {
            if (e.target === els.teamModal) closeTeamModal();
      });
      document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && !els.teamModal.classList.contains('hidden')) {
                  closeTeamModal();
            }
      });

      els.modalTeamName.addEventListener('input', e => {
            const team = getTeamById(state.activeModalTeamId);
            if (!team) return;
            team.name = e.target.value;
            els.modalTeamTitle.textContent = team.name || 'Thông tin đội';
            renderModalNav();
            renderTeamTable();
            saveState();
      });

      els.modalTeamTag.addEventListener('input', e => {
            const team = getTeamById(state.activeModalTeamId);
            if (!team) return;
            team.tag = e.target.value.toUpperCase();
            renderTeamTable();
            saveState();
      });

      els.btnAddMember.addEventListener('click', () => {
            const team = getTeamById(state.activeModalTeamId);
            if (!team) return;
            if (!Array.isArray(team.members)) team.members = [];
            team.members.push({
                  role: team.members.length === 0 ? 'Đội trưởng' : 'Thành viên',
                  name: '',
                  mssv: '',
                  className: '',
                  ign: '',
                  uid: ''
            });
            saveState();
            renderModalContent();
            renderTeamTable();
      });

      els.btnToggleMemberPaste.addEventListener('click', () => {
            els.memberPastePanel.classList.toggle('hidden');
      });

      els.btnCancelMemberPaste.addEventListener('click', () => {
            els.memberPastePanel.classList.add('hidden');
      });

      els.btnApplyMemberPaste.addEventListener('click', () => {
            const team = getTeamById(state.activeModalTeamId);
            if (!team) return;
            const parsed = parseMembersFromText(els.txtMemberPaste.value);
            if (!parsed.length) return;
            team.members = parsed;
            els.txtMemberPaste.value = '';
            els.memberPastePanel.classList.add('hidden');
            saveState();
            renderModalContent();
            renderTeamTable();
      });

      els.btnClearTeams.addEventListener('click', () => {
            state.teams = [];
            renderTeamTable();
            rebuildAndRenderBracket(false);
      });

      els.btnGenerate.addEventListener('click', () => {
            rebuildAndRenderBracket(false);
      });

      els.btnResetResults.addEventListener('click', () => {
            rebuildAndRenderBracket(false);
      });

      els.inputTournamentName.addEventListener('input', e => {
            state.tournamentName = e.target.value;
            saveState();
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

      els.btnPrint.addEventListener('click', () => {
            window.print();
      });

      if (els.btnCopyShareLink) {
            els.btnCopyShareLink.addEventListener('click', async () => {
                  const encoded = encodeShareData(buildPayload());
                  const base = new URL('../index.html', window.location.href).href;
                  const shareUrl = `${base}#data=${encoded}`;
                  try {
                        await navigator.clipboard.writeText(shareUrl);
                        const orig = els.btnCopyShareLink.textContent;
                        els.btnCopyShareLink.textContent = '✓ Đã sao chép link!';
                        setTimeout(() => { els.btnCopyShareLink.textContent = orig; }, 2000);
                  } catch (_) {
                        window.prompt('Sao chép đường dẫn chia sẻ:', shareUrl);
                  }
            });
      }

      els.btnExportJson.addEventListener('click', () => {
            const payload = {
                  tournamentName: state.tournamentName,
                  mode: state.mode,
                  columns: state.columns,
                  teams: state.teams,
                  matches: Array.from(state.matches.entries())
            };
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'so-do-thi-dau.json';
            a.click();
            URL.revokeObjectURL(url);
      });

      els.inputImportJson.addEventListener('change', e => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = ev => {
                  try {
                        const data = JSON.parse(ev.target.result);
                        if (Array.isArray(data.teams)) {
                              if (Array.isArray(data.columns) && data.columns.length > 0) {
                                    state.columns = data.columns;
                              }
                              state.teams = data.teams;
                              state.mode = data.mode === 'double' ? 'double' : 'single';
                              state.tournamentName = data.tournamentName || state.tournamentName;
                              els.inputTournamentName.value = state.tournamentName;
                              els.btnModeSingle.classList.toggle('active', state.mode === 'single');
                              els.btnModeSingle.setAttribute('aria-selected', String(state.mode === 'single'));
                              els.btnModeDouble.classList.toggle('active', state.mode === 'double');
                              els.btnModeDouble.setAttribute('aria-selected', String(state.mode === 'double'));

                              if (Array.isArray(data.matches)) {
                                    state.matches = new Map(data.matches);
                              }
                              renderTeamTable();
                              rebuildAndRenderBracket(true);
                        }
                  } catch (err) {
                        alert('Tệp JSON không hợp lệ.');
                  }
            };
            reader.readAsText(file);
            e.target.value = '';
      });

      window.addEventListener('resize', () => {
            drawAllConnectors();
      });

      // Init
      const restored = loadState();
      els.inputTournamentName.value = state.tournamentName;
      els.btnModeSingle.classList.toggle('active', state.mode === 'single');
      els.btnModeSingle.setAttribute('aria-selected', String(state.mode === 'single'));
      els.btnModeDouble.classList.toggle('active', state.mode === 'double');
      els.btnModeDouble.setAttribute('aria-selected', String(state.mode === 'double'));
      renderTeamTable();
      rebuildAndRenderBracket(restored);
})();
