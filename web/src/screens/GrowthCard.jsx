import React, { useEffect, useRef, useState } from 'react'
import { useApp, Modal, Seg } from '../components.jsx'
import { imageUrl } from '../store.js'
import { monthText, spanText } from '../period.js'

const SIZES = { '1:1': [1080, 1080], '4:5': [1080, 1350], '16:9': [1920, 1080] }
const loadImg = src => new Promise(r => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.src = src })

function cover(ctx, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height)
  const sw = w / s, sh = h / s
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h)
}

export default function GrowthCard({ a, b, close }) {
  const { user, showToast } = useApp()
  const [ratio, setRatio] = useState('4:5')
  const [tpl, setTpl] = useState('white')
  const [show, setShow] = useState({ date: true, name: true, work: true, link: false })
  const ref = useRef()
  const [png, setPng] = useState(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const [ia, ib] = await Promise.all([imageUrl(a.id).then(loadImg), imageUrl(b.id).then(loadImg)])
      if (!alive) return
      const [W, H] = SIZES[ratio]
      const c = ref.current; c.width = W; c.height = H
      const g = c.getContext('2d')
      const bg = tpl === 'white' ? '#ffffff' : '#111111', fg = tpl === 'white' ? '#111111' : '#ffffff', sub = tpl === 'white' ? '#6b6b6b' : '#b0b0b0'
      g.fillStyle = bg; g.fillRect(0, 0, W, H)
      const pad = W * 0.06, font = 'Pretendard Variable, Pretendard, sans-serif'
      g.fillStyle = fg; g.font = `800 ${W * 0.026}px ${font}`
      g.letterSpacing = '6px'; g.fillText('그려온', pad, pad + W * 0.02); g.letterSpacing = '0px'
      const top = pad + W * 0.07, foot = H * 0.2
      const ih = H - top - foot, gap = W * 0.03, iw = (W - pad * 2 - gap) / 2
      cover(g, ia, pad, top, iw, ih); cover(g, ib, pad + iw + gap, top, iw, ih)
      g.font = `600 ${W * 0.028}px ${font}`
      if (show.date) { g.fillStyle = fg; g.fillText(monthText(a.period), pad, top + ih + W * 0.05); g.fillText(monthText(b.period), pad + iw + gap, top + ih + W * 0.05) }
      g.fillStyle = fg; g.font = `700 ${W * 0.05}px ${font}`
      g.fillText(`${spanText(a.period, b.period)}의 성장`, pad, H - pad - W * 0.035)
      g.fillStyle = sub; g.font = `400 ${W * 0.024}px ${font}`
      const info = [show.work && [a.work, a.character].filter(Boolean).join(' · '), show.name && `@${user.handle}`, show.link && '그려온'].filter(Boolean).join('   ')
      g.fillText(info, pad, H - pad + W * 0.005)
    })()
    return () => { alive = false }
  }, [ratio, tpl, show, a, b, user])

  const download = () => {
    const link = document.createElement('a')
    link.download = `그려온_성장카드_${monthText(a.period)}-${monthText(b.period)}.png`
    const data = ref.current.toDataURL('image/png'); link.href = data
    try { link.click() } catch {}
    setPng(data)
    showToast('저장이 안 되면 아래 이미지를 우클릭(길게 눌러) 저장하세요')
  }

  return (
    <Modal title="성장 비교 카드" onClose={close}>
      <div className="gc">
        <div><canvas ref={ref} /><div className="t-caption" style={{ marginTop: 6 }}>미리보기 · {ratio}</div>
          {png && <div style={{ marginTop: 16 }}><div className="t-caption">저장용 이미지 · 우클릭(모바일은 길게 눌러) "이미지 저장"</div><img src={png} alt="성장 비교 카드" style={{ width: '100%', border: '1px solid var(--line)', borderRadius: 8 }} /></div>}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="field"><label>비율</label><Seg value={ratio} onChange={setRatio} options={[['1:1', '1:1'], ['4:5', '4:5'], ['16:9', '16:9']]} /></div>
          <div className="field"><label>템플릿</label>
            <div className="row wrap">
              <button className={'chip' + (tpl === 'white' ? ' on' : '')} onClick={() => setTpl('white')}>흰 배경</button>
              <button className={'chip' + (tpl === 'black' ? ' on' : '')} onClick={() => setTpl('black')}>검은 배경</button>
            </div>
          </div>
          <div className="field"><label>표시할 정보</label>
            {[['date', '날짜'], ['name', '작가 이름'], ['work', '원작 · 캐릭터'], ['link', '그려온 주소']].map(([k, t]) => (
              <label key={k} className="check"><input type="checkbox" checked={show[k]} onChange={e => setShow({ ...show, [k]: e.target.checked })} /> {t}</label>
            ))}
          </div>
          <p className="t-caption" style={{ margin: 0 }}>이미지는 이 브라우저에서 만들어요. 기본 템플릿은 무료예요.</p>
          <div className="row"><button className="btn ghost" onClick={() => { navigator.clipboard?.writeText(`${location.origin}${location.pathname}#/u/${user.handle}`); showToast('공개 페이지 링크를 복사했어요') }}>링크 복사</button><button className="btn" onClick={download}>이미지로 저장 (PNG)</button></div>
        </div>
      </div>
    </Modal>
  )
}
