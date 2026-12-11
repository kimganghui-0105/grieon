// 이름 묶음: 같은 원작·캐릭터·형식·CP를 가리키는 여러 표기(해시태그·약자·일본어·영어)를 하나로 묶어요.
// 묶음 = { id, field: 'work'|'character'|'form'|'couple', ko, en, ja, aliases: [...] }
// 그림에는 한국어 풀네임(ko)으로 저장하고, 보여줄 때만 보는 사람 언어(ko/en/ja)로 바꿔요.
// 묶음은 사용자마다 따로 저장돼요 (users.name_groups).

export const norm = s => String(s || '').toLowerCase().replace(/[\s_·・\-.,'’()!?×]/g, '')

// ---------- 칸 ----------
// work: 문자열 1개 / character: "A, B" 문자열 / form · couple: 배열
export const FIELDS = [
  ['work', '원작'], ['character', '캐릭터'], ['form', '형식'],
]
export const fieldLabel = f => (FIELDS.find(x => x[0] === f) || [, f])[1]

export const charsOf = v => String((v && typeof v === 'object' ? v.character : v) || '').split(/\s*[,，、]\s*/).map(s => s.trim()).filter(Boolean)
export const joinChars = list => uniq(list).join(', ')
const uniq = list => { const seen = new Set(); return list.map(s => String(s).trim()).filter(s => s && !seen.has(norm(s)) && seen.add(norm(s))) }

// 그림의 그 칸 값들 (항상 배열)
export function valuesOf(a, field) {
  if (field === 'work') return a.work ? [a.work] : []
  if (field === 'character') return charsOf(a)
  if (field === 'form') return Array.isArray(a.forms) ? a.forms : []
  if (field === 'couple') return Array.isArray(a.couples) ? a.couples : []
  return []
}
// 그 칸을 값 배열로 바꾸는 patch
export function patchOf(field, list) {
  const l = uniq(list)
  if (field === 'work') return { work: l[0] || '' }
  if (field === 'character') return { character: l.join(', ') }
  if (field === 'form') return { forms: l }
  if (field === 'couple') return { couples: l }
  return {}
}
export const hasValue = (a, field, name) => valuesOf(a, field).some(v => norm(v) === norm(name))

// CP "A × B" → ['A', 'B']
export const coupleChars = cp => String(cp || '').split(/\s*(?:×|✕|&|\/|\sx\s|\sX\s)\s*/).map(s => s.trim()).filter(Boolean)

// 값 하나 추가 (CP면 두 캐릭터도 캐릭터 칸에 추가, 원작은 바꾸기)
export function addValue(a, field, name) {
  if (field === 'work') return { work: name }
  const p = patchOf(field, [...valuesOf(a, field), name])
  if (field === 'couple') Object.assign(p, patchOf('character', [...charsOf(a), ...coupleChars(name)]))
  return p
}
export const removeValue = (a, field, name) => patchOf(field, valuesOf(a, field).filter(v => norm(v) !== norm(name)))

// 예전 코드 호환
export const hasChar = (a, name) => hasValue(a, 'character', name)
export const addChar = (v, name) => joinChars([...charsOf(v), name])
export const removeChar = (v, name) => joinChars(charsOf(v).filter(c => norm(c) !== norm(name)))

// ---------- 형식 기본 목록 (직접 적어서 더 넣을 수 있어요) ----------
export const DEFAULT_FORMS = ['일러스트', '낙서', '러프', '크로키', '선화', '흑백', '채색', 'SD', '두상', '전신', '만화', '움짤', '팬아트', '오리지널', '연성', '연습', '리메이크']

// ---------- "기본 묶음 불러오기"로 넣어주는 예시 (사용자가 고치거나 지울 수 있음) ----------
export const DEFAULT_GROUPS = [
  ['work', '죠죠의 기묘한 모험', "JoJo's Bizarre Adventure", 'ジョジョの奇妙な冒険', ['JJBA', 'JOJO', '죠죠', '죠기묘', '죠죠의기묘한모험', 'ジョジョ']],
  ['work', '진격의 거인', 'Attack on Titan', '進撃の巨人', ['AOT', 'SNK', '진격', '진격의거인', 'AttackOnTitan', 'Shingeki']],
  ['work', 'Fate', 'Fate', 'Fate', ['FGO', 'FSN', '페그오', '페이트', 'フェイト', 'FateGrandOrder', 'FateStayNight']],
  ['work', '강철의 연금술사', 'Fullmetal Alchemist', '鋼の錬金術師', ['FMA', '강연', '강철의연금술사', 'ハガレン']],
  ['character', '귀도 미스타', 'Guido Mista', 'グイード・ミスタ', ['GuidoMista', '구이도 미스타', '구이도미스타', '미스타', 'Mista', 'ミスタ']],
  ['character', '카쿄인 노리아키', 'Noriaki Kakyoin', '花京院典明', ['NoriakiKakyoin', 'KakyoinNoriaki', '노리아키 카쿄인', '노리아키카쿄인', '카쿄인', 'Kakyoin', '花京院']],
  ['character', '키라 요시카게', 'Kira Yoshikage', '吉良吉影', ['KiraYoshikage', '키라', '키라요시카게', '吉良']],
  ['character', '레오네 아바키오', 'Leone Abbacchio', 'レオーネ・アバッキオ', ['LeoneAbbacchio', '아바키오', 'アバッキオ']],
  ['character', '브루노 부차라티', 'Bruno Bucciarati', 'ブローノ・ブチャラティ', ['BrunoBucciarati', '부차라티', 'ブチャラティ']],
  ['character', '죠르노 죠바나', 'Giorno Giovanna', 'ジョルノ・ジョバァーナ', ['GiornoGiovanna', '죠르노', 'ジョルノ']],
  ['character', '히가시카타 죠스케', 'Josuke Higashikata', '東方仗助', ['JosukeHigashikata', '죠스케', '仗助']],
  ['character', '디오 브란도', 'Dio Brando', 'ディオ・ブランドー', ['DIO', '디오', 'ディオ']],
  ['character', '초콜라타', 'Cioccolata', 'チョコラータ', []],
  ['character', '세코', 'Secco', 'セッコ', []],
  ['character', '라이너 브라운', 'Reiner Braun', 'ライナー・ブラウン', ['라이너', '1일1라이너', 'ライナー', 'Reiner']],
  ['character', '에렌 예거', 'Eren Yeager', 'エレン・イェーガー', ['에렌', 'エレン', 'Eren']],
  ['form', 'SD', 'Chibi', 'ちびキャラ', ['chibi', '꼬마', 'SD캐릭터', 'ちび', 'デフォルメ']],
  ['form', '크로키', 'Croquis', 'クロッキー', ['croquis', '크로키를빙자한뭔갈그리기']],
  ['form', '낙서', 'Doodle', '落書き', ['doodle', 'rkgk', 'らくがき', '落書']],
  ['form', '러프', 'Rough', 'ラフ', ['rough', 'sketch']],
  ['form', '만화', 'Comic', '漫画', ['comic', 'manga', 'マンガ', '컷만화']],
  ['form', '움짤', 'Animation', 'アニメーション', ['gif', 'animation', 'anime']],
  ['form', '리메이크', 'Redraw', '描き直し', ['ArtProgress', 'redraw', '다시그리기', 'remake']],
  ['couple', '브루노 부차라티 × 레오네 아바키오', 'Bucciarati × Abbacchio', 'ブチャアバ', ['BruAbba', 'BuchiAbba', '브루아바', '부차아바', 'ブチャアバ']],
].map(([field, ko, en, ja, aliases]) => ({ id: field + ':' + ko, field, ko, en, ja, aliases }))

export const newGroupId = () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

// 묶음에 속한 모든 표기 (정규화)
export const keysOf = g => new Set([g.ko, g.en, g.ja, ...(g.aliases || [])].filter(Boolean).map(norm))

export function groupOf(field, v, groups = []) {
  if (!v) return null
  const k = norm(v)
  return groups.find(g => g.field === field && keysOf(g).has(k)) || null
}

// 이 그림이 이 묶음에 들어가나? (칸 값 중 하나가 묶음 표기거나, 해시태그가 묶음 표기)
//  원작은 칸이 비어 있을 때만 해시태그를 봐요
export function inGroup(a, g, extraKeys) {
  const keys = extraKeys ? new Set([...keysOf(g), ...extraKeys]) : keysOf(g)
  const vals = valuesOf(a, g.field)
  if (g.field === 'work' && vals.length) return keys.has(norm(vals[0]))
  return vals.some(v => keys.has(norm(v))) || (a.tags || []).some(t => keys.has(norm(t)))
}

// 이 그림에 묶음을 적용한 결과 patch (바뀔 게 없으면 null)
//  원작: 풀네임으로 바꾸기 / 캐릭터·형식·CP: 묶음 표기는 풀네임으로 바꾸고, 태그에 있으면 풀네임 추가 (다른 값은 그대로)
//  CP를 넣으면 두 캐릭터도 캐릭터 칸에 추가
export function applyGroup(a, g, extraKeys) {
  if (!inGroup(a, g, extraKeys)) return null
  const keys = extraKeys ? new Set([...keysOf(g), ...extraKeys]) : keysOf(g)
  if (g.field === 'work') return a.work !== g.ko ? { work: g.ko } : null
  const now = valuesOf(a, g.field)
  const next = [...now.map(v => keys.has(norm(v)) ? g.ko : v), g.ko]
  const p = patchOf(g.field, next)
  if (g.field === 'couple') Object.assign(p, patchOf('character', [...charsOf(a), ...coupleChars(g.ko)]))
  const changed = Object.entries(p).some(([k, v]) => JSON.stringify(v) !== JSON.stringify(k === 'character' ? joinChars(charsOf(a)) : a[k] ?? (Array.isArray(v) ? [] : '')))
  return changed ? p : null
}

// 보는 사람 언어: 한국어 · 일본어 · 영어 (그 밖의 언어는 영어)
export function viewerLang() {
  const l = (typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) || 'ko'
  return l.startsWith('ko') ? 'ko' : l.startsWith('ja') ? 'ja' : 'en'
}

// 저장된 이름 → 그 언어로 보여줄 이름 (묶음이 없거나 그 언어 이름이 비어 있으면 적힌 그대로)
export function nameIn(field, v, lang = 'ko', groups = []) {
  const g = groupOf(field, v, groups)
  if (!g) return v
  return (lang !== 'ko' && g[lang]) || g.ko || v
}

const scriptOf = t => /[가-힣]/.test(t) ? 'ko' : /[぀-ヿ一-鿿]/.test(t) ? 'ja' : 'en'

// 다른 언어 대표 해시태그: 내 그림에 실제로 가장 많이 달린 태그 → 없으면 그 언어 풀네임(띄어쓰기 없이)
export function otherTags(field, v, lang = 'ko', arts = [], groups = []) {
  const g = groupOf(field, v, groups); if (!g) return []
  const keys = keysOf(g), count = new Map()
  arts.forEach(a => (a.tags || []).forEach(t => keys.has(norm(t)) && count.set(t, (count.get(t) || 0) + 1)))
  const out = []
  ;['ko', 'en', 'ja'].filter(l => l !== lang).forEach(l => {
    const used = [...count.entries()].filter(([t]) => scriptOf(t) === l).sort((x, y) => y[1] - x[1])[0]?.[0]
    const t = (used || g[l] || '').replace(/[\s・·×]/g, '')
    if (t && !out.some(x => norm(x) === norm(t))) out.push(t)
  })
  return out
}

// 상세 화면용: "키라 요시카게 (#KiraYoshikage · #吉良吉影)"
export function labelWithTags(field, v, lang = 'ko', arts = [], groups = []) {
  if (!v) return ''
  const name = nameIn(field, v, lang, groups)
  const tags = otherTags(field, v, lang, arts, groups)
  return tags.length ? `${name} (${tags.map(t => '#' + t).join(' · ')})` : name
}
