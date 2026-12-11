import React, { useEffect, useRef, useState, createContext, useContext } from 'react'
import { imageUrl, videoUrl } from './store.js'
import { chipText, isUndecided, label } from './period.js'

export const AppCtx = createContext(null)
export const useApp = () => useContext(AppCtx)

export const VIS = { featured: '대표작', public: '전체 공개', private: '나만 보기' }

export function Img({ id, alt = '', style, className, onClick }) {
  const [src, setSrc] = useState(null)
  useEffect(() => { let on = true; imageUrl(id).then(u => on && setSrc(u)); return () => { on = false } }, [id])
  if (!src) return <div className={'ph ' + (className || '')} style={{ ...style, background: '#f5f5f5' }} onClick={onClick} />
  return <img src={src} alt={alt} style={style} className={className} onClick={onClick} draggable={false} />
}

export function PeriodChip({ p, small }) {
  const cls = isUndecided(p) ? 'und' : p.status === 'estimated' ? 'est' : 'conf'
  return <span className={`chip static ${cls} ${small ? 'sm' : ''}`}>{chipText(p)}</span>
}

export function VisBadge({ v }) {
  return <span className={`badge ${v}`}>{VIS[v]}</span>
}

export function Modal({ title, onClose, children, width }) {
  useEffect(() => {
    const k = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={width ? { maxWidth: width } : null}>
        <div className="modal-head"><b className="t-heading" style={{ fontSize: 18 }}>{title}</b><span className="spacer" /><button className="xbtn" onClick={onClose} aria-label="닫기">×</button></div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

export function Seg({ value, options, onChange }) {
  return <div className="seg">{options.map(([v, t]) => <button key={v} type="button" className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{t}</button>)}</div>
}

export function workLabel(a) {
  return a.work ? (a.character ? `${a.work} · ${a.character}` : a.work) : '원작 미정'
}

export function metaLine(a) {
  return `${label(a.period)} · ${workLabel(a)}`
}

// 타임랩스 영상 보기
export function TimelapseVideo({ tl }) {
  const [src, setSrc] = useState(null)
  useEffect(() => { let on = true; videoUrl(tl).then(u => on && setSrc(u)); return () => { on = false } }, [tl?.path, tl?.v])
  if (!tl?.path) return null
  return (
    <div><div className="t-caption" style={{ marginBottom: 6 }}>타임랩스</div>
      {src ? <video className="tl-video" src={src} controls playsInline preload="metadata" controlsList="nodownload" onContextMenu={e => e.preventDefault()} /> : <div className="t-caption">영상을 불러오는 중…</div>}
    </div>
  )
}

// 눌러서 펼치는 메뉴. items: [{ label, hint?, onClick, disabled?, danger? }] (false는 건너뜀)
export function Dropdown({ label, items, className = 'btn ghost sm', up = false, align = 'left' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const h = e => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const k = e => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [open])
  return (
    <div className="dd" ref={ref}>
      <button type="button" className={className} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>{label} <span aria-hidden="true">▾</span></button>
      {open && (
        <div className={'dd-menu' + (up ? ' up' : '') + (align === 'right' ? ' right' : '')} role="menu">
          {items.filter(Boolean).map((it, i) => (
            <button key={i} type="button" role="menuitem" className={it.danger ? 'danger' : ''} disabled={it.disabled} onClick={() => { setOpen(false); it.onClick() }}>
              <span>{it.label}</span>{it.hint && <span className="dd-hint">{it.hint}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
