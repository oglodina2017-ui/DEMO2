const DB = {
  KEY: 'uchus_rf',
  ADMIN_LOGIN: 'Admin26',
  ADMIN_PASSWORD: 'Demo20',
  STATUSES: ['Новая', 'Идет обучение', 'Обучение завершено'],

  get data() { return JSON.parse(localStorage.getItem(this.KEY)) },
  set data(v) { localStorage.setItem(this.KEY, JSON.stringify(v)) },

  init() {
    if (localStorage.getItem(this.KEY)) { this.migrate(); return; }
    const d = {
      admins: [{ id: 1, login: 'Admin26', password: 'Demo20', fullname: 'Администратор системы' }],
      users: [],
      courses: [
        { id: 1, name: 'Охрана труда — базовый', course_type: 'Охрана труда' },
        { id: 2, name: 'Повышение квалификации IT', course_type: 'Повышение квалификации' },
        { id: 3, name: 'Переподготовка бухгалтер', course_type: 'Переподготовка' },
        { id: 4, name: 'Охрана труда — для руководителей', course_type: 'Охрана труда' }
      ],
      applications: [], reviews: [], status_history: [],
      nextId: { user: 1, application: 1, review: 1, history: 1 }
    };
    this.data = d;
  },

  migrate() {
    const d = JSON.parse(localStorage.getItem(this.KEY));
    if (!d.admins) d.admins = [{ id: 1, login: 'Admin26', password: 'Demo20', fullname: 'Администратор системы' }];
    if (!d.status_history) { d.status_history = []; (d.nextId ||= {}).history = 1; }
    d.applications.forEach(a => { if (!a.status || !this.STATUSES.includes(a.status)) a.status = 'Новая'; });
    this.data = d;
  },

  hash(p) { let h = 0; for (const c of p) h = ((h << 5) - h) + c.charCodeAt(0); return 'h' + Math.abs(h); },

  getSession() { const s = sessionStorage.getItem('uchus_session'); return s ? JSON.parse(s) : null; },
  setSession(userId, isAdmin) { sessionStorage.setItem('uchus_session', JSON.stringify({ userId, isAdmin, login: isAdmin ? this.ADMIN_LOGIN : null })); },
  logout() { sessionStorage.removeItem('uchus_session'); },
  isAdmin: (l, p) => l === 'Admin26' && p === 'Demo20',
  getCourses() { return this.data.courses; },
  getUser(id) { return this.data.users.find(u => u.id === id); },

  register({ login, password, fullname, phone, email }) {
    const errors = {};
    if (!/^[a-zA-Z0-9]{6,}$/.test(login)) errors.login = 'Логин: латиница и цифры, от 6 символов';
    if (password.length < 8) errors.password = 'Пароль: минимум 8 символов';
    if (!fullname.trim()) errors.fullname = 'Укажите ФИО';
    if (!phone.trim()) errors.phone = 'Укажите телефон';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Некорректный e-mail';
    const d = this.data;
    if (!errors.login && d.users.some(u => u.login === login)) errors.login = 'Такой логин уже занят';
    if (Object.keys(errors).length) return { ok: false, errors };
    d.users.push({ id: d.nextId.user++, login, password: this.hash(password), fullname, phone, email, created_at: new Date().toISOString() });
    this.data = d;
    this.setSession(d.users.at(-1).id, false);
    return { ok: true };
  },

  login(login, password) {
    if (this.isAdmin(login, password)) { this.setSession(0, true); return { ok: true, admin: true }; }
    const d = this.data;
    const user = d.users.find(u => u.login === login && u.password === this.hash(password));
    if (!user) return { ok: false };
    this.setSession(user.id, false);
    return { ok: true, admin: false };
  },

  addApplication(userId, courseId, startDate, payment) {
    const d = this.data, now = new Date().toISOString();
    d.applications.push({ id: d.nextId.application++, user_id: userId, course_id: +courseId, start_date: startDate, payment_method: payment, status: 'Новая', created_at: now, status_updated_at: now });
    this.data = d;
  },

  getApplications(userId) {
    const d = this.data;
    return d.applications.filter(a => a.user_id === userId).map(a => this._enrich(a, d)).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  _enrich(a, d) {
    const u = d.users.find(x => x.id === a.user_id), c = d.courses.find(x => x.id === a.course_id), r = d.reviews.find(x => x.application_id === a.id);
    return { ...a, login: u?.login || '', fullname: u?.fullname || '', course_name: c?.name || '', course_type: c?.course_type || '', review_text: r?.review_text || '', review_at: r?.created_at || '' };
  },

  getReview(appId) { return this.data.reviews.find(r => r.application_id === appId); },

  addReview(userId, appId, text) {
    const d = this.data, app = d.applications.find(a => a.id === appId && a.user_id === userId);
    if (!app || (app.status !== 'Идет обучение' && app.status !== 'Обучение завершено') || d.reviews.some(r => r.application_id === appId) || text.trim().split(/\s+/).filter(Boolean).length < 2) return { ok: false };
    d.reviews.push({ id: d.nextId.review++, user_id: userId, application_id: appId, review_text: text, created_at: new Date().toISOString() });
    this.data = d;
    return { ok: true };
  },

  getAdminStats() {
    const apps = this.data.applications;
    return { total: apps.length, new: apps.filter(a => a.status === 'Новая').length, progress: apps.filter(a => a.status === 'Идет обучение').length, done: apps.filter(a => a.status === 'Обучение завершено').length };
  },

  getAdminApps(filter, sort, page, search = '', perPage = 5) {
    const d = this.data;
    let list = d.applications.map(a => this._enrich(a, d));
    if (filter) list = list.filter(a => a.status === filter);
    if (search.trim()) { const q = search.trim().toLowerCase(); list = list.filter(a => a.login.toLowerCase().includes(q) || a.fullname.toLowerCase().includes(q) || a.course_name.toLowerCase().includes(q) || (a.review_text && a.review_text.toLowerCase().includes(q)) || String(a.id).includes(q)); }
    list.sort((a, b) => sort === 'date_asc' ? new Date(a.created_at) - new Date(b.created_at) : sort === 'status' ? a.status.localeCompare(b.status) : new Date(b.created_at) - new Date(a.created_at));
    const total = list.length, pages = Math.max(1, Math.ceil(total / perPage)), p = Math.min(Math.max(1, page), pages);
    return { items: list.slice((p - 1) * perPage, p * perPage), total, pages, page: p };
  },

  updateStatus(appId, status, adminLogin = 'Admin26') {
    if (!this.STATUSES.includes(status)) return { ok: false };
    const d = this.data, app = d.applications.find(a => a.id === appId);
    if (!app) return { ok: false };
    if (app.status === status) return { ok: true, unchanged: true };
    const old = app.status;
    app.status = status;
    app.status_updated_at = new Date().toISOString();
    d.status_history.push({ id: d.nextId.history++, application_id: appId, old_status: old, new_status: status, changed_by: adminLogin, changed_at: app.status_updated_at });
    this.data = d;
    return { ok: true };
  }
};

DB.init();