export const SHORT_MONTHS = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
]

export const LONG_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
]

const numberFormat = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 })

export function formatPrice(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `${numberFormat.format(value)} ₺`
}

export function parsePrice(input) {
  const cleaned = String(input ?? '').replace(/[^\d.,]/g, '')
  if (!cleaned || cleaned === '.' || cleaned === ',') return null
  const normalized = cleaned.replace(/\./g, '').replace(',', '.')
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}

export function todayISO() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`
}

export function monthKeyNow() {
  return todayISO().slice(0, 7)
}

/** Zaman damgasını yerel saate göre "YYYY-MM" olarak döndürür. */
export function monthKeyOf(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso).slice(0, 7)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

/** Zaman damgasını yerel saate göre "YYYY-MM-DD" olarak döndürür. */
export function dateKeyOf(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso).slice(0, 10)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

export function formatDate(iso) {
  if (!iso) return '—'
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return iso
  return `${day} ${SHORT_MONTHS[month - 1]} ${year}`
}

export function monthLabel(iso) {
  if (!iso) return 'Tarih yok'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Tarih yok'
  return `${LONG_MONTHS[date.getMonth()]} ${date.getFullYear()}`
}

export function dueLabel(iso) {
  if (!iso) return ''
  const today = new Date(`${todayISO()}T00:00:00`)
  const due = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(due.getTime())) return iso
  const diff = Math.round((due.getTime() - today.getTime()) / 86400000)
  if (diff === 0) return 'Bugün'
  if (diff === 1) return 'Yarın'
  if (diff === -1) return 'Dün'
  if (diff < 0) return `${Math.abs(diff)} gün gecikti`
  return `${diff} gün kaldı`
}

export function isOverdue(order) {
  if (!order.dueDate || order.status === 'teslim') return false
  return order.dueDate < todayISO()
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
