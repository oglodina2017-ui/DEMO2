const esc = s => ((d = document.createElement('div')).textContent = s, d.innerHTML);

function badgeClass(s) {
  return s === 'Идет обучение' ? 'badge-progress' : s === 'Обучение завершено' ? 'badge-done' : 'badge-new';
}

function showToast(msg) {
  const el = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'toast', className: 'toast-popup', innerHTML: '<i class="bi bi-check-circle"></i> ' + esc(msg) }));
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => (el.classList.remove('show'), setTimeout(() => el.remove(), 400)), 3500);
}

function requireAuth(adminOnly) {
  const s = DB.getSession();
  if (!s) { location.href = 'index.html'; return null; }
  if (s.isAdmin !== adminOnly) { location.href = s.isAdmin ? 'admin.html' : 'index.html'; return null; }
  return s;
}

/* ——— Вход ——— */
function initLogin() {
  const s = DB.getSession();
  if (s) { location.href = s.isAdmin ? 'admin.html' : 'dashboard.html'; return; }
  const form = document.getElementById('login-form'), errEl = document.getElementById('login-error');
  errEl.hidden = true;
  form.addEventListener('input', () => errEl.hidden = true);
  form.addEventListener('submit', e => {
    e.preventDefault(); errEl.hidden = true;
    const r = DB.login(e.target.login.value.trim(), e.target.password.value);
    if (!r.ok) { errEl.hidden = false; return; }
    location.href = r.admin ? 'admin.html' : 'dashboard.html';
  });
}

/* ——— Регистрация ——— */
function initRegister() {
  if (DB.getSession()) location.href = 'dashboard.html';
  const form = document.getElementById('reg-form'), alert = document.getElementById('reg-alert');
  alert.hidden = true;
  const clear = () => (document.querySelectorAll('.hint').forEach(h => h.textContent = ''), alert.hidden = true);
  form.addEventListener('input', clear);
  form.addEventListener('submit', e => {
    e.preventDefault(); clear();
    const f = e.target;
    const r = DB.register({ login: f.login.value.trim(), password: f.password.value, fullname: f.fullname.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim() });
    if (!r.ok) {
      if (Object.keys(r.errors).length > 1) alert.hidden = false;
      for (const [k, v] of Object.entries(r.errors)) { const h = document.getElementById('err-' + k); if (h) h.textContent = v; }
      return;
    }
    location.href = 'dashboard.html?toast=' + encodeURIComponent('Регистрация успешна!');
  });
}

/* ——— Личный кабинет ——— */
const statusExtra = {
  'Новая': '<p style="margin-top:8px;font-size:12px;color:#64748b"><i class="bi bi-hourglass"></i> Ожидает проверки</p>',
  'Идет обучение': '<p style="margin-top:8px;font-size:12px;color:#64748b"><i class="bi bi-book"></i> Обучение в процессе</p>'
};

function initDashboard() {
  const s = requireAuth(false);
  if (!s) return;
  const user = DB.getUser(s.userId);
  document.getElementById('user-name').textContent = user?.fullname || '';
  const toast = new URLSearchParams(location.search).get('toast');
  if (toast) showToast(toast);
  const list = document.getElementById('app-list');
  const apps = DB.getApplications(s.userId);
  if (!apps.length) { list.innerHTML = '<div class="empty"><i class="bi bi-inbox" style="font-size:2rem"></i><p>Заявок пока нет</p><a href="new_application.html" class="btn" style="margin-top:12px">Оформить заявку</a></div>'; return; }
  list.innerHTML = apps.map(a => {
    const review = DB.getReview(a.id);
    let extra;
    if (review) extra = `<p style="margin-top:10px;font-size:13px;color:#047857"><i class="bi bi-check-circle"></i> Отзыв: «${esc(review.review_text)}»</p>`;
    else if (a.status === 'Идет обучение' || a.status === 'Обучение завершено') extra = `<form class="review-form" style="margin-top:12px" data-id="${a.id}"><textarea rows="2" required placeholder="Ваш отзыв о курсе"></textarea><button type="submit" class="btn btn-sm"><i class="bi bi-chat-dots"></i> Оставить отзыв</button></form>`;
    else extra = statusExtra[a.status] || '';
    return `<article class="app-card"><h4>${esc(a.course_name)}</h4><div class="app-meta"><span><i class="bi bi-calendar3"></i> ${esc(a.start_date)}</span><span><i class="bi bi-credit-card"></i> ${esc(a.payment_method)}</span></div><span class="badge ${badgeClass(a.status)}">${esc(a.status)}</span>${extra}</article>`;
  }).join('');
  list.querySelectorAll('.review-form').forEach(form => form.addEventListener('submit', e => {
    e.preventDefault();
    const id = Number(form.dataset.id), text = form.querySelector('textarea').value.trim();
    const r = DB.addReview(s.userId, id, text);
    if (r.ok) location.href = 'dashboard.html?toast=' + encodeURIComponent('Спасибо за отзыв!');
    else { const btn = form.querySelector('button'), orig = btn.innerHTML; btn.innerHTML = '<i class="bi bi-exclamation-circle"></i> Минимум 2 слова'; setTimeout(() => btn.innerHTML = orig, 2000); }
  }));
}

