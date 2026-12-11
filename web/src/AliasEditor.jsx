import React, { useMemo, useState } from 'react'
import { Modal, useApp } from './components.jsx'
import { TagInput } from './TagSorter.jsx'
import { DEFAULT_GROUPS, keysOf, inGroup, applyGroup, norm, valuesOf, newGroupId } from './names.js'
import * as store from './store.js'

// 한 캐릭터(또는 원작)의 다른 이름 묶기
// 다국어 이름·줄임말·별명 해시태그를 넣으면, 그 이름이나 해시태그가 붙은 그림이 전부 이 이름으로 모여요
export default function AliasEditor({ field, name, onClose, onDone }) {
  const { arts, save, showToast, user, setUser } = useApp()
  const label = field === 'work' ? '원작' : '캐릭터'
  const groups = user?.nameGroups || []
  const mineG = groups.find(g => g.field === field && keysOf(g).has(norm(name)))
  const tmpl = DEFAULT_GROUPS.find(g => g.field === field && keysOf(g).has(norm(name)))
  const [g, setG] = useState(() => mineG
    ? { ...mineG, aliases: [...(mineG.aliases || [])] }
    : { id: newGroupId(), field, ko: name, en: tmpl?.en || '', ja: tmpl?.ja || '', aliases: [...new Set([...(tmpl?.aliases || []), ...(tmpl && norm(tmpl.ko) !== norm(name) ? [tmpl.ko] : [])])], isNew: true })
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const keys = keysOf(g)
  const addAlias = v => setG(x => ({ ...x, aliases: [...new Set([...(x.aliases || []), v])] }))

  // 내 그림에 있는 다른 이름·해시태그 (많이 쓴 순)
  const sugg = useMemo(() => {
    const m = new Map()
    arts.forEach(a => new Set([...valuesOf(a, field), ...(a.tags || [])].filter(Boolean)).forEach(v => { if (!keys.has(norm(v))) m.set(v, (m.get(v) || 0) + 1) }))
    const nq = norm(q)
    return [...m.entries()].filter(([v]) => !nq || norm(v).includes(nq)).sort((x, y) => y[1] - x[1]).slice(0, 40)
  }, [arts, g, q])
  const count = arts.filter(a => inGroup(a, g)).length

  const submit = async () => {
    const clean = { id: g.id, field, ko: g.ko.trim(), en: (g.en || '').trim(), ja: (g.ja || '').trim(), aliases: [...new Set((g.aliases || []).map(s => s.trim()).filter(Boolean))] }
    if (!clean.ko) return showToast('화면에 보일 이름을 적어주세요')
    // 원래 이름도 같은 묶음으로 찾게
    if (norm(name) !== norm(clean.ko) && ![clean.en, clean.ja, ...clean.aliases].some(v => norm(v) === norm(name))) clean.aliases.push(name)
    setBusy(true)
    try {
      const next = mineG ? groups.map(x => x.id === mineG.id ? clean : x) : [...groups.filter(x => !(x.field === field && norm(x.ko) === norm(clean.ko))), clean]
      const r = await store.updateUser(user.id, { nameGroups: next })
      if (r?.error || !r?.user) throw new Error('save failed')
      setUser(r.user)
      const before = arts; let n = 0
      const list = arts.map(a => { const p = applyGroup(a, clean); if (!p) return a; n++; return { ...a, ...p } })
      if (n) await save(list)
      showToast(n ? `${n}장을 '${clean.ko}'(으)로 묶었어요` : `'${clean.ko}'의 다른 이름을 저장했어요`, n ? () => save(before) : undefined)
      onDone?.(clean.ko); onClose()
    } catch { showToast('저장하지 못했어요. 잠시 뒤 다시 해주세요') }
    setBusy(false)
  }

  return (
    <Modal title={`'${name}'의 다른 이름 묶기`} onClose={onClose} width={560}>
      <p className="t-caption" style={{ marginTop: 0 }}>다른 언어 이름, 줄임말, 별명 해시태그(예: #미친살인마)를 넣으면, 그 이름이나 해시태그가 붙은 그림이 전부 이 {label}로 모여요. 앞으로 올리는 그림에도 자동으로 적용돼요.</p>
      <div className="field"><label htmlFor="al-ko">화면에 보일 이름</label><input id="al-ko" className="input" value={g.ko} onChange={e => setG({ ...g, ko: e.target.value })} /></div>
      <div className="ng-names two" style={{ marginBottom: 12 }}>
        <label><span className="t-caption">영어 이름 (선택)</span><input className="input" value={g.en || ''} onChange={e => setG({ ...g, en: e.target.value })} placeholder="예: Kira Yoshikage" /></label>
        <label><span className="t-caption">일본어 이름 (선택)</span><input className="input" value={g.ja || ''} onChange={e => setG({ ...g, ja: e.target.value })} placeholder="예: 吉良吉影" /></label>
      </div>
      <div className="field"><label>같은 {label}로 볼 이름·해시태그</label>
        <TagInput value={g.aliases || []} onChange={v => setG({ ...g, aliases: v })} placeholder="이름이나 해시태그를 적고 Enter" />
        <span className="t-caption">띄어쓰기와 대소문자는 달라도 같은 이름으로 봐요. 예: "kira yoshikage" = "KiraYoshikage"</span>
      </div>
      <div className="field"><label htmlFor="al-q">내 그림에 있는 이름·해시태그 · 눌러서 넣기</label>
        <input id="al-q" className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="찾기" style={{ height: 36 }} />
        <div className="merge-pick" style={{ marginTop: 8, maxHeight: 150, overflow: 'auto' }}>
          {sugg.length ? sugg.map(([v, n]) => <button key={v} type="button" className="chip sm" onClick={() => addAlias(v)}>+ {v} · {n}장</button>) : <span className="t-caption">맞는 이름이 없어요.</span>}
        </div>
      </div>
      <div className="hint-box" style={{ margin: '4px 0 0' }}>저장하면 그림 <b>{count}장</b>이 '{g.ko.trim() || name}'(으)로 묶여요.</div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}><button className="btn ghost" onClick={onClose}>취소</button><button className="btn" disabled={busy || !g.ko.trim()} onClick={submit}>{busy ? '저장하는 중…' : '저장하고 묶기'}</button></div>
    </Modal>
  )
}
