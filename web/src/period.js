// 제작 시기 다루기
// period = { status: 'estimated' | 'undecided' | 'confirmed', kind: 'date' | 'quarter', date: 'YYYY-MM-DD', year, q }

export const quarterOf = month => Math.floor((month - 1) / 3) + 1

export function fromDate(d, status = 'estimated') {
  const dt = new Date(d)
  const date = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
  return { status, kind: 'date', date, year: dt.getFullYear(), q: quarterOf(dt.getMonth() + 1) }
}

export function fromQuarter(year, q, status = 'confirmed') {
  return { status, kind: 'quarter', date: '', year: Number(year), q: Number(q) }
}

export const undecided = () => ({ status: 'undecided', kind: 'quarter', date: '', year: null, q: null })

export const isUndecided = p => !p || p.status === 'undecided' || !p.year

export function sortKey(p) {
  if (isUndecided(p)) return -1
  if (p.kind === 'date' && p.date) return Number(p.date.replace(/-/g, ''))
  return p.year * 10000 + (p.q * 3 - 1) * 100 + 15
}

export function label(p) {
  if (isUndecided(p)) return '시기 미정'
  if (p.kind === 'date' && p.date) return p.date.replace(/-/g, '.')
  return `${p.year} Q${p.q}`
}

export function chipText(p) {
  if (isUndecided(p)) return '시기 미정'
  return `${p.status === 'estimated' ? '추정' : '확정'} · ${label(p)}`
}

export const groupKey = p => (isUndecided(p) ? 'none' : `${p.year}-${p.q}`)

// 두 시기 사이 "N년 N개월"
export function spanText(a, b) {
  const m = x => (x.kind === 'date' && x.date ? Number(x.date.slice(0, 4)) * 12 + Number(x.date.slice(5, 7)) : x.year * 12 + x.q * 3 - 1)
  let d = Math.abs(m(b) - m(a))
  const y = Math.floor(d / 12), mo = d % 12
  if (y && mo) return `${y}년 ${mo}개월`
  if (y) return `${y}년`
  return `${mo}개월`
}

export function monthText(p) {
  if (isUndecided(p)) return '시기 미정'
  if (p.kind === 'date' && p.date) return p.date.slice(0, 7).replace('-', '.')
  return `${p.year} Q${p.q}`
}

export const years = () => { const now = new Date().getFullYear(); const a = []; for (let y = now; y >= now - 15; y--) a.push(y); return a }
