import React, { useEffect, useMemo, useState } from 'react'
import { useApp, Img, Modal } from './components.jsx'
import { imageUrl } from './store.js'
import { DEFAULT_FORMS, FIELDS, fieldLabel, valuesOf, addValue, hasValue, groupOf, keysOf, norm } from './names.js'

// 자동으로 채우기 (추천 → 확인 → 적용)
// ① 계산: 그림 색으로 흑백/채색, gif면 움짤        (무료, AI 아님)
// ② 글:   해시태그·제목·설명에서 이름 묶음 찾기       (무료, AI 아님)
// ③ AI:   그림을 보고 원작·캐릭터·형식 추천          (AI 키가 연결됐을 때만, 사용자가 켰을 때만)
// 추천은 바로 저장하지 않고, 사용자가 고른 것만 적용해요.

const SRC = { calc: '색', text: '태그·글', ai: 'AI' }

async function loadBitmap(id) {
  const url = await imageUrl(id)
  const r = await fetch(url, { credentials: 'include' })
  const blob = await r.blob()
  return { blob, bmp: await createImageBitmap(blob) }
}

// 그림 색 보기: 채도가 거의 없으면 흑백
function colorKind(bmp) {
  const c = document.createElement('canvas'); c.width = 48; c.height = 48
  const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, 48, 48); g.drawImage(bmp, 0, 0, 48, 48)
  const d = g.getImageData(0, 0, 48, 48).data; let colorful = 0
  for (let i = 0; i < d.length; i += 4) { const ch = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); if (ch > 40) colorful++ }
  const n = d.length / 4
  // 색이 뚜렷한 점이 2% 미만이면 흑백 (회색·세피아처럼 한 가지 톤으로 칠한 그림도 흑백으로 봐요)
  return colorful / n < 0.02 ? '흑백' : '채색'
}

// AI에 보낼 작은 JPEG (긴 쪽 768px)
function smallJpeg(bmp) {
  const k = Math.min(1, 768 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.82).split(',')[1]
}

