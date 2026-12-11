import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppCtx, Img, Modal, PeriodChip, VisBadge, workLabel, TimelapseVideo } from './components.jsx'
import { labelWithTags, charsOf, nameIn } from './names.js'
import Backup from './Backup.jsx'
import BulkDelete from './BulkDelete.jsx'
import ArtFields from './ArtFields.jsx'
import * as store from './store.js'
import { go } from './nav.js'
import Auth from './screens/Auth.jsx'
import Landing from './screens/Landing.jsx'
import Upload from './screens/Upload.jsx'
import Timeline from './screens/Timeline.jsx'
import ByWork from './screens/ByWork.jsx'
import Public from './screens/Public.jsx'
import Recap from './screens/Recap.jsx'
import Growth from './screens/Growth.jsx'
import Sort from './screens/Sort.jsx'
import { findSpread, applySpread, groupsFor, SpreadPrompt } from './Spread.jsx'
import { monthText } from './period.js'
import { charWorkMap } from './stats.js'
import { makeSamples, isSample } from './sample.js'

function useHash() {
  const [h, setH] = useState(location.hash || '#/timeline')
  useEffect(() => { const f = () => setH(location.hash || '#/timeline'); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  return h
}

export default function App() {
  const hash = useHash()
  const [user, setUser] = useState(undefined)
  const [arts, setArts] = useState([])
  const [toast, setToast] = useState(null)
  const [authTab, setAuthTab] = useState(null) // 로그인 전: null이면 소개 화면, 'login'/'signup'이면 입력 화면
  const [detail, setDetail] = useState(null)
  const [menu, setMenu] = useState(false)
  const [profile, setProfile] = useState(false)
  const [backup, setBackup] = useState(false)
  const [bulkDel, setBulkDel] = useState(false)
  const [settings, setSettings] = useState(false)
  const [spread, setSpread] = useState(null) // 같은 해시태그 그림에도 넣을지 제안
  const [sampleOpen, setSampleOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const toastTimer = useRef()

  useEffect(() => { store.currentUser().then(setUser) }, [])
  useEffect(() => {
    if (!user) return
    store.getArtworks(user.id).then(list => {
      setArts(list)
      // 그림이 하나도 없는 새 사용자는 업로드 화면으로 안내 (그림이 있으면 지금처럼 타임라인)
      if (!list.length && (!location.hash || location.hash === '#/timeline')) go('#/upload')
    })
  }, [user])

  const showToast = useCallback((msg, undo) => {
    clearTimeout(toastTimer.current); setToast({ msg, undo })
    toastTimer.current = setTimeout(() => setToast(null), undo ? 5000 : 2600)
  }, [])
  const artsRef = useRef([])
  useEffect(() => { artsRef.current = arts }, [arts])
  const save = useCallback(async list => {
    const prev = artsRef.current
    artsRef.current = list; setArts(list)
    try { await store.saveArtworks(user.id, list, prev) }
    catch (e) { artsRef.current = prev; setArts(prev); showToast('저장하지 못했어요. 인터넷 연결을 확인해주세요') ; console.error(e) }
  }, [user])

  const works = useMemo(() => [...new Set(arts.map(a => a.work).filter(Boolean))], [arts])
  const characters = useMemo(() => [...new Set(arts.flatMap(a => charsOf(a)))], [arts])
  const charWork = useMemo(() => charWorkMap(arts), [arts])
  const forms = useMemo(() => [...new Set(arts.flatMap(a => a.forms || []))], [arts])
  const couples = useMemo(() => [...new Set(arts.flatMap(a => a.couples || []))], [arts])
  const ctx = { user, setUser, arts, save, showToast, openDetail: setDetail, works, characters, charWork, forms, couples, setSpread }

  // 방문자 화면 (#/u/handle)
  if (hash.startsWith('#/u/')) return <AppCtx.Provider value={ctx}><Public handle={decodeURIComponent(hash.slice(4))} />{toast && <Toast t={toast} close={() => setToast(null)} />}</AppCtx.Provider>
  if (user === undefined) return null
  if (!user) return <AppCtx.Provider value={ctx}>{authTab ? <Auth key={authTab} initialTab={authTab} onBack={() => setAuthTab(null)} onDone={u => { setUser(u); setAuthTab(null); go('#/timeline') }} /> : <Landing onStart={setAuthTab} onDemo={u => { setUser(u); go('#/timeline') }} />}{toast && <Toast t={toast} close={() => setToast(null)} />}</AppCtx.Provider>

  const route = hash.replace('#/', '').split('/')[0] || 'timeline'
  const nav = [['upload', '업로드'], ['timeline', '타임라인'], ['bywork', '원작별'], ['growth', '성장'], ['recap', '결산'], ['public', '공개']]

  const fillSamples = async opts => {
    setSampleOpen(false)
    showToast('예시 그림을 만드는 중이에요…')
    const list = await makeSamples(opts)
    await save([...arts, ...list])
    showToast(`예시 그림 ${list.length}장을 넣었어요`)
  }
  const sampleCount = arts.filter(isSample).length
  const clearSamples = async () => {
    setClearOpen(false)
    await save(arts.filter(a => !isSample(a)))
    showToast(`예시 그림 ${sampleCount}장을 지웠어요. 내가 올린 그림은 그대로예요`)
  }

  return (
    <AppCtx.Provider value={ctx}>
      <header className="header">
        <span className="logo" style={{ cursor: 'pointer' }} onClick={() => go('#/timeline')}>그려온</span>
        <nav className="nav">{nav.map(([k, t]) => <a key={k} className={route === k ? 'on' : ''} onClick={() => go('#/' + k)}>{t}</a>)}</nav>
        <span className="spacer" />
        <button className="avatar" onClick={() => setMenu(m => !m)} aria-label="내 메뉴">{(user.name || '?').slice(0, 1)}</button>
        {menu && (
          <div className="menu" onMouseLeave={() => setMenu(false)}>
            <div className="who"><b>{user.name}</b><div className="t-caption">{user.email}</div></div>
            <button onClick={() => { setMenu(false); setProfile(true) }}>프로필 · 공개 링크</button>
            <button onClick={() => { setMenu(false); go('#/sort') }}>그림 정리하기</button>
            <button onClick={() => { setMenu(false); setBackup(true) }}>백업 파일 저장 · 불러오기</button>
            <button onClick={() => { setMenu(false); setSettings(true) }}>설정</button>
            <button onClick={async () => { await store.logOut(); setUser(null); setArts([]); setMenu(false) }}>로그아웃</button>
          </div>
        )}
      </header>
      <div className="pc-note">PC 화면에 맞춰 만든 서비스예요. 폰에서는 일부 화면이 어색할 수 있어요.</div>
      {route === 'upload' && <Upload />}
      {route === 'timeline' && <Timeline />}
      {route === 'bywork' && <ByWork />}
      {route === 'growth' && <Growth />}
      {route === 'sort' && <Sort />}
      {route === 'recap' && <Recap />}
      {route === 'public' && <Public handle={user.handle} ownerView />}
      {store.mode === 'local' && <div className="t-micro" style={{ position: 'fixed', left: 12, bottom: 8, zIndex: 5 }}>데모 모드 · 이 브라우저에만 저장돼요</div>}
      {detail && <Detail id={detail} close={() => setDetail(null)} />}
      {profile && <Profile close={() => setProfile(false)} />}
      {settings && <Settings close={() => setSettings(false)} sampleCount={sampleCount} openSamples={() => { setSettings(false); setSampleOpen(true) }} clearSamples={() => { setSettings(false); setClearOpen(true) }} bulkDelete={() => { setSettings(false); setBulkDel(true) }} />}
      {backup && <Backup close={() => setBackup(false)} />}
      {bulkDel && <Modal title="작품 한꺼번에 지우기" onClose={() => setBulkDel(false)} width={560}><BulkDelete /><p className="t-caption" style={{ marginTop: 10 }}>몇 장만 지우려면 타임라인에서 [여러 장 선택]을 눌러 고른 뒤 [더보기] → [삭제]를 써요.</p></Modal>}
      {sampleOpen && <SampleDialog close={() => setSampleOpen(false)} onMake={fillSamples} />}
      {clearOpen && <Modal title="예시 그림 모두 지우기" onClose={() => setClearOpen(false)} width={440}>
        <p>예시 그림 <b>{sampleCount}장</b>을 모두 지울까요?</p>
        <p className="t-caption" style={{ marginTop: 6 }}>내가 올린 그림은 지워지지 않아요. 예시 그림은 설정에서 언제든 다시 넣을 수 있어요.</p>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}><button className="btn ghost" onClick={() => setClearOpen(false)}>취소</button><button className="btn" onClick={clearSamples}>{sampleCount}장 지우기</button></div>
      </Modal>}
      {spread && <SpreadPrompt sp={spread} onYes={async () => { await applySpread(spread, ctx); setSpread(null) }} onNo={() => setSpread(null)} />}
      {toast && <Toast t={toast} close={() => setToast(null)} />}
    </AppCtx.Provider>
  )
}

function Toast({ t, close }) {
  return <div className="toast" role="status"><span>{t.msg}</span>{t.undo && <button onClick={() => { t.undo(); close() }}>되돌리기</button>}</div>
}

// 작품 상세: 크게 보기 + 정보 수정 + 삭제(되돌리기)
function Detail({ id, close }) {
  const { arts, save, showToast, works, characters, user, setSpread } = React.useContext(AppCtx)
  const ng = user?.nameGroups || []
  const orig = arts.find(a => a.id === id)
  const [a, setA] = useState(orig)
  const [edit, setEdit] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!orig || !a) return null
  const doSave = async () => {
    setBusy(true)
    try {
      if (a.tlFile) showToast('타임랩스 영상을 올리는 중이에요…')
      const done = await store.finalizeTimelapse(a, orig)
      const list = arts.map(x => x.id === id ? done : x)
      setA(done); await save(list); setEdit(false); showToast('저장했어요')
      setSpread(findSpread(list, orig, done, groupsFor(user)))
    } catch (e) { console.error(e); showToast('저장하지 못했어요. 영상 크기나 인터넷 연결을 확인해주세요') }
    setBusy(false)
  }
  const doDelete = async () => {
    const before = arts
    await save(arts.filter(x => x.id !== id)); close()
    showToast('작품을 삭제했어요', () => save(before))
  }
  return (
    <Modal title={workLabel(a)} onClose={close}>
      <div className="view">
        <div className="big"><Img id={a.id} alt={a.title} /></div>
        <div>
          {!edit ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="row wrap"><PeriodChip p={a.period} /><VisBadge v={a.visibility} />{a.pick && <span className="badge featured">Artist's Pick</span>}</div>
              <div><div className="t-caption">원작 · 캐릭터</div>{a.work ? <>{labelWithTags('work', a.work, 'ko', arts, ng)}{charsOf(a).map(c => <div key={c}>{labelWithTags('character', c, 'ko', arts, ng)}</div>)}</> : workLabel(a)}</div>
              {a.forms?.length > 0 && <div><div className="t-caption">형식</div>{a.forms.map(f => nameIn('form', f, 'ko', ng)).join(' · ')}</div>}
              {a.tags?.length > 0 && <div className="tags-line">{a.tags.map(t => <span key={t}>#{t}</span>)}</div>}
              <TimelapseVideo tl={a.timelapse} />
              <div className="t-caption">올린 날 {new Date(a.createdAt).toLocaleDateString('ko-KR')} · 타임라인은 그린 시기 기준이에요</div>
              {a.redrawOf && arts.some(x => x.id === a.redrawOf) && (() => { const o = arts.find(x => x.id === a.redrawOf); return <div className="redraw-link"><div className="t-caption">다시 그린 그림이에요 · 원래 그림</div><div className="row" style={{ alignItems: 'center' }}><div className="thumb"><Img id={o.id} /></div><span>{workLabel(o)} · {monthText(o.period)}</span></div></div> })()}
              {a.snsUrl && <a className="btn ghost" href={a.snsUrl} target="_blank" rel="noreferrer">원본 게시물 보기 ↗</a>}
              <div className="row" style={{ marginTop: 8 }}><button className="btn" onClick={() => setEdit(true)}>정보 수정</button><button className="btn ghost" onClick={() => { close(); go('#/upload/redraw/' + a.id) }}>이 그림 다시 그리기</button><button className="btn ghost danger-line" onClick={() => setConfirm(true)}>삭제</button></div>
            </div>
          ) : (
            <div>
              <ArtFields a={a} onChange={setA} works={works} characters={characters} />
              <div className="row" style={{ marginTop: 16 }}><button className="btn ghost" onClick={() => { setA(orig); setEdit(false) }}>취소</button><button className="btn" disabled={busy} onClick={doSave}>{busy ? '저장하는 중…' : '저장하기'}</button></div>
            </div>
          )}
        </div>
      </div>
      {confirm && (
        <Modal title="이 작품을 삭제할까요?" onClose={() => setConfirm(false)} width={440}>
          <p style={{ marginTop: 0 }}>삭제하면 내 아카이브와 공개 페이지에서 사라져요. 삭제 직후에는 "되돌리기"로 복구할 수 있어요.</p>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn ghost" onClick={() => setConfirm(false)}>취소</button><button className="btn" onClick={doDelete}>작품 삭제</button></div>
        </Modal>
      )}
    </Modal>
  )
}

function Profile({ close }) {
  const { user, setUser, showToast } = React.useContext(AppCtx)
  const [f, setF] = useState({ title: user.title, bio: user.bio, handle: user.handle, link: user.link, name: user.name })
  const [err, setErr] = useState({})
  const submit = async () => {
    const h = f.handle.trim().toLowerCase()
    if (!/^[a-z0-9_]{2,20}$/.test(h)) return setErr({ handle: '영문 소문자·숫자·밑줄(_)로 2~20자만 쓸 수 있어요.' })
    const r = await store.updateUser(user.id, { ...f, handle: h, settings: user.settings || {} })
    if (r.error) return setErr(r.error)
    setUser(r.user); close(); showToast('프로필을 저장했어요')
  }
  const url = `${location.origin}${location.pathname}#/u/${f.handle}`
  return (
    <Modal title="프로필 설정" onClose={close} width={560}>
      <div className="field"><label>활동명</label><input className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></div>
      <div className="field"><label>공개 페이지 이름</label><input className="input" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></div>
      <div className="field"><label>한 줄 소개 (선택)</label><input className="input" placeholder="예: 게임 캐릭터를 3년째 그리는 중" value={f.bio} onChange={e => setF({ ...f, bio: e.target.value })} /></div>
      <div className="field"><label>공개 링크</label>
        <div className="row"><span className="sub">…/u/</span><input className={'input' + (err.handle ? ' err' : '')} value={f.handle} onChange={e => { setF({ ...f, handle: e.target.value }); setErr({}) }} /><button className="btn ghost sm" onClick={() => { navigator.clipboard?.writeText(url); showToast('링크를 복사했어요') }}>링크 복사</button></div>
        {err.handle ? <span className="err-msg">! {err.handle}</span> : <span className="t-caption">링크를 바꾸면 이전에 공유한 주소는 열리지 않아요.</span>}
      </div>
      <div className="field"><label>내 채널 링크 (선택)</label><input className="input" placeholder="https://x.com/handle" value={f.link} onChange={e => setF({ ...f, link: e.target.value })} /><span className="t-caption">공개 페이지 위쪽에 보여요.</span></div>
      <div className="t-caption" style={{ marginBottom: 16 }}>계정 · {user.email}</div>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn ghost" onClick={close}>취소</button><button className="btn" onClick={submit}>프로필 저장</button></div>
    </Modal>
  )
}


// 설정: 링크 점검 · 예시 그림 · 한꺼번에 지우기
function Settings({ close, sampleCount, openSamples, clearSamples, bulkDelete }) {
  const { arts, save, showToast } = React.useContext(AppCtx)
  const [chk, setChk] = useState(null) // null | 'busy' | 결과
  const [err, setErr] = useState('')
  const run = async () => {
    setChk('busy'); setErr('')
    try { setChk(await store.checkLinks()) } catch (e) { setChk(null); setErr(e.message || '점검하지 못했어요') }
  }
  const bad = chk && chk !== 'busy' ? [...chk.notSns, ...chk.dead] : []
  const clear = async () => {
    const ids = new Set(bad.map(x => x.id)), before = arts
    await save(arts.map(a => ids.has(a.id) ? { ...a, snsUrl: '' } : a))
    showToast(`링크 ${ids.size}개를 지웠어요`, () => save(before)); setChk(null)
  }
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }
  return (
    <Modal title="설정" onClose={close} width={560}>
      <section className="set-sec">
        <h3 className="t-heading">원본 링크 점검</h3>
        <p className="t-caption">그림마다 달린 원본 링크를 확인해요. SNS가 아닌 링크(노션 등)와, 게시물이 지워져서 열리지 않는 링크를 찾아요. 찾기만 하고, 지우기 전에 한 번 더 물어봐요.</p>
        {chk === 'busy' ? <p className="t-caption"><b>링크를 하나씩 열어 보는 중이에요… 1~2분 걸릴 수 있어요</b></p>
          : chk ? <div className="chk-result">
            <p style={{ margin: '0 0 6px' }}>링크 {chk.total}개 중 <b>SNS가 아닌 링크 {chk.notSns.length}개</b>, <b>열리지 않는 링크 {chk.dead.length}개</b>를 찾았어요.{chk.unknown.length > 0 && ` 확인하지 못한 링크 ${chk.unknown.length}개는 그대로 둬요.`}</p>
            {bad.length > 0 && <ul className="chk-list">{bad.slice(0, 30).map(x => <li key={x.id}><a href={x.url} target="_blank" rel="noreferrer">{host(x.url)}{x.url.length > 40 ? '' : x.url.replace(/^https?:\/\/[^/]+/, '')}</a><span className="t-caption"> · {chk.notSns.includes(x) ? 'SNS가 아니에요' : x.why || '열리지 않아요'}</span></li>)}{bad.length > 30 && <li className="t-caption">외 {bad.length - 30}개</li>}</ul>}
            <div className="row" style={{ marginTop: 8 }}>
              {bad.length > 0 ? <button className="btn sm" onClick={clear}>링크 {bad.length}개 지우기</button> : <span className="t-caption">지울 링크가 없어요.</span>}
              <button className="btn ghost sm" onClick={() => setChk(null)}>닫기</button>
            </div>
            {bad.length > 0 && <p className="t-micro" style={{ marginTop: 6 }}>링크만 지워지고 그림은 그대로예요. 목록의 주소를 눌러서 직접 확인할 수도 있어요.</p>}
          </div>
          : <button className="btn ghost sm" onClick={run}>링크 점검하기</button>}
        {err && <p className="err-msg">! {err}</p>}
      </section>
      <section className="set-sec">
        <h3 className="t-heading">예시 그림</h3>
        <p className="t-caption">그림을 올리기 전에 화면이 어떻게 보이는지 확인하고 싶을 때 써요.</p>
        <div className="row wrap"><button className="btn ghost sm" onClick={openSamples}>예시 그림 넣기</button><button className="btn ghost sm" disabled={!sampleCount} onClick={clearSamples}>예시 그림 지우기{sampleCount ? ` (${sampleCount}장)` : ''}</button></div>
      </section>
      <section className="set-sec danger-zone">
        <h3 className="t-heading">한꺼번에 지우기</h3>
        <p className="t-caption">내 그림을 전부 지워요. 지우기 전에 백업 파일을 저장해 두세요.</p>
        <button className="btn ghost sm danger-line" onClick={bulkDelete}>그림 한꺼번에 지우기…</button>
      </section>
    </Modal>
  )
}

// 예시 그림 채우기: 기간을 정하면 그 안에 고르게 나눠서 넣음
function SampleDialog({ close, onMake }) {
  const now = new Date()
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const [start, setStart] = useState(`${now.getFullYear() - 3}-01`)
  const [end, setEnd] = useState(thisMonth)
  const [withUndecided, setWithUndecided] = useState(true)
  const ok = /^\d{4}-\d{2}$/.test(start) && /^\d{4}-\d{2}$/.test(end)
  return (
    <Modal title="예시 그림으로 채우기" onClose={close} width={520}>
      <div className="field"><label>그린 시기 범위</label>
        <div className="row" style={{ alignItems: 'center' }}>
          <input className="input" type="month" value={start} max={thisMonth} onChange={e => setStart(e.target.value)} aria-label="시작 달" />
          <span>~</span>
          <input className="input" type="month" value={end} max={thisMonth} onChange={e => setEnd(e.target.value)} aria-label="끝 달" />
        </div>
        <span className="t-caption">예시 그림 18장을 이 기간 안에 고르게 나눠서 넣어요.</span>
      </div>
      <label className="check" style={{ marginBottom: 14 }}><input type="checkbox" checked={withUndecided} onChange={e => setWithUndecided(e.target.checked)} /> <span>'시기 미정' 그림 3장도 같이 넣기</span></label>
      <div className="sample-legend">
        <b>예시 그림 보는 법</b>
        <div><svg className="lg-shape" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" /></svg>원작 A = 동그라미</div>
        <div><svg className="lg-shape" viewBox="0 0 16 16"><rect x="2" y="2" width="12" height="12" /></svg>원작 B = 네모</div>
        <div><svg className="lg-shape" viewBox="0 0 16 16"><path d="M8 2 L14.5 14 L1.5 14 Z" /></svg>오리지널 = 세모</div>
        <div>캐릭터는 도형 안 표시로 구분해요: 1 = 점, 2 = 가로줄, 3 = X, 4 = 세로줄</div>
        <div>옛날 그림일수록 선이 얇고, 최근 그림일수록 선이 두꺼워요.</div>
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}><button className="btn ghost" onClick={close}>취소</button><button className="btn" disabled={!ok} onClick={() => onMake({ start, end, withUndecided })}>예시 그림 넣기</button></div>
    </Modal>
  )
}
