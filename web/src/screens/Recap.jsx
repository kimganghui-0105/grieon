import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useApp, Img, Modal, Seg } from '../components.jsx'
import { imageUrl } from '../store.js'
import { monthText } from '../period.js'
import { go } from '../nav.js'
import GrowthCard from './GrowthCard.jsx'
import { dayOf, monthOf, yearOf, byOld, countBy, charKey, keyHas, monthPick, ymd, loadImg, cover, savePng } from '../stats.js'

const SHADES = ['#111111', '#4a4a4a', '#808080', '#b4b4b4', '#dcdcdc']

export default function Recap() {
  const { arts, openDetail, user } = useApp()
  const yearsHave = useMemo(() => [...new Set(arts.map(yearOf).filter(Boolean))].sort((a, b) => b - a), [arts])
  const [picked, setYear] = useState(null)
  // 그림을 불러오기 전에 화면이 먼저 열려도 연도가 비지 않게: 고른 연도 → 올해 → 그림이 있는 가장 최근 연도
  const thisYear = new Date().getFullYear()
  const year = yearsHave.includes(picked) ? picked : yearsHave.includes(thisYear) ? thisYear : yearsHave[0]
  const [pieBy, setPieBy] = useState('char')
  const [card, setCard] = useState(false)
  const [growth, setGrowth] = useState(null)

  const list = useMemo(() => arts.filter(a => yearOf(a) === year), [arts, year])
  const days = useMemo(() => { const m = new Map(); list.forEach(a => { const d = dayOf(a); if (d) m.set(d, (m.get(d) || 0) + 1) }); return m }, [list])
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => monthPick(list.filter(a => monthOf(a) === i + 1))), [list])
  const monthCounts = useMemo(() => Array.from({ length: 12 }, (_, i) => list.filter(a => monthOf(a) === i + 1).length), [list])
  const pie = useMemo(() => countBy(list, pieBy === 'char' ? charKey : pieBy === 'form' ? a => a.forms || [] : a => a.work || null), [list, pieBy])
  const topChar = useMemo(() => countBy(list, charKey)[0], [list])
  const topWork = useMemo(() => countBy(list, a => a.work || null)[0], [list])
  const grow = useMemo(() => {
    // 올해 2장 이상 그린 캐릭터 중 가장 많이 그린 캐릭터의 첫 그림·마지막 그림
    for (const [k] of countBy(list, charKey)) {
      const l = byOld(list.filter(a => keyHas(charKey(a), k)))
      if (l.length >= 2) return { k, a: l[0], b: l.at(-1), n: l.length }
    }
    return null
  }, [list])
  const busiest = monthCounts.indexOf(Math.max(...monthCounts))

  if (!yearsHave.length) return <div className="page"><h1 className="t-title">연말결산</h1><div className="empty" style={{ marginTop: 24 }}><p>그린 시기가 정해진 그림이 아직 없어요.</p><button className="btn" onClick={() => go('#/upload')}>그림 올리러 가기</button></div></div>

  return (
    <div className="page">
      <div className="page-head"><div><h1 className="t-title">{year} 그림 결산</h1><div className="sub">한 해 동안 그린 그림을 숫자와 그림으로 정리해요</div></div><span className="spacer" />
        <select className="select" style={{ width: 'auto' }} value={year} onChange={e => setYear(Number(e.target.value))}>{yearsHave.map(y => <option key={y} value={y}>{y}년</option>)}</select>
        <button className="btn" onClick={() => setCard(true)} disabled={!list.length}>결산 이미지 만들기</button>
      </div>

      <div className="rc-stats">
        <Stat n={`${list.length}장`} t="올해 그린 그림" />
        <Stat n={`${days.size}일`} t="그림을 올린 날" />
        <Stat n={busiest >= 0 && monthCounts[busiest] ? `${busiest + 1}월` : '-'} t={`가장 많이 그린 달 (${monthCounts[busiest] || 0}장)`} />
        <Stat n={topChar ? topChar[0].split(' · ').at(-1) : '-'} t={topChar ? `가장 많이 그린 캐릭터 (${topChar[1]}장)` : '가장 많이 그린 캐릭터'} />
      </div>

      <section className="rc-sec">
        <h2 className="t-heading">그림 잔디</h2>
        <div className="sub" style={{ marginBottom: 12 }}>그림을 그린 날을 칸으로 칠했어요. 진할수록 그날 많이 그린 거예요.</div>
        <Grass year={year} days={days} />
        {list.length - [...days.values()].reduce((s, n) => s + n, 0) > 0 && <div className="t-caption" style={{ marginTop: 8 }}>날짜 없이 분기만 정해진 그림 {list.length - [...days.values()].reduce((s, n) => s + n, 0)}장은 잔디에서 빠져요.</div>}
      </section>

      <section className="rc-sec">
        <div className="row" style={{ alignItems: 'center', marginBottom: 12 }}><h2 className="t-heading">최애 비중</h2><span className="spacer" /><Seg value={pieBy} onChange={setPieBy} options={[['char', '캐릭터'], ['work', '원작'], ['form', '형식']]} /></div>
        {pie.length ? <Donut data={pie} total={pie.reduce((s, [, n]) => s + n, 0)} /> : <div className="t-caption">원작·캐릭터가 정해진 그림이 없어요.</div>}
      </section>

      <section className="rc-sec">
        <h2 className="t-heading">월별 대표 그림</h2>
        <div className="sub" style={{ marginBottom: 12 }}>대표작 → Artist's Pick → 그 달에 가장 마지막에 그린 그림 순서로 골랐어요.</div>
        <div className="rc-months">{months.map((a, i) => (
          <div key={i} className="rc-month" onClick={() => a && openDetail(a.id)}>
            {a ? <Img id={a.id} alt={a.title} /> : <div className="ph" />}
            <span>{i + 1}월{monthCounts[i] ? ` · ${monthCounts[i]}장` : ''}</span>
          </div>))}</div>
      </section>

      {grow && <section className="rc-sec">
        <h2 className="t-heading">올해 가장 많이 그린 캐릭터의 변화</h2>
        <div className="sub" style={{ marginBottom: 12 }}>{grow.k} · 올해 {grow.n}장</div>
        <div className="pair">
          <figure onClick={() => openDetail(grow.a.id)}><Img id={grow.a.id} /><figcaption>{monthText(grow.a.period)} · 올해 처음</figcaption></figure>
          <figure onClick={() => openDetail(grow.b.id)}><Img id={grow.b.id} /><figcaption>{monthText(grow.b.period)} · 올해 마지막</figcaption></figure>
        </div>
        <button className="btn ghost" style={{ marginTop: 12 }} onClick={() => setGrowth(grow)}>성장 카드 만들기</button>
      </section>}

      {card && <RecapCard year={year} list={list} months={months} days={days} topChar={topChar} topWork={topWork} user={user} close={() => setCard(false)} />}
      {growth && <GrowthCard a={growth.a} b={growth.b} close={() => setGrowth(null)} />}
    </div>
  )
}

