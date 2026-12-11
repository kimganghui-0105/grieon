import React from 'react'
import { Seg } from './components.jsx'
import { fromQuarter, undecided, years, isUndecided } from './period.js'

// 제작 시기 입력: 정확한 날짜 / 연도+분기 / 시기 미정
export default function PeriodPicker({ value, onChange }) {
  const mode = isUndecided(value) ? 'none' : value.kind === 'date' ? 'date' : 'quarter'
  const setMode = m => {
    if (m === 'none') onChange(undecided())
    else if (m === 'date') {
      const y = value.year || new Date().getFullYear()
      const mm = value.q ? String(value.q * 3 - 2).padStart(2, '0') : '01'
      onChange({ status: 'confirmed', kind: 'date', date: value.date || `${y}-${mm}-01`, year: y, q: value.q || 1 })
    } else onChange(fromQuarter(value.year || new Date().getFullYear(), value.q || 1))
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Seg value={mode} onChange={setMode} options={[['date', '정확한 날짜'], ['quarter', '연도+분기'], ['none', '시기 미정']]} />
      {mode === 'date' && (
        <input className="input" type="date" value={value.date} onChange={e => {
          const d = e.target.value; if (!d) return
          const [y, m] = d.split('-').map(Number)
          onChange({ status: 'confirmed', kind: 'date', date: d, year: y, q: Math.floor((m - 1) / 3) + 1 })
        }} />
      )}
      {mode === 'quarter' && (
        <div className="row">
          <select className="select" value={value.year} onChange={e => onChange(fromQuarter(e.target.value, value.q))}>{years().map(y => <option key={y} value={y}>{y}년</option>)}</select>
          <select className="select" value={value.q} onChange={e => onChange(fromQuarter(value.year, e.target.value))}>{[1, 2, 3, 4].map(q => <option key={q} value={q}>{q}분기</option>)}</select>
        </div>
      )}
    </div>
  )
}
