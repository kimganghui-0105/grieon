import React, { useEffect, useRef, useState } from 'react'
import { useApp, PeriodChip, Seg, Img } from '../components.jsx'
import ArtFields from '../ArtFields.jsx'
import * as store from '../store.js'
import { fromDate, fromQuarter, undecided, isUndecided, years, monthText } from '../period.js'
import { go } from '../nav.js'
import { readXArchive, readXArchiveFolder, entriesFromFileList, entriesFromDrop } from '../xarchive.js'
import TagSorter, { tagsOf } from '../TagSorter.jsx'
import { BOOKMARKLET } from '../bookmarklet.js'
import XPicker from '../XPicker.jsx'
import { groupsFor, autoApply } from '../Spread.jsx'

const blank = () => ({ title: '', work: '', character: '', forms: [], couples: [], visibility: 'public', pick: false, snsUrl: '', desc: '' })

function readSize(url) {
  return new Promise(res => { const i = new Image(); i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => res({ w: 1, h: 1 }); i.src = url })
}

export default function Upload() {
  const { user, arts, save, showToast, works, characters, charWork } = useApp()
  const [drafts, setDrafts] = useState([])
  const [sel, setSel] = useState(new Set())
  const [src, setSrc] = useState('file') // 그림을 가져올 곳
  const [over, setOver] = useState(false)
  const [bulk, setBulk] = useState({ mode: 'keep', year: new Date().getFullYear(), q: 1, work: '', character: '', visibility: '' })
  const input = useRef()
  const [saving, setSaving] = useState(false)
  const xInput = useRef()
  const xFolder = useRef()
  const [xOver, setXOver] = useState(false)
  const [xBusy, setXBusy] = useState('')
  // 다시 그리기: #/upload/redraw/<원래 그림 id>
  const redrawId = location.hash.startsWith('#/upload/redraw/') ? location.hash.slice('#/upload/redraw/'.length) : null
  const orig = redrawId ? arts.find(a => a.id === redrawId) : null
  const redrawFill = () => orig ? { redrawOf: orig.id, work: orig.work || '', character: orig.character || '', title: orig.title ? `${orig.title} (다시 그림)` : '' } : {}

  // X 게시글 링크: 여러 개를 줄바꿈으로 붙여넣으면 하나씩 불러옴
  const [links, setLinks] = useState('')
  const idOf = u => (String(u || '').match(/status(?:es)?\/(\d+)/) || [])[1]
  const importLinks = async () => {
    const urls = [...new Set(links.split(/[\s,]+/).filter(u => idOf(u)))]
    if (!urls.length) return showToast('X 게시글 주소를 붙여넣어주세요. 예: https://x.com/아이디/status/123…')
    const have = new Set([...arts, ...drafts].map(a => idOf(a.snsUrl)).filter(Boolean))
    const list = [], fails = []
    let skipped = 0
    const todo = urls.filter(u => { if (have.has(idOf(u))) { skipped++; return false } return true })
    let done = 0
    const one = async u => {
      try {
        const r = await fetch('/api/x/status?url=' + encodeURIComponent(u), { credentials: 'include' })
        const t = await r.json()
        if (!r.ok) throw new Error(t.error)
        for (const [k, src] of t.photos.entries()) {
          const blob = await (await fetch(src, { credentials: 'include' })).blob()
          if (!blob.type.startsWith('image/')) continue
          const url = URL.createObjectURL(blob)
          const size = await readSize(url)
          const title = t.text.replace(/[#@]\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 30)
          list.push({ id: store.newId(), blob, url, ...size, name: title || `X 게시글 ${t.id}${t.photos.length > 1 ? ` (${k + 1})` : ''}`, period: fromDate(t.date, 'estimated'), ...blank(), title, snsUrl: t.url, desc: t.text, tags: tagsOf(t.text), open: false, _order: t.date * 10 + k })
        }
      } catch (e) { fails.push(e.message || '불러오지 못했어요') }
      done++; setXBusy(`게시글 불러오는 중… (${done}/${todo.length})`)
    }
    // 4개씩 동시에 불러옴
    const queue = [...todo]
    setXBusy(`게시글 불러오는 중… (0/${todo.length})`)
    await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => { while (queue.length) await one(queue.shift()) }))
    list.sort((a, b) => a._order - b._order).forEach(d => delete d._order)
    setXBusy('')
    if (list.length) { setDrafts(d => [...d, ...list]); setLinks('') }
    const msg = [list.length && `그림 ${list.length}장을 가져왔어요`, skipped && `이미 가져온 게시글 ${skipped}개는 건너뛰었어요`, fails.length && `${fails.length}개는 실패했어요 (${fails[0]})`].filter(Boolean).join(' · ')
    showToast(msg || '가져올 그림이 없어요')
  }

  // X 아카이브: 게시일은 '그린 날'의 추정값, 원본 링크·글은 자동으로 채움
  // source: ZIP 파일(File) 또는 압축 푼 폴더의 파일 목록(entries 배열)
  const importX = async source => {
    if (!source || (Array.isArray(source) && !source.length)) return
    setXBusy(Array.isArray(source) ? '폴더를 살펴보는 중이에요…' : 'ZIP 파일을 여는 중이에요…')
    try {
      const { found, tweetCount } = Array.isArray(source)
        ? await readXArchiveFolder(source, { onProgress: setXBusy })
        : await readXArchive(source, { onProgress: setXBusy })
      // 이미 가져온 게시글(원본 링크가 같은 것)은 건너뜀
      const have = new Set([...arts, ...drafts].map(a => a.snsUrl).filter(Boolean))
      const fresh = found.filter(f => !have.has(f.url))
      if (!fresh.length) { setXBusy(''); return showToast(found.length ? '이미 가져온 그림들이에요' : `게시글 ${tweetCount}개를 봤는데, 그림이 붙은 게시글이 없어요`) }
      // 바로 넣지 않고, 고르는 창부터 띄움
      setPicker({ found: fresh, tweetCount, skipped: found.length - fresh.length })
    } catch (e) {
      console.error(e); showToast(/X 아카이브|tweets_media/.test(e.message || '') ? e.message : '아카이브를 읽지 못했어요. X에서 받은 ZIP 파일이나 압축 푼 폴더가 맞는지 확인해주세요')
    }
    setXBusy('')
  }

  // 고르는 창에서 고른 것만 업로드 목록에 넣음
  const [picker, setPicker] = useState(null)
  const addPicked = async chosen => {
    const { tweetCount } = picker
    setPicker(null); setXBusy(`그림 ${chosen.length}장을 준비하는 중이에요…`)
    try {
      const list = []
      for (const f of chosen) {
        const url = URL.createObjectURL(f.blob)
        const size = await readSize(url)
        list.push({ id: store.newId(), blob: f.blob, url, ...size, name: f.title || f.name, period: fromDate(f.date, 'estimated'), ...blank(), title: f.title, snsUrl: f.url, desc: f.text, tags: f.tags || [], open: false })
      }
      setDrafts(d => [...d, ...list])
      showToast(`그림 ${list.length}장을 가져왔어요. 게시일을 그린 시기로 넣어뒀어요`)
    } catch (e) { console.error(e); showToast('그림을 준비하지 못했어요') }
    setXBusy('')
  }

  // X 카드에 끌어다 놓기: 폴더면 폴더로, ZIP이면 ZIP으로
  const dropX = async e => {
    e.preventDefault(); e.stopPropagation(); setXOver(false)
    const f = e.dataTransfer.files?.[0]
    const isDir = [...(e.dataTransfer.items || [])].some(i => i.webkitGetAsEntry?.()?.isDirectory)
    if (isDir) { setXBusy('폴더를 살펴보는 중이에요…'); try { return importX(await entriesFromDrop(e.dataTransfer)) } catch (err) { setXBusy(''); return showToast('폴더를 읽지 못했어요. [압축 푼 폴더 고르기] 버튼으로 다시 골라주세요') } }
    if (f && /\.zip$/i.test(f.name)) return importX(f)
    showToast('X 아카이브 ZIP 파일이나 압축을 푼 폴더를 놓아주세요')
  }

  const addFiles = async files => {
    const imgs = [...files].filter(f => f.type.startsWith('image/'))
    if (!imgs.length) return showToast('그림 파일(이미지)만 올릴 수 있어요')
    const now = Date.now()
    const list = await Promise.all(imgs.map(async f => {
      const url = URL.createObjectURL(f)
      const size = await readSize(url)
      // 방금 만든 파일(붙여넣기·캡처)은 날짜가 의미 없으니 '시기 미정'
      const fresh = !f.lastModified || now - f.lastModified < 2 * 60 * 1000
      return { id: store.newId(), blob: f, url, ...size, name: f.name || '붙여넣은 이미지.png', period: fresh ? (orig ? fromDate(now, 'confirmed') : undecided()) : fromDate(f.lastModified, 'estimated'), ...blank(), ...redrawFill(), open: false }
    }))
    setDrafts(d => [...d, ...list])
  }

  useEffect(() => {
    const onPaste = e => { const files = [...(e.clipboardData?.files || [])]; if (files.length) { e.preventDefault(); addFiles(files) } }
    window.addEventListener('paste', onPaste); return () => window.removeEventListener('paste', onPaste)
  })

  const upd = (id, patch) => setDrafts(ds => ds.map(d => d.id === id ? { ...d, ...patch } : d))
  const toggle = id => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const remove = id => { setDrafts(ds => ds.filter(d => d.id !== id)); setSel(s => { const n = new Set(s); n.delete(id); return n }) }

  const clearDrafts = () => { drafts.forEach(d => URL.revokeObjectURL(d.url)); setDrafts([]); setSel(new Set()); showToast('목록을 비웠어요. 아직 저장 전이라 아무것도 지워지지 않았어요') }
  const removeSelected = () => { const n = sel.size; drafts.filter(d => sel.has(d.id)).forEach(d => URL.revokeObjectURL(d.url)); setDrafts(ds => ds.filter(d => !sel.has(d.id))); setSel(new Set()); showToast(`${n}장을 목록에서 뺐어요`) }
  const applyBulk = () => {
    setDrafts(ds => ds.map(d => {
      if (!sel.has(d.id)) return d
      const p = { ...d }
      if (bulk.mode === 'quarter') p.period = fromQuarter(bulk.year, bulk.q)
      if (bulk.mode === 'none') p.period = undecided()
      if (bulk.work) p.work = bulk.work
      if (bulk.character) p.character = bulk.character
      if (bulk.visibility) p.visibility = bulk.visibility
      return p
    }))
    showToast(`${sel.size}장에 적용했어요`); setSel(new Set())
  }

  const counts = { est: 0, und: 0, conf: 0 }
  drafts.forEach(d => isUndecided(d.period) ? counts.und++ : d.period.status === 'estimated' ? counts.est++ : counts.conf++)

  const saveAll = async leaveEstimatedUndecided => {
    const items = []
    setSaving(true)
    try {
    for (const d of drafts) {
      await store.putImage(d.id, d.blob); store.cacheImageUrl(d.id, d.url)
      const { timelapse } = await store.finalizeTimelapse(d)
      const period = leaveEstimatedUndecided && d.period.status === 'estimated' ? undecided() : d.period
      items.push({ id: d.id, title: d.title, work: d.work.trim(), character: d.character.trim(), visibility: d.visibility, pick: d.pick, snsUrl: d.snsUrl.trim(), desc: d.desc, tags: d.tags || [], forms: d.forms || [], couples: d.couples || [], redrawOf: d.redrawOf || null, period, w: d.w, h: d.h, timelapse: timelapse || null, createdAt: Date.now() })
    }
    // 해시태그·이름 묶음으로 원작·캐릭터·형식을 자동으로 채워서 저장
    const gs = groupsFor(user)
    let filled = 0
    const ready = items.map(a => { const b = autoApply(a, gs, charWork); if (b.work !== a.work || b.character !== a.character) filled++; return b })
    await save([...arts, ...ready])
    showToast(orig ? '다시 그린 그림을 저장했어요. 원래 그림과 나란히 보여줄게요' : filled ? `${items.length}장을 저장했어요 · ${filled}장은 해시태그로 원작·캐릭터를 자동으로 채웠어요` : `${items.length}장을 저장했어요`)
    setDrafts([]); setSel(new Set()); go(orig ? '#/growth' : '#/timeline')
    } catch (e) { console.error(e); showToast('저장하지 못했어요. 파일 크기나 인터넷 연결을 확인해주세요') }
    setSaving(false)
  }

  const step = drafts.length ? 2 : 1

  return (
    <div className="page">
      <div className="page-head"><div><h1 className="t-title">업로드</h1><div className="sub">그림만 먼저 올리고, 원작·캐릭터 같은 정보는 나중에 채워도 돼요</div></div></div>
      {drafts.length > 0 && <div className="draft-bar"><span>저장 전 목록 <b>{drafts.length.toLocaleString()}장</b> · 아직 아무것도 저장되지 않았어요</span><span className="spacer" /><button className="btn ghost sm danger-line" onClick={clearDrafts}>목록 전부 비우기</button></div>}
      {orig && <div className="redraw-bar">
        <div className="thumb"><Img id={orig.id} /></div>
        <div><b>다시 그리기</b><div className="t-caption">{monthText(orig.period)}에 그린 그림을 다시 그려서 올려요. 원작·캐릭터는 원래 그림과 같게 채워져요.</div></div>
        <span className="spacer" /><button className="btn ghost sm" onClick={() => go('#/upload')}>그만두기</button>
      </div>}
      <div className="steps"><span className={step === 1 ? 'on' : ''}>① 그림 올리기</span><span className={step === 2 ? 'on' : ''}>② 그린 시기 확인</span><span>③ 저장하기</span></div>

      <div className="seg src-tabs" role="tablist" aria-label="그림을 가져올 곳">
        {[['file', '내 컴퓨터에서'], ['x', 'X 아카이브에서'], ['link', 'X 게시글 링크로']].map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={src === k} className={src === k ? 'on' : ''} onClick={() => setSrc(k)}>{t}</button>)}
      </div>
      <div className="src-panel">
        {src === 'file' && (
            <div className={'dropzone' + (over ? ' over' : '')} onClick={() => input.current.click()}
          onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
          onDrop={e => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files) }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>그림 파일을 여기로 끌어다 놓거나, 클릭해서 고르세요</div>
            <div className="t-caption" style={{ marginTop: 6 }}>Ctrl+V로 붙여넣기도 돼요 · 여러 장을 한 번에 올릴 수 있어요</div>
          </div>
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
        </div>
        )}
        {src === 'x' && (
          <div className={'xcard' + (xOver ? ' over' : '')} onDragOver={e => { e.preventDefault(); e.stopPropagation(); setXOver(true) }} onDragLeave={() => setXOver(false)} onDrop={dropX}>
            <span className="t-caption">X에서 내려받은 내 데이터(아카이브)에서, 내가 올린 그림과 올린 날짜를 한 번에 가져와요. 리트윗은 빼고 사진만 가져와요.</span>
          {xBusy ? <span className="t-caption"><b>{xBusy}</b></span> : (
            <div className="xbtns">
              <button className="btn sm" onClick={() => xFolder.current.click()}>압축 푼 폴더 고르기</button>
              <button className="btn ghost sm" onClick={() => xInput.current.click()}>ZIP 파일 고르기</button>
            </div>
          )}
          <span className="t-micro">폴더나 ZIP을 이 칸에 끌어다 놓아도 돼요</span>
          <details className="xguide">
            <summary>X 아카이브는 어떻게 넣나요?</summary>
            <ol>
              <li><b>아카이브 신청하기</b><br />X → 더보기 → 설정 및 개인정보 → 내 계정 → <b>데이터 아카이브 다운로드</b> → 비밀번호 입력 → [아카이브 요청]. 준비되면 X 알림과 이메일로 알려줘요. 하루 이상 걸릴 수 있어요.</li>
              <li><b>ZIP 내려받기</b><br />같은 메뉴에서 [아카이브 다운로드]를 눌러 ZIP 파일을 받아요. 파일 이름은 <code>twitter-날짜-….zip</code> 모양이에요.</li>
              <li><b>그려온에 넣기</b><br />
                · <b>ZIP 그대로 있으면</b> → [ZIP 파일 고르기]로 그 ZIP을 골라요.<br />
                · <b>이미 압축을 풀었으면</b> → [압축 푼 폴더 고르기]를 누르고, <b>맨 바깥 폴더</b>를 골라요. 안에 <code>Your archive.html</code> 파일과 <code>data</code> 폴더가 보이는 폴더예요. <code>data</code> 폴더를 골라도 돼요.
                <pre>{`📁 twitter-2026-…   ← 이 폴더를 고르기
 ├ 📄 Your archive.html
 ├ 📁 assets
 └ 📁 data
    ├ 📄 tweets.js        (게시글·날짜·해시태그)
    └ 📁 tweets_media     (올린 그림 파일)`}</pre>
              </li>
              <li><b>크롬에서 "파일 N개를 업로드할까요?" 창이 뜨면 [업로드]를 눌러요.</b> 이 단계에서는 노트북 안에서만 읽어요. 실제로 올라가는 건 아래에서 [저장하기]를 누른 그림뿐이에요.</li>
              <li>그림이 아래에 쭉 나오면, 게시일이 <b>추정 날짜</b>로 들어가 있어요. 해시태그 정리 칸에서 원작·캐릭터로 넣거나 필요 없는 태그를 지우고 저장해요.</li>
            </ol>
            <span className="t-micro">폰에서는 폴더 고르기가 잘 안 될 수 있어요. 노트북에서 넣는 걸 추천해요.</span>
          </details>
          </div>
        )}
        {src === 'link' && (
          <div className="xcard">
            <span className="t-caption">X 게시글 주소를 붙여넣으면 그 게시글의 그림과 올린 날짜, 원본 링크를 가져와요. 공개 계정 게시글만 돼요.</span>
          <textarea className="input" rows={3} style={{ height: 'auto', padding: '8px 10px', resize: 'vertical' }} placeholder={'https://x.com/아이디/status/123…\n여러 개면 줄을 바꿔서 붙여넣어요'} value={links} onChange={e => setLinks(e.target.value)} />
          <button className="btn sm" style={{ alignSelf: 'flex-start' }} disabled={!!xBusy || !links.trim()} onClick={importLinks}>가져오기</button>
          {src === 'link' && xBusy && <span className="t-caption"><b>{xBusy}</b></span>}
                    <details className="bm-help">
            <summary>내 미디어 탭 링크를 한 번에 모으는 방법</summary>
            <ol>
              <li>아래 버튼을 크롬 <b>북마크바로 끌어다 놓아요</b>. (북마크바가 안 보이면 Ctrl+Shift+B)<br /><a className="btn sm bm-btn" ref={el => el && el.setAttribute('href', BOOKMARKLET)} onClick={e => { e.preventDefault(); showToast('여기서 누르는 게 아니라, 북마크바로 끌어다 놓아요') }}>그려온으로 링크 모으기</a></li>
              <li>X에서 <b>내 프로필 → 미디어 탭</b>을 열고, 북마크바의 버튼을 눌러요.</li>
              <li>쭉 스크롤해요. 오른쪽 아래에 모은 링크 개수가 떠요.</li>
              <li>다 내렸으면 버튼을 <b>한 번 더</b> 누르면 링크가 복사돼요. 위 칸에 붙여넣고 [링크로 가져오기]를 눌러요.</li>
            </ol>
            <span className="t-micro">내 화면에 보인 내 게시글 주소만 모아요. 내 X 계정 정보는 그려온으로 보내지 않아요.</span>
          </details>
          </div>
        )}
          <input ref={xInput} type="file" accept=".zip,application/zip" hidden onChange={e => { importX(e.target.files[0]); e.target.value = '' }} />
          <input ref={el => { xFolder.current = el; if (el) { el.setAttribute('webkitdirectory', ''); el.setAttribute('directory', '') } }} type="file" multiple hidden onChange={e => { importX(entriesFromFileList(e.target.files)); e.target.value = '' }} />
      </div>

      {drafts.length > 0 && (
        <>
          <TagSorter items={drafts} onApply={(ids, patch, msg) => { setDrafts(ds => ds.map(d => ids.includes(d.id) ? { ...d, ...(typeof patch === 'function' ? patch(d) : patch) } : d)); showToast(`${ids.length}장: ${msg || '정리했어요'}`) }}
            onRemove={(tag, ids) => { setDrafts(ds => ds.map(d => ids.includes(d.id) ? { ...d, tags: (d.tags || []).filter(t => t !== tag) } : d)); showToast(`${ids.length}장에서 #${tag} 태그를 지웠어요`) }} />
          <div className="notice">
            <span>② 파일 날짜로 그린 시기를 미리 채웠어요(<b>추정</b>). 틀린 건 고치고, 모르면 '시기 미정'으로 둬도 돼요.</span>
            <span className="spacer" />
            <span className="chip static est sm">추정 {counts.est}</span><span className="chip static und sm">시기 미정 {counts.und}</span><span className="chip static conf sm">확정 {counts.conf}</span>
            <button className="btn link" onClick={() => setSel(sel.size === drafts.length ? new Set() : new Set(drafts.map(d => d.id)))}>{sel.size === drafts.length ? '전체 선택 해제' : '전체 선택'}</button>
          </div>

          {sel.size > 0 && (
            <div className="bulk">
              <b>{sel.size}장 선택됨</b><span>선택한 그림에 한 번에 적용 →</span>
              <select className="select" value={bulk.mode} onChange={e => setBulk({ ...bulk, mode: e.target.value })}><option value="keep">시기: 그대로</option><option value="quarter">시기: 연도+분기</option><option value="none">시기: 미정</option></select>
              {bulk.mode === 'quarter' && <>
                <select className="select" value={bulk.year} onChange={e => setBulk({ ...bulk, year: e.target.value })}>{years().map(y => <option key={y} value={y}>{y}년</option>)}</select>
                <select className="select" value={bulk.q} onChange={e => setBulk({ ...bulk, q: e.target.value })}>{[1, 2, 3, 4].map(q => <option key={q} value={q}>{q}분기</option>)}</select>
              </>}
              <input className="input" list="works-list" placeholder="원작 (선택)" value={bulk.work} onChange={e => setBulk({ ...bulk, work: e.target.value })} />
              <select className="select" value={bulk.visibility} onChange={e => setBulk({ ...bulk, visibility: e.target.value })}><option value="">공개범위: 그대로</option><option value="featured">대표작</option><option value="public">전체 공개</option><option value="private">나만 보기</option></select>
              <button className="btn" onClick={applyBulk}>{sel.size}장에 적용</button>
              <button className="btn ghost danger-line" onClick={removeSelected}>선택한 {sel.size}장 목록에서 빼기</button>
              <datalist id="works-list">{works.map(w => <option key={w} value={w} />)}</datalist>
            </div>
          )}

          <div className="cards">
            {drafts.map(d => (
              <div key={d.id} className={'card' + (sel.has(d.id) ? ' sel' : '') + (d.open ? ' open' : '')}>
                <label className="pick"><input type="checkbox" checked={sel.has(d.id)} onChange={() => toggle(d.id)} aria-label="선택" /></label>
                <button className="x" onClick={() => remove(d.id)} aria-label="빼기">×</button>
                <div className="thumb" style={d.open ? { aspectRatio: "16/9" } : null} onClick={() => toggle(d.id)}><img src={d.url} alt={d.name} /></div>
                <div className="body">
                  <PeriodChip p={d.period} small />
                  <div className="t-caption" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.work ? `${d.work}${d.character ? ' · ' + d.character : ''}` : d.name}</div>
                  <button className="btn link" style={{ alignSelf: 'flex-start', padding: 0 }} onClick={() => upd(d.id, { open: !d.open })}>상세 입력 {d.open ? '▴' : '▾'}</button>
                </div>
                {d.open && <div className="detail"><ArtFields a={d} onChange={n => upd(d.id, n)} works={works} characters={characters} /></div>}
              </div>
            ))}
          </div>

          <div className="footbar">
            <span>총 <b>{drafts.length}</b>장 · 추정 {counts.est} · 미정 {counts.und} · 확정 {counts.conf}</span>
            <button className="btn ghost sm danger-line" disabled={saving} onClick={clearDrafts}>저장 전 목록 비우기</button>
            <span className="spacer" />
            <button className="btn ghost" disabled={saving} onClick={() => saveAll(true)}>추정은 시기 미정으로 두고 저장</button>
            <button className="btn" disabled={saving} onClick={() => saveAll(false)}>{saving ? '저장하는 중…' : `${drafts.length}장 저장하기`}</button>
          </div>
        </>
      )}
      
      {picker && <XPicker found={picker.found} tweetCount={picker.tweetCount} onClose={() => setPicker(null)} onDone={addPicked} />}
    </div>
  )
}
