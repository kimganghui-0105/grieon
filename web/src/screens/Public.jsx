import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useApp, Img, Modal, TimelapseVideo } from '../components.jsx'
import * as store from '../store.js'
import { isUndecided, label } from '../period.js'
import { go, sortArts } from '../nav.js'
import { nameIn, labelWithTags, viewerLang, charsOf } from '../names.js'

// 공개 페이지: 대표작 + 전체 공개 작품만. 방문자는 감상만.
export default function Public({ handle, ownerView }) {
  const app = useApp()
  const [owner, setOwner] = useState(undefined)
  const [list, setList] = useState([])
  const [work, setWork] = useState('')
  const [form, setForm] = useState('')
  const [dir, setDir] = useState('desc')
  const [year, setYear] = useState('') // '' = 전체, '2026', 'none' = 시기 미정
  const [view, setView] = useState(null)
  const lang = useMemo(() => viewerLang(), [])

  useEffect(() => {
    (async () => {
      const u = await store.userByHandle(handle)
      setOwner(u)
      if (u) { try { setList((await store.getArtworks(u.id)).filter(a => a.visibility !== 'private')) } catch { setList([]) } }
    })()
  }, [handle, app.arts])

  const works = useMemo(() => [...new Set(list.map(a => a.work).filter(Boolean))], [list])
  const formList = useMemo(() => [...new Set(list.flatMap(a => a.forms || []))], [list])
  const picks = list.filter(a => a.pick)
  const ys = list.filter(a => !isUndecided(a.period)).map(a => a.period.year)
  const yearList = [...new Set(ys)].sort((a, b) => b - a)
  const hasUndecided = list.some(a => isUndecided(a.period))
  const inYear = a => !year || (year === 'none' ? isUndecided(a.period) : !isUndecided(a.period) && String(a.period.year) === year)
  const shown = sortArts(list.filter(a => (!work || a.work === work) && (!form || (a.forms || []).includes(form)) && inYear(a)), dir)
  const span = ys.length ? `${Math.min(...ys)}~${Math.max(...ys)}` : '-'
  const url = `${location.origin}${location.pathname}#/u/${handle}`

  if (owner === undefined) return null
  if (!owner) return <div className="page"><div className="empty">이 주소의 아카이브를 찾을 수 없어요. 링크가 바뀌었을 수 있어요.</div></div>

  return (
    <div onContextMenu={e => { if (e.target.tagName === 'IMG') e.preventDefault() }}>
      <div className="pub-top">
        {ownerView ? <>내 공개 페이지 미리보기 · 방문자에게는 '나만 보기' 작품이 보이지 않아요 · <button className="btn link" onClick={() => { navigator.clipboard?.writeText(url); app.showToast('공개 링크를 복사했어요') }}>링크 복사</button></> : <>방문자 보기 · 로그인 없이 감상만 할 수 있어요 {app.user && <button className="btn link" onClick={() => go('#/timeline')}>내 화면으로</button>}</>}
      </div>
      <div className="page" style={{ paddingTop: 0 }}>
        <div className="profile">
          <div className="pic">{owner.name.slice(0, 1)}</div>
          <div>
            <div className="logo" style={{ fontSize: 12, color: 'var(--sub)' }}>그려온</div>
            <h1 className="t-title">{owner.title}</h1>
            <div className="sub">{owner.bio || '한 줄 소개가 아직 없어요'} · @{owner.handle}</div>
            {owner.link && <a className="t-caption" href={owner.link} target="_blank" rel="noreferrer">{owner.link.replace(/^https?:\/\//, '')} ↗</a>}
          </div>
          <div className="stats"><div><b>{list.length}</b><span className="t-caption">공개 작품</span></div><div><b>{works.length}</b><span className="t-caption">원작</span></div><div><b>{span}</b><span className="t-caption">기간</span></div></div>
        </div>

        {picks.length > 0 && <>
          <div className="pick-label">대표작</div>
          <div className={'picks hero' + (picks.length === 1 ? ' n1' : '')}>{picks.map(a => <div key={a.id} className="pickable" onClick={() => setView(a)}><Img id={a.id} alt={a.title} /></div>)}</div>
        </>}

        <div className="filters">
          <button className={'chip' + (!work ? ' on' : '')} onClick={() => setWork('')}>전체</button>
          {works.map(w => <button key={w} className={'chip' + (work === w ? ' on' : '')} onClick={() => setWork(w)}>{nameIn('work', w, lang, owner.nameGroups)}</button>)}
          <span className="spacer" />
          <button className={'chip' + (dir === 'desc' ? ' on' : '')} onClick={() => setDir('desc')}>최신 제작순</button>
          <button className={'chip' + (dir === 'asc' ? ' on' : '')} onClick={() => setDir('asc')}>과거 제작순</button>
        </div>
        {formList.length > 0 && <div className="filters" style={{ marginTop: -6 }}>
          {formList.length > 0 && <><span className="t-caption" style={{ marginRight: 4 }}>형식</span>
            <button className={'chip sm' + (!form ? ' on' : '')} onClick={() => setForm('')}>전체</button>
            {formList.map(f => <button key={f} className={'chip sm' + (form === f ? ' on' : '')} onClick={() => setForm(form === f ? '' : f)}>{nameIn('form', f, lang, owner.nameGroups)}</button>)}</>}
        </div>}
        {(yearList.length > 1 || hasUndecided) && <div className="filters" style={{ marginTop: -6 }}>
          <span className="t-caption" style={{ marginRight: 4 }}>그린 해</span>
          <button className={'chip sm' + (!year ? ' on' : '')} onClick={() => setYear('')}>전체 연도</button>
          {yearList.map(y => <button key={y} className={'chip sm' + (year === String(y) ? ' on' : '')} onClick={() => setYear(String(y))}>{y}년</button>)}
          {hasUndecided && <button className={'chip sm' + (year === 'none' ? ' on' : '')} onClick={() => setYear('none')}>시기 미정</button>}
          {year && <span className="t-caption">· {shown.length}점</span>}
        </div>}
        {shown.length === 0 ? <div className="empty">공개된 작품이 아직 없어요. {ownerView && '업로드할 때 공개범위를 "전체 공개"나 "대표작"으로 두면 여기에 보여요.'}</div> : (
          <Masonry items={shown} render={a => <div key={a.id} className="pickable" style={{ marginBottom: 14 }} onClick={() => setView(a)}><Img id={a.id} alt={a.title} style={{ width: '100%' }} />{a.timelapse && <span className="tl-badge">▶ 타임랩스</span>}</div>} />
        )}
        <p className="protect">🔒 이 페이지의 작품은 무단 저장·AI 학습을 허용하지 않아요</p>
      </div>
      {view && (
        <Modal title={view.work ? (charsOf(view).length ? `${view.work} · ${charsOf(view).join(', ')}` : view.work) : '그림'} onClose={() => setView(null)}>
          <div className="view">
            <div className="big"><Img id={view.id} alt={view.title} /></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div><div className="t-caption">그린 시기</div>{label(view.period)}</div>
              <div><div className="t-caption">원작 · 캐릭터</div>{view.work ? <>{labelWithTags('work', view.work, lang, list, owner.nameGroups)}{charsOf(view).map(c => <div key={c}>{labelWithTags('character', c, lang, list, owner.nameGroups)}</div>)}</> : '-'}</div>
              {view.forms?.length > 0 && <div><div className="t-caption">형식</div>{view.forms.map(f => nameIn('form', f, lang, owner.nameGroups)).join(' · ')}</div>}
              <TimelapseVideo tl={view.timelapse} />
              {view.snsUrl && <a className="btn ghost" href={view.snsUrl} target="_blank" rel="noreferrer">원본 게시물 보기 ↗</a>}
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

// 정렬 순서대로 왼쪽→오른쪽, 위→아래로 채우는 벽돌 배치
// (CSS columns는 세로로 먼저 채워서 최신 그림이 첫 줄에 안 모임)
function Masonry({ items, render, min = 220, gap = 14 }) {
  const ref = useRef(null)
  const [n, setN] = useState(4)
  useEffect(() => {
    const el = ref.current; if (!el) return
    const fit = () => setN(Math.max(2, Math.min(4, Math.floor((el.clientWidth + gap) / (min + gap)))))
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect()
  }, [min, gap])
  const cols = useMemo(() => {
    const c = Array.from({ length: n }, () => ({ h: 0, list: [] }))
    items.forEach(a => {
      const t = c.reduce((m, x) => (x.h < m.h - 0.01 ? x : m), c[0])
      t.list.push(a); t.h += (a.h || 1) / (a.w || 1) + 0.06
    })
    return c
  }, [items, n])
  return <div ref={ref} className="masonry-js" style={{ gap }}>{cols.map((c, i) => <div key={i} className="mcol">{c.list.map(render)}</div>)}</div>
}
