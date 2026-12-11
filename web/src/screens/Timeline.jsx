import React, { useMemo, useState } from 'react'
import { useApp, Img, VisBadge, Seg, Modal, Dropdown } from '../components.jsx'
import { groupKey, isUndecided, fromQuarter, years } from '../period.js'
import { go, sortArts } from '../nav.js'
import BulkInfo, { BulkVis } from '../BulkInfo.jsx'

const H = 170

export default function Timeline() {
  const { arts, save, showToast, openDetail, works, forms } = useApp()
  const [view, setView] = useState('all') // all | featured | private
  const [work, setWork] = useState('')
  const [form, setForm] = useState('')
  const [dir, setDir] = useState('desc')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [showF, setShowF] = useState(false) // 거르기 칸 펼치기
  const [divider, setDivider] = useState(false) // 시기 미정 그림 사이에 선 긋기
  const [cut, setCut] = useState(null)
  const [cutP, setCutP] = useState({ year: new Date().getFullYear(), q: 1 })
  const [pick, setPick] = useState(false) // 여러 장 선택 중
  const [sel, setSel] = useState(() => new Set())
  const [dlg, setDlg] = useState(null) // 'info' | 'vis' | 'del'
  const toggle = id => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const toggleAll = list => setSel(s => { const n = new Set(s); const all = list.every(a => n.has(a.id)); list.forEach(a => all ? n.delete(a.id) : n.add(a.id)); return n })
  const endPick = () => { setPick(false); setSel(new Set()); setDlg(null) }
  const startPick = () => { setPick(true); setDivider(false); setCut(null) }
  const nFilters = [work, form, from, to].filter(Boolean).length
  const clearFilters = () => { setWork(''); setForm(''); setFrom(''); setTo('') }

  const unsorted = useMemo(() => arts.filter(a => !a.work && !a.character && !(a.forms || []).length), [arts])
  const shown = useMemo(() => arts.filter(a => {
    if (view === 'all' && a.visibility === 'private') return false
    if (view === 'featured' && a.visibility !== 'featured') return false
    if (work && (a.work || '원작 미정') !== work) return false
    if (form && !(form === '형식 미정' ? !(a.forms || []).length : (a.forms || []).includes(form))) return false
    if (!isUndecided(a.period)) {
      if (from && a.period.year < Number(from)) return false
      if (to && a.period.year > Number(to)) return false
    }
    return true
  }), [arts, view, work, form, from, to])
  const selectWhere = (fn, label) => { const ids = shown.filter(fn).map(a => a.id); setSel(new Set(ids)); showToast(ids.length ? `${label} ${ids.length}장을 골랐어요` : `${label}이 없어요`) }

  const groups = useMemo(() => {
    const m = new Map()
    sortArts(shown.filter(a => !isUndecided(a.period)), dir).forEach(a => {
      const k = groupKey(a.period)
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(a)
    })
    return [...m.entries()]
  }, [shown, dir])

  const undec = useMemo(() => [...shown.filter(a => isUndecided(a.period))].sort((a, b) => a.createdAt - b.createdAt), [shown])
  const yearList = [...new Set(arts.filter(a => !isUndecided(a.period)).map(a => a.period.year))].sort()

  const applyCut = async () => {
    const ids = new Set(undec.slice(0, cut).map(a => a.id))
    await save(arts.map(a => ids.has(a.id) ? { ...a, period: fromQuarter(cutP.year, cutP.q) } : a))
    showToast(`${ids.size}장을 ${cutP.year}년 ${cutP.q}분기로 정했어요`); setCut(null)
  }
  const delSelected = async () => {
    const before = arts, n = sel.size
    try { await save(arts.filter(a => !sel.has(a.id))); endPick(); showToast(`${n}장을 삭제했어요`, () => save(before)) }
    catch (e) { showToast('삭제하지 못했어요. 잠시 뒤 다시 해주세요') }
  }

  if (!arts.length) return (
    <div className="page">
      <h1 className="t-title">타임라인</h1>
      <div className="empty" style={{ marginTop: 24 }}>
        <p className="em-title">첫 그림을 올려볼까요?</p>
        <p>그린 시기 순서대로 쌓이면, 내가 어떻게 그려 왔는지 한눈에 보여요.</p>
        <button className="btn" onClick={() => go('#/upload')}>그림 올리러 가기</button>
      </div>
    </div>
  )

  const Tile = ({ a }) => (
    <div className={'tile' + (a.visibility === 'private' ? ' private' : '') + (pick ? ' picking' : '') + (sel.has(a.id) ? ' picked' : '')} role="button" tabIndex={0} aria-pressed={pick ? sel.has(a.id) : undefined}
      onClick={() => pick ? toggle(a.id) : openDetail(a.id)} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick ? toggle(a.id) : openDetail(a.id))}>
      {pick && <span className="pick-box" aria-hidden="true">{sel.has(a.id) ? '✓' : ''}</span>}
      <Img id={a.id} alt="" style={{ height: H, width: Math.round(H * (a.w || 1) / (a.h || 1)), objectFit: 'cover', borderRadius: 6 }} />
      <div className="meta">{a.visibility !== 'public' && <VisBadge v={a.visibility} />}{a.period.status === 'estimated' && <span className="chip static est sm">시기 추정</span>}</div>
    </div>
  )

  return (
    <div className="page">
      <div className="page-head"><div><h1 className="t-title">타임라인</h1><div className="sub">올린 날이 아니라, 그린 시기 순서대로 보여줘요</div></div></div>
      {unsorted.length > 0 && !pick && (
        <div className="sort-line">
          <span>원작·캐릭터가 빈 그림 <b>{unsorted.length}장</b></span>
          <button className="btn ghost sm" onClick={() => go('#/sort')}>해시태그로 자동 채우기</button>
          <button className="btn ghost sm" onClick={() => go('#/sort/quick')}>한 장씩 빠르게 정리</button>
        </div>
      )}

      <div className="toolbar">
        <Seg value={view} onChange={setView} options={[['all', '공개한 그림'], ['featured', '대표작'], ['private', '나만 보기 포함']]} />
        <button type="button" className={'btn ghost sm' + (showF || nFilters ? ' active' : '')} aria-expanded={showF} onClick={() => setShowF(!showF)}>거르기{nFilters ? ` · ${nFilters}개 적용` : ''} <span aria-hidden="true">{showF ? '▴' : '▾'}</span></button>
        <Seg value={dir} onChange={setDir} options={[['desc', '최신순'], ['asc', '오래된순']]} />
        <span className="spacer" />
        {pick
          ? <button type="button" className="btn sm" onClick={endPick}>선택 끝내기</button>
          : <button type="button" className="btn ghost sm" onClick={startPick}>여러 장 선택</button>}
        <Dropdown label="더보기" align="right" items={[
          undec.length > 0 && { label: `시기 미정 그림 ${undec.length}장 보기`, hint: '맨 아래로 이동해요', onClick: () => document.getElementById('undec')?.scrollIntoView({ behavior: 'smooth' }) },
          undec.length > 1 && { label: divider ? '선 긋기 그만하기' : '시기 미정 그림에 선 그어 시기 정하기', hint: '선 앞의 그림을 한 번에 같은 시기로 정해요', onClick: () => { setDivider(!divider); setCut(null); endPick(); document.getElementById('undec')?.scrollIntoView({ behavior: 'smooth' }) } },
          { label: '그림 정리하기', hint: '원작·캐릭터·형식 넣기', onClick: () => go('#/sort') },
        ]} />
      </div>
      {showF && (
        <div className="filter-panel">
          <label><span className="t-caption">원작</span><select className="select" value={work} onChange={e => setWork(e.target.value)}><option value="">전체</option>{works.map(w => <option key={w}>{w}</option>)}<option>원작 미정</option></select></label>
          <label><span className="t-caption">형식</span><select className="select" value={form} onChange={e => setForm(e.target.value)}><option value="">전체</option>{(forms || []).map(f => <option key={f}>{f}</option>)}<option>형식 미정</option></select></label>
          <label><span className="t-caption">언제부터</span><select className="select" value={from} onChange={e => setFrom(e.target.value)}><option value="">처음부터</option>{yearList.map(y => <option key={y} value={y}>{y}년부터</option>)}</select></label>
          <label><span className="t-caption">언제까지</span><select className="select" value={to} onChange={e => setTo(e.target.value)}><option value="">지금까지</option>{yearList.map(y => <option key={y} value={y}>{y}년까지</option>)}</select></label>
          {nFilters > 0 && <button type="button" className="btn link sm" onClick={clearFilters}>조건 모두 지우기</button>}
        </div>
      )}

      {groups.length === 0 && <div className="empty">조건에 맞는 그림이 없어요.{nFilters > 0 && <> <button className="btn link" onClick={clearFilters}>조건 지우기</button></>}</div>}
      {groups.map(([k, list]) => {
        const [y, q] = k.split('-')
        const approx = list.every(a => a.period.kind === 'quarter')
        return (
          <div className="tl-row" key={k}>
            <div className="tl-axis"><div className="y">{y}</div><div className="q">{q}분기{approx ? ' · 대략' : ''}</div><div className="t-caption">{list.length}장</div>{pick && <button className="btn link sm" style={{ padding: 0, marginTop: 4 }} onClick={() => toggleAll(list)}>{list.every(a => sel.has(a.id)) ? '이 분기 선택 해제' : '이 분기 모두 선택'}</button>}</div>
            <div className="tl-strip">{list.map(a => <Tile key={a.id} a={a} />)}</div>
          </div>
        )
      })}

      <div className="undec" id="undec">
        <div className="row"><b className="t-heading">시기 미정</b><span className="sub">{undec.length}장 · 그린 시기를 모르는 그림이에요</span></div>
        {divider && <p className="t-caption" style={{ margin: '8px 0 0' }}>그림 사이의 빈칸을 누르면 선이 그어져요. 선 앞쪽 그림을 한 번에 같은 시기로 정할 수 있어요. (올린 순서대로 놓여 있어요)</p>}
        {undec.length === 0 ? <p className="t-caption">시기 미정 그림이 없어요.</p> : (
          <div className="tl-strip" style={{ marginTop: 14 }}>
            {undec.map((a, i) => (
              <React.Fragment key={a.id}>
                <Tile a={a} />
                {divider && i < undec.length - 1 && <div className={'gap' + (cut === i + 1 ? ' on' : '')} onClick={() => setCut(i + 1)} title="여기에 선 긋기" />}
              </React.Fragment>
            ))}
          </div>
        )}
        {divider && cut && (
          <div className="divider-bar">
            <b>선 앞 {cut}장을</b>
            <select className="select" value={cutP.year} onChange={e => setCutP({ ...cutP, year: e.target.value })}>{years().map(y => <option key={y} value={y}>{y}년</option>)}</select>
            <select className="select" value={cutP.q} onChange={e => setCutP({ ...cutP, q: e.target.value })}>{[1, 2, 3, 4].map(q => <option key={q} value={q}>{q}분기</option>)}</select>
            <button className="btn" onClick={applyCut}>이 시기로 정하기</button>
            <button className="btn link" style={{ color: '#fff' }} onClick={() => setCut(null)}>선 지우기</button>
          </div>
        )}
      </div>

      {pick && (
        <div className="pick-bar">
          <b>{sel.size}장 선택됨</b>
          <Dropdown label="한꺼번에 고르기" className="btn ghost sm" up items={[
            { label: '지금 보이는 그림 모두', onClick: () => selectWhere(() => true, '보이는 그림') },
            { label: '원작이 빈 그림', onClick: () => selectWhere(a => !a.work, '원작이 빈 그림') },
            { label: '캐릭터가 빈 그림', onClick: () => selectWhere(a => !a.character, '캐릭터가 빈 그림') },
            { label: '아무 정보도 없는 그림', onClick: () => selectWhere(a => !a.work && !a.character && !(a.forms || []).length, '아무 정보도 없는 그림') },
            sel.size > 0 && { label: '선택 모두 해제', onClick: () => setSel(new Set()) },
          ]} />
          <span className="spacer" />
          <button className="btn sm inv" disabled={!sel.size} onClick={() => setDlg('info')}>정보 넣기</button>
          <button className="btn ghost sm" disabled={!sel.size} onClick={() => setDlg('vis')}>공개 범위 바꾸기</button>
          <Dropdown label="더보기" className="btn ghost sm" up align="right" items={[
            { label: sel.size ? `선택한 ${sel.size}장 삭제` : '선택한 그림 삭제', danger: true, disabled: !sel.size, onClick: () => setDlg('del') },
          ]} />
        </div>
      )}
      {dlg === 'info' && <BulkInfo ids={[...sel]} onClose={() => setDlg(null)} onDone={() => setSel(new Set())} />}
      {dlg === 'vis' && <BulkVis ids={[...sel]} onClose={() => setDlg(null)} onDone={() => setSel(new Set())} />}
      {dlg === 'del' && (
        <Modal title={`선택한 ${sel.size}장을 삭제할까요?`} onClose={() => setDlg(null)} width={440}>
          <p style={{ marginTop: 0 }}>내 아카이브와 공개 페이지에서 사라져요. 삭제 바로 뒤에는 화면 아래 [되돌리기]로 살릴 수 있어요.</p>
          <div className="thumbs" style={{ display: 'flex', gap: 4, flexWrap: 'wrap', maxHeight: 160, overflow: 'auto' }}>{arts.filter(a => sel.has(a.id)).slice(0, 40).map(a => <Img key={a.id} id={a.id} style={{ height: 48, width: 48, objectFit: 'cover', borderRadius: 4 }} />)}</div>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}><button className="btn ghost" onClick={() => setDlg(null)}>취소</button><button className="btn danger" onClick={delSelected}>{sel.size}장 삭제</button></div>
        </Modal>
      )}
    </div>
  )
}
