// 결산·성장 화면에서 같이 쓰는 계산
import { isUndecided, sortKey } from './period.js'

// 그린 날짜 (날짜를 모르면 null)
export const dayOf = a => (!isUndecided(a.period) && a.period.kind === 'date' && a.period.date ? a.period.date : null)
// 그린 달 (분기만 알면 분기의 가운데 달)
export const monthOf = a => {
  if (isUndecided(a.period)) return null
  if (dayOf(a)) return Number(a.period.date.slice(5, 7))
  return a.period.q * 3 - 1
}
export const yearOf = a => (isUndecided(a.period) ? null : a.period.year)
export const byOld = list => [...list].sort((a, b) => sortKey(a.period) - sortKey(b.period))

// 개수 세기 → [[이름, 개수], ...] 많은 순
export function countBy(list, key) {
  const m = new Map()
  list.forEach(a => { [].concat(key(a) || []).forEach(k => k && m.set(k, (m.get(k) || 0) + 1)) })
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}

// 캐릭터별 키 (여러 명이면 배열). 원작이 비어 있어도 같은 이름이면 한 묶음이 되도록 이름만 쓴다. 비교는 keyHas로
export const charKey = a => { const cs = String(a.character || '').split(/\s*[,，、]\s*/).filter(Boolean); return cs.length ? cs : null }
export const keyHas = (k, x) => [].concat(k || []).includes(x)

// 그 달의 대표 그림: 대표작 → Artist's Pick → 가장 최근에 그린 것
export function monthPick(list) {
  if (!list.length) return null
  return list.find(a => a.visibility === 'featured') || list.find(a => a.pick) || byOld(list).at(-1)
}

export const fmtDay = d => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`
export const ymd = dt => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`

// 캔버스용
export const loadImg = src => new Promise(r => { if (!src) return r(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = () => r(null); i.src = src })
export function cover(g, img, x, y, w, h) {
  if (!img) { g.fillStyle = '#f0f0f0'; g.fillRect(x, y, w, h); return }
  const s = Math.max(w / img.width, h / img.height), sw = w / s, sh = h / s
  g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h)
}
export function savePng(canvas, name) {
  const data = canvas.toDataURL('image/png')
  const link = document.createElement('a'); link.download = name; link.href = data
  try { link.click() } catch {}
  return data
}

// 캐릭터 이름 → 가장 많이 쓴 원작 (캐릭터를 고르면 원작을 자동으로 넣는 데 씀)
export function charWorkMap(arts) {
  const m = new Map()
  arts.forEach(a => {
    if (!a.work) return
    String(a.character || '').split(/\s*[,，、]\s*/).filter(Boolean).forEach(c => {
      const w = m.get(c) || new Map(); w.set(a.work, (w.get(a.work) || 0) + 1); m.set(c, w)
    })
  })
  return new Map([...m].map(([c, w]) => [c, [...w.entries()].sort((x, y) => y[1] - x[1])[0][0]]))
}
// 적힌 캐릭터들 중 원작을 아는 첫 캐릭터의 원작 (없으면 '')
export const inferWork = (map, character) => { for (const c of String(character || '').split(/\s*[,，、]\s*/).filter(Boolean)) if (map.has(c)) return map.get(c); return '' }
