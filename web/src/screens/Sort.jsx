import React, { useMemo, useState } from 'react'
import { useApp, Img } from '../components.jsx'
import { go } from '../nav.js'
import TagSorter from '../TagSorter.jsx'
import NameMerge from '../NameMerge.jsx'
import AutoFill from '../AutoFill.jsx'
import BulkInfo from '../BulkInfo.jsx'
import { addValue, norm, newGroupId } from '../names.js'
import { inferWork } from '../stats.js'
import QuickSort from '../QuickSort.jsx'
import { groupsFor, autoFillAll } from '../Spread.jsx'
import * as store from '../store.js'

// 그림 정리하기: 원작·캐릭터·형식을 채우는 기능을 한 화면에 순서대로 모음
const KINDS = [
  ['none', '아무 정보도 없는 그림', a => !a.work && !a.character && !(a.forms || []).length],
  ['work', '원작이 빈 그림', a => !a.work],
  ['char', '캐릭터가 빈 그림', a => !a.character],
]

export default function Sort() {
  const { arts, save, showToast, user, setUser, charWork } = useApp()
  const empty = KINDS[0][2]
  const left = useMemo(() => arts.filter(empty), [arts])
  const done = arts.length - left.length
  const [quick, setQuick] = useState(() => location.hash === '#/sort/quick')
  const auto = useMemo(() => autoFillAll(arts, groupsFor(user), charWork), [arts, user, charWork])
  const runAuto = async () => {
    const before = arts
    await save(auto.next); showToast(`해시태그를 보고 ${auto.n}장을 채웠어요. 틀린 건 그림을 눌러 고쳐주세요`, () => save(before))
  }

  // 2단계: 원작 이름 합치기
  const works = useMemo(() => {
    const m = new Map(); arts.forEach(a => a.work && m.set(a.work, (m.get(a.work) || 0) + 1))
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [arts])
  const [mSel, setMSel] = useState(() => new Set())
  const [mName, setMName] = useState('')
  const toggleM = w => setMSel(s => { const n = new Set(s); n.has(w) ? n.delete(w) : n.add(w); if (!mName && !s.has(w)) setMName(w); return n })
  const endMerge = () => { setMSel(new Set()); setMName('') }
  const doMerge = async () => {
    const name = mName.trim(); if (!name || mSel.size < 2) return
    const before = arts, n = arts.filter(a => mSel.has(a.work)).length
    await save(arts.map(a => mSel.has(a.work) ? { ...a, work: name } : a))
    if (user) {
      // 다음에 같은 이름이 들어와도 자동으로 합쳐지게 이름 묶음에도 저장
      const gs = user.nameGroups || [], others = [...mSel].filter(w => norm(w) !== norm(name))
      const g = gs.find(x => x.field === 'work' && norm(x.ko) === norm(name))
      const next = g ? gs.map(x => x === g ? { ...x, aliases: [...new Set([...(x.aliases || []), ...others])] } : x) : [...gs, { id: newGroupId(), field: 'work', ko: name, en: '', ja: '', aliases: others }]
      const r = await store.updateUser(user.id, { nameGroups: next }); if (r?.user) setUser(r.user)
    }
    showToast(`원작 ${mSel.size}개를 '${name}' 하나로 합쳤어요 · ${n}장`, () => save(before)); endMerge()
  }
  const toForm = async () => {
    const before = arts, n = arts.filter(a => mSel.has(a.work)).length
    await save(arts.map(a => mSel.has(a.work) ? { ...a, ...addValue(a, 'form', a.work), work: '' } : a))
    showToast(`${[...mSel].join(', ')}을(를) 원작에서 빼고 형식으로 옮겼어요 · ${n}장`, () => save(before)); endMerge()
  }

  // 3단계: 남은 그림 직접 정리
  const [kind, setKind] = useState('none')
  const fn = KINDS.find(k => k[0] === kind)[2]
  const list = useMemo(() => arts.filter(fn), [arts, kind])
  const [sel, setSel] = useState(() => new Set())
  const toggle = id => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const allOn = list.length > 0 && list.every(a => sel.has(a.id))
  const [info, setInfo] = useState(false)
  const [af, setAf] = useState(false)
  const canFill = arts.filter(a => !a.work && a.character && inferWork(charWork, a.character)).length
  const fillWorks = async () => {
    const before = arts; let n = 0
    const next = arts.map(a => { if (a.work || !a.character) return a; const w = inferWork(charWork, a.character); if (!w) return a; n++; return { ...a, work: w } })
    if (!n) return showToast('채울 수 있는 그림이 없어요')
    await save(next); showToast(`${n}장에 원작을 넣었어요`, () => save(before))
  }
  const onApply = async (ids, patch, msg) => { const before = arts; await save(arts.map(a => ids.includes(a.id) ? { ...a, ...(typeof patch === 'function' ? patch(a) : patch) } : a)); showToast(`${ids.length}장: ${msg || '정리했어요'}`, () => save(before)) }
  const onRemove = async (tag, ids) => { const before = arts; await save(arts.map(a => ids.includes(a.id) ? { ...a, tags: (a.tags || []).filter(t => t !== tag) } : a)); showToast(`${ids.length}장에서 #${tag} 태그를 지웠어요`, () => save(before)) }

  if (!arts.length) return <div className="page"><h1 className="t-title">그림 정리하기</h1><div className="empty" style={{ marginTop: 24 }}><p>아직 올린 그림이 없어요.</p><button className="btn" onClick={() => go('#/upload')}>그림 올리러 가기</button></div></div>

  return (
    <div className="page">
      <div className="page-head"><div><h1 className="t-title">그림 정리하기</h1><div className="sub">그림에 원작·캐릭터·형식을 넣으면 원작별·성장·결산 화면이 채워져요</div></div></div>

      <div className="sort-progress">
        <div><b>{arts.length}장 중 {done}장 정리됨</b>{left.length > 0 ? <span className="t-caption"> · 아무 정보도 없는 그림 {left.length}장 남음</span> : <span className="t-caption"> · 모두 정리됐어요</span>}</div>
        <div className="af-bar"><span style={{ width: `${arts.length ? (done / arts.length) * 100 : 0}%` }} /></div>
      </div>

      <div className="big-actions">
        <div className="big-action">
          <h2>해시태그로 자동 채우기</h2>
          <p className="t-caption" style={{ margin: 0 }}>그림에 붙은 해시태그(#JJBA, #키라요시카게 등)를 보고 원작·캐릭터·형식을 채워요. 틀린 건 나중에 그림을 눌러 고치면 돼요.</p>
          <button className="btn" disabled={!auto.n} onClick={runAuto}>{auto.n ? `${auto.n}장 자동으로 채우기` : '자동으로 채울 그림이 없어요'}</button>
        </div>
        <div className="big-action">
          <h2>한 장씩 빠르게 정리</h2>
          <p className="t-caption" style={{ margin: 0 }}>그림이 한 장씩 크게 나와요. 캐릭터(여러 명)·원작·형식을 고르고 저장하면 다음 그림으로 넘어가요.</p>
          <button className="btn ghost" disabled={!left.length} onClick={() => setQuick(true)}>{left.length ? `${left.length}장 정리 시작` : '정리할 그림이 없어요'}</button>
        </div>
      </div>

      <details className="more-ways">
        <summary>다른 방법으로 정리하기 (해시태그 목록 · 이름 합치기 · 여러 장 한꺼번에)</summary>
      <section className="step">
        <h2 className="step-h"><span className="step-n">1</span>해시태그로 한꺼번에 넣기</h2>
        <p className="t-caption step-d">같은 해시태그가 붙은 그림에 원작·캐릭터·형식을 한 번에 넣어요. 가장 빠른 방법이에요.</p>
        {arts.some(a => (a.tags || []).length) ? <TagSorter items={arts} groups={user?.nameGroups || []} defaultOpen title="해시태그 목록" onApply={onApply} onRemove={onRemove} /> : <p className="t-caption">해시태그가 있는 그림이 없어요. 2단계나 3단계로 넘어가세요.</p>}
      </section>

      <section className="step">
        <h2 className="step-h"><span className="step-n">2</span>같은 원작 이름 합치기</h2>
        <p className="t-caption step-d">"JOJO"와 "죠죠"처럼 같은 원작이 다른 이름으로 들어가 있으면, 2개 이상 골라서 하나로 합쳐요.</p>
        {works.length < 2 ? <p className="t-caption">합칠 원작이 없어요.</p> : <>
          <div className="merge-pick">{works.map(([w, n]) => <button key={w} type="button" className={'chip' + (mSel.has(w) ? ' on' : '')} aria-pressed={mSel.has(w)} onClick={() => toggleM(w)}>{w} · {n}장</button>)}</div>
          {mSel.size > 0 && <div className="merge-box">
            <label className="t-caption" htmlFor="m-name">합친 뒤 쓸 이름</label>
            <input id="m-name" className="input" value={mName} onChange={e => setMName(e.target.value)} />
            <div className="row wrap">
              <button className="btn sm" disabled={mSel.size < 2 || !mName.trim()} onClick={doMerge}>{mSel.size < 2 ? '2개 이상 고르세요' : `${mSel.size}개를 '${mName.trim()}'로 합치기`}</button>
              <button className="btn ghost sm" onClick={toForm}>원작이 아니에요 · 형식으로 옮기기</button>
              <button className="btn link sm" onClick={endMerge}>고른 것 취소</button>
            </div>
          </div>}
        </>}
        <div style={{ marginTop: 14 }}><NameMerge /></div>
      </section>

      <section className="step">
        <h2 className="step-h"><span className="step-n">3</span>남은 그림에 직접 넣기</h2>
        <p className="t-caption step-d">그림을 고르고 [정보 넣기]를 누르면, 고른 그림 전부에 같은 원작·캐릭터·형식이 들어가요.</p>
        <div className="row wrap" style={{ marginBottom: 12 }}>
          {KINDS.map(([k, t, f]) => <button key={k} type="button" className={'chip' + (kind === k ? ' on' : '')} onClick={() => { setKind(k); setSel(new Set()) }}>{t} {arts.filter(f).length}장</button>)}
        </div>
        {canFill > 0 && <div className="hint-box">
          <span>캐릭터는 있는데 원작이 빈 그림 {canFill}장은, 같은 캐릭터에 전에 넣은 원작으로 바로 채울 수 있어요.</span>
          <button className="btn ghost sm" onClick={fillWorks}>{canFill}장에 원작 채우기</button>
        </div>}
        {list.length === 0 ? <p className="t-caption">이 조건에 맞는 그림이 없어요.</p> : <>
          <div className="row wrap sort-actions">
            <button className="btn ghost sm" onClick={() => setSel(allOn ? new Set() : new Set(list.map(a => a.id)))}>{allOn ? '모두 선택 해제' : `${list.length}장 모두 선택`}</button>
            <span className="t-caption">{sel.size}장 골랐어요</span>
            <span className="spacer" />
            <button className="btn ghost sm" disabled={!sel.size} onClick={() => setAf(true)}>해시태그·색으로 추천 받기</button>
            <button className="btn sm" disabled={!sel.size} onClick={() => setInfo(true)}>{sel.size ? `${sel.size}장에 정보 넣기` : '정보 넣기'}</button>
          </div>
          <div className="sort-grid">
            {list.map(a => (
              <button key={a.id} type="button" className={'sort-cell' + (sel.has(a.id) ? ' on' : '')} aria-pressed={sel.has(a.id)} onClick={() => toggle(a.id)}>
                <Img id={a.id} alt="" />
                <span className="pick-box" aria-hidden="true">{sel.has(a.id) ? '✓' : ''}</span>
                {(a.work || a.character) && <span className="sort-cap">{[a.work, a.character].filter(Boolean).join(' · ')}</span>}
              </button>
            ))}
          </div>
        </>}
      </section>
      </details>
      {quick && <QuickSort onClose={() => { setQuick(false); if (location.hash === '#/sort/quick') history.replaceState(null, '', '#/sort') }} />}
      {info && <BulkInfo ids={[...sel]} onClose={() => setInfo(false)} onDone={() => setSel(new Set())} />}
      {af && <AutoFill ids={[...sel]} onClose={() => setAf(false)} />}
    </div>
  )
}