export default function AutoFill({ ids, onClose }) {
  const { arts, save, showToast, user, works, characters, forms } = useApp()
  const groups = user?.nameGroups || []
  const [scope, setScope] = useState(ids?.length ? 'picked' : 'empty')
  const [useCalc, setUseCalc] = useState(true)
  const [useText, setUseText] = useState(true)
  const [useAi, setUseAi] = useState(false)
  const [ai, setAi] = useState(null) // { enabled }
  const [phase, setPhase] = useState('setup') // setup | run | review
  const [prog, setProg] = useState({ done: 0, total: 0, err: '' })
  const [rows, setRows] = useState([]) // [{ a, sug: [{ field, value, src, on }] }]

  useEffect(() => { fetch('/api/ai/status', { credentials: 'include' }).then(r => r.json()).then(setAi).catch(() => setAi({ enabled: false })) }, [])

  const targets = useMemo(() => {
    if (scope === 'picked') return arts.filter(a => ids?.includes(a.id))
    if (scope === 'empty') return arts.filter(a => !a.character || !(a.forms || []).length || !a.work)
    return arts
  }, [arts, scope, ids])

  // 이름을 이 사람이 쓰는 이름(묶음 풀네임)으로 맞추기
  const canon = (field, v) => groupOf(field, v, groups)?.ko || v

  const textSuggest = a => {
    const out = []
    const text = norm([a.title, a.desc, ...(a.tags || [])].join(' '))
    groups.forEach(g => {
      const hitTag = (a.tags || []).some(t => keysOf(g).has(norm(t)))
      const hitText = [...keysOf(g)].some(k => k.length >= 3 && text.includes(k))
      if (hitTag || hitText) out.push({ field: g.field, value: g.ko })
    })
    return out
  }

  const run = async () => {
    setPhase('run'); window.__autofillStop = false
    const list = targets, res = []
    setProg({ done: 0, total: list.length, err: '' })
    const known = { works: [...new Set([...groups.filter(g => g.field === 'work').map(g => g.ko), ...works])], characters: [...new Set([...groups.filter(g => g.field === 'character').map(g => g.ko), ...characters])], forms: [...new Set([...DEFAULT_FORMS, ...(forms || [])])] }
    let aiErr = ''
    for (let i = 0; i < list.length; i++) {
      if (window.__autofillStop) break
      const a = list[i], sug = []
      const push = (field, value, src) => {
        if (!value) return
        const v = canon(field, value)
        if (field === 'work' && a.work) return // 원작은 비어 있을 때만
        if (hasValue(a, field, v) || sug.some(s => s.field === field && norm(s.value) === norm(v))) return
        sug.push({ field, value: v, src, on: true })
      }
      try {
        if (useText) textSuggest(a).forEach(s => push(s.field, s.value, 'text'))
        if (useCalc || (useAi && ai?.enabled)) {
          const { blob, bmp } = await loadBitmap(a.id)
          if (useCalc) { if (blob.type === 'image/gif') push('form', '움짤', 'calc'); push('form', colorKind(bmp), 'calc') }
          if (useAi && ai?.enabled && !aiErr) {
            const r = await fetch('/api/ai/suggest', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: smallJpeg(bmp), known }) })
            const j = await r.json().catch(() => ({}))
            if (!r.ok) aiErr = j.error || 'AI 추천을 받지 못했어요'
            else {
              const low = j.confidence < 0.5
              if (j.work) push('work', j.work, 'ai')
              ;(j.characters || []).forEach(c => push('character', c, 'ai'))
              ;(j.forms || []).forEach(f => push('form', f, 'ai'))
              if (low) sug.filter(s => s.src === 'ai' && s.field !== 'form').forEach(s => { s.on = false; s.low = true })
            }
          }
          bmp.close?.()
        }
      } catch (e) { console.error(e) }
      if (sug.length) res.push({ a, sug })
      setProg({ done: i + 1, total: list.length, err: aiErr })
      if (i % 5 === 4 || i === list.length - 1) setRows([...res])
    }
    window.__autofillStop = false
    setRows(res); setPhase('review')
  }

  const toggle = (ri, si) => setRows(rs => rs.map((r, i) => i !== ri ? r : { ...r, sug: r.sug.map((s, j) => j !== si ? s : { ...s, on: !s.on }) }))
  const setAll = (on, src) => setRows(rs => rs.map(r => ({ ...r, sug: r.sug.map(s => (!src || s.src === src) ? { ...s, on } : s) })))
  const chosen = rows.reduce((n, r) => n + r.sug.filter(s => s.on).length, 0)

  const apply = async () => {
    const before = arts, map = new Map(rows.map(r => [r.a.id, r.sug.filter(s => s.on)]))
    let n = 0
    const next = arts.map(a => {
      const ss = map.get(a.id); if (!ss?.length) return a
      let cur = a
      ss.forEach(s => { cur = { ...cur, ...addValue(cur, s.field, s.value) } })
      n++; return cur
    })
    await save(next)
    showToast(`${n}장에 추천 ${chosen}개를 넣었어요`, () => save(before)); onClose()
  }

  return (
    <Modal title="해시태그·색으로 추천 받기" onClose={() => { window.__autofillStop = true; onClose() }} width={760}>
      {phase === 'setup' && <>
        <p style={{ marginTop: 0 }}>그림의 해시태그와 색을 보고 원작·캐릭터·형식을 <b>추천</b>해요. 바로 저장하지 않아요. 맞는 추천만 골라서 넣을 수 있어요.</p>
        <div className="field"><label>어떤 그림을</label>
          <div className="row wrap">
            {ids?.length > 0 && <button className={'chip' + (scope === 'picked' ? ' on' : '')} onClick={() => setScope('picked')}>고른 그림 {ids.length}장</button>}
            <button className={'chip' + (scope === 'empty' ? ' on' : '')} onClick={() => setScope('empty')}>빈칸이 있는 그림 {arts.filter(a => !a.character || !(a.forms || []).length || !a.work).length}장</button>
            <button className={'chip' + (scope === 'all' ? ' on' : '')} onClick={() => setScope('all')}>전체 {arts.length}장</button>
          </div>
        </div>
        <div className="field"><label>어떻게 찾을까</label>
          <label className="check"><input type="checkbox" checked={useCalc} onChange={e => setUseCalc(e.target.checked)} /> <span><b>그림 색 보기</b> · 흑백인지 채색인지 구분해요. gif는 움짤로 넣어요</span></label>
          <label className="check"><input type="checkbox" checked={useText} onChange={e => setUseText(e.target.checked)} /> <span><b>해시태그와 글 읽기</b> · 글에 적힌 원작·캐릭터·형식 이름을 찾아요</span></label>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn ghost" onClick={onClose}>취소</button><button className="btn" disabled={!targets.length || (!useCalc && !useText && !useAi)} onClick={run}>{targets.length}장 추천 받기</button></div>
      </>}

      {phase === 'run' && <>
        <p style={{ marginTop: 0 }}>그림을 살펴보는 중이에요… {prog.done} / {prog.total}장</p>
        <div className="af-bar"><span style={{ width: `${prog.total ? (prog.done / prog.total) * 100 : 0}%` }} /></div>
        {prog.err && <p className="t-caption err-text">{prog.err}</p>}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}><button className="btn ghost" onClick={() => { window.__autofillStop = true }}>여기까지만 보기</button></div>
      </>}

      {phase === 'review' && <>
        {prog.err && <p className="t-caption err-text" style={{ marginTop: 0 }}>{prog.err}</p>}
        {rows.length === 0 ? <p>새로 추천할 게 없었어요. 이미 다 채워져 있거나, 찾을 단서가 없는 그림이에요.</p> : <>
          <p className="t-caption" style={{ marginTop: 0 }}>{rows.length}장에 추천 {rows.reduce((n, r) => n + r.sug.length, 0)}개 · 추천을 눌러서 켜고 끌 수 있어요. 켜진 것(검은색)만 들어가요.</p>
          <div className="row wrap" style={{ marginBottom: 8 }}>
            <button className="chip sm" onClick={() => setAll(true)}>전부 켜기</button>
            <button className="chip sm" onClick={() => setAll(false)}>전부 끄기</button>
            
          </div>
          <div className="af-list">{rows.map((r, ri) => (
            <div className="af-row" key={r.a.id}>
              <Img id={r.a.id} style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 6 }} />
              <div className="af-sug">
                <div className="t-micro" style={{ marginBottom: 4 }}>{[r.a.work, r.a.character].filter(Boolean).join(' · ') || '아무것도 없음'}</div>
                {r.sug.map((s, si) => <button key={si} className={'chip sm af-chip' + (s.on ? ' on' : '') + (s.low ? ' low' : '')} onClick={() => toggle(ri, si)}>{fieldLabel(s.field)} · {s.value} <span className="af-src">{SRC[s.src]}{s.low ? '?' : ''}</span></button>)}
              </div>
            </div>
          ))}</div>
        </>}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}><button className="btn ghost" onClick={onClose}>닫기</button>{rows.length > 0 && <button className="btn" disabled={!chosen} onClick={apply}>고른 추천 {chosen}개 넣기</button>}</div>
      </>}
    </Modal>
  )
}
