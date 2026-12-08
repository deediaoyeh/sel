// SEL 每天正向小扭蛋 — 主應用程式邏輯 (支援 Supabase 雲端極速模式 + 本機體驗模式)
(function () {
  const LS_CONFIG = 'sel_sb_config_v1';
  const LS_DEMO = 'sel_demo_state_v2';

  let sb = null;
  let currentUser = null; // { id, email, role, display_name, class_id }
  let demoRole = 'student';
  let currentMode = 'daily';
  let selectedCat = 'all';
  let isSpinning = false;
  let activeLog = null;

  let appData = {
    cards: [...window.DEFAULT_SEL_CARDS],
    logs: [],
    wall: [
      {
        id: 'demo_w1',
        author_name: '小晴 (5年甲班)',
        card_category: 'self_awareness',
        card_quote: '情緒沒有好壞之分，每一種感受都在提醒我此刻需要什麼。',
        content: '今天數學小考前很緊張，我試了深呼吸 3 次，真的比較不慌了！',
        likes_count: 5,
        is_hidden: false,
        created_at: new Date().toISOString()
      },
      {
        id: 'demo_w2',
        author_name: '阿宇 (5年甲班)',
        card_category: 'social_awareness',
        card_quote: '一句微小的肯定，可能會照亮別人一整天的心情。',
        content: '我跟同組的同學說謝謝他幫忙整理筆記，他笑得好開心！',
        likes_count: 8,
        is_hidden: false,
        created_at: new Date().toISOString()
      }
    ],
    students: [
      { seat_number: '01', display_name: '林小晴', email: 's01@class.edu.tw', status: '已啟用' },
      { seat_number: '02', display_name: '陳阿宇', email: 's02@class.edu.tw', status: '已啟用' }
    ]
  };

  function getTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2500);
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, s => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[s]));
  }

  window.closeModal = (id) => document.getElementById(id).classList.remove('open');

  // 1. 初始化 Supabase 或載入本機體驗資料
  function loadDemoState() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_DEMO));
      if (saved) {
        if (Array.isArray(saved.cards)) appData.cards = saved.cards;
        if (Array.isArray(saved.logs)) appData.logs = saved.logs;
        if (Array.isArray(saved.wall)) appData.wall = saved.wall;
        if (Array.isArray(saved.students)) appData.students = saved.students;
      }
    } catch (_) {}
  }

  function saveDemoState() {
    if (!sb) {
      localStorage.setItem(LS_DEMO, JSON.stringify(appData));
    }
  }

  async function initSupabase() {
    let cfg = window.SEL_CONFIG || {};
    try {
      const localCfg = JSON.parse(localStorage.getItem(LS_CONFIG));
      if (localCfg && localCfg.SUPABASE_URL && localCfg.SUPABASE_ANON_KEY) {
        cfg = localCfg;
      }
    } catch (_) {}

    if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase) {
      sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
      document.getElementById('sbUrlInput').value = cfg.SUPABASE_URL;
      document.getElementById('sbKeyInput').value = cfg.SUPABASE_ANON_KEY;
      await syncAuthSession();
    } else {
      sb = null;
      loadDemoState();
      updateRoleUI();
    }
  }

  async function syncAuthSession() {
    if (!sb) return;
    const { data: { session } } = await sb.auth.getSession();
    if (session && session.user) {
      const { data: profile } = await sb
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();
      currentUser = profile ? { ...profile, email: session.user.email } : {
        id: session.user.id, email: session.user.email, role: 'student', display_name: session.user.email
      };
      await loadCloudData();
    } else {
      currentUser = null;
    }
    updateRoleUI();
  }

  async function loadCloudData() {
    if (!sb || !currentUser) return;
    const [cardsRes, logsRes, wallRes] = await Promise.all([
      sb.from('gacha_cards').select('*').order('created_at', { ascending: false }),
      sb.from('draw_logs').select('*').eq('user_id', currentUser.id).order('created_at', { ascending: false }),
      sb.from('wall_posts').select('*').order('created_at', { ascending: false }).limit(60)
    ]);

    if (cardsRes.data && cardsRes.data.length > 0) appData.cards = cardsRes.data;
    if (logsRes.data) appData.logs = logsRes.data;
    if (wallRes.data) appData.wall = wallRes.data;

    if (['teacher', 'admin'].includes(currentUser.role) && currentUser.class_id) {
      const { data: stu } = await sb
        .from('profiles')
        .select('seat_number, display_name, student_code')
        .eq('class_id', currentUser.class_id)
        .eq('role', 'student')
        .order('seat_number');
      if (stu) {
        appData.students = stu.map(s => ({
          seat_number: s.seat_number || '-',
          display_name: s.display_name,
          email: s.student_code || '-',
          status: '雲端已啟用'
        }));
      }
    }
  }

  function isTeacher() {
    return currentUser ? ['teacher', 'admin'].includes(currentUser.role) : demoRole === 'teacher';
  }

  function updateRoleUI() {
    const roleTag = document.getElementById('roleTag');
    const userLabel = document.getElementById('userLabel');
    const adminTab = document.getElementById('adminTabBtn');
    const demoSwitcher = document.getElementById('demoRoleSwitcher');
    const logoutBtn = document.getElementById('logoutBtn');

    if (sb && currentUser) {
      demoSwitcher.style.display = 'none';
      logoutBtn.style.display = 'inline-flex';
      roleTag.textContent = isTeacher() ? '👩‍🏫 教師帳號' : '🎓 學生帳號';
      roleTag.className = `role-tag ${isTeacher() ? 'teacher' : 'student'}`;
      userLabel.textContent = `${currentUser.display_name} (${currentUser.email})`;
    } else {
      demoSwitcher.style.display = 'flex';
      logoutBtn.style.display = 'none';
      roleTag.textContent = isTeacher() ? '👩‍🏫 教師體驗視角' : '🎓 學生體驗視角';
      roleTag.className = `role-tag ${isTeacher() ? 'teacher' : 'student'}`;
      userLabel.textContent = sb ? '已連線 Supabase（請先登入帳號）' : '未連線 Supabase（使用本機體驗資料庫）';
    }

    adminTab.style.display = isTeacher() ? 'inline-block' : 'none';
    if (!isTeacher() && document.getElementById('view-admin').classList.contains('active')) {
      switchTab('gacha');
    }

    renderDashboard();
    renderWall();
    if (isTeacher()) renderAdminTables();
  }

  // 2. 扭蛋機視覺與抽蛋動畫
  function renderDomeBalls() {
    const container = document.getElementById('domeBalls');
    const colors = Object.values(window.SEL_CATEGORIES).map(c => c.color);
    const pos = [
      { x: 18, y: 142, r: -15 }, { x: 64, y: 148, r: 22 }, { x: 112, y: 146, r: -8 }, { x: 158, y: 142, r: 18 },
      { x: 35, y: 104, r: 10 }, { x: 86, y: 108, r: -25 }, { x: 136, y: 105, r: 14 }, { x: 168, y: 110, r: -12 },
      { x: 58, y: 68, r: -18 }, { x: 108, y: 70, r: 25 }, { x: 146, y: 74, r: -5 }
    ];
    container.innerHTML = pos.map((p, idx) =>
      `<div class="mini-ball" style="left:${p.x}px;top:${p.y}px;--ball-color:${colors[idx % colors.length]};transform:rotate(${p.r}deg);"></div>`
    ).join('');
  }

  function spawnConfetti() {
    const colors = ['#F59E0B', '#3B82F6', '#EC4899', '#10B981', '#8B5CF6', '#FF7B54'];
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    for (let i = 0; i < 24; i++) {
      const el = document.createElement('div');
      el.className = 'confetti-piece';
      el.style.left = `${cx}px`;
      el.style.top = `${cy}px`;
      el.style.background = colors[i % colors.length];
      el.style.setProperty('--tx', `${(Math.random() - 0.5) * 420}px`);
      el.style.setProperty('--ty', `${(Math.random() - 0.7) * 380}px`);
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 1100);
    }
  }

  function calcStreak() {
    const dates = [...new Set(appData.logs.filter(l => l.is_daily).map(l => l.draw_date))].sort().reverse();
    if (!dates.length) return 0;
    const today = getTodayStr();
    const yDate = new Date(); yDate.setDate(yDate.getDate() - 1);
    const yesterday = `${yDate.getFullYear()}-${String(yDate.getMonth() + 1).padStart(2, '0')}-${String(yDate.getDate()).padStart(2, '0')}`;
    if (dates[0] !== today && dates[0] !== yesterday) return 0;
    let streak = 1;
    for (let i = 0; i < dates.length - 1; i++) {
      if (Math.round((new Date(dates[i]) - new Date(dates[i + 1])) / 86400000) === 1) streak++;
      else break;
    }
    return streak;
  }

  function renderDashboard() {
    const approvedCards = appData.cards.filter(c => c.status === 'approved');
    const uniqueCollected = new Set(appData.logs.map(l => l.card_id));
    const todayDaily = appData.logs.find(l => l.draw_date === getTodayStr() && l.is_daily);

    document.getElementById('statStreak').textContent = `${calcStreak()} 天`;
    document.getElementById('statTotal').textContent = `${appData.logs.length} 顆`;
    document.getElementById('statCollected').textContent = `${uniqueCollected.size} / ${approvedCards.length}`;
    document.getElementById('statToday').textContent = todayDaily ? '已領取 ✅' : '尚未抽取';

    const spinBtn = document.getElementById('spinBtn');
    if (currentMode === 'daily' && todayDaily) {
      spinBtn.textContent = '✅ 今日主扭蛋已領取（可切換自由模式）';
      spinBtn.disabled = true;
    } else {
      spinBtn.textContent = currentMode === 'daily' ? '🪙 轉出今日正向小扭蛋' : '🎲 自由轉出一顆扭蛋';
      spinBtn.disabled = false;
    }
  }

  function displayCard(log, card) {
    activeLog = { ...log, card };
    const meta = window.SEL_CATEGORIES[card.category];
    document.getElementById('emptyState').style.display = 'none';
    document.getElementById('activeCardView').style.display = 'block';

    const badge = document.getElementById('cardBadge');
    badge.textContent = `${meta.emoji} ${meta.label}`;
    badge.style.background = meta.bg;
    badge.style.color = meta.color;

    document.getElementById('cardDate').textContent = `${log.draw_date}・${log.is_daily ? '每日主卡' : '自由練習'}`;
    document.getElementById('cardQuote').textContent = `「${card.quote}」`;
    document.getElementById('cardMission').textContent = card.mission;
    document.getElementById('cardQuestion').textContent = card.question;

    document.querySelectorAll('.mood-btn').forEach(b => b.classList.toggle('selected', b.dataset.mood === log.mood));
    document.getElementById('reflectionInput').value = log.reflection || '';
  }

  async function spinGacha() {
    if (isSpinning) return;
    const today = getTodayStr();
    if (currentMode === 'daily' && appData.logs.some(l => l.draw_date === today && l.is_daily)) {
      showToast('今日主扭蛋已領取，可切換為自由模式！');
      return;
    }

    const pool = appData.cards.filter(c => c.status === 'approved' && (selectedCat === 'all' || c.category === selectedCat));
    if (!pool.length) { showToast('此向度目前沒有已審核上架的扭蛋'); return; }

    const collected = new Set(appData.logs.map(l => l.card_id));
    const uncollected = pool.filter(c => !collected.has(c.id));
    const targetPool = uncollected.length ? uncollected : pool;
    const picked = targetPool[Math.floor(Math.random() * targetPool.length)];
    const meta = window.SEL_CATEGORIES[picked.category];

    isSpinning = true;
    const machine = document.getElementById('gachaMachine');
    const knob = document.getElementById('dialKnob');
    const capsule = document.getElementById('droppedCapsule');

    capsule.classList.remove('show');
    machine.classList.add('shaking');
    knob.classList.add('turning');
    window.SELAudio.playSpin();

    setTimeout(async () => {
      machine.classList.remove('shaking');
      knob.classList.remove('turning');
      capsule.style.setProperty('--drop-color', meta.color);
      capsule.classList.add('show');
      window.SELAudio.playOpen();
      spawnConfetti();

      const newLog = {
        id: `log_${Date.now()}`,
        card_id: picked.id,
        draw_date: today,
        is_daily: currentMode === 'daily',
        mood: '',
        reflection: ''
      };

      if (sb && currentUser) {
        const { data } = await sb.from('draw_logs').insert({
          user_id: currentUser.id,
          class_id: currentUser.class_id || null,
          card_id: picked.id,
          draw_date: today,
          is_daily: newLog.is_daily
        }).select().single();
        if (data) newLog.id = data.id;
      }

      appData.logs.unshift(newLog);
      saveDemoState();
      displayCard(newLog, picked);
      renderDashboard();
      isSpinning = false;
    }, 680);
  }

  // 3. 班級正向佈告牆 & 教師遮蔽機制
  function renderWall() {
    const grid = document.getElementById('wallGrid');
    const teacherMode = isTeacher();
    const visiblePosts = appData.wall.filter(p => !p.is_hidden || teacherMode);

    if (!visiblePosts.length) {
      grid.innerHTML = `<p style="color:var(--text-muted);grid-column:1/-1;text-align:center;padding:24px;">目前還沒有班級貼文，抽完扭蛋後當第一個分享正向能量的人吧！</p>`;
      return;
    }

    grid.innerHTML = visiblePosts.map(p => {
      const meta = window.SEL_CATEGORIES[p.card_category] || window.SEL_CATEGORIES.self_awareness;
      return `
        <div class="wall-note ${p.is_hidden ? 'is-hidden' : ''}">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span style="background:${meta.bg};color:${meta.color};padding:2px 10px;border-radius:999px;font-size:0.75rem;font-weight:800;">
                ${meta.emoji} ${meta.label}
              </span>
              ${p.is_hidden ? '<span style="color:#B91C1C;font-size:0.74rem;font-weight:800;">🚫 已遮蔽（僅教師可見）</span>' : ''}
            </div>
            <div class="wall-quote">${escapeHtml(p.card_quote)}</div>
            <p class="wall-content" style="margin-top:10px;">${escapeHtml(p.content)}</p>
          </div>
          <div class="wall-footer">
            <span>✍️ ${escapeHtml(p.author_name)}</span>
            <div style="display:flex;gap:6px;align-items:center;">
              <button class="btn-pill" onclick="window.__likeWall('${p.id}')" style="padding:3px 10px;font-size:0.78rem;">❤️ ${p.likes_count || 0}</button>
              ${teacherMode ? `
                <button class="btn-pill ${p.is_hidden ? '' : 'danger'}" onclick="window.__toggleHideWall('${p.id}')" style="padding:3px 10px;font-size:0.76rem;">
                  ${p.is_hidden ? '👁️ 解除遮蔽' : '🛡️ 遮蔽'}
                </button>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  window.__likeWall = async (postId) => {
    window.SELAudio.playLike();
    const post = appData.wall.find(p => p.id === postId);
    if (!post) return;
    if (sb && currentUser) {
      const { data } = await sb.rpc('toggle_wall_like', { target_post_id: postId });
      if (typeof data === 'number') post.likes_count = data;
    } else {
      post.likes_count = (post.likes_count || 0) + 1;
      saveDemoState();
    }
    renderWall();
  };

  window.__toggleHideWall = async (postId) => {
    if (!isTeacher()) return;
    const post = appData.wall.find(p => p.id === postId);
    if (!post) return;
    const nextHidden = !post.is_hidden;
    if (sb && currentUser) {
      await sb.from('wall_posts').update({
        is_hidden: nextHidden,
        hidden_by: nextHidden ? currentUser.id : null
      }).eq('id', postId);
    }
    post.is_hidden = nextHidden;
    saveDemoState();
    renderWall();
    showToast(nextHidden ? '已遮蔽該則留言（學生端將無法看見）' : '已恢復顯示該則留言');
  };

  // 4. 教師管理後台（學生試算表匯入 + 題庫試算表修改與審核）
  function renderAdminTables() {
    document.getElementById('studentTableBody').innerHTML = appData.students.map(s => `
      <tr>
        <td>${escapeHtml(s.seat_number)}</td>
        <td>${escapeHtml(s.display_name)}</td>
        <td>${escapeHtml(s.email)}</td>
        <td><span class="status-pill approved">${escapeHtml(s.status)}</span></td>
      </tr>
    `).join('');

    document.getElementById('cardsTableBody').innerHTML = appData.cards.map(c => {
      const meta = window.SEL_CATEGORIES[c.category] || window.SEL_CATEGORIES.self_awareness;
      return `
        <tr>
          <td><code>${escapeHtml(c.id)}</code></td>
          <td>${meta.emoji} ${meta.label}</td>
          <td style="max-width:240px;">${escapeHtml(c.quote)}</td>
          <td style="max-width:200px;">${escapeHtml(c.mission)}</td>
          <td><span class="status-pill ${c.status}">${c.status}</span></td>
          <td style="white-space:nowrap;">
            <button class="btn-pill" onclick="window.__editCard('${c.id}')" style="padding:3px 8px;font-size:0.75rem;">✏️</button>
            <button class="btn-pill" onclick="window.__cycleCardStatus('${c.id}')" style="padding:3px 8px;font-size:0.75rem;">🔄 審核</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  window.__editCard = (id) => {
    const c = appData.cards.find(x => x.id === id);
    if (!c) return;
    document.getElementById('editCardId').value = c.id;
    document.getElementById('editCardCat').value = c.category;
    document.getElementById('editCardQuote').value = c.quote;
    document.getElementById('editCardMission').value = c.mission;
    document.getElementById('editCardQuestion').value = c.question;
    document.getElementById('editCardStatus').value = c.status;
    document.getElementById('cardModal').classList.add('open');
  };

  window.__cycleCardStatus = async (id) => {
    const c = appData.cards.find(x => x.id === id);
    if (!c) return;
    const order = ['approved', 'pending', 'archived'];
    c.status = order[(order.indexOf(c.status) + 1) % order.length];
    if (sb && currentUser) {
      await sb.from('gacha_cards').update({ status: c.status, reviewer_id: currentUser.id }).eq('id', id);
    }
    saveDemoState();
    renderAdminTables();
    renderDashboard();
    showToast(`題目 ${id} 狀態已切換為：${c.status}`);
  };

  // 解析試算表 (CSV / XLSX)
  function parseSpreadsheetFile(file, callback) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const wb = window.XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = window.XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
      callback(rows);
    };
    reader.readAsArrayBuffer(file);
  }

  function downloadCsv(filename, headers, rows) {
    const csvContent = '\uFEFF' + [
      headers.join(','),
      ...rows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // 分頁切換
  function switchTab(tabName) {
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tabName));
    document.querySelectorAll('.view-section').forEach(v => v.classList.toggle('active', v.id === `view-${tabName}`));
  }

  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  // 綁定互動事件
  document.getElementById('spinBtn').addEventListener('click', spinGacha);
  document.getElementById('dialKnob').addEventListener('click', spinGacha);

  document.getElementById('soundToggle').addEventListener('click', function () {
    window.SELAudio.enabled = !window.SELAudio.enabled;
    this.textContent = window.SELAudio.enabled ? '🔊 音效：開' : '🔇 音效：關';
    this.classList.toggle('active', window.SELAudio.enabled);
  });

  document.querySelectorAll('.mode-btn').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    currentMode = b.dataset.mode;
    renderDashboard();
  }));

  document.querySelectorAll('.cat-chip').forEach(c => c.addEventListener('click', () => {
    document.querySelectorAll('.cat-chip').forEach(x => x.classList.remove('active'));
    c.classList.add('active');
    selectedCat = c.dataset.cat;
  }));

  document.querySelectorAll('.mood-btn').forEach(btn => btn.addEventListener('click', async () => {
    if (!activeLog) return;
    activeLog.mood = btn.dataset.mood;
    const target = appData.logs.find(l => l.id === activeLog.id);
    if (target) target.mood = activeLog.mood;
    if (sb && currentUser) await sb.from('draw_logs').update({ mood: activeLog.mood }).eq('id', activeLog.id);
    saveDemoState();
    displayCard(activeLog, activeLog.card);
    showToast('已記錄此刻心情');
  }));

  document.getElementById('saveNoteBtn').addEventListener('click', async () => {
    if (!activeLog) return;
    const note = document.getElementById('reflectionInput').value.trim();
    const target = appData.logs.find(l => l.id === activeLog.id);
    if (target) target.reflection = note;
    activeLog.reflection = note;
    if (sb && currentUser) await sb.from('draw_logs').update({ reflection: note }).eq('id', activeLog.id);
    saveDemoState();
    showToast('個人打卡紀錄已儲存 💾');
  });

  document.getElementById('postToWallBtn').addEventListener('click', async () => {
    if (!activeLog) return;
    const content = document.getElementById('reflectionInput').value.trim();
    if (!content) { showToast('請先寫下一句回饋再貼上佈告牆喔！'); return; }

    const postObj = {
      id: `wall_${Date.now()}`,
      author_name: currentUser ? currentUser.display_name : (isTeacher() ? '示範老師' : '體驗小同學'),
      card_category: activeLog.card.category,
      card_quote: activeLog.card.quote,
      content,
      likes_count: 0,
      is_hidden: false,
      created_at: new Date().toISOString()
    };

    if (sb && currentUser && currentUser.class_id) {
      const { data, error } = await sb.from('wall_posts').insert({
        class_id: currentUser.class_id,
        author_id: currentUser.id,
        author_name: postObj.author_name,
        card_category: postObj.card_category,
        card_quote: postObj.card_quote,
        content
      }).select().single();
      if (error) { showToast(`張貼失敗：${error.message}`); return; }
      if (data) postObj.id = data.id;
    }

    appData.wall.unshift(postObj);
    saveDemoState();
    window.SELAudio.playCheer();
    renderWall();
    showToast('已貼上班級正向佈告牆！🎉');
    switchTab('wall');
  });

  document.getElementById('refreshWallBtn').addEventListener('click', async () => {
    if (sb && currentUser) await loadCloudData();
    renderWall();
    showToast('佈告牆已更新');
  });

  // 體驗角色切換
  document.getElementById('demoStudentBtn').addEventListener('click', () => {
    demoRole = 'student';
    document.getElementById('demoStudentBtn').classList.add('active');
    document.getElementById('demoTeacherBtn').classList.remove('active');
    updateRoleUI();
  });
  document.getElementById('demoTeacherBtn').addEventListener('click', () => {
    demoRole = 'teacher';
    document.getElementById('demoTeacherBtn').classList.add('active');
    document.getElementById('demoStudentBtn').classList.remove('active');
    updateRoleUI();
  });

  // 連線設定與登入 Modal
  document.getElementById('openSettingsBtn').addEventListener('click', () => document.getElementById('settingsModal').classList.add('open'));
  document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = document.getElementById('sbUrlInput').value.trim();
    const key = document.getElementById('sbKeyInput').value.trim();
    localStorage.setItem(LS_CONFIG, JSON.stringify({ SUPABASE_URL: url, SUPABASE_ANON_KEY: key }));
    window.closeModal('settingsModal');
    await initSupabase();
    showToast(url && key ? '已連線至 Supabase 雲端' : '已切換為本機體驗模式');
  });

  document.getElementById('openAuthBtn').addEventListener('click', () => document.getElementById('authModal').classList.add('open'));
  document.getElementById('authModeSelect').addEventListener('change', (e) => {
    document.getElementById('teacherExtraFields').style.display = e.target.value === 'teacher_signup' ? 'block' : 'none';
  });

  document.getElementById('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!sb) { showToast('請先點右上角「⚙️ Supabase 連線」設定您的資料庫'); return; }
    const mode = document.getElementById('authModeSelect').value;
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;

    if (mode === 'login') {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) { showToast(`登入失敗：${error.message}`); return; }
      window.closeModal('authModal');
      await syncAuthSession();
      showToast('登入成功！');
    } else {
      const name = document.getElementById('authName').value.trim() || '老師';
      const className = document.getElementById('authClassName').value.trim() || '我的班級';
      const { data, error } = await sb.auth.signUp({ email, password });
      if (error || !data.user) { showToast(`註冊失敗：${error?.message || '請檢查設定'}`); return; }

      await sb.from('profiles').insert({ id: data.user.id, role: 'teacher', display_name: name });
      const joinCode = Math.random().toString(36).slice(2, 8).toUpperCase();
      const { data: cls } = await sb.from('classes').insert({ name: className, join_code: joinCode, teacher_id: data.user.id }).select().single();
      if (cls) await sb.from('profiles').update({ class_id: cls.id }).eq('id', data.user.id);

      window.closeModal('authModal');
      await syncAuthSession();
      showToast(`教師帳號與班級「${className}」建立完成！`);
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    if (sb) await sb.auth.signOut();
    currentUser = null;
    window.closeModal('authModal');
    updateRoleUI();
    showToast('已登出帳號');
  });

  // 試算表下載與上傳
  document.getElementById('downloadStudentTplBtn').addEventListener('click', () => {
    downloadCsv('學生帳號匯入範本.csv', ['seat_number', 'display_name', 'email', 'password'], [
      { seat_number: '01', display_name: '王小明', email: 's01@school.edu.tw', password: 'sel202601' },
      { seat_number: '02', display_name: '李小華', email: 's02@school.edu.tw', password: 'sel202602' }
    ]);
  });

  document.getElementById('studentFileInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    parseSpreadsheetFile(file, async (rows) => {
      if (sb && currentUser && currentUser.class_id) {
        const { data, error } = await sb.functions.invoke('batch-create-students', {
          body: { class_id: currentUser.class_id, students: rows }
        });
        if (error) { showToast(`雲端建帳失敗：${error.message}`); return; }
        await loadCloudData();
        renderAdminTables();
        showToast(`完成處理 ${data?.results?.length || rows.length} 筆學生帳號`);
      } else {
        rows.forEach(r => {
          if (r.display_name && r.email) {
            appData.students.push({
              seat_number: String(r.seat_number || '-'),
              display_name: String(r.display_name),
              email: String(r.email),
              status: '體驗匯入完成'
            });
          }
        });
        saveDemoState();
        renderAdminTables();
        showToast(`已在體驗模式匯入 ${rows.length} 位學生名單`);
      }
      e.target.value = '';
    });
  });

  document.getElementById('exportCardsCsvBtn').addEventListener('click', () => {
    downloadCsv('SEL扭蛋題庫表.csv', ['id', 'category', 'quote', 'mission', 'question', 'status'], appData.cards);
  });

  document.getElementById('cardsFileInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    parseSpreadsheetFile(file, async (rows) => {
      const validCats = Object.keys(window.SEL_CATEGORIES);
      const formatted = rows
        .filter(r => r.quote && r.mission)
        .map((r, i) => ({
          id: String(r.id || `csv_${Date.now()}_${i}`),
          category: validCats.includes(r.category) ? r.category : 'self_awareness',
          quote: String(r.quote).trim(),
          mission: String(r.mission).trim(),
          question: String(r.question || '今天有什麼新發現？').trim(),
          status: ['approved', 'pending', 'archived'].includes(r.status) ? r.status : 'approved'
        }));

      if (sb && currentUser) {
        await sb.from('gacha_cards').upsert(formatted);
      }
      formatted.forEach(item => {
        const idx = appData.cards.findIndex(c => c.id === item.id);
        if (idx >= 0) appData.cards[idx] = item;
        else appData.cards.unshift(item);
      });
      saveDemoState();
      renderAdminTables();
      renderDashboard();
      showToast(`已從試算表更新 ${formatted.length} 則扭蛋題庫！`);
      e.target.value = '';
    });
  });

  document.getElementById('openNewCardBtn').addEventListener('click', () => {
    document.getElementById('cardForm').reset();
    document.getElementById('editCardId').value = '';
    document.getElementById('cardModal').classList.add('open');
  });

  document.getElementById('cardForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('editCardId').value || `c_${Date.now()}`;
    const card = {
      id,
      category: document.getElementById('editCardCat').value,
      quote: document.getElementById('editCardQuote').value.trim(),
      mission: document.getElementById('editCardMission').value.trim(),
      question: document.getElementById('editCardQuestion').value.trim(),
      status: document.getElementById('editCardStatus').value
    };
    if (sb && currentUser) await sb.from('gacha_cards').upsert(card);
    const idx = appData.cards.findIndex(c => c.id === id);
    if (idx >= 0) appData.cards[idx] = card;
    else appData.cards.unshift(card);
    saveDemoState();
    window.closeModal('cardModal');
    renderAdminTables();
    renderDashboard();
    showToast('扭蛋題目已儲存');
  });

  // 啟動
  renderDomeBalls();
  initSupabase();
})();
