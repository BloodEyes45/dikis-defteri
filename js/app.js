import * as store from './store.js'
import { cloud, authErrorMessage } from './cloud.js'
import {
  SHORT_MONTHS,
  dateKeyOf,
  dueLabel,
  escapeHtml,
  formatDate,
  formatPrice,
  isOverdue,
  monthKeyNow,
  monthKeyOf,
  monthLabel,
  parsePrice,
  todayISO,
} from './format.js'

const VERSION = '0.1.0'

const JOB_TYPES = [
  'Pantolon',
  'Elbise',
  'Etek',
  'Gömlek',
  'Bluz',
  'Ceket',
  'Perde',
  'Tadilat / onarım',
  'Diğer',
]

const STATUS_LIST = [
  { id: 'bekliyor', label: 'Bekliyor' },
  { id: 'dikiliyor', label: 'Dikiliyor' },
  { id: 'teslim', label: 'Teslim edildi' },
]

const STATUS_LABEL = { bekliyor: 'Bekliyor', dikiliyor: 'Dikiliyor', teslim: 'Teslim edildi' }
const STATUS_TAG = { bekliyor: 'tag-gold', dikiliyor: 'tag-teal', teslim: 'tag-neutral' }
const TAB_TITLE = { orders: 'Açık siparişler', archive: 'Ödenen siparişler', report: 'Kazanç özeti' }

const app = document.getElementById('app')
const modalRoot = document.getElementById('modal-root')
const toastEl = document.getElementById('toast')

const state = {
  tab: 'orders',
  filter: 'all',
  query: '',
  modal: null,
  toast: null,
  formError: '',
  authBusy: false,
  authError: '',
  authMode: 'login',
}

