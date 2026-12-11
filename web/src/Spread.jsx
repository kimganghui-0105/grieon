import React, { useState } from 'react'
import { DEFAULT_GROUPS, applyGroup, norm, keysOf, charsOf, hasValue, addValue, newGroupId } from './names.js'
import { inferWork } from './stats.js'
import * as store from './store.js'

const AUTO_FIELDS = ['work', 'character', 'form']

// 자동으로 쓸 이름 묶음: 내가 만든 묶음 + (겹치지 않는) 기본 묶음
export function groupsFor(user) {
  const mine = (user?.nameGroups || []).filter(g => AUTO_FIELDS.includes(g.field))
  const defs = DEFAULT_GROUPS.filter(d => AUTO_FIELDS.includes(d.field) && !mine.some(g => g.field === d.field && (norm(g.ko) === norm(d.ko) || [...keysOf(d)].some(k => keysOf(g).has(k)))))
  return [...mine, ...defs]
}

// 그림 한 장에 해시태그·이름 묶음을 적용 (+ 캐릭터만 있으면 전에 쓴 원작 넣기)
export function autoApply(a, groups, charWork) {
  let cur = a
  for (const g of groups) { const p = applyGroup(cur, g); if (p) cur = { ...cur, ...p } }
  if (!cur.work && cur.character && charWork) { const w = inferWork(charWork, cur.character); if (w) cur = { ...cur, work: w } }
  return cur
}

// 여러 장에 적용: 바뀐 그림 수와 결과
export function autoFillAll(arts, groups, charWork) {
  let n = 0
  const next = arts.map(a => {
    const b = autoApply(a, groups, charWork)
    if (b === a || (b.work === a.work && b.character === a.character && JSON.stringify(b.forms || []) === JSON.stringify(a.forms || []))) return a
    n++; return b
  })
  return { next, n }
}

// 그림 한 장을 고친 뒤: 같은 해시태그가 붙은 다른 그림에도 같은 캐릭터·원작을 넣을지 찾기
export function findSpread(arts, before, after, groups) {
  const tags = after.tags || []
  if (!tags.length) return null
  const added = []
  const had = new Set(charsOf(before).map(norm))
  charsOf(after).forEach(c => { if (!had.has(norm(c))) added.push(['character', c]) })
  if (after.work && norm(after.work) !== norm(before.work || '')) added.push(['work', after.work])
  for (const [field, value] of added) {
    let best = null
    for (const t of tags) {
      // 이미 다른 이름의 묶음에 들어간 해시태그(예: #JJBA)는 쓰지 않음
      const owner = groups.find(g => keysOf(g).has(norm(t)))
      if (owner && !(owner.field === field && norm(owner.ko) === norm(value))) continue
      const ids = arts.filter(a => a.id !== after.id && (a.tags || []).some(x => norm(x) === norm(t)) && !hasValue(a, field, value)).map(a => a.id)
      if (ids.length && (!best || ids.length > best.ids.length)) best = { field, value, tag: t, ids }
    }
    if (best) return best
  }
  return null
}

// 제안 받아들이기: 해시태그를 그 이름의 다른 이름으로 저장하고, 그림들에 넣기
export async function applySpread(sp, { arts, save, user, setUser, showToast, charWork }) {
  const gs = user?.nameGroups || []
  const g = gs.find(x => x.field === sp.field && norm(x.ko) === norm(sp.value))
  const tmpl = DEFAULT_GROUPS.find(d => d.field === sp.field && norm(d.ko) === norm(sp.value))
  const ng = g ? { ...g, aliases: [...new Set([...(g.aliases || []), sp.tag])] }
    : { id: newGroupId(), field: sp.field, ko: sp.value, en: tmpl?.en || '', ja: tmpl?.ja || '', aliases: [...new Set([...(tmpl?.aliases || []), sp.tag])] }
  try { const r = await store.updateUser(user.id, { nameGroups: g ? gs.map(x => x === g ? ng : x) : [...gs, ng] }); if (r?.user) setUser(r.user) } catch {}
  const ids = new Set(sp.ids), before = arts
  await save(arts.map(a => {
    if (!ids.has(a.id)) return a
    if (sp.field === 'work') return { ...a, work: sp.value }
    let x = { ...a, ...addValue(a, 'character', sp.value) }
    if (!x.work && charWork) { const w = inferWork(charWork, x.character); if (w) x.work = w }
    return x
  }))
  showToast(`${ids.size}장에 '${sp.value}'을(를) 넣었어요 · 앞으로 #${sp.tag} 그림에도 자동으로 들어가요`, () => save(before))
}

// 화면 아래에 뜨는 제안 카드
export function SpreadPrompt({ sp, onYes, onNo, inline }) {
  const [busy, setBusy] = useState(false)
  if (!sp) return null
  return (
    <div className={'spread' + (inline ? ' inline' : '')} role="dialog" aria-live="polite">
      <div>
        <b>#{sp.tag}가 붙은 다른 그림 {sp.ids.length}장에도 '{sp.value}'을(를) 넣을까요?</b>
        <div className="t-caption">넣으면 앞으로 #{sp.tag}가 붙은 그림에도 자동으로 들어가요.</div>
      </div>
      <div className="row">
        <button className="btn sm" disabled={busy} onClick={async () => { setBusy(true); await onYes(); setBusy(false) }}>{sp.ids.length}장에 넣기</button>
        <button className="btn ghost sm" onClick={onNo}>괜찮아요</button>
      </div>
    </div>
  )
}
