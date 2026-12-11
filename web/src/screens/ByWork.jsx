import React, { useEffect, useMemo, useState } from 'react'
import { useApp, Img, Modal } from '../components.jsx'
import { isUndecided, label, groupKey } from '../period.js'
import { go, sortArts } from '../nav.js'
import GrowthCard from './GrowthCard.jsx'
import AliasEditor from '../AliasEditor.jsx'
import { charsOf, hasChar, patchOf } from '../names.js'

const W_NONE = '원작 미정'

export default function ByWork() {
  const { arts, openDetail, save, showToast } = useApp()
  const byWork = useMemo(() => {
    const m = new Map()
    arts.forEach(a => { const w = a.work || W_NONE; m.set(w, [...(m.get(w) || []), a]) })
    // 많이 그린 순, '원작 미정'은 맨 아래
    return [...m.entries()].sort((a, b) => (a[0] === W_NONE) - (b[0] === W_NONE) || b[1].length - a[1].length)
  }, [arts])
  const [work, setWork] = useState(null)
  const [ch, setCh] = useState(null)
  const [picked, setPicked] = useState([])
  const [card, setCard] = useState(false)
  const [sideOpen, setSideOpen] = useState(true) // 고른 원작의 캐릭터 목록 펼침
  const [allChars, setAllChars] = useState(false) // 캐릭터 8명 넘으면 더 보기
  const [compare, setCompare] = useState(false) // 비교할 그림 고르는 중
  const [alias, setAlias] = useState(null) // 다른 이름 묶기: { field, name }
  const [ren, setRen] = useState(null) // 이름 고치기: { kind: 'work'|'char', old, name }
  const doRename = async () => {
    const name = ren.name.trim(), old = ren.old; if (!name || name === old) return setRen(null)
    const before = arts; let n = 0
    const next = arts.map(a => {
      if (ren.kind === 'work') { if (a.work !== old) return a; n++; return { ...a, work: name } }
      if (!hasChar(a, old)) return a
      n++; return { ...a, ...patchOf('character', [...new Set(charsOf(a).map(c => c === old ? name : c))]) }
    })
    await save(next); showToast(`'${old}'을(를) '${name}'(으)로 바꿨어요 · ${n}장`, () => save(before))
    if (ren.kind === 'work') setWork(name); else setCh(name)
    setRen(null)
  }
  // 고른 원작을 기억해 둠: 그림 수가 바뀌어 목록 순서가 바뀌어도 보던 원작이 그대로 남게
  const curWork = work && byWork.some(([w]) => w === work) ? work : byWork[0]?.[0]
  useEffect(() => { if (curWork && work !== curWork) setWork(curWork) }, [curWork])
  const inWork = useMemo(() => (byWork.find(([w]) => w === curWork)?.[1]) || [], [byWork, curWork])
  const chars = useMemo(() => {
    const m = new Map(); inWork.forEach(a => charsOf(a).forEach(c => m.set(c, (m.get(c) || 0) + 1)))
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [inWork])
  // 고른 캐릭터 그림이 모두 지워지면 원작 전체 보기로 돌아감
  useEffect(() => { if (ch && !chars.some(([c]) => c === ch)) { setCh(null); setPicked([]) } }, [chars, ch])
  const list = ch ? inWork.filter(a => hasChar(a, ch)) : inWork

  // 평소에는 눌러서 크게 보기·정보 수정, 비교 모드에서는 비교할 그림 고르기
  const pick = a => {
    if (!compare) return openDetail(a.id)
    if (isUndecided(a.period)) return openDetail(a.id)
    setPicked(p => p.includes(a.id) ? p.filter(x => x !== a.id) : p.length >= 2 ? [p[1], a.id] : [...p, a.id])
  }
  const pickedArts = sortArts(arts.filter(a => picked.includes(a.id)), 'asc')

  // 캐릭터 선택 시: 연도별 열
  const byYear = useMemo(() => {
    const m = new Map()
    sortArts(list, 'asc').forEach(a => { const y = isUndecided(a.period) ? '시기 미정' : String(a.period.year); m.set(y, [...(m.get(y) || []), a]) })
    return [...m.entries()]
  }, [list])

  const groups = useMemo(() => {
    const m = new Map()
    sortArts(list.filter(a => !isUndecided(a.period)), 'desc').forEach(a => { const k = groupKey(a.period); m.set(k, [...(m.get(k) || []), a]) })
    return [...m.entries()]
  }, [list])

  if (!arts.length) return <div className="page"><h1 className="t-title">원작별 모아보기</h1><div className="empty" style={{ marginTop: 24 }}><p>아직 올린 그림이 없어요.</p><button className="btn" onClick={() => go('#/upload')}>그림 올리러 가기</button></div></div>

  return (
    <div className="page">
      <div className="page-head"><div><h1 className="t-title">원작별 모아보기</h1><div className="sub">원작과 캐릭터를 고르면, 그 그림만 그린 시기 순서로 모아 보여줘요</div></div></div>
      {(byWork.find(([w]) => w === W_NONE)?.[1].length || 0) > 0 && (
        <div className="sort-line">
          <span>원작이 빈 그림 <b>{byWork.find(([w]) => w === W_NONE)[1].length}장</b> ('원작 미정'에 모여 있어요)</span>
          <button className="btn ghost sm" onClick={() => go('#/sort')}>해시태그로 자동 채우기</button>
          <button className="btn ghost sm" onClick={() => go('#/sort/quick')}>한 장씩 빠르게 정리</button>
        </div>
      )}
      <div className="bywork">
        <aside className="side">
          <h4 className="side-h">원작</h4>
          {byWork.map(([w, l]) => (
            <React.Fragment key={w}>
              <button className={w === curWork && !ch ? 'on' : w === curWork ? 'open' : ''} aria-expanded={w === curWork && sideOpen} onClick={() => { if (w === curWork && !ch) { setSideOpen(o => !o); return } setWork(w); setCh(null); setPicked([]); setSideOpen(true); setAllChars(false) }}><span>{w === curWork && sideOpen ? '▾ ' : '▸ '}{w}</span><span>{l.length}</span></button>
              {w === curWork && sideOpen && chars.length > 0 && <div className="side-sub">
                {(allChars ? chars : chars.slice(0, 8)).map(([c, n]) => <button key={c} className={c === ch ? 'on' : ''} aria-pressed={c === ch} onClick={() => { setCh(c); setPicked([]) }}><span>{c}</span><span>{n}</span></button>)}
                {chars.length > 8 && <button className="side-more" onClick={() => setAllChars(v => !v)}>{allChars ? '접기' : `캐릭터 ${chars.length - 8}명 더 보기`}</button>}
              </div>}
            </React.Fragment>
          ))}
        </aside>
        <section>
          <div className="crumb">원작별 › {curWork} › {ch || '전체'}</div>
          <div className="row wrap-row" style={{ alignItems: 'center' }}>
            <h2 className="t-heading" style={{ margin: 0 }}>{ch ? `${curWork} · ${ch}` : `${curWork} 전체`}</h2>
            {curWork !== W_NONE && <button className="btn ghost sm" onClick={() => setRen(ch ? { kind: 'char', old: ch, name: ch } : { kind: 'work', old: curWork, name: curWork })}>{ch ? '캐릭터 이름 고치기' : '원작 이름 고치기'}</button>}
            <button className={'btn sm' + (compare ? '' : ' ghost')} onClick={() => { setCompare(!compare); setPicked([]) }}>{compare ? '비교 그만하기' : '비교 카드 만들기'}</button>
            {curWork !== W_NONE && <button className="btn ghost sm" onClick={() => setAlias(ch ? { field: 'character', name: ch } : { field: 'work', name: curWork })}>다른 이름 묶기</button>}
          </div>
          {chars.length > 0 && <div className="merge-pick char-chips" style={{ marginTop: 10 }}>
            <button className={'chip' + (!ch ? ' on' : '')} onClick={() => { setCh(null); setPicked([]) }}>전체 {inWork.length}</button>
            {(allChars ? chars : chars.slice(0, 8)).map(([c, n]) => <button key={c} className={'chip' + (c === ch ? ' on' : '')} onClick={() => { setCh(c); setPicked([]) }}>{c} {n}</button>)}
            {chars.length > 8 && <button className="chip" onClick={() => setAllChars(v => !v)}>{allChars ? '접기' : `+${chars.length - 8}명 더 보기`}</button>}
          </div>}
          <p className="sub" style={{ marginTop: 4 }}>
            {compare ? `비교할 그림 2장을 누르세요 · 예전 그림과 지금 그림을 나란히 놓은 카드를 만들어요`
              : `${list.length}장 · 그림을 누르면 크게 보고 정보를 고칠 수 있어요`}
          </p>
          {ch ? (
            <div className="cols" style={{ marginTop: 18 }}>
              {byYear.map(([y, l]) => (
                <div className="col" key={y}>
                  <h5>{y}</h5>
                  {l.map(a => (
                    <div key={a.id} className={'pickable' + (picked.includes(a.id) ? ' on' : '')} onClick={() => pick(a)}>
                      <Img id={a.id} alt={a.title} />
                      {picked.includes(a.id) && <span className="num">{pickedArts.findIndex(x => x.id === a.id) + 1}</span>}
                      <div style={{ padding: '6px 8px', background: '#fff' }} className="t-caption">{label(a.period)}</div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ marginTop: 10 }}>
              {groups.map(([k, l]) => {
                const [y, q] = k.split('-')
                return (
                  <div className="tl-row" key={k}>
                    <div className="tl-axis"><div className="y">{y}</div><div>{q}분기</div><div className="t-caption">{l.length}점</div></div>
                    <div className="tl-strip">{l.map(a => (
                      <div key={a.id} className={'pickable' + (picked.includes(a.id) ? ' on' : '')} style={{ flex: 'none', marginBottom: 0, width: Math.max(90, Math.round(150 * (a.w || 1) / (a.h || 1))) }} onClick={() => pick(a)}>
                        <Img id={a.id} alt={a.title} style={{ height: 150, width: '100%', objectFit: 'cover', display: 'block' }} />
                        {picked.includes(a.id) && <span className="num">{pickedArts.findIndex(x => x.id === a.id) + 1}</span>}
                        <div style={{ padding: '4px 8px', background: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} className="t-micro" title={a.character || ''}>{a.character || '캐릭터 없음'}</div>
                      </div>
                    ))}</div>
                  </div>
                )
              })}
              {list.some(a => isUndecided(a.period)) && <p className="t-caption" style={{ marginTop: 16 }}>시기 미정 {list.filter(a => isUndecided(a.period)).length}장은 타임라인 맨 아래에서 시기를 정하면 여기에도 나와요.</p>}
            </div>
          )}
        </section>
      </div>
      {picked.length > 0 && (
        <div className="floatbar">
          <span>{picked.length}장 선택됨{picked.length === 2 && ` · ${label(pickedArts[0].period)} → ${label(pickedArts[1].period)}`}</span>
          <button className="btn sm" disabled={picked.length < 2} onClick={() => setCard(true)}>비교 카드 만들기</button>
          <button className="btn link" style={{ color: '#fff' }} onClick={() => { setPicked([]); setCompare(false) }}>그만하기</button>
        </div>
      )}
      {alias && <AliasEditor field={alias.field} name={alias.name} onClose={() => setAlias(null)} onDone={n => alias.field === 'work' ? setWork(n) : setCh(n)} />}
      {ren && <Modal title={ren.kind === 'work' ? '원작 이름 고치기' : '캐릭터 이름 고치기'} onClose={() => setRen(null)} width={440}>
        <p className="t-caption" style={{ marginTop: 0 }}>'{ren.old}'이(가) 들어간 그림 전부의 이름이 바뀌어요. 이미 있는 이름으로 바꾸면 그 이름과 하나로 합쳐져요.</p>
        <input className="input" value={ren.name} onChange={e => setRen({ ...ren, name: e.target.value })} list="ren-list" autoFocus onKeyDown={e => e.key === 'Enter' && doRename()} />
        <datalist id="ren-list">{(ren.kind === 'work' ? byWork.map(([w]) => w).filter(w => w !== W_NONE) : [...new Set(arts.flatMap(a => charsOf(a)))]).map(v => <option key={v} value={v} />)}</datalist>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}><button className="btn ghost" onClick={() => setRen(null)}>취소</button><button className="btn" disabled={!ren.name.trim() || ren.name.trim() === ren.old} onClick={doRename}>바꾸기</button></div>
      </Modal>}
      {card && <GrowthCard a={pickedArts[0]} b={pickedArts[1]} close={() => setCard(false)} />}
    </div>
  )
}