let modalPushed = false
let toastTimer = null
let lastCloudStatus = cloud.status

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `o_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

function jobTitle(order) {
  return order.jobNote ? `${order.jobType} · ${order.jobNote}` : order.jobType
}

function blankOrder() {
  return {
    id: '',
    customerName: '',
    jobType: 'Pantolon',
    jobNote: '',
    price: null,
    dueDate: null,
    note: '',
    status: 'bekliyor',
    paid: false,
    paidAt: null,
    createdAt: '',
    updatedAt: '',
    deleted: false,
  }
}

function sumPrice(list) {
  return list.reduce((total, order) => total + (order.price ?? 0), 0)
}

function byDue(a, b) {
  const aDue = a.dueDate ?? '9999-12-31'
  const bDue = b.dueDate ?? '9999-12-31'
  if (aDue !== bDue) return aDue < bDue ? -1 : 1
  return b.createdAt.localeCompare(a.createdAt)
}

function matchQuery(order) {
  const query = state.query.trim().toLocaleLowerCase('tr')
  if (!query) return true
  return `${order.customerName} ${order.jobType} ${order.jobNote}`
    .toLocaleLowerCase('tr')
    .includes(query)
}

/* ------------------------------------------------------------------ */
/* Kaydetme                                                            */
/* ------------------------------------------------------------------ */

function persist(order) {
  store.saveOrder(order)
  if (cloud.user) {
    cloud.push(order).catch((error) => console.warn('Buluta yazılamadı', error))
  }
}

function setStatus(order, status) {
  void persist({ ...order, status, updatedAt: new Date().toISOString() })
}

function togglePaid(order) {
  const now = new Date().toISOString()
  const paid = !order.paid
  void persist({ ...order, paid, paidAt: paid ? now : null, updatedAt: now })
}

function deleteOrder(order) {
  if (!window.confirm(`${order.customerName} siparişi silinsin mi?`)) return
  const now = new Date().toISOString()
  void persist({ ...order, deleted: true, updatedAt: now })
  closeModal()
  toast('Sipariş silindi', {
    label: 'Geri al',
    run: () => void persist({ ...order, deleted: false, updatedAt: new Date().toISOString() }),
  })
}

/* ------------------------------------------------------------------ */
/* Bildirim                                                            */
/* ------------------------------------------------------------------ */

function toast(message, action) {
  state.toast = { message, action: action ?? null }
  renderToast()
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(
    () => {
      state.toast = null
      renderToast()
    },
    action ? 7000 : 3200,
  )
}

function renderToast() {
  if (!state.toast) {
    toastEl.hidden = true
    toastEl.innerHTML = ''
    return
  }
  toastEl.hidden = false
  toastEl.innerHTML = `<span>${escapeHtml(state.toast.message)}</span>${
    state.toast.action
      ? `<button data-action="toast-action">${escapeHtml(state.toast.action.label)}</button>`
      : ''
  }`
}

/* ------------------------------------------------------------------ */
/* Ekran iskeleti                                                      */
/* ------------------------------------------------------------------ */

function headerHtml() {
  return `<header class="header">
    <div class="header-text">
      <h1 class="brand">Dikiş Defteri</h1>
      <p class="subtitle">${TAB_TITLE[state.tab]}</p>
    </div>
    <button class="icon-btn" data-action="settings" aria-label="Ayarlar">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
        <circle cx="12" cy="12" r="3.2"></circle>
        <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.2 5.2l2.1 2.1M16.7 16.7l2.1 2.1M18.8 5.2l-2.1 2.1M7.3 16.7l-2.1 2.1"></path>
      </svg>
    </button>
  </header>`
}

function bannerHtml() {
  if (!cloud.configured) return ''
  if (cloud.status === 'error') {
    return `<div class="banner"><span><b>Çevrimdışı</b> · Siparişler bu telefonda kaydediliyor</span></div>`
  }
  if (!cloud.user) {
    return `<div class="banner"><span><b>Sadece bu telefonda</b> · İki telefon için bulutu bağla</span><button data-action="settings">Bağla</button></div>`
  }
  return ''
}

function navHtml() {
  const items = [
    {
      id: 'orders',
      label: 'Siparişler',
      icon: '<path d="M8 4h8a2 2 0 0 1 2 2v14l-6-3-6 3V6a2 2 0 0 1 2-2Z"></path>',
    },
    {
      id: 'archive',
      label: 'Arşiv',
      icon: '<path d="M4 8h16v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z"></path><path d="M3 4h18v4H3z"></path><path d="M10 12.5h4"></path>',
    },
    {
      id: 'report',
      label: 'Rapor',
      icon: '<path d="M5 20V11M12 20V4M19 20v-6"></path>',
    },
  ]
  return `<nav class="nav">${items
    .map(
      (item) => `<button class="nav-btn ${state.tab === item.id ? 'active' : ''}" data-action="tab" data-tab="${item.id}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${item.icon}</svg>
        <span>${item.label}</span>
      </button>`,
    )
    .join('')}</nav>`
}

function renderApp() {
  const active = document.activeElement
  const activeId = active && active.id ? active.id : null
  let selection = null
  try {
    if (active && typeof active.selectionStart === 'number') {
      selection = [active.selectionStart, active.selectionEnd]
    }
  } catch {
    selection = null
  }

  app.innerHTML = `${headerHtml()}${bannerHtml()}<main class="view">${viewHtml()}</main>${navHtml()}`

  if (activeId) {
    const element = document.getElementById(activeId)
    if (element && typeof element.focus === 'function') {
      element.focus()
      try {
        if (selection) element.setSelectionRange(selection[0], selection[1])
      } catch {
        // tarih/sayı alanlarında seçim desteklenmez
      }
    }
  }
}

function viewHtml() {
  if (state.tab === 'archive') return archiveViewHtml()
  if (state.tab === 'report') return reportViewHtml()
  return ordersViewHtml()
}

function ordersViewHtml() {
  return `<button class="primary" data-action="new"><span class="plus">+</span> Yeni Sipariş</button>
    <div class="search">
      <input id="search" type="search" placeholder="İsim veya iş ara" value="${escapeHtml(state.query)}" autocomplete="off" />
    </div>
    <div class="chips">
      ${[
        ['all', 'Tümü'],
        ['bekliyor', 'Bekliyor'],
        ['dikiliyor', 'Dikiliyor'],
        ['geciken', 'Geciken'],
      ]
        .map(
          ([value, label]) =>
            `<button class="chip ${state.filter === value ? 'active' : ''}" data-action="filter" data-filter="${value}">${label}</button>`,
        )
        .join('')}
    </div>
    <div class="list" id="order-list">${openListHtml()}</div>`
}

function archiveViewHtml() {
  return `<div class="search">
      <input id="archive-search" type="search" placeholder="Arşivde ara" value="${escapeHtml(state.query)}" autocomplete="off" />
    </div>
    <div class="list" id="archive-list">${archiveListHtml()}</div>`
}

function emptyHtml(title, text) {
  return `<div class="empty"><strong>${title}</strong>${text}</div>`
}

function cardHtml(order) {
  const late = isOverdue(order)
  const tags = [`<span class="tag ${STATUS_TAG[order.status]}">${STATUS_LABEL[order.status]}</span>`]
  if (order.paid) tags.push('<span class="tag tag-teal">Ödendi</span>')
  else if (order.status === 'teslim') tags.push('<span class="tag tag-terra">Ödeme bekliyor</span>')
  if (order.dueDate) {
    tags.push(
      `<span class="tag ${late ? 'tag-late' : 'tag-neutral'}">${
        late ? dueLabel(order.dueDate) : formatDate(order.dueDate)
      }</span>`,
    )
  }

  return `<button class="card" data-action="open" data-id="${order.id}">
    <div class="card-top">
      <div class="min0">
        <p class="name">${escapeHtml(order.customerName)}</p>
        <p class="job">${escapeHtml(jobTitle(order))}</p>
      </div>
      <span class="price">${formatPrice(order.price)}</span>
    </div>
    <div class="card-bottom">${tags.join('')}</div>
  </button>`
}

function openListHtml() {
  const openOrders = store.activeOrders().filter((order) => !order.paid && matchQuery(order))
  let list = openOrders
  if (state.filter === 'geciken') list = openOrders.filter(isOverdue)
  else if (state.filter !== 'all') list = openOrders.filter((order) => order.status === state.filter)

  if (!list.length) {
    if (state.query.trim()) return emptyHtml('Sonuç yok', 'Bu aramaya uygun sipariş bulunamadı.')
    return emptyHtml('Henüz sipariş yok', '“Yeni Sipariş” ile ilk kaydı ekle.')
  }

  const late = list.filter(isOverdue).sort(byDue)
  const rest = list.filter((order) => !isOverdue(order)).sort(byDue)
  const parts = []

  if (late.length) {
    parts.push(`<p class="section-title late">Geciken (${late.length})</p>`)
    parts.push(...late.map(cardHtml))
  }
  if (rest.length) {
    if (late.length) parts.push('<p class="section-title">Diğer işler</p>')
    parts.push(...rest.map(cardHtml))
  }
  return parts.join('')
}

function archiveListHtml() {
  const paid = store.activeOrders().filter((order) => order.paid && matchQuery(order))
  if (!paid.length) {
    if (state.query.trim()) return emptyHtml('Sonuç yok', 'Arşivde bu aramaya uygun sipariş yok.')
    return emptyHtml('Arşiv boş', 'Ödendi işaretlenen siparişler burada birikir.')
  }

  const groups = new Map()
  for (const order of paid) {
    const key = monthKeyOf(order.paidAt ?? order.createdAt)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(order)
  }

  return Array.from(groups.keys())
    .sort()
    .reverse()
    .map((key) => {
      const items = groups.get(key).sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? ''))
      return `<div class="month-head"><h3>${monthLabel(items[0].paidAt ?? items[0].createdAt)}</h3><span>${formatPrice(
        sumPrice(items),
      )}</span></div>${items.map(cardHtml).join('')}`
    })
    .join('')
}

function reportViewHtml() {
  const orders = store.activeOrders()
  const month = monthKeyNow()
  const paidThisMonth = orders.filter((order) => order.paid && monthKeyOf(order.paidAt) === month)
  const unpaid = orders.filter((order) => !order.paid)
  const createdThisMonth = orders.filter((order) => monthKeyOf(order.createdAt) === month).length

  const months = []
  const now = new Date()
  for (let index = 5; index >= 0; index -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - index, 1)
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    months.push({ key, label: SHORT_MONTHS[date.getMonth()], value: 0 })
  }
  for (const order of orders) {
    if (!order.paid) continue
    const key = monthKeyOf(order.paidAt)
    const bucket = months.find((item) => item.key === key)
    if (bucket) bucket.value += order.price ?? 0
  }
  const max = Math.max(1, ...months.map((item) => item.value))

  const debtors = unpaid
    .filter((order) => order.price != null)
    .sort((a, b) => (b.price ?? 0) - (a.price ?? 0))
    .slice(0, 5)

  return `<div class="stats">
      <div class="stat wide">
        <p class="stat-label">Bu ay tahsil edilen</p>
        <p class="stat-value">${formatPrice(sumPrice(paidThisMonth))}</p>
      </div>
      <div class="stat">
        <p class="stat-label">Tahsil edilmeyen</p>
        <p class="stat-value small">${formatPrice(sumPrice(unpaid))}</p>
      </div>
      <div class="stat">
        <p class="stat-label">Bu ay sipariş</p>
        <p class="stat-value small">${createdThisMonth}</p>
      </div>
    </div>

    <div class="bars">
      ${months
        .map(
          (item) => `<div class="bar-col">
            <div class="bar-fill" style="height:${Math.max(4, Math.round((item.value / max) * 100))}%"></div>
            <span class="bar-label">${item.label}</span>
          </div>`,
        )
        .join('')}
    </div>

    ${
      debtors.length
        ? `<div class="panel">
            <h3>Ödeme bekleyenler</h3>
            <div class="list">
              ${debtors
                .map(
                  (order) => `<div class="row"><span class="k">${escapeHtml(
                    order.customerName,
                  )}</span><span class="v">${formatPrice(order.price)}</span></div>`,
                )
                .join('')}
            </div>
          </div>`
        : ''
    }

    <div class="panel">
      <h3>Son 6 ay</h3>
      <p>Çubuklar, ödendi işaretlenen siparişlerin aylık toplamını gösterir.</p>
    </div>`
}

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */

function openModal(modal) {
  state.modal = modal
  if (!modalPushed) {
    history.pushState({ sheet: true }, '')
    modalPushed = true
  }
  renderModal()
}

function closeModal() {
  state.modal = null
  renderModal()
  if (modalPushed) {
    modalPushed = false
    history.back()
  }
}

function renderModal() {
  if (!state.modal) {
    modalRoot.innerHTML = ''
    document.body.style.overflow = ''
    return
  }

  document.body.style.overflow = 'hidden'

  if (state.modal.type === 'form') {
    modalRoot.innerHTML = formHtml(state.modal)
    return
  }

  if (state.modal.type === 'detail') {
    const order = store.getOrder(state.modal.id)
    if (!order) {
      state.modal = null
      modalRoot.innerHTML = ''
      document.body.style.overflow = ''
      return
    }
    modalRoot.innerHTML = detailHtml(order)
    return
  }

  modalRoot.innerHTML = settingsHtml()
}

function openForm(id) {
  const existing = id ? store.getOrder(id) : null
  state.formError = ''
  openModal({ type: 'form', id: id ?? null, draft: existing ? { ...existing } : blankOrder() })
}

function openDetail(id) {
  openModal({ type: 'detail', id })
}

function formHtml(modal) {
  const draft = modal.draft
  const customers = store
    .customerNames()
    .map((name) => `<option value="${escapeHtml(name)}"></option>`)
    .join('')

  return `<div class="sheet" role="dialog" aria-modal="true">
    <div class="sheet-head">
      <h2>${modal.id ? 'Siparişi düzenle' : 'Yeni sipariş'}</h2>
      <button class="sheet-close" data-action="close">Kapat</button>
    </div>
    <form class="sheet-body" id="order-form" novalidate>
      ${state.formError ? `<p class="form-error">${escapeHtml(state.formError)}</p>` : ''}

      <label class="field">
        <span class="label">Müşteri adı</span>
        <input class="input" id="customerName" name="customerName" list="customer-names" value="${escapeHtml(
          draft.customerName,
        )}" placeholder="Örn. Ayşe Yılmaz" autocomplete="off" />
        <datalist id="customer-names">${customers}</datalist>
      </label>

      <div class="field">
        <span class="label">Ne dikilecek?</span>
        <div class="job-grid">
          ${JOB_TYPES.map(
            (job) =>
              `<button type="button" class="job-btn ${
                draft.jobType === job ? 'active' : ''
              }" data-action="pick-job" data-job="${escapeHtml(job)}">${escapeHtml(job)}</button>`,
          ).join('')}
        </div>
      </div>

      <label class="field">
        <span class="label">Detay (isteğe bağlı)</span>
        <input class="input" name="jobNote" value="${escapeHtml(draft.jobNote)}" placeholder="Örn. siyah kumaş, dar paça" />
      </label>

      <label class="field">
        <span class="label">Fiyat</span>
        <div class="price-input">
          <input class="input" name="price" inputmode="decimal" value="${
            draft.price != null ? String(draft.price) : ''
          }" placeholder="0" />
          <span class="suffix">₺</span>
        </div>
        <span class="hint">Fiyat sonra belli olacaksa boş bırakabilirsin.</span>
      </label>

      <label class="field">
        <span class="label">Teslim tarihi</span>
        <input class="input" type="date" name="dueDate" value="${draft.dueDate ?? ''}" />
      </label>

      <label class="field">
        <span class="label">Not</span>
        <textarea class="input" name="note" placeholder="Kumaş, ölçü, özel istek...">${escapeHtml(
          draft.note,
        )}</textarea>
      </label>

      <div class="field">
        <span class="label">Durum</span>
        <div class="seg">
          ${STATUS_LIST.map(
            (status) =>
              `<button type="button" class="seg-btn ${
                draft.status === status.id ? 'active' : ''
              }" data-action="pick-status" data-status="${status.id}">${status.label}</button>`,
          ).join('')}
        </div>
      </div>

      <button type="submit" class="primary">Kaydet</button>
    </form>
  </div>`
}

function detailHtml(order) {
  return `<div class="sheet" role="dialog" aria-modal="true">
    <div class="sheet-head">
      <h2>${escapeHtml(order.customerName)}</h2>
      <button class="sheet-close" data-action="close">Kapat</button>
    </div>
    <div class="sheet-body">
      <div class="detail-head">
        <p class="detail-job">${escapeHtml(jobTitle(order))}</p>
        <p class="detail-price">${formatPrice(order.price)}</p>
        ${
          order.paid
            ? `<p class="hint">Ödendi · ${formatDate(dateKeyOf(order.paidAt))}</p>`
            : ''
        }
      </div>

      <button class="paid-btn ${order.paid ? 'is-paid' : ''}" data-action="toggle-paid" data-id="${order.id}">
        ${order.paid ? 'Ödendi ✓ · geri al' : 'Parayı aldım · Ödendi işaretle'}
      </button>

      <div class="seg">
        ${STATUS_LIST.map(
          (status) =>
            `<button class="seg-btn ${
              order.status === status.id ? 'active' : ''
            }" data-action="set-status" data-status="${status.id}" data-id="${order.id}">${status.label}</button>`,
        ).join('')}
      </div>

      <div class="rows">
        <div class="row">
          <span class="k">Teslim tarihi</span>
          <span class="v">${
            order.dueDate ? `${formatDate(order.dueDate)} · ${dueLabel(order.dueDate)}` : '—'
          }</span>
        </div>
        <div class="row">
          <span class="k">Sipariş tarihi</span>
          <span class="v">${formatDate(dateKeyOf(order.createdAt))}</span>
        </div>
        ${
          order.note
            ? `<div class="row"><span class="k">Not</span><span class="v">${escapeHtml(order.note)}</span></div>`
            : ''
        }
      </div>

      <div class="detail-actions">
        <button class="ghost" data-action="edit" data-id="${order.id}">Düzenle</button>
        <button class="ghost danger" data-action="delete" data-id="${order.id}">Sil</button>
      </div>
    </div>
  </div>`
}

function syncLineInner() {
  if (!cloud.configured) return '<span class="dot"></span>Bulut kapalı · sadece bu telefon'
  if (cloud.status === 'error') {
    return `<span class="dot err"></span>${escapeHtml(cloud.message || 'Bağlantı sorunu')}`
  }
  if (cloud.status === 'synced') return '<span class="dot ok"></span>Buluta bağlı · eşitlendi'
  if (cloud.user) return '<span class="dot busy"></span>Eşitleniyor...'
  if (cloud.status === 'ready') return '<span class="dot"></span>Hazır · giriş bekliyor'
  return '<span class="dot busy"></span>Bağlanıyor...'
}

function cloudSectionHtml() {
  if (!cloud.configured) {
    return `<p>Firebase ayarları eklenmemiş. Şu an sadece bu telefonda kayıt yapılıyor. İki telefon için
      <b>js/firebase-config.js</b> dosyasını doldur; adımlar README'de.</p>`
  }

  if (cloud.user) {
    return `<p><b>${escapeHtml(cloud.user.email ?? '')}</b> hesabına bağlı. Diğer telefonda aynı e-posta ve
      şifreyle giriş yap; siparişler kendiliğinden eşitlenir.</p>
      <button class="ghost" data-action="signout">Çıkış yap</button>`
  }

  return `<p>${
    state.authMode === 'login'
      ? 'Diğer telefonla aynı hesaba giriş yap.'
      : 'İlk telefon: yeni bir defter hesabı oluştur. Sonra diğer telefonda aynı bilgilerle giriş yap.'
  }</p>
  <form id="auth-form" novalidate>
    ${state.authError ? `<p class="form-error">${escapeHtml(state.authError)}</p>` : ''}
    <label class="field">
      <span class="label">E-posta</span>
      <input class="input" name="email" type="email" autocomplete="email" inputmode="email" />
    </label>
    <label class="field">
      <span class="label">Şifre</span>
      <input class="input" name="password" type="password" autocomplete="current-password" />
    </label>
    <button class="primary" type="submit" ${state.authBusy ? 'disabled' : ''}>${
      state.authBusy ? 'Bağlanıyor...' : state.authMode === 'login' ? 'Giriş yap' : 'Defter oluştur'
    }</button>
    <button class="ghost full" type="button" data-action="auth-mode">${
      state.authMode === 'login' ? 'İlk kurulum: yeni defter oluştur' : 'Zaten hesabım var, giriş yap'
    }</button>
  </form>`
}

