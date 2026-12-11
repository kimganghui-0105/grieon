import React, { useState } from 'react'
import { Modal, useApp } from './components.jsx'
import { addChar, addValue, DEFAULT_FORMS } from './names.js'
import { inferWork } from './stats.js'

// 고른 그림 여러 장에 원작·캐릭터·형식을 한 번에 넣기
export default function BulkInfo({ ids, onClose, onDone }) {
  const { arts, save, showToast, works, characters, charWork, forms } = useApp()
  const [w, setW] = useState('')
  const [c, setC] = useState('')
  const [f, setF] = useState('')
  const n = ids.length
  const ok = w.trim() || c.trim() || f.trim()
  const formList = [...new Set([...DEFAULT_FORMS, ...(forms || [])])]
  const apply = async () => {
    const W = w.trim(), C = c.trim(), F = f.trim(), sel = new Set(ids), before = arts
    if (!W && !C && !F) return
    await save(arts.map(a => {
      if (!sel.has(a.id)) return a
      let x = { ...a }
      if (W) x.work = W
      if (C) x.character = addChar(x.character, C)
      if (!x.work && C) { const iw = inferWork(charWork, x.character); if (iw) x.work = iw }
      if (F) x = { ...x, ...addValue(x, 'form', F) }
      return x
    }))
    showToast(`${n}장에 ${[W && '원작 ' + W, C && '캐릭터 ' + C, F && '형식 ' + F].filter(Boolean).join(', ')}을(를) 넣었어요`, () => save(before))
    onDone?.(); onClose()
  }
  const Quick = ({ list, value, set }) => list.length > 0 && (
    <div className="merge-pick" style={{ marginTop: 6 }}>
      {list.map(v => <button type="button" key={v} className={'chip sm' + (value === v ? ' on' : '')} onClick={() => set(value === v ? '' : v)}>{v}</button>)}
    </div>
  )
  return (
    <Modal title={`고른 그림 ${n}장에 정보 넣기`} onClose={onClose} width={460}>
      <p className="t-caption" style={{ marginTop: 0 }}>적은 칸만 바뀌어요. 비워 둔 칸은 그대로예요. 캐릭터와 형식은 원래 값에 더해져요.</p>
      <div className="field"><label htmlFor="bi-w">원작</label>
        <input id="bi-w" className="input" list="bi-works" value={w} onChange={e => setW(e.target.value)} placeholder="예: 작품 이름 · 내 캐릭터면 오리지널" autoFocus />
        <datalist id="bi-works">{works.map(x => <option key={x} value={x} />)}</datalist>
        <Quick list={['오리지널', ...works.filter(x => x !== '오리지널').slice(0, 6)]} value={w} set={setW} />
      </div>
      <div className="field"><label htmlFor="bi-c">캐릭터</label>
        <input id="bi-c" className="input" list="bi-chars" value={c} onChange={e => setC(e.target.value)} placeholder="예: 캐릭터 이름" />
        <datalist id="bi-chars">{(characters || []).map(x => <option key={x} value={x} />)}</datalist>
        <Quick list={(characters || []).slice(0, 8)} value={c} set={setC} />
        <span className="t-caption">원작을 비워 두면, 이 캐릭터에 전에 넣은 원작이 자동으로 들어가요.</span>
      </div>
      <div className="field"><label htmlFor="bi-f">형식</label>
        <input id="bi-f" className="input" list="bi-forms" value={f} onChange={e => setF(e.target.value)} placeholder="예: 크로키, 낙서, SD" />
        <datalist id="bi-forms">{formList.map(x => <option key={x} value={x} />)}</datalist>
        <Quick list={['연습', '낙서', '크로키', '러프', '팬아트']} value={f} set={setF} />
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
        <button className="btn ghost" onClick={onClose}>취소</button>
        <button className="btn" disabled={!ok} onClick={apply}>{n}장에 넣기</button>
      </div>
    </Modal>
  )
}

const VIS_OPTS = [
  ['featured', '대표작으로', '공개 페이지 맨 위에 크게 보여요'],
  ['public', '전체 공개로', '공개 페이지에 보여요'],
  ['private', '나만 보기로', '나만 볼 수 있어요. 공개 페이지와 데모에는 안 보여요'],
]

// 고른 그림 여러 장의 공개 범위를 한 번에 바꾸기
export function BulkVis({ ids, onClose, onDone }) {
  const { arts, save, showToast } = useApp()
  const n = ids.length
  const apply = async v => {
    const sel = new Set(ids), before = arts
    await save(arts.map(a => sel.has(a.id) ? { ...a, visibility: v } : a))
    showToast(`${n}장을 ${VIS_OPTS.find(o => o[0] === v)[1]} 바꿨어요`, () => save(before))
    onDone?.(); onClose()
  }
  return (
    <Modal title={`고른 그림 ${n}장의 공개 범위 바꾸기`} onClose={onClose} width={440}>
      <div className="vis-opts">
        {VIS_OPTS.map(([v, t, d]) => (
          <button key={v} type="button" className="vis-opt" onClick={() => apply(v)}><b>{t} 바꾸기</b><span className="t-caption">{d}</span></button>
        ))}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}><button className="btn ghost" onClick={onClose}>취소</button></div>
    </Modal>
  )
}
