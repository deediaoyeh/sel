// SEL 每天正向小扭蛋 — 主應用程式邏輯 (三級權限：總管理者 / 教師 / 學生)
(function () {
  const LS_DEMO = 'sel_demo_state_v3';

  let sb = null;
  let currentUser = null; // { id, email, role, display_name, class_id, is_active }
  let demoRole = 'student'; // 'student' | 'teacher' | 'admin'
  let currentMode = 'daily';
  let selectedCat = 'all';
  let activeMachineId = 'default_sel';
  let adminTargetMachineId = 'default_sel';
  let isSpinning = false;
  let activeLog = null;
  let myLikedPostIds = new Set();
  let bonusSpinsRemaining = 0;

  let appData = {
    siteSettings: {
      site_title: 'SEL 每天正向小扭蛋',
      site_subtitle: 'CASEL 社會情緒學習 × 班級正向能量牆',
      allow_teacher_signup: true,
      enable_free_mode: true,
      enable_wall: true,
      allow_teacher_create_machines: true,
      allow_teacher_create_students: true
    },
    machines: [
      {
        id: 'default_sel',
        title: 'SEL 每天正向小扭蛋',
        description: 'CASEL 五大社會情緒學習核心能力，每天一顆正向能量與 1 分鐘微行動。',
        theme_color: '#FF7B54',
        is_public: true,
        is_active: true
      }
    ],
    categories: Object.entries(window.SEL_CATEGORIES).map(([id, m], idx) => ({
      id, machine_id: 'default_sel', label: m.label, emoji: m.emoji, color: m.color, bg: m.bg, sort_order: idx + 1
    })),
    cards: window.DEFAULT_SEL_CARDS.map(c => ({ ...c, machine_id: 'default_sel' })),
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
      { seat_number: '01', display_name: '林小晴', email: 's01@class.edu.tw', is_active: true },
      { seat_number: '02', display_name: '陳阿宇', email: 's02@class.edu.tw', is_active: true }
    ],
    allUsers: [
      { id: 'u_admin', role: 'admin', display_name: '系統總管理者', email: 'admin@school.edu.tw', is_active: true },
      { id: 'u_t1', role: 'teacher', display_name: '王老師 (5年甲班)', email: 'wang@school.edu.tw', is_active: true },
      { id: 'u_s1', role: 'student', display_name: '林小晴', email: 's01@class.edu.tw', is_active: true },
      { id: 'u_s2', role: 'student', display_name: '陳阿宇', email: 's02@class.edu.tw', is_active: true }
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
    setTimeout(() => el.classList.remove('show'), 2600);
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, s => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[s]));
  }

  window.closeModal = (id) => document.getElementById(id).classList.remove('open');

  function loadDemoState() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_DEMO));
      if (saved) {
        if (saved.siteSettings) appData.siteSettings = { ...appData.siteSettings, ...saved.siteSettings };
        if (Array.isArray(saved.cards)) appData.cards = saved.cards;
        if (Array.isArray(saved.logs)) appData.logs = saved.logs;
        if (Array.isArray(saved.wall)) appData.wall = saved.wall;
        if (Array.isArray(saved.students)) appData.students = saved.students;
        if (Array.isArray(saved.allUsers)) appData.allUsers = saved.allUsers;
      }
    } catch (_) {}
  }

  function saveDemoState() {
    if (!sb) localStorage.setItem(LS_DEMO, JSON.stringify(appData));
  }

  function getEffectiveRole() {
    return currentUser ? currentUser.role : demoRole;
  }

  function isTeacherOrAdmin() {
    return ['teacher', 'admin'].includes(getEffectiveRole());
  }

  function isSuperAdmin() {
    return getEffectiveRole() === 'admin';
  }

  function applySiteSettings() {
    const s = appData.siteSettings;
    // 主副標題固定以此版本為主，不隨設定更動

    // 自由模式開關
    document.getElementById('freeModeBtn').style.display = s.enable_free_mode ? 'inline-block' : 'none';
    if (!s.enable_free_mode && currentMode === 'free') {
      currentMode = 'daily';
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === 'daily'));
    }

    // 佈告欄開關
    document.getElementById('wallTabBtn').style.display = s.enable_wall ? 'inline-block' : 'none';
    if (!s.enable_wall && document.getElementById('view-wall').classList.contains('active')) {
      switchTab('gacha');
    }

    // 教師註冊頁籤開關
    const signupTabBtn = document.getElementById('teacherSignupTabBtn');
    if (signupTabBtn) signupTabBtn.style.display = s.allow_teacher_signup ? 'block' : 'none';
    if (!s.allow_teacher_signup && document.getElementById('authModeValue')?.value === 'teacher_signup') {
      setAuthMode('login');
    }

    // 同步總管理後台表單數值
    document.getElementById('cfgAllowTeacherSignup').checked = Boolean(s.allow_teacher_signup);
    document.getElementById('cfgEnableFreeMode').checked = Boolean(s.enable_free_mode);
    document.getElementById('cfgEnableWall').checked = Boolean(s.enable_wall);
    document.getElementById('cfgAllowTeacherMachines').checked = s.allow_teacher_create_machines !== false;
    document.getElementById('cfgAllowTeacherStudents').checked = s.allow_teacher_create_students !== false;

    // 教師權限鎖定控制（總管理者本人不受限制）
    const isAdminOnly = isSuperAdmin();
    const canCreateMachine = isAdminOnly || s.allow_teacher_create_machines !== false;
    const canCreateStudent = isAdminOnly || s.allow_teacher_create_students !== false;

    const newMachineBtn = document.getElementById('openNewMachineBtn');
    if (newMachineBtn) {
      newMachineBtn.disabled = !canCreateMachine;
      document.getElementById('teacherMachinePermNote').textContent = canCreateMachine
        ? '老師可依課程或主題建立多組不同內容的扭蛋機（如：SEL、單字、班級獎勵）。'
        : '⛔ 目前總管理者尚未開放教師自建新扭蛋機，僅可管理現有機台。';
    }

    const uploadStuLabel = document.getElementById('uploadStudentLabel');
    const stuInput = document.getElementById('studentFileInput');
    if (uploadStuLabel && stuInput) {
      stuInput.disabled = !canCreateStudent;
      uploadStuLabel.style.opacity = canCreateStudent ? '1' : '0.5';
      uploadStuLabel.style.pointerEvents = canCreateStudent ? 'auto' : 'none';
      document.getElementById('teacherStudentPermNote').textContent = canCreateStudent
        ? '僅可管理您所屬班級的學生帳號，支援下載範本後上傳 .xlsx / .csv。'
        : '⛔ 目前總管理者尚未開放教師自行開設學生帳號，請洽總管理者協助。';
    }
  }

  async function initCloud() {
    const cfg = window.SEL_CONFIG || {};
    if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase) {
      sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
      await loadSiteSettingsFromCloud();
      await syncAuthSession();
    } else {
      sb = null;
      loadDemoState();
      applySiteSettings();
      updateRoleUI();
    }
  }

  async function loadSiteSettingsFromCloud() {
    if (!sb) return;
    const [settingsRes, catsRes, publicMachinesRes, approvedCardsRes] = await Promise.all([
      sb.from('site_settings').select('*').eq('id', 1).maybeSingle(),
      sb.from('gacha_categories').select('*').order('sort_order', { ascending: true }),
      sb.from('gacha_machines').select('*').eq('is_active', true).eq('is_public', true).order('created_at', { ascending: true }),
      sb.from('gacha_cards').select('*').eq('status', 'approved').order('created_at', { ascending: false })
    ]);
    if (settingsRes.data) {
      appData.siteSettings = { ...appData.siteSettings, ...settingsRes.data };
    }
    if (catsRes.data && catsRes.data.length > 0) {
      appData.categories = catsRes.data;
    }
    if (publicMachinesRes.data && publicMachinesRes.data.length > 0) {
      appData.machines = publicMachinesRes.data;
    }
    if (approvedCardsRes.data && approvedCardsRes.data.length > 0) {
      appData.cards = approvedCardsRes.data.map(c => ({ ...c, machine_id: c.machine_id || 'default_sel' }));
    }
    applySiteSettings();
  }

  async function syncAuthSession() {
    if (!sb) return;
    const { data: { session } } = await sb.auth.getSession();
    if (session && session.user) {
      const { data: profile, error: profErr } = await sb
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();

      if (profErr || !profile) {
        await sb.auth.signOut();
        currentUser = null;
        if (profErr) showToast(`讀取帳號資料失敗：${profErr.message}`);
        updateRoleUI();
        return;
      }

      if (profile.is_active === false) {
        await sb.auth.signOut();
        currentUser = null;
        showToast('此帳號已被總管理者停用，請洽系統管理員');
        updateRoleUI();
        return;
      }

      currentUser = { ...profile, email: session.user.email };
      await loadCloudData();
    } else {
      currentUser = null;
    }
    updateRoleUI();
  }

  async function loadCloudData() {
    if (!sb || !currentUser) return;
    const [machinesRes, cardsRes, logsRes, wallRes, reactRes] = await Promise.all([
      sb.from('gacha_machines').select('*').order('created_at', { ascending: true }),
      sb.from('gacha_cards').select('*').order('created_at', { ascending: false }),
      sb.from('draw_logs').select('*').eq('user_id', currentUser.id).order('created_at', { ascending: false }),
      sb.from('wall_posts').select('*').order('created_at', { ascending: false }).limit(60),
      sb.from('wall_reactions').select('post_id').eq('user_id', currentUser.id)
    ]);

    if (machinesRes.data && machinesRes.data.length > 0) appData.machines = machinesRes.data;
    if (cardsRes.data && cardsRes.data.length > 0) appData.cards = cardsRes.data.map(c => ({ ...c, machine_id: c.machine_id || 'default_sel' }));
    if (logsRes.data) appData.logs = logsRes.data.map(l => ({ ...l, machine_id: l.machine_id || 'default_sel' }));
    if (wallRes.data) appData.wall = wallRes.data;
    myLikedPostIds = new Set((reactRes.data || []).map(r => r.post_id));

    if (currentUser.role === 'teacher' && currentUser.class_id) {
      const { data: stu } = await sb
        .from('profiles')
        .select('seat_number, display_name, email, student_code, is_active')
        .eq('class_id', currentUser.class_id)
        .eq('role', 'student')
        .order('seat_number');
      if (stu) {
        appData.students = stu.map(s => ({
          seat_number: s.seat_number || '-',
          display_name: s.display_name,
          email: s.email || s.student_code || '-',
          is_active: s.is_active !== false
        }));
      }
    }

    if (currentUser.role === 'admin') {
      const { data: allProf } = await sb
        .from('profiles')
        .select('id, role, display_name, email, student_code, is_active')
        .order('created_at', { ascending: false });
      if (allProf) {
        appData.allUsers = allProf.map(u => ({
          id: u.id,
          role: u.role,
          display_name: u.display_name,
          email: u.email || u.student_code || '-',
          is_active: u.is_active !== false
        }));
      }
    }
  }

  function updateRoleUI() {
    const role = getEffectiveRole();
    const roleTag = document.getElementById('roleTag');
    const teacherTab = document.getElementById('teacherTabBtn');
    const superAdminTab = document.getElementById('superAdminTabBtn');
    const openAuthBtn = document.getElementById('openAuthBtn');
    const headerLogoutBtn = document.getElementById('headerLogoutBtn');

    const roleMap = {
      admin: { text: '👑 總管理者', cls: 'admin' },
      teacher: { text: '👩‍🏫 教師', cls: 'teacher' },
      student: { text: '🎓 學生', cls: 'student' }
    };

    if (sb && currentUser) {
      openAuthBtn.style.display = 'none';
      headerLogoutBtn.style.display = 'inline-flex';
      roleTag.style.display = 'inline-block';
      roleTag.textContent = `${roleMap[role].text}｜${currentUser.display_name}`;
      roleTag.className = `role-tag ${roleMap[role].cls}`;
    } else {
      openAuthBtn.style.display = 'inline-flex';
      headerLogoutBtn.style.display = 'none';
      roleTag.style.display = 'none';
    }

    const hintEl = document.getElementById('saveStorageHint');
    if (hintEl) {
      if (currentUser) {
        hintEl.textContent = '☁️ 已登入雲端帳號，紀錄將永久保存（重整不會消失）';
        hintEl.style.color = '#047857';
      } else {
        hintEl.textContent = '⚠️ 這次試玩不保留，登入後再記錄（重整頁面後會清空）';
        hintEl.style.color = '#B45309';
      }
    }

    // 嚴格權限分頁控制
    teacherTab.style.display = isTeacherOrAdmin() ? 'inline-block' : 'none';
    superAdminTab.style.display = isSuperAdmin() ? 'inline-block' : 'none';

    if (!isTeacherOrAdmin() && document.getElementById('view-teacher').classList.contains('active')) {
      switchTab('gacha');
    }
    if (!isSuperAdmin() && document.getElementById('view-superadmin').classList.contains('active')) {
      switchTab('gacha');
    }

    applySiteSettings();
    renderDashboard();
    renderWall();
    if (isTeacherOrAdmin()) renderTeacherTables();
    if (isSuperAdmin()) renderSuperAdminTable();
  }

  function getMachineCategories(machineId) {
    return appData.categories.filter(c => (c.machine_id || 'default_sel') === (machineId || 'default_sel'));
  }

  function getCategoryMeta(catId) {
    return appData.categories.find(c => c.id === catId) || appData.categories[0] || {
      id: catId, label: catId, emoji: '✨', color: '#FF7B54', bg: '#FFF1EB'
    };
  }

  function renderCategoryUI() {
    // 1. 前台向度篩選列（僅顯示目前選取機台的專屬向度）
    const activeCats = getMachineCategories(activeMachineId);
    if (selectedCat !== 'all' && !activeCats.some(c => c.id === selectedCat)) {
      selectedCat = 'all';
    }
    const filterEl = document.getElementById('categoryFilter');
    if (filterEl) {
      filterEl.innerHTML = `<button class="cat-chip ${selectedCat === 'all' ? 'active' : ''}" data-cat="all" type="button">全部向度</button>` +
        activeCats.map(c =>
          `<button class="cat-chip ${selectedCat === c.id ? 'active' : ''}" data-cat="${escapeHtml(c.id)}" type="button">${escapeHtml(c.emoji)} ${escapeHtml(c.label)}</button>`
        ).join('');
      filterEl.querySelectorAll('.cat-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          selectedCat = btn.dataset.cat;
          renderCategoryUI();
        });
      });
    }

    // 2. 扭蛋新增/編輯表單的向度下拉選單（僅顯示目前後台編輯機台的向度）
    const adminCats = getMachineCategories(adminTargetMachineId);
    const selectEl = document.getElementById('editCardCat');
    if (selectEl) {
      const curVal = selectEl.value;
      selectEl.innerHTML = adminCats.length
        ? adminCats.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.emoji)} ${escapeHtml(c.label)}</option>`).join('')
        : `<option value="general">✨ 一般主題（尚未設定此機台專屬向度）</option>`;
      if (curVal && adminCats.some(c => c.id === curVal)) selectEl.value = curVal;
    }

    // 3. 教師後台核心向度管理列表（僅顯示目前後台編輯機台的向度）
    const tbody = document.getElementById('categoriesTableBody');
    if (tbody) {
      tbody.innerHTML = adminCats.length ? adminCats.map(c => `
        <tr>
          <td><code>${escapeHtml(c.id)}</code></td>
          <td>${escapeHtml(c.emoji)} <strong>${escapeHtml(c.label)}</strong></td>
          <td><span style="display:inline-block;padding:2px 10px;border-radius:999px;background:${c.bg};color:${c.color};font-weight:800;font-size:0.76rem;">${escapeHtml(c.color)}</span></td>
          <td style="white-space:nowrap;display:flex;gap:6px;">
            <button class="btn-pill" onclick="window.__editCategory('${escapeHtml(c.id)}')" style="padding:3px 9px;font-size:0.75rem;">✏️ 調整</button>
            <button class="btn-pill danger" onclick="window.__deleteCategory('${escapeHtml(c.id)}')" style="padding:3px 9px;font-size:0.75rem;">🗑️</button>
          </td>
        </tr>
      `).join('') : `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:14px;">此扭蛋機尚未設定專屬向度，可點擊右上方「➕ 新增此機台向度」或「📋 匯入 SEL 五大向度」。</td></tr>`;
    }
  }

  // 扭蛋機視覺與抽蛋
  function renderDomeBalls() {
    const container = document.getElementById('domeBalls');
    const colors = appData.categories.map(c => c.color);
    const pos = [
      { x: 18, y: 142, r: -15 }, { x: 64, y: 148, r: 22 }, { x: 112, y: 146, r: -8 }, { x: 158, y: 142, r: 18 },
      { x: 35, y: 104, r: 10 }, { x: 86, y: 108, r: -25 }, { x: 136, y: 105, r: 14 }, { x: 168, y: 110, r: -12 },
      { x: 58, y: 68, r: -18 }, { x: 108, y: 70, r: 25 }, { x: 146, y: 74, r: -5 }
    ];
    container.innerHTML = pos.map((p, idx) =>
      `<div class="mini-ball" style="left:${p.x}px;top:${p.y}px;--ball-color:${colors[idx % colors.length]};transform:rotate(${p.r}deg);"></div>`
    ).join('');
  }

  function spawnConfetti(accentColor = '#FF7B54') {
    const colors = [accentColor, '#F59E0B', '#3B82F6', '#EC4899', '#10B981', '#8B5CF6', '#FFD166'];
    const capsule = document.getElementById('droppedCapsule');
    const cardEl = document.querySelector('.result-card');
    const capRect = capsule ? capsule.getBoundingClientRect() : null;
    const cardRect = cardEl ? cardEl.getBoundingClientRect() : null;

    // 1. 膠囊出蛋口光環擴散波紋
    if (capRect && capRect.width > 0) {
      const cx = capRect.left + capRect.width / 2;
      const cy = capRect.top + capRect.height / 2;
      const ring = document.createElement('div');
      ring.className = 'capsule-ring';
      ring.style.left = `${cx}px`;
      ring.style.top = `${cy}px`;
      ring.style.setProperty('--ring-color', accentColor);
      document.body.appendChild(ring);
      setTimeout(() => ring.remove(), 750);

      // 膠囊周圍放射火花粒子 (32 顆)
      for (let i = 0; i < 32; i++) {
        const angle = (Math.PI * 2 * i) / 32 + (Math.random() - 0.5) * 0.3;
        const dist = 70 + Math.random() * 140;
        const el = document.createElement('div');
        const isStar = i % 5 === 0;
        el.className = `confetti-piece ${isStar ? 'star' : (i % 2 === 0 ? 'dot' : 'ribbon')}`;
        if (isStar) {
          el.textContent = i % 10 === 0 ? '✨' : '⭐';
        } else {
          const size = 6 + Math.random() * 6;
          el.style.width = `${size}px`;
          el.style.height = i % 2 === 0 ? `${size}px` : `${size * 1.8}px`;
          el.style.background = colors[i % colors.length];
        }
        el.style.left = `${cx}px`;
        el.style.top = `${cy}px`;
        el.style.setProperty('--tx', `${Math.cos(angle) * dist}px`);
        el.style.setProperty('--ty', `${Math.sin(angle) * dist - 40}px`);
        el.style.setProperty('--dur', `${0.9 + Math.random() * 0.5}s`);
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 1450);
      }
    }

    // 2. 結果卡上方慶祝彩帶與閃亮星星 (24 顆)
    const rx = cardRect ? cardRect.left + cardRect.width / 2 : window.innerWidth / 2;
    const ry = cardRect ? cardRect.top + 60 : window.innerHeight / 3;
    for (let i = 0; i < 24; i++) {
      const el = document.createElement('div');
      const isStar = i % 4 === 0;
      el.className = `confetti-piece ${isStar ? 'star' : 'ribbon'}`;
      if (isStar) {
        el.textContent = i % 8 === 0 ? '🌟' : '✨';
      } else {
        el.style.width = `${6 + Math.random() * 5}px`;
        el.style.height = `${10 + Math.random() * 8}px`;
        el.style.background = colors[i % colors.length];
      }
      el.style.left = `${rx + (Math.random() - 0.5) * 160}px`;
      el.style.top = `${ry}px`;
      el.style.setProperty('--tx', `${(Math.random() - 0.5) * 320}px`);
      el.style.setProperty('--ty', `${-80 - Math.random() * 110}px`);
      el.style.setProperty('--dur', `${1.1 + Math.random() * 0.45}s`);
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 1600);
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

  function getActiveMachine() {
    return appData.machines.find(m => m.id === activeMachineId && m.is_active) || appData.machines.find(m => m.is_active) || appData.machines[0];
  }

  function renderMachineSelector() {
    const list = document.getElementById('machineSelectorList');
    const activeMachines = appData.machines.filter(m => m.is_active);
    const current = getActiveMachine();
    if (current) activeMachineId = current.id;

    list.innerHTML = activeMachines.map(m => {
      const isAct = m.id === activeMachineId;
      return `
        <button type="button" class="machine-chip ${isAct ? 'active' : ''}"
          style="${isAct ? `background:${m.theme_color || '#FF7B54'};` : ''}"
          onclick="window.__selectMachine('${m.id}')">
          🫧 ${escapeHtml(m.title)}
        </button>
      `;
    }).join('');

    if (current) {
      document.getElementById('activeMachineDesc').textContent = current.description || '';
      document.documentElement.style.setProperty('--machine-body', current.theme_color || '#FF7B54');
      document.documentElement.style.setProperty('--machine-dark', current.theme_color || '#E05D38');
    }
  }

  window.__selectMachine = (mid) => {
    activeMachineId = mid;
    renderMachineSelector();
    renderDashboard();
  };

  function renderDashboard() {
    renderMachineSelector();
    renderCategoryUI();
    const machineCards = appData.cards.filter(c => (c.machine_id || 'default_sel') === activeMachineId && c.status === 'approved');
    const machineLogs = appData.logs.filter(l => (l.machine_id || 'default_sel') === activeMachineId);
    const uniqueCollected = new Set(machineLogs.map(l => l.card_id));
    const todayDaily = machineLogs.find(l => l.draw_date === getTodayStr() && l.is_daily);

    document.getElementById('statStreak').textContent = `${calcStreak()} 天`;
    document.getElementById('statTotal').textContent = `${machineLogs.length} 顆`;
    document.getElementById('statCollected').textContent = `${uniqueCollected.size} / ${machineCards.length}`;
    document.getElementById('statToday').textContent = todayDaily ? '已領取 ✅' : '尚未抽取';

    const spinBtn = document.getElementById('spinBtn');
    spinBtn.classList.remove('jackpot');
    if (currentMode === 'daily' && bonusSpinsRemaining > 0) {
      spinBtn.textContent = `🌟 人品爆發！免費再扭一次 (${bonusSpinsRemaining})`;
      spinBtn.classList.add('jackpot');
      spinBtn.disabled = false;
    } else if (currentMode === 'daily' && todayDaily) {
      spinBtn.textContent = '✅ 今日此機台扭蛋已領取';
      spinBtn.disabled = true;
    } else {
      spinBtn.textContent = currentMode === 'daily' ? '🪙 轉出今日正向小扭蛋' : '🎲 自由轉出一顆扭蛋';
      spinBtn.disabled = false;
    }
  }

  function displayCard(log, card) {
    activeLog = { ...log, card };
    const meta = getCategoryMeta(card.category);
    const activeView = document.getElementById('activeCardView');
    document.getElementById('emptyState').style.display = 'none';
    activeView.style.display = 'block';
    activeView.classList.remove('card-pop-in');
    void activeView.offsetWidth;
    activeView.classList.add('card-pop-in');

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
    setShareTab('private');
    document.getElementById('publicShareInput').value = '';
    document.getElementById('anonymousShareCheck').checked = false;
    updateSharePreview();
  }

  function triggerJackpotEffect() {
    window.SELAudio.playJackpot();
    spawnConfetti('#F59E0B');
    const banner = document.getElementById('jackpotBanner');
    if (banner) {
      banner.classList.add('show');
      setTimeout(() => banner.classList.remove('show'), 3200);
    }
  }

  async function spinGacha() {
    if (isSpinning) return;
    const today = getTodayStr();
    const machineLogs = appData.logs.filter(l => (l.machine_id || 'default_sel') === activeMachineId);
    const alreadyDaily = machineLogs.some(l => l.draw_date === today && l.is_daily);
    const isUsingBonus = currentMode === 'daily' && alreadyDaily && bonusSpinsRemaining > 0;

    if (currentMode === 'daily' && alreadyDaily && bonusSpinsRemaining <= 0) {
      showToast('今日此扭蛋機已領取！可切換其他扭蛋機或自由模式');
      return;
    }

    const pool = appData.cards.filter(c =>
      (c.machine_id || 'default_sel') === activeMachineId
      && c.status === 'approved'
      && (selectedCat === 'all' || c.category === selectedCat)
    );
    if (!pool.length) { showToast('此扭蛋機目前沒有已審核上架的題目'); return; }

    const collected = new Set(machineLogs.map(l => l.card_id));
    const uncollected = pool.filter(c => !collected.has(c.id));
    const targetPool = uncollected.length ? uncollected : pool;
    const picked = targetPool[Math.floor(Math.random() * targetPool.length)];
    const meta = getCategoryMeta(picked.category);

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
      spawnConfetti(meta.color);

      const newLog = {
        id: `log_${Date.now()}`,
        machine_id: activeMachineId,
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
          machine_id: activeMachineId,
          card_id: picked.id,
          draw_date: today,
          is_daily: newLog.is_daily
        }).select().single();
        if (data) newLog.id = data.id;
      }

      appData.logs.unshift(newLog);
      saveDemoState();
      displayCard(newLog, picked);

      if (isUsingBonus) {
        bonusSpinsRemaining = Math.max(0, bonusSpinsRemaining - 1);
      } else if (currentMode === 'daily' && Math.random() < 0.25) {
        bonusSpinsRemaining += 1;
        setTimeout(() => triggerJackpotEffect(), 550);
      }

      renderDashboard();
      isSpinning = false;
    }, 680);
  }

  // 班級互動佈告欄（未登入無法使用與按讚；每人每張小卡限按 1 讚）
  function renderWall() {
    const grid = document.getElementById('wallGrid');
    if (!currentUser) {
      grid.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:36px 20px;">
          <div style="font-size:2.4rem;margin-bottom:8px;">🔒</div>
          <h3 style="margin-bottom:6px;">請先登入班級帳號</h3>
          <p style="color:var(--text-muted);font-size:0.88rem;margin-bottom:14px;">登入後即可查看同學的每日分享，並為大家按讚鼓勵！</p>
          <button class="btn-pill primary" type="button" onclick="document.getElementById('openAuthBtn').click()">🔐 立即登入</button>
        </div>
      `;
      return;
    }

    const canModerate = isTeacherOrAdmin();
    const visiblePosts = appData.wall.filter(p => !p.is_hidden || canModerate);

    if (!visiblePosts.length) {
      grid.innerHTML = `<p style="color:var(--text-muted);grid-column:1/-1;text-align:center;padding:24px;">目前還沒有班級貼文，抽完扭蛋後當第一個分享正向能量的人吧！</p>`;
      return;
    }

    grid.innerHTML = visiblePosts.map(p => {
      const meta = getCategoryMeta(p.card_category);
      const liked = myLikedPostIds.has(p.id);
      return `
        <div class="wall-note ${p.is_hidden ? 'is-hidden' : ''}">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span style="background:${meta.bg};color:${meta.color};padding:2px 10px;border-radius:999px;font-size:0.75rem;font-weight:800;">
                ${meta.emoji} ${meta.label}
              </span>
              ${p.is_hidden ? '<span style="color:#B91C1C;font-size:0.74rem;font-weight:800;">🚫 已遮蔽</span>' : ''}
            </div>
            <div class="wall-quote">${escapeHtml(p.card_quote)}</div>
            <p class="wall-content" style="margin-top:10px;">${escapeHtml(p.content)}</p>
          </div>
          <div class="wall-footer">
            <span>✍️ ${escapeHtml(p.author_name)}</span>
            <div style="display:flex;gap:6px;align-items:center;">
              <button class="btn-pill ${liked ? 'active' : ''}" onclick="window.__likeWall('${p.id}')" style="padding:3px 10px;font-size:0.78rem;">
                ${liked ? '❤️ 已讚' : '🤍'} ${p.likes_count || 0}
              </button>
              ${canModerate ? `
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
    if (!currentUser) {
      showToast('請先登入班級帳號後才能按讚！');
      return;
    }
    if (myLikedPostIds.has(postId)) {
      showToast('每張小卡每人只能按 1 個讚喔 ❤️');
      return;
    }
    window.SELAudio.playLike();
    const post = appData.wall.find(p => p.id === postId);
    if (!post) return;
    if (sb) {
      const { data, error } = await sb.rpc('toggle_wall_like', { target_post_id: postId });
      if (error) { showToast(`按讚失敗：${error.message}`); return; }
      if (typeof data === 'number') post.likes_count = data;
      myLikedPostIds.add(postId);
    } else {
      post.likes_count = (post.likes_count || 0) + 1;
      myLikedPostIds.add(postId);
      saveDemoState();
    }
    renderWall();
  };

  window.__toggleHideWall = async (postId) => {
    if (!isTeacherOrAdmin()) return;
    const post = appData.wall.find(p => p.id === postId);
    if (!post) return;
    const nextHidden = !post.is_hidden;
    if (sb && currentUser) {
      await sb.from('wall_posts').update({ is_hidden: nextHidden, hidden_by: nextHidden ? currentUser.id : null }).eq('id', postId);
    }
    post.is_hidden = nextHidden;
    saveDemoState();
    renderWall();
    showToast(nextHidden ? '已遮蔽該則留言' : '已恢復顯示該則留言');
  };

  // 教師後台表格（含多組扭蛋機與該機台題庫）
  function renderTeacherTables() {
    if (!appData.machines.some(m => m.id === adminTargetMachineId) && appData.machines.length) {
      adminTargetMachineId = appData.machines[0].id;
    }

    document.getElementById('machinesTableBody').innerHTML = appData.machines.map(m => `
      <tr>
        <td><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${m.theme_color};margin-right:6px;"></span><strong>${escapeHtml(m.title)}</strong></td>
        <td style="max-width:220px;">${escapeHtml(m.description)}</td>
        <td>${m.is_public ? '🌐 全校公開' : '🏫 僅限本班'}</td>
        <td><span class="status-pill ${m.is_active ? 'approved' : 'archived'}">${m.is_active ? '啟用中' : '已停用'}</span></td>
        <td style="white-space:nowrap;">
          <button class="btn-pill" onclick="window.__selectAdminMachine('${m.id}')" style="padding:3px 9px;font-size:0.75rem;">📦 管理題庫</button>
          <button class="btn-pill" onclick="window.__editMachine('${m.id}')" style="padding:3px 8px;font-size:0.75rem;">✏️</button>
        </td>
      </tr>
    `).join('');

    const selectEl = document.getElementById('adminMachineSelect');
    const catSelectEl = document.getElementById('catMachineSelect');
    const machineOptionsHtml = appData.machines.map(m =>
      `<option value="${m.id}" ${m.id === adminTargetMachineId ? 'selected' : ''}>${escapeHtml(m.title)}</option>`
    ).join('');
    selectEl.innerHTML = machineOptionsHtml;
    if (catSelectEl) catSelectEl.innerHTML = machineOptionsHtml;

    const targetM = appData.machines.find(m => m.id === adminTargetMachineId);
    const targetTitle = targetM ? targetM.title : 'SEL 每天正向小扭蛋';
    document.getElementById('adminTargetMachineName').textContent = targetTitle;
    const catTitleEl = document.getElementById('catTargetMachineName');
    if (catTitleEl) catTitleEl.textContent = targetTitle;
    renderCategoryUI();

    document.getElementById('studentTableBody').innerHTML = appData.students.map(s => `
      <tr>
        <td>${escapeHtml(s.seat_number)}</td>
        <td>${escapeHtml(s.display_name)}</td>
        <td>${escapeHtml(s.email)}</td>
        <td><span class="status-pill ${s.is_active !== false ? 'approved' : 'archived'}">${s.is_active !== false ? '啟用中' : '已停用'}</span></td>
      </tr>
    `).join('');

    const filteredCards = appData.cards.filter(c => (c.machine_id || 'default_sel') === adminTargetMachineId);
    document.getElementById('cardsTableBody').innerHTML = filteredCards.length ? filteredCards.map(c => {
      const meta = getCategoryMeta(c.category);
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
    }).join('') : `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:16px;">此扭蛋機目前尚無題目，請點擊右上角「上傳題庫至此機台」或「新增單筆」。</td></tr>`;
  }

  window.__selectAdminMachine = (mid) => {
    adminTargetMachineId = mid;
    renderTeacherTables();
  };

  window.__editMachine = (mid) => {
    const m = appData.machines.find(x => x.id === mid);
    if (!m) return;
    document.getElementById('editMachineId').value = m.id;
    document.getElementById('editMachineTitle').value = m.title;
    document.getElementById('editMachineDesc').value = m.description;
    document.getElementById('editMachineColor').value = m.theme_color || '#FF7B54';
    document.getElementById('editMachinePublic').checked = Boolean(m.is_public);
    document.getElementById('editMachineActive').checked = m.is_active !== false;
    document.getElementById('machineModal').classList.add('open');
  };

  // 總管理後台：全站帳號表格
  function renderSuperAdminTable() {
    const roleLabel = { admin: '👑 總管理者', teacher: '👩‍🏫 教師', student: '🎓 學生' };
    document.getElementById('allUsersTableBody').innerHTML = appData.allUsers.map(u => {
      const isSelf = currentUser && u.id === currentUser.id;
      return `
        <tr>
          <td><strong>${roleLabel[u.role] || u.role}</strong></td>
          <td>${escapeHtml(u.display_name)}</td>
          <td>${escapeHtml(u.email)}</td>
          <td><span class="status-pill ${u.is_active ? 'approved' : 'archived'}">${u.is_active ? '✅ 啟用中' : '⛔ 已停用'}</span></td>
          <td style="white-space:nowrap;display:flex;gap:6px;">
            <button class="btn-pill" ${isSelf ? 'disabled' : ''} onclick="window.__toggleUserActive('${u.id}')" style="padding:3px 10px;font-size:0.76rem;">
              ${u.is_active ? '⏸️ 停用' : '▶️ 啟用'}
            </button>
            <button class="btn-pill danger" ${isSelf ? 'disabled' : ''} onclick="window.__deleteUser('${u.id}')" style="padding:3px 10px;font-size:0.76rem;">
              🗑️ 刪除
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  window.__toggleUserActive = async (uid) => {
    if (!isSuperAdmin()) return;
    const u = appData.allUsers.find(x => x.id === uid);
    if (!u) return;
    const nextState = !u.is_active;

    if (sb && currentUser) {
      const { error } = await sb.from('profiles').update({ is_active: nextState }).eq('id', uid);
      if (error) { showToast(`操作失敗：${error.message}`); return; }
    }
    u.is_active = nextState;
    saveDemoState();
    renderSuperAdminTable();
    showToast(nextState ? `已啟用 ${u.display_name}` : `已停用 ${u.display_name}`);
  };

  window.__deleteUser = async (uid) => {
    if (!isSuperAdmin()) return;
    const u = appData.allUsers.find(x => x.id === uid);
    if (!u) return;
    if (!confirm(`確定要永久刪除「${u.display_name}」的帳號嗎？此動作無法復原。`)) return;

    if (sb && currentUser) {
      const { error } = await sb.rpc('admin_delete_user', { target_user_id: uid });
      if (error) {
        showToast(`刪除失敗：${error.message}`);
        return;
      }
    }
    appData.allUsers = appData.allUsers.filter(x => x.id !== uid);
    saveDemoState();
    renderSuperAdminTable();
    showToast(`已刪除帳號：${u.display_name}`);
  };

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
    renderTeacherTables();
    renderDashboard();
    showToast(`題目 ${id} 狀態已切換為：${c.status}`);
  };

  function parseSpreadsheetFile(file, callback) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const wb = window.XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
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
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }

  function switchTab(tabName) {
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tabName));
    document.querySelectorAll('.view-section').forEach(v => v.classList.toggle('active', v.id === `view-${tabName}`));
  }

  document.querySelectorAll('.nav-tab').forEach(tab => tab.addEventListener('click', () => switchTab(tab.dataset.tab)));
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

  // 私人寫作 vs 班級公開分享切換與即時預覽
  function setShareTab(tab) {
    const isPublic = tab === 'public';
    document.getElementById('tabPrivateBtn').classList.toggle('active', !isPublic);
    document.getElementById('tabPublicBtn').classList.toggle('active', isPublic);
    document.getElementById('privateNoteSection').style.display = isPublic ? 'none' : 'block';
    document.getElementById('publicShareSection').style.display = isPublic ? 'block' : 'none';
    if (isPublic) updateSharePreview();
  }

  function updateSharePreview() {
    if (!activeLog) return;
    const content = document.getElementById('publicShareInput').value.trim();
    const isAnon = document.getElementById('anonymousShareCheck').checked;
    const authorDisplay = isAnon ? '🎭 匿名小天使' : (currentUser ? currentUser.display_name : '我的班級姓名（需先登入）');

    document.getElementById('previewQuoteText').textContent = activeLog.card.quote;
    const previewContent = document.getElementById('previewContentText');
    previewContent.textContent = content || '（請輸入或帶入一句願意公開的微行動…）';
    previewContent.style.color = content ? 'var(--text-main)' : 'var(--text-muted)';
    document.getElementById('previewAuthorText').textContent = `✍️ ${authorDisplay}`;
  }

  document.getElementById('tabPrivateBtn').addEventListener('click', () => setShareTab('private'));
  document.getElementById('tabPublicBtn').addEventListener('click', () => setShareTab('public'));
  document.getElementById('publicShareInput').addEventListener('input', updateSharePreview);
  document.getElementById('anonymousShareCheck').addEventListener('change', updateSharePreview);
  document.getElementById('fillMissionBtn').addEventListener('click', () => {
    if (!activeLog) return;
    document.getElementById('publicShareInput').value = `我今天想嘗試這個微行動：${activeLog.card.mission}`;
    updateSharePreview();
  });

  document.getElementById('saveNoteBtn').addEventListener('click', async () => {
    if (!activeLog) return;
    if (!currentUser) {
      showToast('這次試玩不保留紀錄，請先登入後再記錄！');
      return;
    }
    const note = document.getElementById('reflectionInput').value.trim();
    const target = appData.logs.find(l => l.id === activeLog.id);
    if (target) target.reflection = note;
    activeLog.reflection = note;
    if (sb) await sb.from('draw_logs').update({ reflection: note }).eq('id', activeLog.id);
    showToast('已安全儲存至您的雲端個人紀錄 ☁️');
  });

  document.getElementById('postToWallBtn').addEventListener('click', async () => {
    if (!currentUser) {
      showToast('請先登入班級帳號後才能使用班級互動佈告欄！');
      return;
    }
    if (!activeLog) return;
    const content = document.getElementById('publicShareInput').value.trim();
    if (!content) { showToast('請先輸入或帶入一句願意公開的微行動喔！'); return; }

    const isAnon = document.getElementById('anonymousShareCheck').checked;
    const authorDisplay = isAnon ? '🎭 匿名小天使' : currentUser.display_name;

    const postObj = {
      id: `wall_${Date.now()}`,
      author_name: authorDisplay,
      is_anonymous: isAnon,
      card_category: activeLog.card.category,
      card_quote: activeLog.card.quote,
      content,
      likes_count: 0,
      is_hidden: false,
      created_at: new Date().toISOString()
    };

    if (sb && currentUser.class_id) {
      const { data, error } = await sb.from('wall_posts').insert({
        class_id: currentUser.class_id,
        author_id: currentUser.id,
        author_name: postObj.author_name,
        is_anonymous: isAnon,
        card_category: postObj.card_category,
        card_quote: postObj.card_quote,
        content
      }).select().single();
      if (error) { showToast(`張貼失敗：${error.message}`); return; }
      if (data) postObj.id = data.id;
    } else if (sb && !currentUser.class_id) {
      showToast('您的帳號尚未指定班級，無法貼上班級佈告欄');
      return;
    }

    appData.wall.unshift(postObj);
    saveDemoState();
    window.SELAudio.playCheer();
    renderWall();
    showToast(isAnon ? '已匿名貼上班級互動佈告欄！🎭' : '已貼上班級互動佈告欄！🎉');
    switchTab('wall');
  });

  document.getElementById('refreshWallBtn').addEventListener('click', async () => {
    if (sb && currentUser) await loadCloudData();
    renderWall();
    showToast('佈告牆已更新');
  });

  // 登入 / 教師註冊（清晰分頁籤 + 中文提示 + 獨立登出）
  function showAuthAlert(msg, isInfo = false) {
    const box = document.getElementById('authAlertBox');
    if (!msg) {
      box.style.display = 'none';
      box.textContent = '';
      return;
    }
    box.textContent = msg;
    box.className = isInfo ? 'auth-alert info' : 'auth-alert';
    box.style.display = 'block';
  }

  function translateAuthError(msg) {
    const m = String(msg || '');
    if (m.includes('Invalid login credentials')) return '帳號或密碼錯誤，請檢查後再試。';
    if (m.includes('Email not confirmed')) return '此信箱尚未完成驗證，請至信箱點擊驗證連結，或請總管理者協助啟用。';
    if (m.includes('User already registered')) return '此電子郵件已經註冊過，請直接切換至「帳號登入」。';
    if (m.includes('Password should be at least')) return '密碼長度至少需要 6 個字元。';
    return m;
  }

  async function loadClassesForLogin() {
    const sel = document.getElementById('loginClassSelect');
    if (!sel) return;
    if (sb) {
      const { data } = await sb.from('classes').select('id, name').order('name');
      if (data && data.length > 0) {
        sel.innerHTML = `<option value="">-- 請選擇班級 --</option>` +
          data.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
        return;
      }
      sel.innerHTML = `<option value="">（目前尚無已建立班級）</option>`;
    } else {
      sel.innerHTML = `<option value="demo_5a">五年甲班（體驗班級）</option>`;
    }
  }

  function setLoginRole(role) {
    document.getElementById('loginRoleValue').value = role;
    document.querySelectorAll('.role-pick-btn').forEach(b => b.classList.toggle('active', b.dataset.loginRole === role));
    const isStudent = role === 'student';
    const isLoginMode = document.getElementById('authModeValue').value === 'login';
    document.getElementById('loginClassGroup').style.display = (isLoginMode && isStudent) ? 'block' : 'none';
  }

  document.querySelectorAll('.role-pick-btn').forEach(b => {
    b.addEventListener('click', () => setLoginRole(b.dataset.loginRole));
  });

  function setAuthMode(mode) {
    document.getElementById('authModeValue').value = mode;
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.authMode === mode));
    const isSignup = mode === 'teacher_signup';
    document.getElementById('loginRoleGroup').style.display = isSignup ? 'none' : 'block';
    document.getElementById('teacherExtraFields').style.display = isSignup ? 'block' : 'none';
    document.getElementById('authModalTitle').textContent = isSignup ? '👩‍🏫 教師註冊開班' : '🔐 帳號登入';
    document.getElementById('authModeDesc').textContent = isSignup
      ? '建立您的教師帳號並自動開設專屬班級。'
      : '請先選擇您的身分（學生需同時選擇班級）。';
    document.getElementById('authSubmitBtn').textContent = isSignup ? '註冊並建立班級' : '立即登入';
    document.getElementById('authPassword').setAttribute('autocomplete', isSignup ? 'new-password' : 'current-password');
    setLoginRole(document.getElementById('loginRoleValue').value || 'student');
    showAuthAlert('');
  }

  document.querySelectorAll('.auth-tab').forEach(btn => {
    btn.addEventListener('click', () => setAuthMode(btn.dataset.authMode));
  });

  document.getElementById('openAuthBtn').addEventListener('click', async () => {
    setAuthMode('login');
    document.getElementById('authModal').classList.add('open');
    await loadClassesForLogin();
  });

  document.getElementById('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!sb) { showAuthAlert('目前為本機預覽模式，無法連線雲端帳號'); return; }
    const submitBtn = document.getElementById('authSubmitBtn');
    const mode = document.getElementById('authModeValue').value;
    const expectedRole = document.getElementById('loginRoleValue').value;
    const selectedClassId = document.getElementById('loginClassSelect').value;
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;

    showAuthAlert('');
    if (mode === 'login' && expectedRole === 'student') {
      const hasClassOptions = document.getElementById('loginClassSelect').options.length > 1;
      if (hasClassOptions && !selectedClassId) {
        showAuthAlert('請先選擇您所屬的班級！');
        return;
      }
    }

    submitBtn.disabled = true;
    const origText = submitBtn.textContent;
    submitBtn.textContent = '處理中…';

    try {
      if (mode === 'login') {
        const { data: signData, error } = await sb.auth.signInWithPassword({ email, password });
        if (error || !signData.user) { showAuthAlert(translateAuthError(error?.message)); return; }

        const { data: prof, error: profErr } = await sb.from('profiles').select('role, class_id, is_active').eq('id', signData.user.id).maybeSingle();
        if (profErr || !prof) {
          await sb.auth.signOut();
          showAuthAlert(profErr ? `無法讀取帳號權限：${profErr.message}` : '找不到此帳號的權限設定，請洽總管理者。');
          return;
        }
        {
          if (prof.is_active === false) {
            await sb.auth.signOut();
            showAuthAlert('此帳號已被總管理者停用，請洽系統管理員。');
            return;
          }
          if (prof.role !== expectedRole) {
            await sb.auth.signOut();
            const roleNames = { admin: '總管理者', teacher: '教師', student: '學生' };
            showAuthAlert(`身分不符：此帳號為「${roleNames[prof.role] || prof.role}」，請重新選擇正確身分登入。`);
            return;
          }
          if (expectedRole === 'student' && selectedClassId) {
            if (prof.class_id && prof.class_id !== selectedClassId) {
              await sb.auth.signOut();
              showAuthAlert('您選擇的班級與此學生帳號不符，請重新確認班級。');
              return;
            }
            if (!prof.class_id) {
              await sb.from('profiles').update({ class_id: selectedClassId }).eq('id', signData.user.id);
            }
          }
        }

        window.closeModal('authModal');
        e.target.reset();
        await syncAuthSession();
        if (currentUser) showToast(`歡迎回來，${currentUser.display_name}！`);
      } else {
        if (!appData.siteSettings.allow_teacher_signup) {
          showAuthAlert('總管理者已關閉前台自行註冊教師帳號');
          return;
        }
        const name = document.getElementById('authName').value.trim() || '老師';
        const className = document.getElementById('authClassName').value.trim() || '我的班級';
        const { data, error } = await sb.auth.signUp({ email, password });
        if (error || !data.user) { showAuthAlert(translateAuthError(error?.message || '請檢查設定')); return; }

        if (!data.session) {
          showAuthAlert('註冊成功！請先至您的電子郵件信箱點擊驗證連結，完成驗證後即可登入。', true);
          return;
        }

        await sb.from('profiles').insert({
          id: data.user.id, role: 'teacher', display_name: name, email, is_active: true
        });
        const joinCode = Math.random().toString(36).slice(2, 8).toUpperCase();
        const { data: cls } = await sb.from('classes').insert({ name: className, join_code: joinCode, teacher_id: data.user.id }).select().single();
        if (cls) await sb.from('profiles').update({ class_id: cls.id }).eq('id', data.user.id);

        window.closeModal('authModal');
        e.target.reset();
        await syncAuthSession();
        showToast(`教師帳號與班級「${className}」建立完成！`);
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = origText;
    }
  });

  document.getElementById('headerLogoutBtn').addEventListener('click', async () => {
    if (!confirm('確定要登出目前帳號嗎？')) return;
    if (sb) await sb.auth.signOut();
    currentUser = null;
    appData.logs = [];
    myLikedPostIds = new Set();
    bonusSpinsRemaining = 0;
    activeLog = null;
    document.getElementById('emptyState').style.display = 'block';
    document.getElementById('activeCardView').style.display = 'none';
    switchTab('gacha');
    await loadSiteSettingsFromCloud();
    updateRoleUI();
    showToast('已安全登出帳號 👋');
  });

  // 總管理者：儲存全站系統設定（標題與副標固定不更動）
  document.getElementById('siteSettingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!isSuperAdmin()) return;
    const nextSettings = {
      ...appData.siteSettings,
      allow_teacher_signup: document.getElementById('cfgAllowTeacherSignup').checked,
      enable_free_mode: document.getElementById('cfgEnableFreeMode').checked,
      enable_wall: document.getElementById('cfgEnableWall').checked,
      allow_teacher_create_machines: document.getElementById('cfgAllowTeacherMachines').checked,
      allow_teacher_create_students: document.getElementById('cfgAllowTeacherStudents').checked
    };

    if (sb && currentUser) {
      const { error } = await sb.from('site_settings').upsert({ id: 1, ...nextSettings });
      if (error) { showToast(`儲存失敗：${error.message}`); return; }
    }
    appData.siteSettings = nextSettings;
    saveDemoState();
    applySiteSettings();
    showToast('全站系統設定已儲存並套用！🌐');
  });

  // 總管理者：開設教師或學生帳號
  document.getElementById('openCreateUserBtn').addEventListener('click', () => {
    document.getElementById('createUserForm').reset();
    document.getElementById('createUserModal').classList.add('open');
  });

  document.getElementById('newUserRole').addEventListener('change', (e) => {
    document.getElementById('newUserClassGroup').style.display = e.target.value === 'teacher' ? 'block' : 'none';
  });

  document.getElementById('createUserForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!isSuperAdmin()) return;
    const role = document.getElementById('newUserRole').value;
    const display_name = document.getElementById('newUserName').value.trim();
    const class_name = document.getElementById('newUserClassName').value.trim();
    const email = document.getElementById('newUserEmail').value.trim().toLowerCase();
    const password = document.getElementById('newUserPassword').value;

    if (sb && currentUser) {
      const { error } = await sb.rpc('admin_create_user', {
        p_email: email,
        p_password: password,
        p_display_name: display_name,
        p_role: role,
        p_class_name: class_name || null
      });
      if (error) {
        showToast(`建立失敗：${error.message}`);
        return;
      }
      await loadCloudData();
    } else {
      appData.allUsers.unshift({
        id: `u_${Date.now()}`, role, display_name, email, is_active: true
      });
      saveDemoState();
    }
    window.closeModal('createUserModal');
    renderSuperAdminTable();
    showToast(`已成功開設帳號：${display_name}`);
  });

  // 多組扭蛋機建立／編輯與切換
  document.getElementById('adminMachineSelect').addEventListener('change', (e) => {
    adminTargetMachineId = e.target.value;
    renderTeacherTables();
  });

  document.getElementById('openNewMachineBtn').addEventListener('click', () => {
    if (!isSuperAdmin() && appData.siteSettings.allow_teacher_create_machines === false) {
      showToast('總管理者尚未開放教師建立新扭蛋機');
      return;
    }
    document.getElementById('machineForm').reset();
    document.getElementById('editMachineId').value = '';
    document.getElementById('editMachineActive').checked = true;
    document.getElementById('machineModal').classList.add('open');
  });

  document.getElementById('machineForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('editMachineId').value || `m_${Date.now()}`;
    const machineObj = {
      id,
      title: document.getElementById('editMachineTitle').value.trim(),
      description: document.getElementById('editMachineDesc').value.trim(),
      theme_color: document.getElementById('editMachineColor').value,
      is_public: document.getElementById('editMachinePublic').checked,
      is_active: document.getElementById('editMachineActive').checked,
      teacher_id: currentUser ? currentUser.id : null,
      class_id: currentUser ? currentUser.class_id : null
    };

    if (sb && currentUser) {
      const { error } = await sb.from('gacha_machines').upsert(machineObj);
      if (error) { showToast(`儲存扭蛋機失敗：${error.message}`); return; }
    }
    const idx = appData.machines.findIndex(m => m.id === id);
    if (idx >= 0) appData.machines[idx] = machineObj;
    else appData.machines.push(machineObj);

    adminTargetMachineId = id;
    saveDemoState();
    window.closeModal('machineModal');
    renderTeacherTables();
    renderDashboard();
    showToast(`扭蛋機「${machineObj.title}」已儲存！🎰`);
  });

  // 教師試算表與題庫操作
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
        const { data, error } = await sb.rpc('teacher_batch_create_students', {
          target_class_id: currentUser.class_id,
          students: rows
        });
        if (error) { showToast(`雲端建帳失敗：${error.message}`); return; }
        await loadCloudData();
        renderTeacherTables();
        showToast(`建帳完成：成功 ${data?.created || 0} 筆、略過 ${data?.skipped || 0} 筆`);
      } else {
        rows.forEach(r => {
          if (r.display_name && r.email) {
            appData.students.push({
              seat_number: String(r.seat_number || '-'),
              display_name: String(r.display_name),
              email: String(r.email),
              is_active: true
            });
          }
        });
        saveDemoState();
        renderTeacherTables();
        showToast(`已匯入 ${rows.length} 位學生名單`);
      }
      e.target.value = '';
    });
  });

  document.getElementById('exportCardsCsvBtn').addEventListener('click', () => {
    const targetCards = appData.cards.filter(c => (c.machine_id || 'default_sel') === adminTargetMachineId);
    downloadCsv(`扭蛋題庫_${adminTargetMachineId}.csv`, ['id', 'category', 'quote', 'mission', 'question', 'status'], targetCards);
  });

  document.getElementById('cardsFileInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    parseSpreadsheetFile(file, async (rows) => {
      const validCats = appData.categories.map(c => c.id);
      const formatted = rows
        .filter(r => r.quote && r.mission)
        .map((r, i) => ({
          id: String(r.id || `csv_${Date.now()}_${i}`),
          machine_id: adminTargetMachineId,
          category: validCats.includes(r.category) ? r.category : (validCats[0] || 'self_awareness'),
          quote: String(r.quote).trim(),
          mission: String(r.mission).trim(),
          question: String(r.question || '今天有什麼新發現？').trim(),
          status: ['approved', 'pending', 'archived'].includes(r.status) ? r.status : 'approved'
        }));

      if (sb && currentUser) await sb.from('gacha_cards').upsert(formatted);
      formatted.forEach(item => {
        const idx = appData.cards.findIndex(c => c.id === item.id);
        if (idx >= 0) appData.cards[idx] = item;
        else appData.cards.unshift(item);
      });
      saveDemoState();
      renderTeacherTables();
      renderDashboard();
      showToast(`已更新 ${formatted.length} 則題庫至目前扭蛋機！`);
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
    const existing = appData.cards.find(c => c.id === id);
    const card = {
      id,
      machine_id: existing?.machine_id || adminTargetMachineId,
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
    renderTeacherTables();
    renderDashboard();
    showToast('扭蛋題目已儲存');
  });

  // 核心向度新增與調整（綁定至目前選取的扭蛋機 adminTargetMachineId）
  document.getElementById('catMachineSelect')?.addEventListener('change', (e) => {
    adminTargetMachineId = e.target.value;
    renderTeacherTables();
  });

  document.getElementById('importDefaultCatsBtn')?.addEventListener('click', async () => {
    const existingLabels = new Set(getMachineCategories(adminTargetMachineId).map(c => c.label));
    const defaults = Object.entries(window.SEL_CATEGORIES).map(([k, m], idx) => ({
      id: adminTargetMachineId === 'default_sel' ? k : `${adminTargetMachineId}_${k}`,
      machine_id: adminTargetMachineId,
      label: m.label,
      emoji: m.emoji,
      color: m.color,
      bg: m.bg,
      sort_order: idx + 1
    })).filter(c => !existingLabels.has(c.label));

    if (!defaults.length) {
      showToast('此扭蛋機已包含預設五大向度');
      return;
    }
    if (sb && currentUser) {
      const { error } = await sb.from('gacha_categories').upsert(defaults);
      if (error) { showToast(`匯入失敗：${error.message}`); return; }
    }
    defaults.forEach(c => appData.categories.push(c));
    saveDemoState();
    renderCategoryUI();
    showToast(`已匯入 ${defaults.length} 個預設向度至此扭蛋機`);
  });

  document.getElementById('openNewCategoryBtn').addEventListener('click', () => {
    document.getElementById('categoryForm').reset();
    document.getElementById('editCatIsNew').value = '1';
    document.getElementById('editCatId').disabled = false;
    document.getElementById('categoryModal').classList.add('open');
  });

  window.__editCategory = (catId) => {
    const c = appData.categories.find(x => x.id === catId);
    if (!c) return;
    document.getElementById('editCatIsNew').value = '0';
    document.getElementById('editCatId').value = c.id;
    document.getElementById('editCatId').disabled = true;
    document.getElementById('editCatLabel').value = c.label;
    document.getElementById('editCatEmoji').value = c.emoji;
    const colorPair = `${c.color}|${c.bg}`;
    const sel = document.getElementById('editCatColor');
    if ([...sel.options].some(o => o.value === colorPair)) sel.value = colorPair;
    document.getElementById('categoryModal').classList.add('open');
  };

  window.__deleteCategory = async (catId) => {
    const c = appData.categories.find(x => x.id === catId);
    if (!c) return;
    if (!confirm(`確定要從此扭蛋機移除向度「${c.label}」嗎？`)) return;
    if (sb && currentUser) {
      const { error } = await sb.from('gacha_categories').delete().eq('id', catId);
      if (error) { showToast(`刪除失敗：${error.message}`); return; }
    }
    appData.categories = appData.categories.filter(x => x.id !== catId);
    saveDemoState();
    renderCategoryUI();
    showToast(`已移除向度「${c.label}」`);
  };

  document.getElementById('categoryForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const isNew = document.getElementById('editCatIsNew').value === '1';
    const rawId = document.getElementById('editCatId').value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const id = isNew
      ? (adminTargetMachineId === 'default_sel' ? rawId : `${adminTargetMachineId}_${rawId}`)
      : document.getElementById('editCatId').value.trim();
    const label = document.getElementById('editCatLabel').value.trim();
    const emoji = document.getElementById('editCatEmoji').value.trim() || '✨';
    const [color, bg] = document.getElementById('editCatColor').value.split('|');

    if (!rawId || !label) { showToast('請填寫有效的向度代碼與名稱'); return; }
    if (isNew && appData.categories.some(c => c.id === id)) {
      showToast('此向度代碼已存在於此機台，請改用其他代碼');
      return;
    }

    const existing = appData.categories.find(c => c.id === id);
    const catObj = {
      id,
      machine_id: existing?.machine_id || adminTargetMachineId,
      label,
      emoji,
      color,
      bg,
      sort_order: existing ? existing.sort_order : getMachineCategories(adminTargetMachineId).length + 1
    };

    if (sb && currentUser) {
      const { error } = await sb.from('gacha_categories').upsert(catObj);
      if (error) { showToast(`儲存向度失敗：${error.message}`); return; }
    }

    const idx = appData.categories.findIndex(c => c.id === id);
    if (idx >= 0) appData.categories[idx] = catObj;
    else appData.categories.push(catObj);

    saveDemoState();
    window.closeModal('categoryModal');
    renderCategoryUI();
    renderTeacherTables();
    renderDomeBalls();
    showToast(`已儲存專屬向度「${emoji} ${label}」！`);
  });

  // 啟動
  renderDomeBalls();
  renderCategoryUI();
  initCloud();
})();