function settingsHtml() {
  return `<div class="sheet" role="dialog" aria-modal="true">
    <div class="sheet-head">
      <h2>Ayarlar</h2>
      <button class="sheet-close" data-action="close">Kapat</button>
    </div>
    <div class="sheet-body">
      <div class="setup-box">
        <h3>İki telefon senkronu</h3>
        <div class="sync-line" id="sync-line">${syncLineInner()}</div>
        ${cloudSectionHtml()}
      </div>

      <div class="setup-box">
        <h3>Yedekleme</h3>
        <p>Veriler bu telefonda saklanır. Telefon değişirse ya da işi güvenceye almak için yedek indir.</p>
        <div class="detail-actions">
          <button class="ghost" data-action="export">Yedeği indir</button>
          <button class="ghost" data-action="import">Yedekten yükle</button>
        </div>
        <input type="file" id="import-file" accept="application/json,.json" hidden />
        <p class="hint">Yedeği WhatsApp'tan kendine göndererek saklayabilirsin.</p>
      </div>

      <div class="setup-box">
        <h3>Dikiş Defteri</h3>
        <p>Sürüm ${VERSION} · ${store.activeOrders().length} sipariş kayıtlı</p>
        <p class="hint">Ana ekrana eklemek için Chrome menüsünden “Ana ekrana ekle”yi seç.</p>
      </div>
    </div>
  </div>`
}

