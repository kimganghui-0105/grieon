import React, { useEffect, useMemo, useState } from 'react'
import { useApp, Img } from '../components.jsx'
import { monthText, spanText } from '../period.js'
import { go } from '../nav.js'
import GrowthCard from './GrowthCard.jsx'
import { dayOf, monthOf, yearOf, byOld, countBy, charKey, keyHas, fmtDay } from '../stats.js'

// 성장: 캐릭터 하나를 골라, 그 캐릭터를 그려 온 그림을 크게 두 장 나란히 보고
// 아래 줄에서 그림을 눌러 비교할 두 장을 직접 바꿔요.
export default function Growth() {
  const { arts, openDetail } = useApp()
  const [card, setCard] = useState(null)
  const dated = useMemo(() => byOld(arts.filter(a => yearOf(a))), [arts])

  const chars = useMemo(() => countBy(dated, charKey).filter(([, n]) => n >= 2), [dated])
  const [ch, setCh] = useState('')
  const cur = ch || chars[0]?.[0] || ''
  const TOP = 8
  const [more, setMore] = useState(false)
  const shown = more ? chars : chars.slice(0, TOP).concat(chars.slice(TOP).filter(([k]) => k === cur))

  const line = useMemo(() => dated.filter(a => keyHas(charKey(a), cur)), [dated, cur])
  const [L, setL] = useState(null), [R, setR] = useState(null), [side, setSide] = useState('R')
  useEffect(() => { setL(null); setR(null); setSide('R') }, [cur])
  const left = line.find(a => a.id === L) || line[0]
  const right = line.find(a => a.id === R) || line[line.length - 1]
  const [a, b] = left && right && byOld([left, right])[0] === left ? [left, right] : [right, left]

  const years = useMemo(() => {
    const m = new Map(); line.forEach(x => { const y = yearOf(x); if (!m.has(y)) m.set(y, []); m.get(y).push(x) }); return [...m]
  }, [line])

  // 1년 전 오늘 (있을 때만 아래에 작게)
  const ago = useMemo(() => {
    const now = new Date(), y = now.getFullYear()
    return dated.filter(x => { const d = dayOf(x); if (!d || Number(d.slice(0, 4)) >= y) return false; const t = new Date(y, Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))); return Math.abs(t - now) <= 3 * 864e5 }).reverse()
  }, [dated])
  const pairs = useMemo(() => arts.filter(x => x.redrawOf && arts.some(o => o.id === x.redrawOf)).map(x => ({ b: x, a: arts.find(o => o.id === x.redrawOf) })), [arts])

  if (!dated.length) return <div className="page"><h1 className="t-title">성장</h1><div className="empty" style={{ marginTop: 24 }}><p>그린 시기가 정해진 그림이 아직 없어요.</p><button className="btn" onClick={() => go('#/upload')}>그림 올리러 가기</button></div></div>
  if (!chars.length) return <div className="page"><h1 className="t-title">성장</h1><div className="empty" style={{ marginTop: 24 }}><p>같은 캐릭터를 2장 이상 그리면, 여기서 예전 그림과 지금 그림을 나란히 볼 수 있어요.</p><button className="btn" onClick={() => go('#/sort')}>그림에 캐릭터 정하러 가기</button></div></div>

  const pick = id => (side === 'L' ? setL(id) : setR(id))

  return (
    <div className="gr">
      <nav className="gr-names" aria-label="캐릭터 고르기">
        {shown.map(([k, n]) => <button key={k} className={k === cur ? 'on' : ''} onClick={() => setCh(k)}>{k}<sup>{n}</sup></button>)}
        {chars.length > TOP && <button className="more" onClick={() => setMore(!more)}>{more ? '접기' : `+${chars.length - TOP}명`}</button>}
      </nav>

      <header className="gr-head">
        <h1 className="gr-title">{cur}</h1>
        <p className="gr-meta"><b>{spanText(a.period, b.period)}</b> 동안 {line.length}장 · {monthText(line[0].period)} — {monthText(line[line.length - 1].period)}</p>
      </header>

      <div className="gr-pair">
        {[[a, 'L'], [b, 'R']].map(([x, s], i) => {
          const which = left === x ? 'L' : 'R'
          return (
            <figure key={i} className={'gr-fig' + (side === which ? ' sel' : '')} onClick={() => setSide(which)}>
              <div className="gr-frame"><Img id={x.id} /></div>
              <figcaption><span className="gr-date">{monthText(x.period)}</span><span className="gr-idx">{line.indexOf(x) + 1} / {line.length}</span></figcaption>
            </figure>
          )
        })}
      </div>

      <p className="gr-hint">위에서 바꿀 그림을 고르고, 아래에서 다른 그림을 누르면 바뀌어요</p>

      <div className="gr-strip">
        {years.map(([y, list]) => (
          <div className="gr-year" key={y}>
            <span className="gr-y">{y}</span>
            <div className="gr-thumbs">
              {list.map(x => (
                <button key={x.id} className={'gr-th' + (x === left ? ' l' : '') + (x === right ? ' r' : '')} onClick={() => pick(x.id)} title={monthText(x.period)}>
                  <Img id={x.id} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="gr-actions">
        <button className="gr-link" onClick={() => setCard({ a, b })}>이 두 장으로 성장 카드 만들기 →</button>
        <button className="gr-link" onClick={() => openDetail(b.id)}>그림 정보 보기</button>
      </div>

      {(ago.length > 0 || pairs.length > 0) && (
        <section className="gr-more">
          {ago.length > 0 && <div>
            <h2 className="gr-h2">1년 전 오늘</h2>
            <div className="gr-row">{ago.slice(0, 6).map(x => <button key={x.id} className="gr-th big" onClick={() => openDetail(x.id)}><Img id={x.id} /><span>{x.period.year}년 {fmtDay(dayOf(x))}</span></button>)}</div>
          </div>}
          {pairs.length > 0 && <div>
            <h2 className="gr-h2">다시 그린 그림</h2>
            {pairs.map(({ a: o, b: n }) => (
              <div key={n.id} className="gr-redraw">
                <button className="gr-th big" onClick={() => openDetail(o.id)}><Img id={o.id} /><span>원래 · {monthText(o.period)}</span></button>
                <span className="gr-arrow">{spanText(o.period, n.period)} 뒤</span>
                <button className="gr-th big" onClick={() => openDetail(n.id)}><Img id={n.id} /><span>다시 · {monthText(n.period)}</span></button>
              </div>
            ))}
          </div>}
        </section>
      )}

      {card && <GrowthCard a={card.a} b={card.b} close={() => setCard(null)} />}
    </div>
  )
}
