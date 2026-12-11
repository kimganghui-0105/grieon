import React, { useEffect, useMemo, useState } from 'react'
import { Modal } from './components.jsx'

// X 아카이브에서 찾은 사진 중 "가져올 것만" 고르는 창
// 해시태그(넣기/빼기) · 연도 · 답글 · 글자 검색으로 거르고, 썸네일에서 하나씩 빼기
const PAGE = 60

function Thumb({ f, on, toggle }) {
  const [url, setUrl] = useState(null)
  useEffect(() => { const u = URL.createObjectURL(f.blob); setUrl(u); return () => URL.revokeObjectURL(u) }, [f])
  return (
    <button type="button" className={'xp-thumb' + (on ? ' on' : '')} onClick={toggle} title={f.text}>
      {url && <img src={url} alt="" loading="lazy" />}
      <span className="xp-check">{on ? '✓' : ''}</span>
      <span className="xp-date">{new Date(f.date).toISOString().slice(0, 10)}</span>
    </button>
  )
}

export default function XPicker({ found, tweetCount, onDone, onClose }) {
  const years = useMemo(() => [...new Set(found.map(f => new Date(f.date).getFullYear()))].sort(), [found])
  const tags = useMemo(() => {
    const m = new Map(); found.forEach(f => (f.tags || []).forEach(t => m.set(t, (m.get(t) || 0) + 1)))
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [found])
  const untagged = useMemo(() => found.filter(f => !(f.tags || []).length).length, [found])
  const [inc, setInc] = useState([])     // 이 태그가 있는 것만
  const [exc, setExc] = useState([])     // 이 태그가 있으면 빼기
  const [from, setFrom] = useState(years[0]), [to, setTo] = useState(years[years.length - 1])
  const [noReply, setNoReply] = useState(true)
  const [noTag, setNoTag] = useState('') // '' | 'only' | 'add' | 'hide'
  const [q, setQ] = useState(''), [tagQ, setTagQ] = useState('')
  const [off, setOff] = useState(new Set()) // 썸네일에서 직접 뺀 것
  const [page, setPage] = useState(0)

  const key = f => f.tweetId + '/' + f.name
  const list = useMemo(() => found.filter(f => {
    const y = new Date(f.date).getFullYear(), ts = f.tags || []
    if (y < from || y > to) return false
    if (noReply && f.reply) return false
    if (noTag === 'only' && ts.length) return false
    if (noTag === 'hide' && !ts.length) return false
    if (inc.length && !inc.some(t => ts.includes(t)) && !(noTag === 'add' && !ts.length)) return false
    if (exc.some(t => ts.includes(t))) return false
    if (q.trim() && !f.text.toLowerCase().includes(q.trim().toLowerCase())) return false
    return true
  }), [found, inc, exc, from, to, noReply, q, noTag])
  useEffect(() => setPage(0), [inc, exc, from, to, noReply, q, noTag])
  const chosen = list.filter(f => !off.has(key(f)))
  const pages = Math.max(1, Math.ceil(list.length / PAGE))
  const shown = list.slice(page * PAGE, page * PAGE + PAGE)

  // 태그 칩: 한 번 누르면 "이 태그만", 두 번 누르면 "이 태그 빼기", 세 번이면 원래대로
  const cycle = t => {
    if (inc.includes(t)) { setInc(inc.filter(x => x !== t)); setExc([...exc, t]) }
    else if (exc.includes(t)) setExc(exc.filter(x => x !== t))
    else setInc([...inc, t])
  }
  const tagList = tags.filter(([t]) => !tagQ || t.toLowerCase().includes(tagQ.toLowerCase())).slice(0, tagQ ? 60 : 30)
  const pageAll = on => setOff(o => { const n = new Set(o); shown.forEach(f => on ? n.delete(key(f)) : n.add(key(f))); return n })

  return (
    <Modal title="X에서 가져올 그림 고르기" onClose={onClose} width={1040}>
      <p className="t-caption">게시글 {tweetCount.toLocaleString()}개에서 사진 <b>{found.length.toLocaleString()}장</b>을 찾았어요. 그림이 아닌 사진도 섞여 있으니, 아래에서 걸러서 가져오세요.<br />추천 순서: ① 그림에 늘 붙이던 태그를 눌러 먼저 가져오기 → ② 다시 열어서 '태그 없는 것만 보기' + 연도별로 썸네일 보며 고르기 (이미 가져온 건 다시 안 나와요)</p>

      <div className="xp-filters">
        <div className="xp-row">
          <b>해시태그</b>
          <input className="input sm" placeholder="태그 찾기" value={tagQ} onChange={e => setTagQ(e.target.value)} style={{ width: 140 }} />
          <span className="t-caption">한 번 누르면 <b>이 태그만</b>, 두 번 누르면 <b>이 태그 빼기</b></span>
          {(inc.length > 0 || exc.length > 0 || noTag) && <button className="btn link" onClick={() => { setInc([]); setExc([]); setNoTag('') }}>태그 조건 지우기</button>}
        </div>
        <div className="xp-row">
          <b>태그 없는 사진</b>
          {[['', '그대로'], ['only', '태그 없는 것만 보기'], ['add', '고른 태그에 더해서 같이 넣기'], ['hide', '빼기']].map(([k, l]) => <button key={k} type="button" className={'chip sm' + (noTag === k ? ' on' : '')} onClick={() => setNoTag(k)}>{l}</button>)}
          <span className="t-caption">{untagged.toLocaleString()}장</span>
        </div>
        <div className="xp-tags">
          {tagList.map(([t, n]) => <button key={t} type="button" className={'chip sm' + (inc.includes(t) ? ' on' : exc.includes(t) ? ' xp-exc' : '')} onClick={() => cycle(t)}>{exc.includes(t) ? '−' : inc.includes(t) ? '+' : ''}#{t} <span className="t-caption">{n}</span></button>)}
          {!tagList.length && <span className="t-caption">태그가 없어요</span>}
        </div>
        <div className="xp-row">
          <b>올린 해</b>
          <select className="select sm" value={from} onChange={e => setFrom(+e.target.value)}>{years.map(y => <option key={y} value={y}>{y}년부터</option>)}</select>
          <select className="select sm" value={to} onChange={e => setTo(+e.target.value)}>{years.map(y => <option key={y} value={y}>{y}년까지</option>)}</select>
          <label className="row" style={{ gap: 6, marginLeft: 12 }}><input type="checkbox" checked={noReply} onChange={e => setNoReply(e.target.checked)} />답글로 올린 사진 빼기</label>
          <input className="input sm" placeholder="글 내용으로 찾기" value={q} onChange={e => setQ(e.target.value)} style={{ width: 170, marginLeft: 'auto' }} />
        </div>
      </div>

      <div className="xp-row" style={{ margin: '12px 0 8px' }}>
        <b>{list.length.toLocaleString()}장</b><span className="t-caption">이 조건에 맞아요 · 그중 {chosen.length.toLocaleString()}장 선택됨 · 사진을 누르면 빼기/넣기</span>
        <span className="spacer" />
        <button className="btn link" onClick={() => pageAll(true)}>이 페이지 모두 선택</button>
        <button className="btn link" onClick={() => pageAll(false)}>이 페이지 모두 빼기</button>
      </div>
      <div className="xp-grid">{shown.map(f => <Thumb key={key(f)} f={f} on={!off.has(key(f))} toggle={() => setOff(o => { const n = new Set(o); n.has(key(f)) ? n.delete(key(f)) : n.add(key(f)); return n })} />)}</div>
      {list.length === 0 && <div className="empty">조건에 맞는 사진이 없어요. 태그나 연도 조건을 풀어보세요.</div>}
      {pages > 1 && <div className="xp-row" style={{ justifyContent: 'center', marginTop: 10 }}>
        <button className="btn ghost sm" disabled={!page} onClick={() => setPage(page - 1)}>이전</button>
        <span className="t-caption">{page + 1} / {pages} 페이지</span>
        <button className="btn ghost sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>다음</button>
      </div>}

      <div className="xp-row" style={{ marginTop: 16, borderTop: '1px solid var(--line)', paddingTop: 14 }}>
        {chosen.length > 500 && <span className="t-caption err-text">한 번에 {chosen.length.toLocaleString()}장은 많아요. 태그나 연도로 나눠서 가져오는 걸 추천해요.</span>}
        <span className="spacer" />
        <button className="btn ghost" onClick={onClose}>취소</button>
        <button className="btn" disabled={!chosen.length} onClick={() => onDone(chosen)}>{chosen.length.toLocaleString()}장 가져오기</button>
      </div>
    </Modal>
  )
}