const Stat = ({ n, t }) => <div className="rc-stat"><b>{n}</b><span>{t}</span></div>

function Grass({ year, days }) {
  const start = new Date(year, 0, 1), end = new Date(year, 11, 31)
  const cells = []
  for (let i = 0; i < start.getDay(); i++) cells.push(null)
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) cells.push(ymd(d))
  const lv = n => (!n ? 0 : n === 1 ? 1 : n === 2 ? 2 : 3)
  return (
    <div className="grass-wrap">
      <div className="grass">{cells.map((d, i) => d ? <i key={i} className={'l' + lv(days.get(d))} title={`${d} · ${days.get(d) || 0}장`} /> : <i key={i} className="blank" />)}</div>
      <div className="grass-legend t-micro">적음 <i className="l0" /><i className="l1" /><i className="l2" /><i className="l3" /> 많음</div>
    </div>
  )
}

function Donut({ data, total }) {
  const top = data.slice(0, 4)
  const rest = data.slice(4).reduce((s, [, n]) => s + n, 0)
  const parts = rest ? [...top, ['기타', rest]] : top
  const R = 60, C = 2 * Math.PI * R
  let off = 0
  return (
    <div className="donut">
      <svg viewBox="0 0 160 160" width="180" height="180"><g transform="rotate(-90 80 80)">
        {parts.map(([k, n], i) => { const len = (n / total) * C; const el = <circle key={k} cx="80" cy="80" r={R} fill="none" stroke={SHADES[i]} strokeWidth="28" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} />; off += len; return el })}
      </g><text x="80" y="76" textAnchor="middle" fontSize="13" fill="#6b6b6b">총</text><text x="80" y="96" textAnchor="middle" fontSize="20" fontWeight="700">{total}장</text></svg>
      <ul>{parts.map(([k, n], i) => <li key={k}><i style={{ background: SHADES[i] }} /><span>{k}</span><b>{Math.round((n / total) * 100)}%</b><span className="t-caption">{n}장</span></li>)}</ul>
    </div>
  )
}

