import React from 'react'
import PeriodPicker from './PeriodPicker.jsx'
import { Seg, useApp } from './components.jsx'
import { DEFAULT_FORMS, addValue, valuesOf, patchOf } from './names.js'
import { TagInput } from './TagSorter.jsx'
import { inferWork } from './stats.js'

// 작품 정보 입력 칸 (업로드 상세 · 작품 상세 수정에 같이 씀)
export default function ArtFields({ a, onChange, works = [], characters = [] }) {
  const up = patch => onChange({ ...a, ...patch })
  const app = useApp() || {}
  // 캐릭터를 적었는데 원작이 비어 있으면, 전에 같은 캐릭터에 쓴 원작을 자동으로 넣는다
  const addChar = name => {
    const p = addValue(a, 'character', name)
    const w = !a.work && app.charWork ? inferWork(app.charWork, p.character) : ''
    up(w ? { ...p, work: w } : p)
  }
  const forms = [...new Set([...DEFAULT_FORMS, ...(app.forms || [])])]
  return (
    <div>
      <div className="field"><label>그린 시기</label><PeriodPicker value={a.period} onChange={period => up({ period })} /></div>
      <div className="field">
        <label>원작</label>
        <input className="input" list="works-list" placeholder="원작 이름 (내 창작이면 오리지널)" value={a.work} onChange={e => up({ work: e.target.value })} />
        <datalist id="works-list">{works.map(w => <option key={w} value={w} />)}</datalist>
        <div className="merge-pick" style={{ marginTop: 6 }}>
          {['오리지널', ...works.filter(w => w !== '오리지널').slice(0, 7)].map(w => <button type="button" key={w} className={'chip sm' + (a.work === w ? ' on' : '')} onClick={() => up({ work: a.work === w ? '' : w })}>{w}</button>)}
        </div>
      </div>
      <div className="field">
        <label>캐릭터 (여러 명 가능)</label>
        <ChipField value={valuesOf(a, 'character')} onAdd={addChar} onChange={list => up(patchOf('character', list))} options={characters} listId="chars-list" placeholder="이름을 적고 Enter" />
        <div className="merge-pick" style={{ marginTop: 6 }}>{characters.filter(c => !valuesOf(a, 'character').includes(c)).slice(0, 10).map(c => <button type="button" key={c} className="chip sm" onClick={() => addChar(c)}>+ {c}</button>)}</div>
        <span className="t-caption">캐릭터를 넣으면 전에 쓴 원작이 자동으로 들어가요 (원작 칸이 비어 있을 때만)</span>
      </div>
      <div className="field">
        <label>형식 (여러 개 가능)</label>
        <ChipField value={valuesOf(a, 'form')} onAdd={v => up(addValue(a, 'form', v))} onChange={list => up(patchOf('form', list))} options={forms} listId="forms-list" placeholder="SD, 크로키, 낙서처럼 적고 Enter (목록에 없으면 새로 생겨요)" />
        <div className="merge-pick" style={{ marginTop: 6 }}>{forms.filter(f => !valuesOf(a, 'form').includes(f)).slice(0, 14).map(f => <button type="button" key={f} className="chip sm" onClick={() => up(addValue(a, 'form', f))}>+ {f}</button>)}</div>
      </div>
      <div className="field"><label>공개범위</label>
        <Seg value={a.visibility} onChange={visibility => up({ visibility })} options={[['featured', '대표작'], ['public', '전체 공개'], ['private', '나만 보기']]} />
      </div>
      <div className="field"><label>해시태그 (선택)</label><TagInput value={a.tags || []} onChange={tags => up({ tags })} /><span className="t-caption">× 를 누르면 그 태그만 지워져요</span></div>
      <div className="field"><label>원본 게시물 링크 (선택)</label><input className="input" placeholder="https://x.com/…/status/…" value={a.snsUrl} onChange={e => up({ snsUrl: e.target.value })} /></div>
      <TimelapseField a={a} up={up} />
      <label className="check"><input type="checkbox" checked={a.pick} onChange={e => up({ pick: e.target.checked })} /> <span><b>Artist's Pick</b> · 공개 페이지 맨 위에 먼저 보여줘요</span></label>
    </div>
  )
}

// 타임랩스 영상 (선택): 파일은 저장할 때 올라감
const MAX_MB = 50
function TimelapseField({ a, up }) {
  const ref = React.useRef()
  const [err, setErr] = React.useState('')
  const pick = f => {
    if (!f) return
    if (!f.type.startsWith('video/')) return setErr('영상 파일(mp4, mov, webm)만 넣을 수 있어요.')
    if (f.size > MAX_MB * 1024 * 1024) return setErr(`${MAX_MB}MB 이하 영상만 넣을 수 있어요. 지금 파일은 ${Math.round(f.size / 1024 / 1024)}MB예요.`)
    setErr(''); up({ tlFile: f, timelapse: { name: f.name } })
  }
  return (
    <div className="field"><label>타임랩스 영상 (선택)</label>
      {a.timelapse ? (
        <div className="row" style={{ alignItems: 'center' }}>
          <span className="tl-name">🎬 {a.timelapse.name || '타임랩스 영상'}</span>
          <button type="button" className="btn ghost sm" onClick={() => ref.current.click()}>바꾸기</button>
          <button type="button" className="btn ghost sm" onClick={() => up({ tlFile: null, timelapse: null })}>빼기</button>
        </div>
      ) : (
        <button type="button" className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => ref.current.click()}>영상 파일 고르기</button>
      )}
      <span className={'t-caption' + (err ? ' err-text' : '')}>{err || `그리는 과정을 녹화한 영상을 함께 보여줄 수 있어요 · ${MAX_MB}MB 이하`}</span>
      <input ref={ref} type="file" accept="video/*" hidden onChange={e => { pick(e.target.files[0]); e.target.value = '' }} />
    </div>
  )
}

// 칩으로 여러 개 넣는 칸 (Enter·쉼표로 추가, × 로 빼기, 목록에서 고르기)
function ChipField({ value = [], onAdd, onChange, options = [], listId, placeholder }) {
  const [text, setText] = React.useState('')
  const add = () => { const v = text.trim().replace(/\s+x\s+/i, ' × '); if (v) onAdd(v); setText('') }
  return (
    <div className="taginput">
      {value.map(t => <span key={t} className="tagchip">{t}<button type="button" onClick={() => onChange(value.filter(x => x !== t))} aria-label={`${t} 빼기`}>×</button></span>)}
      <input list={listId} value={text} placeholder={value.length ? '더 넣기' : placeholder} onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() } if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1)) }} onBlur={add} />
      <datalist id={listId}>{options.map(o => <option key={o} value={o} />)}</datalist>
    </div>
  )
}