/* ------------------------------------------------------------------ */
/* Form ve kimlik işlemleri                                            */
/* ------------------------------------------------------------------ */

function submitOrderForm(form) {
  const modal = state.modal
  if (!modal || modal.type !== 'form') return

  const data = new FormData(form)
  const name = String(data.get('customerName') ?? '').trim()
  if (!name) {
    state.formError = 'Müşteri adını yazmadan kaydedemezsin.'
    renderModal()
    return
  }

  const now = new Date().toISOString()
  const draft = modal.draft
  const order = {
    ...draft,
    id: draft.id || newId(),
    customerName: name,
    jobNote: String(data.get('jobNote') ?? '').trim(),
    price: parsePrice(String(data.get('price') ?? '')),
    dueDate: String(data.get('dueDate') ?? '') || null,
    note: String(data.get('note') ?? '').trim(),
    createdAt: draft.createdAt || now,
    updatedAt: now,
    deleted: false,
  }

  persist(order)
  closeModal()
  toast(modal.id ? 'Sipariş güncellendi' : 'Sipariş eklendi')
}

async function submitAuthForm(form) {
  const data = new FormData(form)
  const email = String(data.get('email') ?? '').trim()
  const password = String(data.get('password') ?? '')

  if (!email || password.length < 6) {
    state.authError = 'E-posta ve en az 6 karakterlik bir şifre gir.'
    renderModal()
    return
  }

  state.authBusy = true
  state.authError = ''
  renderModal()

  try {
    if (cloud.status !== 'ready' && cloud.status !== 'synced') {
      await cloud.start(cloudHandlers)
    }
    if (state.authMode === 'login') await cloud.signIn(email, password)
    else await cloud.signUp(email, password)

    state.authBusy = false
    state.authError = ''
    renderModal()
    renderApp()
    toast('Bulut bağlandı · siparişler eşitleniyor')
  } catch (error) {
    console.warn('Giriş yapılamadı', error)
    state.authBusy = false
    state.authError = authErrorMessage(error)
    renderModal()
  }
}

