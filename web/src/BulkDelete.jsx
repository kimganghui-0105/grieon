import React, { useState } from 'react'
import { useApp, Modal } from './components.jsx'
import { isSample } from './sample.js'

// 한꺼번에 지우기: 예시 그림만 / 내 작품 전체
// 전체 삭제는 되돌릴 수 없어서 "삭제하겠습니다"를 직접 입력해야 함
const PHRASE = '삭제하겠습니다'

export default function BulkDelete({ compact }) {
  const { arts, save, showToast } = useApp()
  const [ask, setAsk] = useState(null) // 'sample' | 'all'
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const samples = arts.filter(isSample).length
  const mine = arts.length - samples
  if (!arts.length) return null

  const run = async () => {
    setBusy(true)
    try {
      if (ask === 'sample') { await save(arts.filter(a => !isSample(a))); showToast(`예시 그림 ${samples}장을 지웠어요. 내가 올린 그림은 그대로예요`) }
      else { await save([]); showToast(`작품 ${arts.length}장을 모두 지웠어요`) }
    } catch (e) { showToast('지우지 못했어요. 잠시 뒤 다시 해주세요') }
    setBusy(false); setAsk(null); setTyped('')
  }
  const close = () => { setAsk(null); setTyped('') }

  return (
    <div className={'bulkdel' + (compact ? ' compact' : '')}>
      <div><b>저장된 작품 한꺼번에 지우기</b><div className="t-caption">저장된 작품 {arts.length}장 · 예시 그림 {samples}장 · 내가 올린 그림 {mine}장</div></div>
      <span className="spacer" />
      <button className="btn ghost sm" disabled={!samples} onClick={() => setAsk('sample')}>예시 그림 모두 지우기{samples ? ` (${samples}장)` : ''}</button>
      <button className="btn ghost sm danger-line" onClick={() => setAsk('all')}>내 작품 전체 삭제</button>

      {ask === 'sample' && <Modal title="예시 그림 모두 지우기" onClose={close} width={440}>
        <p>예시 그림 <b>{samples}장</b>을 모두 지울까요?</p>
        <p className="t-caption" style={{ marginTop: 6 }}>내가 올린 그림 {mine}장은 지워지지 않아요. 예시 그림은 내 메뉴에서 언제든 다시 넣을 수 있어요.</p>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}><button className="btn ghost" onClick={close}>취소</button><button className="btn" disabled={busy} onClick={run}>{samples}장 지우기</button></div>
      </Modal>}

      {ask === 'all' && <Modal title="내 작품 전체 삭제" onClose={close} width={460}>
        <p>지금까지 올린 작품 <b>{arts.length}장</b>(예시 {samples}장 포함)을 <b>모두</b> 지워요.</p>
        <p className="t-caption err-text" style={{ marginTop: 6 }}>그림 파일·타임라인·공개 페이지에서 전부 사라지고, 되돌릴 수 없어요. 계정은 그대로 남아요.</p>
        <label className="t-caption" style={{ display: 'block', marginTop: 14 }}>계속하려면 아래 칸에 <b>{PHRASE}</b>를 그대로 입력해주세요.</label>
        <input className="input" style={{ marginTop: 6 }} value={typed} onChange={e => setTyped(e.target.value)} placeholder={PHRASE} autoFocus />
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}><button className="btn ghost" onClick={close}>취소</button><button className="btn danger" disabled={busy || typed.trim() !== PHRASE} onClick={run}>{busy ? '지우는 중…' : `${arts.length}장 모두 삭제`}</button></div>
      </Modal>}
    </div>
  )
}
