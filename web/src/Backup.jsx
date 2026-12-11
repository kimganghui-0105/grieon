import React, { useRef, useState } from 'react'
import { useApp, Modal } from './components.jsx'
import * as store from './store.js'

// 백업 내보내기 · 가져오기
// 내보내기: 내 그림 정보 + 그림 파일을 백업 파일(.json)로 저장 (용량이 크면 여러 개로 나눔)
// 가져오기: 다른 그려온(예: 인터넷에 올린 그려온)에서 백업 파일을 골라 그대로 옮겨 넣기
// 같은 그림(같은 id)이 이미 있으면 건너뛰어요.

const PART_MB = 40 // 백업 파일 하나의 최대 크기(대략)

const toBase64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob) })
const fromBase64 = (b64, type) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }) }

// 무료 서버 용량에 맞게 큰 그림 줄이기 (gif는 움직임이 사라지니 그대로)
async function shrink(blob) {
  if (blob.type === 'image/gif' || blob.size < 1.5e6) return blob
  try {
    const bmp = await createImageBitmap(blob)
    const k = Math.min(1, 2560 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.()
    const out = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9))
    return out && out.size < blob.size ? out : blob
  } catch { return blob }
}

function download(obj, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }))
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export default function Backup({ close }) {
  const { arts, save, showToast, user, setUser } = useApp()
  const [tab, setTab] = useState('export')
  const [small, setSmall] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const pickRef = useRef()

  const doExport = async () => {
    setBusy(true)
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    const parts = []; let cur = [], size = 0, fail = 0
    for (let i = 0; i < arts.length; i++) {
      const a = arts[i]
      setMsg(`그림 담는 중… ${i + 1} / ${arts.length}장`)
      try {
        const url = await store.imageUrl(a.id)
        let blob = await (await fetch(url, { credentials: 'include' })).blob()
        if (small) blob = await shrink(blob)
        const data = await toBase64(blob)
        const { imagePath, timelapse, ...info } = a
        cur.push({ ...info, image: { type: blob.type || 'image/jpeg', data } })
        size += data.length
        if (size > PART_MB * 1e6) { parts.push(cur); cur = []; size = 0 }
      } catch (e) { console.error(e); fail++ }
    }
    if (cur.length) parts.push(cur)
    parts.forEach((list, i) => download({ app: '그려온', version: 1, part: i + 1, parts: parts.length, exportedAt: Date.now(), nameGroups: user.nameGroups || [], settings: user.settings || {}, artworks: list }, `그려온_백업_${day}_${i + 1}of${parts.length}.json`))
    setMsg(`백업 파일 ${parts.length}개를 저장했어요 (다운로드 폴더) · 그림 ${arts.length - fail}장${fail ? ` · 못 담은 그림 ${fail}장` : ''}`)
    setBusy(false)
  }

  const doImport = async fileList => {
    const list = [...fileList]; if (!list.length) return
    setBusy(true)
    const have = new Set(arts.map(a => a.id)), added = []
    let groups = [...(user.nameGroups || [])], skip = 0, fail = 0, settings = null
    for (const [fi, f] of list.entries()) {
      setMsg(`백업 파일 읽는 중… (${fi + 1}/${list.length}) ${f.name}`)
      let j
      try { j = JSON.parse(await f.text()) } catch { fail++; continue }
      if (j.app !== '그려온' || !Array.isArray(j.artworks)) { fail++; continue }
      ;(j.nameGroups || []).forEach(g => { if (!groups.some(x => x.field === g.field && x.ko === g.ko)) groups.push(g) })
      if (j.settings && !settings) settings = j.settings
      for (const [i, a] of j.artworks.entries()) {
        setMsg(`그림 옮기는 중… ${f.name} · ${i + 1} / ${j.artworks.length}장`)
        if (have.has(a.id)) { skip++; continue }
        try {
          const { image, ...info } = a
          const imagePath = await store.putImage(a.id, fromBase64(image.data, image.type))
          added.push({ ...info, imagePath, timelapse: null })
          have.add(a.id)
        } catch (e) { console.error(e); fail++ }
      }
    }
    if (added.length) {
      try { await save([...arts, ...added]) }
      catch (e) { setMsg(`그림 파일은 올렸지만 정보를 저장하지 못했어요: ${e.message || '알 수 없는 문제'} · 이미 다른 계정에 같은 그림이 있으면 이렇게 돼요`); setBusy(false); return }
    }
    const r = await store.updateUser(user.id, { nameGroups: groups, ...(settings && !user.settings?.showCp ? { settings } : {}) })
    if (r?.user) setUser(r.user)
    setMsg(`그림 ${added.length}장을 옮겼어요${skip ? ` · 이미 있어서 건너뛴 그림 ${skip}장` : ''}${fail ? ` · 못 옮긴 것 ${fail}개` : ''}`)
    if (added.length) showToast(`백업에서 그림 ${added.length}장을 가져왔어요`)
    setBusy(false)
  }

  return (
    <Modal title="백업 내보내기 · 가져오기" onClose={() => !busy && close()} width={520}>
      <div className="row" style={{ marginBottom: 14 }}>
        <button className={'chip' + (tab === 'export' ? ' on' : '')} disabled={busy} onClick={() => { setTab('export'); setMsg('') }}>내보내기</button>
        <button className={'chip' + (tab === 'import' ? ' on' : '')} disabled={busy} onClick={() => { setTab('import'); setMsg('') }}>가져오기</button>
      </div>
      {tab === 'export' ? <>
        <p style={{ marginTop: 0 }}>내 그림 <b>{arts.length}장</b>과 정보(시기·원작·캐릭터·형식·CP·태그·공개범위·이름 묶음)를 백업 파일로 저장해요. 다른 기기나 인터넷에 올린 그려온으로 옮길 때 써요.</p>
        <label className="check"><input type="checkbox" checked={small} onChange={e => setSmall(e.target.checked)} disabled={busy} /> <span><b>큰 그림 용량 줄이기</b> (권장) · 1.5MB가 넘는 그림을 긴 쪽 2560px로 줄여요. gif는 그대로예요. 원본은 이 컴퓨터에 그대로 남아요.</span></label>
        <p className="t-caption">파일이 크면 {PART_MB}MB 정도씩 여러 개로 나눠서 저장돼요. 타임랩스 영상은 담지 않아요.</p>
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" disabled={busy || !arts.length} onClick={doExport}>{busy ? '저장하는 중…' : '백업 파일 저장'}</button></div>
      </> : <>
        <p style={{ marginTop: 0 }}>저장해둔 <b>그려온_백업_….json</b> 파일을 골라요. 여러 개면 한 번에 다 고르면 돼요. 이미 있는 그림은 건너뛰어요.</p>
        <input ref={pickRef} type="file" accept=".json,application/json" multiple hidden onChange={e => { doImport(e.target.files); e.target.value = '' }} />
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" disabled={busy} onClick={() => pickRef.current.click()}>{busy ? '옮기는 중…' : '백업 파일 고르기'}</button></div>
      </>}
      {msg && <p className="t-caption" style={{ marginTop: 12 }}>{msg}</p>}
    </Modal>
  )
}