// 결산 이미지 (X에 올릴 수 있는 1080×1350)
function RecapCard({ year, list, months, days, topChar, topWork, user, close }) {
  const { showToast } = useApp()
  const ref = useRef()
  const [tpl, setTpl] = useState('white')
  const [png, setPng] = useState(null)
  useEffect(() => {
    let alive = true
    ;(async () => {
      const imgs = await Promise.all(months.map(a => a ? imageUrl(a.id).then(loadImg) : null))
      if (!alive) return
      const W = 1080, H = 1350, c = ref.current; c.width = W; c.height = H
      const g = c.getContext('2d'), F = 'Pretendard Variable, Pretendard, sans-serif'
      const bg = tpl === 'white' ? '#fff' : '#111', fg = tpl === 'white' ? '#111' : '#fff', sub = tpl === 'white' ? '#6b6b6b' : '#b0b0b0'
      g.fillStyle = bg; g.fillRect(0, 0, W, H)
      const pad = 64
      g.fillStyle = fg; g.font = `800 64px ${F}`; g.fillText(`${year} 그림 결산`, pad, pad + 56)
      g.fillStyle = sub; g.font = `500 28px ${F}`; g.fillText(`@${user.handle}`, pad, pad + 104)
      const top = pad + 150, gap = 14, cw = (W - pad * 2 - gap * 3) / 4, ch = cw
      imgs.forEach((img, i) => {
        const x = pad + (i % 4) * (cw + gap), y = top + Math.floor(i / 4) * (ch + gap + 30)
        cover(g, img, x, y, cw, ch)
        g.fillStyle = sub; g.font = `500 22px ${F}`; g.fillText(`${i + 1}월`, x, y + ch + 26)
      })
      const sy = top + 3 * (ch + gap + 30) + 30
      g.strokeStyle = sub; g.lineWidth = 1; g.beginPath(); g.moveTo(pad, sy); g.lineTo(W - pad, sy); g.stroke()
      const stats = [[`${list.length}장`, '그린 그림'], [`${days.size}일`, '그린 날'], [topChar ? topChar[0].split(' · ').at(-1) : '-', '최애 캐릭터'], [topWork ? topWork[0] : '-', '최애 원작']]
      const sw = (W - pad * 2) / 4
      stats.forEach(([n, t], i) => {
        const x = pad + i * sw
        g.fillStyle = fg; g.font = `800 40px ${F}`; let s = n; while (g.measureText(s).width > sw - 16 && s.length > 1) s = s.slice(0, -1); if (s !== n) s += '…'; g.fillText(s, x, sy + 64)
        g.fillStyle = sub; g.font = `500 22px ${F}`; g.fillText(t, x, sy + 98)
      })
      g.fillStyle = sub; g.font = `700 20px ${F}`; g.textAlign = 'right'; g.fillText('그려온', W - pad, H - 40); g.textAlign = 'left'
    })()
    return () => { alive = false }
  }, [tpl, year, list, months, days, topChar, topWork, user])
  return (
    <Modal title="결산 이미지" onClose={close}>
      <div className="gc">
        <div><canvas ref={ref} />{png && <div style={{ marginTop: 16 }}><div className="t-caption">저장이 안 되면 이 이미지를 길게 눌러(PC는 우클릭) 저장하세요</div><img src={png} alt="결산 이미지" style={{ width: '100%', border: '1px solid var(--line)', borderRadius: 8 }} /></div>}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="field"><label>배경</label><Seg value={tpl} onChange={setTpl} options={[['white', '흰색'], ['black', '검정']]} /></div>
          <p className="t-caption" style={{ margin: 0 }}>월마다 대표 그림 1장씩 12칸, 아래에 올해 숫자가 들어가요. X에 올리기 좋은 4:5 크기예요.</p>
          <button className="btn" onClick={() => { setPng(savePng(ref.current, `그려온_${year}_결산.png`)); showToast('이미지를 저장했어요') }}>이미지로 저장 (PNG)</button>
        </div>
      </div>
    </Modal>
  )
}
