// X(트위터) 아카이브에서 내가 올린 그림을 꺼냄
// - data/tweets.js : 게시글 목록 (날짜, 글, 첨부 이미지)
// - data/tweets_media/ : 실제 이미지 파일 (파일명 = 게시글ID-원본파일명)
// ZIP 파일 그대로 넣어도 되고, 압축을 푼 폴더를 골라도 됨
import { unzip } from 'fflate'
import { tagsOf } from './TagSorter.jsx'

const isTweetsJs = n => /(^|\/)tweets?(-part\d+)?\.js$/.test(n) && !/tweets?_media\//.test(n)
const isMedia = n => /(^|\/)tweets?_media\/[^/]+\.(jpe?g|png|webp)$/i.test(n)
const NOT_ARCHIVE = 'X 아카이브가 아닌 것 같아요. X에서 받은 ZIP 파일이나, 압축을 푼 폴더(안에 data 폴더가 있는 것)를 골라주세요.'

function unzipAsync(buf) {
  return new Promise((res, rej) => unzip(buf, { filter: f => isTweetsJs(f.name) || isMedia(f.name) }, (e, out) => e ? rej(e) : res(out)))
}

function parseTweetsJs(text) {
  // "window.YTD.tweets.part0 = [ ... ]" → 배열
  const i = text.indexOf('[')
  return JSON.parse(text.slice(i)).map(x => x.tweet || x)
}

const cleanTitle = t => t.replace(/https?:\/\/\S+/g, '').replace(/[#@]\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 30)
const typeOf = n => /\.png$/i.test(n) ? 'image/png' : /\.webp$/i.test(n) ? 'image/webp' : 'image/jpeg'

// 게시글 목록 + 이미지 찾기 함수 → 가져올 그림 목록
function collect(tweets, getMedia) {
  const out = []
  for (const t of tweets) {
    const text = t.full_text || t.text || ''
    if (/^RT @/.test(text)) continue // 리트윗은 내 그림이 아님
    const list = t.extended_entities?.media || t.entities?.media || []
    for (const m of list) {
      if (m.type && m.type !== 'photo') continue
      const base = (m.media_url_https || m.media_url || '').split('/').pop()
      const blob = getMedia(`${t.id_str}-${base}`, base)
      if (!blob) continue
      out.push({
        tweetId: t.id_str,
        reply: !!(t.in_reply_to_status_id_str || t.in_reply_to_status_id),
        multi: list.length > 1,
        date: new Date(t.created_at).getTime(),
        tags: (t.entities?.hashtags || []).map(h => h.text).concat(tagsOf(text)).filter((v, i, arr) => arr.indexOf(v) === i),
        text: text.replace(/\s*https:\/\/t\.co\/\S+$/g, '').trim(),
        title: cleanTitle(text),
        url: `https://x.com/i/status/${t.id_str}`,
        blob,
        name: base,
      })
    }
  }
  out.sort((a, b) => a.date - b.date)
  return out
}

// ZIP 파일 그대로
// 반환: { found: [{ tweetId, date(ms), text, title, url, blob, name }], tweetCount }
export async function readXArchive(file, { onProgress } = {}) {
  onProgress?.('ZIP 파일을 여는 중이에요…')
  const buf = new Uint8Array(await file.arrayBuffer())
  const files = await unzipAsync(buf)
  const names = Object.keys(files)
  const tweetFiles = names.filter(isTweetsJs)
  if (!tweetFiles.length) throw new Error(NOT_ARCHIVE)
  const dec = new TextDecoder()
  const tweets = tweetFiles.flatMap(n => parseTweetsJs(dec.decode(files[n])))
  const media = new Map(names.filter(isMedia).map(n => [n.split('/').pop(), files[n]]))
  onProgress?.('그림이 있는 게시글을 찾는 중이에요…')
  const found = collect(tweets, (key, base) => media.has(key) ? new Blob([media.get(key)], { type: typeOf(base) }) : null)
  return { found, tweetCount: tweets.length }
}

// 압축을 푼 폴더: [{ path: 'twitter-.../data/tweets.js', file: File }, ...]
export async function readXArchiveFolder(entries, { onProgress } = {}) {
  onProgress?.('폴더를 살펴보는 중이에요…')
  const tweetFiles = entries.filter(e => isTweetsJs(e.path))
  if (!tweetFiles.length) {
    const onlyMedia = entries.some(e => isMedia(e.path))
    throw new Error(onlyMedia ? 'tweets_media 폴더만 고른 것 같아요. 한 단계 위의 폴더(data 폴더가 보이는 폴더)를 골라주세요.' : NOT_ARCHIVE)
  }
  const tweets = (await Promise.all(tweetFiles.map(e => e.file.text()))).flatMap(parseTweetsJs)
  // 이미지는 여기서 읽지 않고 파일 그대로 씀 (폴더가 커도 빠름)
  const media = new Map(entries.filter(e => isMedia(e.path)).map(e => [e.path.split('/').pop(), e.file]))
  onProgress?.('그림이 있는 게시글을 찾는 중이에요…')
  const found = collect(tweets, key => media.get(key) || null)
  return { found, tweetCount: tweets.length }
}

// <input webkitdirectory>로 고른 파일 목록 → entries
export const entriesFromFileList = files => [...files].map(f => ({ path: f.webkitRelativePath || f.name, file: f }))

// 폴더를 끌어다 놓았을 때: 안쪽 파일을 전부 찾아서 entries로
export async function entriesFromDrop(dataTransfer) {
  const roots = [...(dataTransfer.items || [])].map(i => i.webkitGetAsEntry?.()).filter(Boolean)
  const out = []
  const readAll = reader => new Promise((res, rej) => {
    const all = []
    const next = () => reader.readEntries(batch => batch.length ? (all.push(...batch), next()) : res(all), rej)
    next()
  })
  const walk = async (entry, path) => {
    if (entry.isFile) {
      // 필요한 파일만 담음 (영상 등은 건너뜀)
      const p = path + entry.name
      if (isTweetsJs(p) || isMedia(p)) out.push({ path: p, file: await new Promise((res, rej) => entry.file(res, rej)) })
    } else if (entry.isDirectory) {
      for (const child of await readAll(entry.createReader())) await walk(child, path + entry.name + '/')
    }
  }
  for (const r of roots) await walk(r, '')
  return out
}
