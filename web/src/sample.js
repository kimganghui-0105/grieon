// 시연용 예시 그림: 흑백 도형으로 만든 가짜 그림
// - 원작마다 모양이 다름: 원작 A = 동그라미, 원작 B = 네모, 오리지널 = 세모
// - 캐릭터마다 안쪽 표시가 다름: 1 = 점, 2 = 가로줄, 3 = X, 4 = 세로줄
// - 옛날 그림일수록 선이 얇고, 최근 그림일수록 선이 두꺼움
import * as store from './store.js'
import { fromDate, fromQuarter, undecided, label } from './period.js'

const SPECS = [
  // [원작, 캐릭터, 정확한 날짜로 둘지, 공개범위, pick, 가로, 세로] — 순서 = 그린 순서(옛날 → 최근)
  ['원작 A', '캐릭터 1', false, 'public', false, 800, 1000],
  ['원작 B', '캐릭터 3', false, 'public', false, 1200, 900],
  ['원작 A', '캐릭터 2', false, 'public', false, 900, 1200],
  ['원작 A', '캐릭터 1', false, 'private', false, 800, 800],
  ['원작 A', '캐릭터 1', true, 'featured', false, 800, 1000],
  ['원작 B', '캐릭터 3', false, 'public', false, 800, 1100],
  ['오리지널', '', false, 'private', false, 1000, 1000],
  ['원작 A', '캐릭터 2', false, 'public', false, 800, 1000],
  ['원작 A', '캐릭터 1', false, 'public', false, 900, 1100],
  ['원작 B', '캐릭터 4', true, 'featured', true, 800, 1000],
  ['오리지널', '', false, 'public', false, 1200, 800],
  ['원작 A', '캐릭터 2', false, 'public', false, 800, 1000],
  ['원작 A', '캐릭터 1', false, 'featured', false, 800, 1000],
  ['원작 B', '캐릭터 3', false, 'public', false, 900, 1200],
  ['원작 A', '캐릭터 1', true, 'featured', true, 800, 1000],
  ['오리지널', '', false, 'featured', true, 1000, 1250],
  ['원작 A', '캐릭터 2', false, 'public', false, 800, 1000],
  ['원작 B', '캐릭터 4', false, 'private', false, 1000, 800],
]
const UNDECIDED = [[800, 1000, 'public'], [900, 900, 'public'], [800, 1100, 'private']]

const SHAPE = { '원작 A': 'circle', '원작 B': 'square', '오리지널': 'triangle' }
const MARK = { '캐릭터 1': 'dot', '캐릭터 2': 'hline', '캐릭터 3': 'cross', '캐릭터 4': 'vline' }

// t: 0(가장 옛날) ~ 1(가장 최근), null이면 시기 미정
function draw(w, h, work, character, t, caption) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d')
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h)
  const size = Math.min(w, h)
  const lw = t == null ? size * 0.01 : size * (0.007 + t * 0.067) // 얇게 → 두껍게
  g.strokeStyle = '#111'; g.fillStyle = '#111'; g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round'
  if (t == null) g.setLineDash([size * 0.03, size * 0.025])
  const cx = w / 2, cy = h * 0.42, r = size * 0.25
  g.beginPath()
  const shape = SHAPE[work] || 'circle'
  if (shape === 'circle') g.arc(cx, cy, r, 0, Math.PI * 2)
  if (shape === 'square') g.rect(cx - r * 0.9, cy - r * 0.9, r * 1.8, r * 1.8)
  if (shape === 'triangle') { g.moveTo(cx, cy - r); g.lineTo(cx + r * 0.95, cy + r * 0.75); g.lineTo(cx - r * 0.95, cy + r * 0.75); g.closePath() }
  g.stroke(); g.setLineDash([])
  // 캐릭터 표시
  const m = r * 0.3
  g.beginPath()
  const mark = MARK[character]
  if (mark === 'dot') { g.arc(cx, cy, Math.max(m * 0.35, lw), 0, Math.PI * 2); g.fill() }
  if (mark === 'hline') { g.moveTo(cx - m, cy); g.lineTo(cx + m, cy); g.stroke() }
  if (mark === 'vline') { g.moveTo(cx, cy - m); g.lineTo(cx, cy + m); g.stroke() }
  if (mark === 'cross') { g.moveTo(cx - m, cy - m); g.lineTo(cx + m, cy + m); g.moveTo(cx + m, cy - m); g.lineTo(cx - m, cy + m); g.stroke() }
  // 아래 글씨: 원작 · 캐릭터 / 시기
  g.textAlign = 'center'
  g.font = `700 ${Math.round(size * 0.075)}px sans-serif`
  g.fillText(t == null ? '시기 미정' : [work, character].filter(Boolean).join(' · '), cx, h - size * 0.17)
  g.font = `400 ${Math.round(size * 0.06)}px sans-serif`; g.fillStyle = '#6B6B6B'
  g.fillText(caption, cx, h - size * 0.08)
  return new Promise(res => c.toBlob(res, 'image/png'))
}

// "2023-01" → 그 달의 1일 (ms)
const monthStart = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1, 12).getTime() }
const monthEnd = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0, 12).getTime() }

// start, end: 'YYYY-MM' — 이 기간 안에 그림을 고르게 나눠 넣음
export async function makeSamples({ start = '2023-01', end = '2026-11', withUndecided = true } = {}) {
  let a = monthStart(start), b = monthEnd(end)
  if (a > b) [a, b] = [monthStart(end), monthEnd(start)]
  const out = []
  const n = SPECS.length
  for (let i = 0; i < n; i++) {
    const [work, character, exact, visibility, pick, w, h] = SPECS[i]
    const t = n === 1 ? 1 : i / (n - 1)
    const when = new Date(a + (b - a) * t)
    const period = exact ? fromDate(when, 'confirmed') : (p => fromQuarter(p.year, p.q, i % 3 === 0 ? 'estimated' : 'confirmed'))(fromDate(when))
    const blob = await draw(w, h, work, character, t, label(period))
    const id = store.newId()
    await store.putImage(id, blob)
    out.push({ id, title: `${character || work} ${period.year}`.trim(), work, character, visibility, pick, snsUrl: '', desc: '', tags: ['예시'], period, w, h, createdAt: Date.now() + i })
  }
  if (withUndecided) for (const [j, [w, h, visibility]] of UNDECIDED.entries()) {
    const blob = await draw(w, h, '', '', null, '날짜를 모르는 그림')
    const id = store.newId()
    await store.putImage(id, blob)
    out.push({ id, title: '낙서', work: '', character: '', visibility, pick: false, snsUrl: '', desc: '', tags: ['예시'], period: undecided(), w, h, createdAt: Date.now() + n + j })
  }
  return out
}

// 예시 그림인지 확인: 새 예시는 '예시' 태그, 예전 예시는 원작 A·B / 오리지널 + 연도 제목 / '낙서'
export const isSample = a => (a.tags || []).includes('예시') || (!a.snsUrl && !a.desc && (
  ['원작 A', '원작 B'].includes(a.work) || (a.work === '오리지널' && /^오리지널 \d{4}$/.test(a.title)) || (!a.work && a.title === '낙서')))
