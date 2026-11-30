const STORAGE_KEY = 'dikis-defteri:orders:v1'

const listeners = new Set()
let orders = load()

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map(normalize).filter(Boolean)
  } catch (error) {
    console.warn('Kayıtlı siparişler okunamadı', error)
    return []
  }
}

function normalize(order) {
  if (!order || typeof order !== 'object' || typeof order.id !== 'string') return null
  return {
    id: order.id,
    customerName: String(order.customerName ?? ''),
    jobType: String(order.jobType ?? ''),
    jobNote: String(order.jobNote ?? ''),
    price: typeof order.price === 'number' ? order.price : null,
    dueDate: order.dueDate ? String(order.dueDate) : null,
    note: String(order.note ?? ''),
    status: ['bekliyor', 'dikiliyor', 'teslim'].includes(order.status) ? order.status : 'bekliyor',
    paid: Boolean(order.paid),
    paidAt: order.paidAt ? String(order.paidAt) : null,
    createdAt: String(order.createdAt ?? new Date().toISOString()),
    updatedAt: String(order.updatedAt ?? order.createdAt ?? new Date().toISOString()),
    deleted: Boolean(order.deleted),
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(orders))
  } catch (error) {
    console.warn('Siparişler kaydedilemedi', error)
  }
}

function notify() {
  for (const listener of listeners) listener(getOrders())
}

export function getOrders() {
  return orders
}

export function activeOrders() {
  return orders.filter((order) => !order.deleted)
}

export function getOrder(id) {
  return orders.find((order) => order.id === id && !order.deleted) ?? null
}

export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function saveOrder(order) {
  const next = normalize(order)
  if (!next) return null
  const index = orders.findIndex((item) => item.id === next.id)
  if (index >= 0) orders[index] = next
  else orders = [next, ...orders]
  persist()
  notify()
  return next
}

/**
 * Buluttan gelen kayıtları yerel kopyayla birleştirir: aynı siparişte
 * daha yeni değişiklik kazanır, yeni siparişler eklenir.
 */
export function mergeRemote(remoteOrders) {
  const byId = new Map(orders.map((order) => [order.id, order]))
  let changed = false

  for (const raw of remoteOrders) {
    const incoming = normalize(raw)
    if (!incoming) continue
    const existing = byId.get(incoming.id)
    if (!existing || incoming.updatedAt > existing.updatedAt) {
      byId.set(incoming.id, incoming)
      changed = true
    }
  }

  if (!changed) return false
  orders = Array.from(byId.values())
  persist()
  notify()
  return true
}

export function customerNames() {
  const seen = new Map()
  for (const order of orders) {
    if (order.deleted) continue
    if (!order.customerName) continue
    const key = order.customerName.toLocaleLowerCase('tr')
    if (!seen.has(key)) seen.set(key, order.customerName)
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'tr'))
}