/* ——— Новая заявка ——— */
function initApplication() {
  const s = requireAuth(false);
  if (!s) return;
  const sel = document.querySelector('select[name="course"]');
  DB.getCourses().forEach(c => sel.appendChild(Object.assign(document.createElement('option'), { value: c.id, textContent: `${c.name} (${c.course_type})` })));
  document.getElementById('date-input').addEventListener('input', e => {
    let v = e.target.value.replace(/\D/g, '').slice(0, 8);
    e.target.value = v ? `${v.slice(0,2)}${v.length>2?'.'+v.slice(2,4):''}${v.length>4?'.'+v.slice(4):''}` : '';
  });
  const form = document.getElementById('app-form'), err = document.getElementById('app-error');
  err.hidden = true;
  form.addEventListener('input', () => err.hidden = true);
  form.addEventListener('change', () => err.hidden = true);
  form.addEventListener('submit', e => {
    e.preventDefault(); err.hidden = true;
    const f = e.target, date = f.date.value.trim();
    if (!/^\d{2}\.\d{2}\.\d{4}$/.test(date)) { err.hidden = false; err.querySelector('span').textContent = 'Формат ДД.ММ.ГГГГ'; return; }
    const [day, month, year] = date.split('.').map(Number);
    if (month < 1 || month > 12) { err.hidden = false; err.querySelector('span').textContent = 'Месяц от 1 до 12'; return; }
    if (day < 1 || day > 31) { err.hidden = false; err.querySelector('span').textContent = 'День от 1 до 31'; return; }
    if (year < 2024 || year > 2030) { err.hidden = false; err.querySelector('span').textContent = 'Год от 2024 до 2030'; return; }
    if (!f.course.value) { err.hidden = false; err.querySelector('span').textContent = 'Выберите курс'; return; }
    DB.addApplication(s.userId, f.course.value, date, f.payment.value);
    location.href = 'dashboard.html?toast=' + encodeURIComponent('Заявка отправлена');
  });
}

/* ——— Админ ——— */
let adminState = { filter: '', sort: 'date_desc', page: 1, search: '' }, modalAppId = null;

function initAdmin() {
  const s = requireAuth(true);
  if (!s) return;
  const p = new URLSearchParams(location.search);
  ['filter', 'sort', 'page', 'search'].forEach(k => adminState[k] = k === 'page' ? Number(p.get(k)) || 1 : p.get(k) || (k === 'sort' ? 'date_desc' : ''));
  const toast = p.get('toast');
  if (toast) showToast(toast);
  const searchInput = document.getElementById('admin-search');
  searchInput.value = adminState.search;
  let t;
  searchInput.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { adminState.search = searchInput.value; adminState.page = 1; renderAdmin(); syncAdminUrl(); }, 300); });
  setupAdminModal();
  renderAdmin();
}

function setupAdminModal() {
  document.getElementById('modal-cancel').onclick = closeStatusModal;
  document.querySelector('#status-modal .modal-backdrop').onclick = closeStatusModal;
  document.getElementById('modal-save').onclick = () => {
    if (!modalAppId) return;
    const r = DB.updateStatus(modalAppId, document.getElementById('modal-status').value);
    closeStatusModal();
    if (r.ok && !r.unchanged) showToast(`Статус заявки #${modalAppId} изменён`);
    renderAdmin();
  };
}

