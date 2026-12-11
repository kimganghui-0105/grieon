import React, { useEffect, useMemo, useState } from 'react'
import * as store from '../store.js'

// 로그인 전 첫 화면: 화면 전체를 그림이 채우고, 그 위에 글과 버튼만 올려요.
const ROWS = 3
const SPEEDS = [110, 140, 125] // 한 바퀴 도는 데 걸리는 초
const PLACEHOLDER = [0.75, 1.3, 0.8, 1, 1.5, 0.7, 1.2, 0.9, 1.4, 0.8].map((r, i) => ({ id: 'ph' + i, ratio: r, src: null }))

export default function Landing({ onStart, onDemo }) {
  const [items, setItems] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { let on = true; store.showcase().then(l => on && setItems(l)); return () => { on = false } }, [])

  const rows = useMemo(() => {
    const base = items && items.length ? items.map(i => ({ id: i.id, ratio: (i.w || 1) / (i.h || 1), src: i.src })) : PLACEHOLDER
    const out = Array.from({ length: ROWS }, () => [])
    base.forEach((it, i) => out[i % ROWS].push(it))
    return out.map(list => { let l = list.length ? list : base; while (l.length < 8) l = l.concat(l); return l })
  }, [items])

  const demo = async () => { setBusy(true); const r = await store.demoLogin(); setBusy(false); if (r.user) onDemo(r.user) }

  return (
    <div className="l2">
      <div className="l2-wall" aria-hidden="true">
        {rows.map((list, r) => (
          <div className="l2-row" key={r}>
            <div className={'l2-track' + (r % 2 ? ' rev' : '')} style={{ animationDuration: SPEEDS[r] + 's' }}>
              {[0, 1].map(half => list.map((it, i) => (
                <div className="l2-item" key={half + '-' + i} style={{ aspectRatio: it.ratio }}>
                  {it.src ? <img src={it.src} alt="" loading="lazy" decoding="async" draggable={false} /> : null}
                </div>
              )))}
            </div>
          </div>
        ))}
      </div>
      <div className="l2-shade" />

      <header className="l2-top">
        <span className="logo">그려온</span>
        <button className="l2-textbtn" onClick={() => onStart('login')}>로그인</button>
      </header>

      <main className="l2-copy">
        <p className="l2-kicker">그림 성장 아카이브</p>
        <h1 className="l2-title">흩어진 내 그림을,<br />그린 순서대로.</h1>
        <p className="l2-lead">X에 올린 그림도, 태블릿 속 그림도 한곳에 모으면<br />내 그림이 얼마나 늘었는지 보여요.</p>
        <div className="l2-actions">
          <button className="l2-btn" onClick={demo} disabled={busy}>{busy ? '여는 중…' : '가입 없이 둘러보기'}</button>
          <button className="l2-btn ghost" onClick={() => onStart('signup')}>가입하기</button>
        </div>
      </main>

      <p className="l2-foot"><span className="l2-pc">PC 화면에 맞춰 만든 서비스예요. 폰에서는 일부 화면이 어색할 수 있어요.</span><br />올린 그림은 AI 학습에 쓰이지 않아요 · 나만 보기로 둔 그림은 나만 볼 수 있어요</p>
    </div>
  )
}
