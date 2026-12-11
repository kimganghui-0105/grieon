import React, { useMemo, useState } from 'react'
import { useApp } from './components.jsx'
import { TagInput } from './TagSorter.jsx'
import * as store from './store.js'
import { DEFAULT_GROUPS, newGroupId, keysOf, inGroup, norm, applyGroup, valuesOf, FIELDS, fieldLabel } from './names.js'

const EX = {
  work: ['죠죠의 기묘한 모험', "JoJo's Bizarre Adventure", 'ジョジョの奇妙な冒険'],
  character: ['키라 요시카게', 'Kira Yoshikage', '吉良吉影'],
  form: ['SD', 'Chibi', 'ちびキャラ'],
  couple: ['캐릭터A × 캐릭터B', 'CharA × CharB', 'A×B'],
}

// 같은 원작·캐릭터 이름 하나로 묶기
// 묶음마다: 한국어 풀네임(저장용) + 영어·일본어 풀네임(보여주기용) + 같은 것으로 볼 표기들(해시태그, 약자)
export default function NameMerge() {
  const { arts, save, showToast, user, setUser } = useApp()
  const [open, setOpen] = useState(false)
  const [field, setField] = useState('work')
  const [edit, setEdit] = useState(null) // 편집 중인 묶음 (새 묶음이면 isNew)
  const [busy, setBusy] = useState(false)
  const groups = user?.nameGroups || []
  const mine = groups.filter(g => g.field === field)
  const fLabel = fieldLabel(field)

  // 아직 어느 묶음에도 안 들어간 해시태그·이름 (많이 쓴 순)
  const loose = useMemo(() => {
    const keys = new Set(mine.flatMap(g => [...keysOf(g)]))
    if (edit) keysOf(edit).forEach(k => keys.add(k))
    const m = new Map()
    arts.forEach(a => {
      const vals = [...(a.tags || []), ...valuesOf(a, field)].filter(Boolean)
      new Set(vals).forEach(v => { if (!keys.has(norm(v))) m.set(v, (m.get(v) || 0) + 1) })
    })
    return [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 40)
  }, [arts, mine, edit, field])

  const countOf = g => arts.filter(a => inGroup(a, g)).length
  const missingDefaults = DEFAULT_GROUPS.filter(d => d.field === field && !mine.some(g => norm(g.ko) === norm(d.ko)))

  const persist = async next => {
    const r = await store.updateUser(user.id, { nameGroups: next })
    if (r?.error || !r?.user) throw new Error('save failed')
    setUser(r.user)
  }
  // 그림에 적용: 묶음 표기에 해당하면 한국어 풀네임으로 (이름을 바꾼 경우 예전 이름도 같이 찾음)
  const applyTo = async (list, oldOf = {}) => {
    const before = arts; let n = 0
    const next = arts.map(a => {
      let cur = a
      list.forEach(g => { const p = applyGroup(cur, g, oldOf[g.id] && keysOf(oldOf[g.id])); if (p) cur = { ...cur, ...p } })
      if (cur !== a) n++
      return cur
    })
    if (n) { await save(next); showToast(`${n}장의 ${fLabel}을(를) 묶음 이름으로 정리했어요`, () => save(before)) }
    return n
  }

  const saveEdit = async () => {
    const g = { ...edit, ko: edit.ko.trim(), en: (edit.en || '').trim(), ja: (edit.ja || '').trim() }
    if (!g.ko) return showToast('한국어 풀네임을 적어주세요')
    if (mine.some(x => x.id !== g.id && norm(x.ko) === norm(g.ko))) return showToast('같은 이름의 묶음이 이미 있어요')
    setBusy(true)
    try {
      const old = groups.find(x => x.id === g.id)
      const { isNew, ...clean } = g
      const next = isNew ? [...groups, clean] : groups.map(x => x.id === g.id ? clean : x)
      await persist(next)
      const n = await applyTo([clean], old ? { [g.id]: old } : {})
      if (!n) showToast(`'${g.ko}' 묶음을 저장했어요`)
      setEdit(null)
    } catch { showToast('저장하지 못했어요. 잠시 뒤 다시 해주세요') }
    setBusy(false)
  }
  const removeGroup = async g => {
    setBusy(true)
    try { await persist(groups.filter(x => x.id !== g.id)); setEdit(null); showToast(`'${g.ko}' 묶음을 지웠어요 · 그림에 적힌 이름은 그대로예요`) }
    catch { showToast('지우지 못했어요') }
    setBusy(false)
  }
  const loadDefaults = async () => {
    setBusy(true)
    try { const next = [...groups, ...missingDefaults]; await persist(next); const n = await applyTo(next.filter(g => g.field === field)); showToast(`기본 묶음 ${missingDefaults.length}개를 넣었어요${n ? ` · ${n}장 정리` : ''}`) }
    catch { showToast('불러오지 못했어요') }
    setBusy(false)
  }
  const applyAll = async () => { const n = await applyTo(mine); if (!n) showToast('이미 다 정리돼 있어요') }
  const addAlias = v => setEdit(e => ({ ...e, aliases: [...new Set([...(e.aliases || []), v])] }))

  return (
    <div className="tagsort">
      <button className="tagsort-head" onClick={() => setOpen(o => !o)}>
        <b>영어·일본어 이름과 줄임말까지 묶기 (선택)</b><span className="t-caption">JJBA·JOJO·죠기묘처럼 다르게 적은 이름을 한 묶음으로 만들어요. 공개 페이지에서는 보는 사람 언어로 보여요</span><span style={{ marginLeft: 'auto' }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && <div className="tagsort-rows">
        <div className="row wrap" style={{ margin: '8px 0 12px' }}>
          {FIELDS.map(([f, l]) => <button key={f} className={'chip' + (field === f ? ' on' : '')} onClick={() => { setField(f); setEdit(null) }}>{l}</button>)}
          <span className="spacer" />
          {missingDefaults.length > 0 && <button className="btn ghost sm" disabled={busy} onClick={loadDefaults}>기본 묶음 불러오기 ({missingDefaults.length}개)</button>}
          {mine.length > 0 && <button className="btn ghost sm" disabled={busy} onClick={applyAll}>모든 묶음 다시 적용</button>}
          <button className="btn sm" disabled={busy || !!edit} onClick={() => setEdit({ id: newGroupId(), field, ko: '', en: '', ja: '', aliases: [], isNew: true })}>+ 새 {fLabel} 묶음</button>
        </div>

        {edit && (
          <div className="ng-edit">
            <div className="ng-names">
              <label><span className="t-caption">한국어 풀네임 (그림에 저장되는 이름)</span><input className="input" value={edit.ko} onChange={e => setEdit({ ...edit, ko: e.target.value })} placeholder={'예: ' + EX[field][0]} autoFocus /></label>
              <label><span className="t-caption">English</span><input className="input" value={edit.en || ''} onChange={e => setEdit({ ...edit, en: e.target.value })} placeholder={EX[field][1]} /></label>
              <label><span className="t-caption">日本語</span><input className="input" value={edit.ja || ''} onChange={e => setEdit({ ...edit, ja: e.target.value })} placeholder={EX[field][2]} /></label>
            </div>
            <div className="t-caption" style={{ margin: '10px 0 4px' }}>같은 것으로 볼 해시태그·줄임말 (적고 Enter)</div>
            <TagInput value={edit.aliases || []} onChange={v => setEdit({ ...edit, aliases: v })} />
            {loose.length > 0 && <>
              <div className="t-caption" style={{ margin: '10px 0 4px' }}>내 그림에 있는 태그·이름 · 눌러서 이 묶음에 넣기</div>
              <div className="merge-pick">{loose.map(([v, n]) => <button key={v} className="chip sm" onClick={() => addAlias(v)}>{v} · {n}</button>)}</div>
            </>}
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              {!edit.isNew && <button className="btn ghost danger-line" disabled={busy} onClick={() => removeGroup(edit)} style={{ marginRight: 'auto' }}>묶음 지우기</button>}
              <button className="btn ghost" onClick={() => setEdit(null)}>취소</button>
              <button className="btn" disabled={busy || !edit.ko.trim()} onClick={saveEdit}>{busy ? '저장하는 중…' : `저장하고 그림 ${countOf(edit)}장에 적용`}</button>
            </div>
          </div>
        )}

        {mine.length === 0 && !edit ? <p className="t-caption">아직 {fLabel} 묶음이 없어요. "+ 새 {fLabel} 묶음"으로 만들거나 기본 묶음을 불러오세요.</p> : (
          <div className="ng-list">{mine.map(g => (
            <div key={g.id} className={'ng-card' + (edit?.id === g.id ? ' on' : '')}>
              <div style={{ minWidth: 0 }}>
                <b>{g.ko}</b>{(g.en || g.ja) && <span className="t-caption"> · {[g.en, g.ja].filter(Boolean).join(' · ')}</span>}
                <div className="merge-from" style={{ marginTop: 4 }}>{(g.aliases || []).map(t => <span key={t} className="tag">#{t}</span>)}</div>
              </div>
              <span className="t-caption">{countOf(g)}장</span>
              <button className="btn ghost sm" disabled={busy} onClick={() => setEdit({ ...g, aliases: [...(g.aliases || [])] })}>고치기</button>
            </div>
          ))}</div>
        )}
        <p className="t-caption" style={{ marginTop: 10 }}>해시태그를 보고 채워요. 내 화면은 한국어, 공개 페이지는 방문자 브라우저 언어(한국어·영어·일본어)로 보여요.</p>
      </div>}
    </div>
  )
}