/* ------------------------------------------------------------------ */
/* Yedekleme                                                           */
/* ------------------------------------------------------------------ */

function exportBackup() {
  const payload = {
    app: 'dikis-defteri',
    version: 1,
    exportedAt: new Date().toISOString(),
    orders: store.getOrders(),
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `dikis-defteri-yedek-${todayISO()}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
  toast('Yedek dosyası indirildi')
}

async function importBackup(file) {
  try {
    const text = await file.text()
    const parsed = JSON.parse(text)
    const incoming = Array.isArray(parsed) ? parsed : parsed?.orders
    if (!Array.isArray(incoming)) throw new Error('Yedek biçimi tanınmadı')

    const before = new Set(store.getOrders().map((order) => order.id))
    store.mergeRemote(incoming)
    const added = store.getOrders().filter((order) => !before.has(order.id))

    if (cloud.user) {
      for (const order of added) {
        await cloud.push(order).catch(() => undefined)
      }
    }

    renderModal()
    renderApp()
    toast(added.length ? `${added.length} sipariş yüklendi` : 'Yedekte yeni sipariş yok')
  } catch (error) {
    console.warn('Yedek yüklenemedi', error)
    toast('Yedek dosyası okunamadı')
  }
}

/* ------------------------------------------------------------------ */
/* Bulut durumu                                                        */
/* ------------------------------------------------------------------ */

const cloudHandlers = {
  onUser: () => {
    renderApp()
    if (state.modal?.type === 'settings') renderModal()
  },
  onStatus: (instance) => {
    if (instance.status === lastCloudStatus) return
    lastCloudStatus = instance.status
    const line = document.getElementById('sync-line')
    if (line) line.innerHTML = syncLineInner()
    else if (state.modal?.type === 'settings') renderModal()
    renderApp()
  },
}

/* ------------------------------------------------------------------ */
/* Olaylar                                                             */
/* ------------------------------------------------------------------ */

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]')
  if (!target) return

  const action = target.dataset.action
  const id = target.dataset.id

  switch (action) {
    case 'tab':
      state.tab = target.dataset.tab
      state.query = ''
      state.filter = 'all'
      renderApp()
      window.scrollTo(0, 0)
      break

    case 'filter':
      state.filter = target.dataset.filter
      renderApp()
      break

    case 'new':
      openForm()
      break

    case 'open':
      if (id) openDetail(id)
      break

    case 'edit':
      if (id) openForm(id)
      break

    case 'settings':
      state.authError = ''
      openModal({ type: 'settings' })
      break

    case 'close':
      closeModal()
      break

    case 'toggle-paid': {
      const order = id ? store.getOrder(id) : null
      if (order) {
        togglePaid(order)
        renderModal()
      }
      break
    }

    case 'set-status': {
      const order = id ? store.getOrder(id) : null
      if (order && target.dataset.status) {
        setStatus(order, target.dataset.status)
        renderModal()
      }
      break
    }

    case 'delete': {
      const order = id ? store.getOrder(id) : null
      if (order) deleteOrder(order)
      break
    }

    case 'pick-job': {
      if (!state.modal || state.modal.type !== 'form') break
      state.modal.draft.jobType = target.dataset.job
      document
        .querySelectorAll('[data-action="pick-job"]')
        .forEach((button) => button.classList.toggle('active', button === target))
      break
    }

    case 'pick-status': {
      if (!state.modal || state.modal.type !== 'form') break
      state.modal.draft.status = target.dataset.status
      document
        .querySelectorAll('[data-action="pick-status"]')
        .forEach((button) => button.classList.toggle('active', button === target))
      break
    }

    case 'auth-mode':
      state.authMode = state.authMode === 'login' ? 'register' : 'login'
      state.authError = ''
      renderModal()
      break

    case 'signout':
      cloud
        .signOut()
        .then(() => toast('Çıkış yapıldı'))
        .catch(() => toast('Çıkış yapılamadı'))
      break

    case 'export':
      exportBackup()
      break

    case 'import': {
      const input = document.getElementById('import-file')
      if (input) input.click()
      break
    }

    case 'toast-action': {
      const actionToRun = state.toast?.action
      state.toast = null
      renderToast()
      if (actionToRun) actionToRun.run()
      break
    }

    default:
      break
  }
})

document.addEventListener('submit', (event) => {
  const form = event.target
  if (form.id === 'order-form') {
    event.preventDefault()
    submitOrderForm(form)
  } else if (form.id === 'auth-form') {
    event.preventDefault()
    void submitAuthForm(form)
  }
})

document.addEventListener('input', (event) => {
  const element = event.target
  if (element.id !== 'search' && element.id !== 'archive-search') return
  state.query = element.value
  const list = document.getElementById(element.id === 'search' ? 'order-list' : 'archive-list')
  if (!list) return
  list.innerHTML = element.id === 'search' ? openListHtml() : archiveListHtml()
})

document.addEventListener('change', (event) => {
  const element = event.target
  if (element.id === 'import-file' && element.files && element.files[0]) {
    void importBackup(element.files[0])
    element.value = ''
  }
})

window.addEventListener('popstate', () => {
  if (!modalPushed) return
  modalPushed = false
  state.modal = null
  renderModal()
})

store.subscribe(() => {
  renderApp()
  if (state.modal?.type === 'detail') renderModal()
})

/* ------------------------------------------------------------------ */
/* Başlangıç                                                           */
/* ------------------------------------------------------------------ */

async function boot() {
  renderApp()

  if (cloud.configured) {
    await cloud.start(cloudHandlers)
    lastCloudStatus = cloud.status
    renderApp()
    if (state.modal?.type === 'settings') renderModal()
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((error) => {
        console.warn('Service worker kaydedilemedi', error)
      })
    })
  }
}

void boot()