function openStatusModal(app) {
  modalAppId = app.id;
  document.getElementById('modal-app-info').textContent = `#${app.id} · ${app.login} · ${app.course_name}`;
  document.getElementById('modal-status').value = app.status;
  document.getElementById('status-modal').hidden = false;
}

function closeStatusModal() { document.getElementById('status-modal').hidden = true; modalAppId = null; }

function renderAdmin() {
  const stats = DB.getAdminStats();
  ['total','new','progress','done'].forEach(k => document.getElementById('stat-' + k).textContent = stats[k === 'total' ? 'total' : k]);
  const { filter, sort, page, search } = adminState;
  const { items, total, pages, page: cur } = DB.getAdminApps(filter, sort, page, search);
  const makeChips = (id, list, key) => {
    document.getElementById(id).innerHTML = list.map(f => `<a href="#" class="chip ${f[key] === adminState[key] ? 'active' : ''}" data-${key}="${f[key]}">${f.label}</a>`).join('');
    document.querySelectorAll(`#${id} .chip`).forEach(chip => chip.onclick = e => { e.preventDefault(); adminState[key] = chip.dataset[key]; adminState.page = 1; renderAdmin(); syncAdminUrl(); });
  };
  makeChips('filter-chips', [{label:'Все',status:''},{label:'Новая',status:'Новая'},{label:'Идёт обучение',status:'Идет обучение'},{label:'Завершено',status:'Обучение завершено'}], 'status');
  makeChips('sort-chips', [{label:'Сначала новые',sort:'date_desc'},{label:'Сначала старые',sort:'date_asc'},{label:'По статусу',sort:'status'}], 'sort');
  const list = document.getElementById('admin-list');
  if (!items.length) { list.innerHTML = '<div class="empty"><i class="bi bi-inbox"></i><p>Заявок не найдено</p></div>'; }
  else {
    list.innerHTML = items.map((a, i) => `<article class="admin-item animate-in" style="animation-delay:${i*.05}s"><div class="admin-item-head"><span class="admin-id">#${a.id}</span><span class="badge ${badgeClass(a.status)}">${esc(a.status)}</span></div><p class="admin-user"><i class="bi bi-person"></i> ${esc(a.login)} · ${esc(a.fullname)}</p><p class="admin-course"><i class="bi bi-book"></i> ${esc(a.course_name)}</p><div class="app-meta"><span><i class="bi bi-calendar3"></i> ${esc(a.start_date)}</span><span><i class="bi bi-credit-card"></i> ${esc(a.payment_method)}</span></div>${a.review_text ? `<div class="admin-review"><i class="bi bi-chat-quote"></i><div><strong>Отзыв</strong><p>${esc(a.review_text)}</p></div></div>` : '<p class="admin-no-review"><i class="bi bi-chat"></i> Без отзыва</p>'}<button type="button" class="btn btn-sm admin-change-btn" data-id="${a.id}"><i class="bi bi-pencil"></i> Статус</button></article>`).join('');
    list.querySelectorAll('.admin-change-btn').forEach(btn => btn.onclick = () => openStatusModal(items.find(x => x.id === Number(btn.dataset.id))));
  }
  const pag = document.getElementById('pagination');
  if (pages <= 1) { pag.innerHTML = ''; return; }
  pag.innerHTML = Array.from({ length: pages }, (_, i) => `<a href="#" class="${i+1===cur?'active':''}" data-page="${i+1}">${i+1}</a>`).join('');
  pag.querySelectorAll('a').forEach(a => a.onclick = e => { e.preventDefault(); adminState.page = Number(a.dataset.page); renderAdmin(); syncAdminUrl(); });
}

const syncAdminUrl = () => {
  const q = new URLSearchParams();
  if (adminState.filter) q.set('status', adminState.filter);
  if (adminState.sort !== 'date_desc') q.set('sort', adminState.sort);
  if (adminState.page > 1) q.set('page', adminState.page);
  if (adminState.search) q.set('q', adminState.search);
  history.replaceState(null, '', 'admin.html' + (q.toString() ? '?' + q.toString() : ''));
};

function logout() { DB.logout(); location.href = 'index.html'; }