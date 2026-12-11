import React, { useMemo, useState } from 'react'
import { groupOf, hasValue, addValue, removeValue, FIELDS, DEFAULT_GROUPS } from './names.js'

// 글에서 해시태그 뽑기: "#JJBA #키라_요시카게" → ['JJBA', '키라_요시카게']
export const tagsOf = text => [...new Set([...String(text || '').matchAll(/#([^\s#.,!?()\[\]{}"'“”‘’]+)/gu)].map(m => m[1]))]

// 해시태그별로 묶어서, 한 번에 원작 또는 캐릭터로 넣기
export default function TagSorter({ items, onApply, onRemove, title = '해시태그로 한 번에 정리하기', defaultOpen = true, groups = [] }) {
  const [showDone, setShowDone] = useState(false)
  const [open, setOpen] = useState(defaultOpen)
  const [names, setNames] = useState({})
  const [ask, setAsk] = useState(null) // 지우기 확인 중인 태그
  const [more, setMore] = useState(false)
  const rows = useMemo(() => {
    const m = new Map()
    items.forEach(a => (a.tags || []).forEach(t => m.set(t, [...(m.get(t) || []), a])))
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length)
  }, [items])
  const fullOf = t => { for (const gs of [groups, DEFAULT_GROUPS]) for (const [f] of FIELDS) { const g = groupOf(f, t, gs); if (g) return g.ko } return null }
  const nameOf = t => names[t] ?? fullOf(t) ?? t.replace(/_/g, ' ')
  // 이미 정리된 태그: 이 태그가 붙은 그림이 전부 원작(또는 캐릭터)으로 들어가 있으면 숨김
  //  - 태그 이름 그대로 들어간 경우, 또는 이 태그가 속한 이름 묶음의 풀네임으로 들어간 경우
  const isDone = (t, list) => {
    const nm = nameOf(t)
    if (FIELDS.some(([f]) => list.every(a => hasValue(a, f, nm)))) return true
    return FIELDS.some(([f]) => { const g = groupOf(f, t, groups); return g && list.every(a => hasValue(a, f, g.ko)) })
  }
  const done = rows.filter(([t, list]) => isDone(t, list))
  const todo = showDone ? rows : rows.filter(r => !done.includes(r))
  if (!rows.length) return null
  return (
    <div className="tagsort">
      <button className="tagsort-head" onClick={() => setOpen(o => !o)}>
        <b>{title}</b><span className="t-caption">정리할 해시태그 {rows.length - done.length}개{done.length ? ` · 정리 끝난 ${done.length}개는 숨겼어요` : ''} · 이름을 확인하고 [원작으로]·[캐릭터로]·[형식으로] 중 하나를 누르세요</span><span style={{ marginLeft: 'auto' }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && <div className="tagsort-rows">{done.length > 0 && <button className="btn link sm" style={{ padding: '6px 0' }} onClick={() => setShowDone(v => !v)}>{showDone ? '정리 끝난 태그 숨기기' : `정리 끝난 태그 ${done.length}개도 보기`}</button>}{todo.length === 0 && <p className="t-caption">모든 해시태그가 정리됐어요.</p>}{(more ? todo : todo.slice(0, 8)).map(([t, list]) => {
        const nm = nameOf(t)
        const cnt = Object.fromEntries(FIELDS.map(([f]) => [f, list.filter(a => hasValue(a, f, nm)).length]))
        return (
          <div className="tagsort-row" key={t}>
            <span className="tag">#{t}</span>
            <span className="t-caption">{list.length}장</span>
            <input className="input" value={nm} onChange={e => setNames(n => ({ ...n, [t]: e.target.value }))} aria-label={`#${t}을 넣을 이름`} />
            {FIELDS.map(([f, l]) => {
              const all = cnt[f] === list.length
              // 원작은 바꾸기, 캐릭터·형식은 추가(이미 다 들어가 있으면 빼기)
              const fn = f === 'work' ? () => ({ work: nm }) : all ? a => removeValue(a, f, nm) : a => addValue(a, f, nm)
              const msg = f === 'work' ? `원작 '${nm}'을(를) 넣었어요` : all ? `${l} '${nm}'을(를) 뺐어요` : `${l} '${nm}'을(를) 추가했어요 (원래 값은 그대로)`
              return <button key={f} className={'btn sm ' + (all ? '' : 'ghost')} onClick={() => onApply(list.map(a => a.id), fn, msg)}>{{ work: '원작으로', character: '캐릭터로', form: '형식으로', couple: 'CP로' }[f]}{cnt[f] ? ` (${cnt[f]}장 됨)` : ''}</button>
            })}
            {onRemove && (ask === t
              ? <button className="btn sm danger" onClick={() => { setAsk(null); onRemove(t, list.map(a => a.id)) }} onBlur={() => setAsk(null)} autoFocus>{list.length}장에서 지우기</button>
              : <button className="btn sm ghost tag-del" onClick={() => setAsk(t)} aria-label={`#${t} 태그 지우기`}>태그 지우기</button>)}
          </div>
        )
      })}{!more && todo.length > 8 && <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => setMore(true)}>나머지 해시태그 {todo.length - 8}개 더 보기</button>}</div>}
    </div>
  )
}

// 작품 하나의 해시태그: 칩마다 × 로 지우고, 칸에 적고 Enter로 추가
export function TagInput({ value = [], onChange, placeholder }) {
  const [text, setText] = useState('')
  const add = () => {
    const more = text.split(/[\s,]+/).map(t => t.replace(/^#+/, '')).filter(Boolean)
    if (more.length) onChange([...new Set([...value, ...more])])
    setText('')
  }
  return (
    <div className="taginput">
      {value.map(t => (
        <span key={t} className="tagchip">#{t}<button type="button" onClick={() => onChange(value.filter(x => x !== t))} aria-label={`#${t} 지우기`}>×</button></span>
      ))}
      <input value={text} placeholder={value.length ? '더 넣기' : (placeholder || '#JJBA #AOT 처럼 적고 Enter')} onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() }
          if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1))
        }} onBlur={add} />
    </div>
  )
}
