import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useApp, Img } from './components.jsx'
import { addValue, charsOf } from './names.js'
import { inferWork } from './stats.js'
import { findSpread, applySpread, groupsFor, SpreadPrompt } from './Spread.jsx'

// 한 장씩 빠르게 정리: 그림을 크게 보여주고, 캐릭터 버튼(키보드 1~9)을 누르면 바로 다음 그림으로
const FORMS = ['낙서', '연습', '크로키', '오리지널']

export default function QuickSort({ onClose }) {
  const ctx = useApp()
  const { arts, save, user, charWork } = ctx
  const empty = a => !a.work && !a.character && !(a.forms || []).length
  const [queue] = useState(() => arts.filter(empty).sort((a, b) => b.createdAt - a.createdAt).map(a => a.id))
  const [i, setI] = useState(0)
  const [recent, setRecent] = useState([])
  const [text, setText] = useState('')
  const [sp, setSp] = useState(null)
  const [done, setDone] = useState(0)
  const inputRef = useRef(null)
  const cur = arts.find(a => a.id === queue[i])

  // 자주 쓴 캐릭터 (방금 쓴 캐릭터가 앞에)
  const options = useMemo(() => {
    const m = new Map(); arts.forEach(a => charsOf(a).forEach(c => m.set(c, (m.get(c) || 0) + 1)))
    const top = [...m.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)
    return [...new Set([...recent, ...top])].slice(0, 9)
  }, [arts, recent])

  // 다음 그림: 그새 다른 방법으로 채워진 그림은 건너뜀
  const next = (from = i) => {
    let j = from + 1
    while (j < queue.length) { const a = arts.find(x => x.id === queue[j]); if (a && empty(a)) break; j++ }
    setI(j); setText('')
  }
  const prev = () => { if (i > 0) { setI(i - 1); setText(''); setSp(null) } }

  const put = async (fn, rememberChar) => {
    if (!cur) return
    const a = cur, x = fn(a)
    const list = arts.map(y => y.id === a.id ? x : y)
    await save(list)
    if (rememberChar) setRecent(r => [rememberChar, ...r.filter(c => c !== rememberChar)].slice(0, 5))
    setDone(n => n + 1)
    setSp(findSpread(list, a, x, groupsFor(user)))
    next()
  }
  const giveChar = c => put(a => {
    let x = { ...a, ...addValue(a, 'character', c) }
    if (!x.work) { const w = inferWork(charWork, x.character); if (w) x.work = w }
    return x
  }, c)
  const giveForm = f => put(a => ({ ...a, ...addValue(a, 'form', f), ...(f === '오리지널' && !a.work ? { work: '오리지널' } : {}) }))

  useEffect(() => {
    const k = e => {
      if (e.target.tagName === 'INPUT') { if (e.key === 'Escape') e.target.blur(); return }
      if (e.key === 'Escape') onClose()
      else if (/^[1-9]$/.test(e.key) && options[Number(e.key) - 1]) giveChar(options[Number(e.key) - 1])
      else if (e.key === 'ArrowRight') { setSp(null); next() }
      else if (e.key === 'ArrowLeft') prev()
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })

  const total = queue.length
  return (
    <div className="qs" role="dialog" aria-label="한 장씩 빠르게 정리">
      <div className="qs-head">
        <b>한 장씩 빠르게 정리</b>
        <span className="t-caption">{Math.min(i + 1, total)} / {total}장 · 정리한 그림 {done}장</span>
        <span className="spacer" />
        <button className="btn ghost sm" onClick={onClose}>끝내기</button>
      </div>
      <div className="af-bar qs-bar"><span style={{ width: `${total ? (Math.min(i, total) / total) * 100 : 100}%` }} /></div>
      {!cur ? (
        <div className="qs-done">
          <p className="em-title">{total ? '다 봤어요!' : '정리할 그림이 없어요'}</p>
          <p className="t-caption">{done ? `${done}장을 정리했어요. 건너뛴 그림은 다음에 다시 나와요.` : '아무 정보도 없는 그림이 없어요.'}</p>
          <SpreadPrompt sp={sp} inline onYes={async () => { await applySpread(sp, ctx); setSp(null) }} onNo={() => setSp(null)} />
          <button className="btn" onClick={onClose}>닫기</button>
        </div>
      ) : (
        <div className="qs-body">
          <div className="qs-img"><Img id={cur.id} alt="" /></div>
          <div className="qs-ctrl">
            <SpreadPrompt sp={sp} inline onYes={async () => { await applySpread(sp, ctx); setSp(null) }} onNo={() => setSp(null)} />
            {(cur.tags || []).length > 0 && <div className="tags-line qs-tags">{cur.tags.slice(0, 8).map(t => <span key={t}>#{t}</span>)}</div>}
            <div className="t-caption" style={{ marginBottom: 6 }}>누구를 그렸나요? (키보드 숫자로도 고를 수 있어요)</div>
            <div className="qs-chars">
              {options.map((c, k) => <button key={c} className="qs-char" onClick={() => giveChar(c)}><span className="qs-key">{k + 1}</span><span>{c}</span>{charWork?.get(c) && <span className="t-micro">{charWork.get(c)}</span>}</button>)}
            </div>
            <form className="row" style={{ marginTop: 8 }} onSubmit={e => { e.preventDefault(); const v = text.trim(); if (v) giveChar(v) }}>
              <input ref={inputRef} className="input" list="qs-list" value={text} onChange={e => setText(e.target.value)} placeholder="목록에 없으면 이름을 적고 Enter" />
              <datalist id="qs-list">{[...new Set(arts.flatMap(a => charsOf(a)))].map(c => <option key={c} value={c} />)}</datalist>
            </form>
            <div className="t-caption" style={{ margin: '14px 0 6px' }}>캐릭터가 없는 그림이면</div>
            <div className="row wrap">{FORMS.map(f => <button key={f} className="btn ghost sm" onClick={() => giveForm(f)}>{f}</button>)}</div>
            <div className="row qs-nav">
              <button className="btn ghost sm" disabled={i === 0} onClick={prev}>← 이전</button>
              <span className="spacer" />
              <button className="btn ghost sm" onClick={() => { setSp(null); next() }}>모르겠어요 · 건너뛰기 →</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
