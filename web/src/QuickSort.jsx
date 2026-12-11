import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useApp, Img } from './components.jsx'
import { charsOf, joinChars } from './names.js'
import { inferWork } from './stats.js'
import { findSpread, applySpread, groupsFor, SpreadPrompt } from './Spread.jsx'

// 한 장씩 빠르게 정리: 그림을 크게 보여주고, 캐릭터(여러 명 가능)·원작·형식을 고른 뒤 '저장하고 다음'
// - 캐릭터 버튼(키보드 1~9)은 눌렀다 뗐다 하는 선택. 목록에 없는 이름·원작·형식은 직접 적어서 추가
const FORMS = ['낙서', '연습', '크로키', '오리지널']

export default function QuickSort({ onClose }) {
  const ctx = useApp()
  const { arts, save, user, charWork } = ctx
  const empty = a => !a.work && !a.character && !(a.forms || []).length
  const [queue] = useState(() => arts.filter(empty).sort((a, b) => b.createdAt - a.createdAt).map(a => a.id))
  const [i, setI] = useState(0)
  const [recent, setRecent] = useState([])
  const [sp, setSp] = useState(null)
  const [done, setDone] = useState(0)
  // 지금 그림에 고른 값 (저장 전)
  const [chars, setChars] = useState([])
  const [work, setWork] = useState('')
  const [workTouched, setWorkTouched] = useState(false)
  const [forms, setForms] = useState([])
  const [charText, setCharText] = useState('')
  const [formText, setFormText] = useState('')
  const cur = arts.find(a => a.id === queue[i])

  const reset = () => { setChars([]); setWork(''); setWorkTouched(false); setForms([]); setCharText(''); setFormText('') }

  // 자주 쓴 캐릭터 (방금 쓴 캐릭터가 앞에)
  const options = useMemo(() => {
    const m = new Map(); arts.forEach(a => charsOf(a).forEach(c => m.set(c, (m.get(c) || 0) + 1)))
    const top = [...m.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)
    return [...new Set([...recent, ...top])].slice(0, 9)
  }, [arts, recent])
  const allChars = useMemo(() => [...new Set(arts.flatMap(a => charsOf(a)))], [arts])
  const allWorks = useMemo(() => [...new Set(arts.map(a => a.work).filter(Boolean))], [arts])
  const formOptions = useMemo(() => [...new Set([...FORMS, ...arts.flatMap(a => a.forms || [])])], [arts])

  // 캐릭터를 고르면 원작을 자동으로 채워 줌 (직접 고친 뒤에는 그대로 둠)
  useEffect(() => {
    if (workTouched) return
    const w = chars.length ? inferWork(charWork || new Map(), joinChars(chars)) : ''
    setWork(w || (forms.includes('오리지널') ? '오리지널' : ''))
  }, [chars, forms, workTouched, charWork])

  const toggle = (list, set, v) => { v = String(v).trim(); if (!v) return; set(list.includes(v) ? list.filter(x => x !== v) : [...list, v]) }
  const addChar = v => { v = v.trim(); if (v && !chars.includes(v)) setChars([...chars, v]); setCharText('') }
  const addForm = v => { v = v.trim(); if (v && !forms.includes(v)) setForms([...forms, v]); setFormText('') }

  // 다음 그림: 그새 다른 방법으로 채워진 그림은 건너뜀
  const next = (from = i) => {
    let j = from + 1
    while (j < queue.length) { const a = arts.find(x => x.id === queue[j]); if (a && empty(a)) break; j++ }
    setI(j); reset()
  }
  const prev = () => { if (i > 0) { setI(i - 1); reset(); setSp(null) } }

  const picked = chars.length || forms.length || work.trim()
  const saveNext = async () => {
    if (!cur || !picked) return
    const a = cur
    const x = { ...a, character: joinChars([...charsOf(a), ...chars]), forms: [...new Set([...(a.forms || []), ...forms])], work: work.trim() || a.work || '' }
    const list = arts.map(y => y.id === a.id ? x : y)
    await save(list)
    if (chars.length) setRecent(r => [...chars, ...r.filter(c => !chars.includes(c))].slice(0, 5))
    setDone(n => n + 1)
    setSp(findSpread(list, a, x, groupsFor(user)))
    next()
  }

  useEffect(() => {
    const k = e => {
      if (e.target.tagName === 'INPUT') { if (e.key === 'Escape') e.target.blur(); return }
      if (e.key === 'Escape') onClose()
      else if (/^[1-9]$/.test(e.key) && options[Number(e.key) - 1]) toggle(chars, setChars, options[Number(e.key) - 1])
      else if (e.key === 'Enter') { e.preventDefault(); saveNext() }
      else if (e.key === 'ArrowRight') { setSp(null); next() }
      else if (e.key === 'ArrowLeft') prev()
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })

  const total = queue.length
  const extraChars = chars.filter(c => !options.includes(c))
  const extraForms = forms.filter(f => !formOptions.includes(f))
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

            <div className="qs-label">누구를 그렸나요? <span className="t-micro">여러 명 고를 수 있어요 · 키보드 1~9</span></div>
            <div className="qs-chars">
              {options.map((c, k) => <button key={c} className={'qs-char' + (chars.includes(c) ? ' on' : '')} aria-pressed={chars.includes(c)} onClick={() => toggle(chars, setChars, c)}><span className="qs-key">{k + 1}</span><span>{c}</span>{charWork?.get(c) && <span className="t-micro">{charWork.get(c)}</span>}</button>)}
              {extraChars.map(c => <button key={c} className="qs-char on" aria-pressed="true" onClick={() => toggle(chars, setChars, c)}><span className="qs-key">+</span><span>{c}</span><span className="t-micro">직접 추가 · 눌러서 빼기</span></button>)}
            </div>
            <form className="row" style={{ marginTop: 8 }} onSubmit={e => { e.preventDefault(); addChar(charText) }}>
              <input className="input" list="qs-list" value={charText} onChange={e => setCharText(e.target.value)} placeholder="목록에 없는 캐릭터는 이름을 적고 Enter" />
              <datalist id="qs-list">{allChars.map(c => <option key={c} value={c} />)}</datalist>
              <button className="btn ghost sm" type="submit" disabled={!charText.trim()}>추가</button>
            </form>

            <div className="qs-label">원작 <span className="t-micro">캐릭터를 고르면 자동으로 채워져요 · 직접 고쳐도 돼요</span></div>
            <input className="input" list="qs-works" value={work} onChange={e => { setWork(e.target.value); setWorkTouched(true) }} placeholder="예: 죠죠의 기묘한 모험 · 오리지널" />
            <datalist id="qs-works">{allWorks.map(w => <option key={w} value={w} />)}</datalist>

            <div className="qs-label">형식 <span className="t-micro">여러 개 고를 수 있어요</span></div>
            <div className="row wrap">
              {[...formOptions, ...extraForms].map(f => <button key={f} className={'chip' + (forms.includes(f) ? ' on' : '')} aria-pressed={forms.includes(f)} onClick={() => toggle(forms, setForms, f)}>{f}</button>)}
            </div>
            <form className="row" style={{ marginTop: 8 }} onSubmit={e => { e.preventDefault(); addForm(formText) }}>
              <input className="input" value={formText} onChange={e => setFormText(e.target.value)} placeholder="다른 형식은 적고 Enter (예: 만화, 움짤)" />
              <button className="btn ghost sm" type="submit" disabled={!formText.trim()}>추가</button>
            </form>

            <div className="row qs-nav">
              <button className="btn ghost sm" disabled={i === 0} onClick={prev}>← 이전</button>
              <button className="btn ghost sm" onClick={() => { setSp(null); next() }}>모르겠어요 · 건너뛰기</button>
              <span className="spacer" />
              <button className="btn" disabled={!picked} onClick={saveNext}>저장하고 다음 →</button>
            </div>
            <p className="t-micro" style={{ color: 'var(--sub)', marginTop: 6, textAlign: 'right' }}>입력칸 밖에서 Enter를 눌러도 저장돼요</p>
          </div>
        </div>
      )}
    </div>
  )
}
