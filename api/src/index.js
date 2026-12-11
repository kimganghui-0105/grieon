// ARTPOLIO 백엔드 (Node.js + Express + PostgreSQL)
import express from 'express'
import cookieParser from 'cookie-parser'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import multer from 'multer'
import pg from 'pg'
import fs from 'fs'
import path from 'path'

const PORT = process.env.PORT || 4000
const SECRET = process.env.JWT_SECRET || 'artpolio-dev-secret'
const UPLOAD_DIR = process.env.UPLOAD_DIR || '/data/uploads'
// FILE_STORE=db 이면 그림을 PostgreSQL 안에 저장 (Render 무료 서버는 다시 켜질 때 디스크 파일이 지워져서)
const FILE_STORE = process.env.FILE_STORE === 'db' ? 'db' : 'disk'
const MAX_MB = 50
fs.mkdirSync(UPLOAD_DIR, { recursive: true })

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === '1' ? { rejectUnauthorized: false } : undefined })

// 파일 읽기·쓰기·지우기 (저장소에 따라)
const files = {
  async put(uid, name, buf, type) {
    if (FILE_STORE === 'db') return db.query('insert into files (user_id, name, type, data) values ($1,$2,$3,$4) on conflict (user_id, name) do update set type=$3, data=$4', [uid, name, type, buf])
    const dir = path.join(UPLOAD_DIR, uid); fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, name), buf); fs.writeFileSync(path.join(dir, name + '.type'), type)
  },
  async get(uid, name) {
    if (FILE_STORE === 'db') { const r = await db.query('select type, data from files where user_id::text=$1 and name=$2', [uid, name]); return r.rows[0] ? { type: r.rows[0].type, buf: r.rows[0].data } : null }
    const f = path.join(UPLOAD_DIR, uid, name); if (!fs.existsSync(f)) return null
    const t = f + '.type'
    return { type: fs.existsSync(t) ? fs.readFileSync(t, 'utf8') : 'application/octet-stream', file: f }
  },
  async del(uid, name) {
    if (FILE_STORE === 'db') return db.query('delete from files where user_id=$1 and name=$2', [uid, name])
    for (const f of [name, name + '.type']) fs.rmSync(path.join(UPLOAD_DIR, uid, f), { force: true })
  },
}
const app = express()
app.use(express.json({ limit: '2mb' }))
app.use(cookieParser())

// ---------- 로그인 확인 ----------
const COOKIE = 'artpolio_token'
const sign = id => jwt.sign({ id }, SECRET, { expiresIn: '30d' })
function who(req) { try { return jwt.verify(req.cookies[COOKIE], SECRET).id } catch { return null } }
const auth = (req, res, next) => { req.uid = who(req); if (!req.uid) return res.status(401).json({ error: '로그인이 필요해요.' }); next() }
const setCookie = (res, id) => res.cookie(COOKIE, sign(id), { httpOnly: true, sameSite: 'lax', maxAge: 30 * 864e5 })
const pub = u => u && ({ id: u.id, email: u.email, name: u.name, title: u.title, bio: u.bio, handle: u.handle, link: u.link, nameGroups: u.name_groups || [], settings: u.settings || {} })
const wrap = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: '서버에서 문제가 생겼어요. 잠시 뒤 다시 해주세요.' }) })

// ---------- 계정 ----------
app.post('/auth/signup', wrap(async (req, res) => {
  const { email = '', password = '', name = '' } = req.body
  const mail = email.trim().toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(mail)) return res.status(400).json({ field: 'email', error: '이메일 형식이 맞지 않아요.' })
  if (password.length < 8) return res.status(400).json({ field: 'password', error: '비밀번호는 8자 이상이어야 해요.' })
  if ((await db.query('select 1 from users where email=$1', [mail])).rowCount) return res.status(409).json({ field: 'email', error: '이미 가입된 이메일이에요. 로그인하거나 다른 이메일을 써주세요.' })
  const base = mail.split('@')[0].replace(/[^a-z0-9_]/g, '') || 'me'
  let handle = base, i = 2
  while ((await db.query('select 1 from users where handle=$1', [handle])).rowCount) handle = base + i++
  const nm = name.trim() || base
  const { rows } = await db.query('insert into users (email, password_hash, name, title, handle) values ($1,$2,$3,$4,$5) returning *', [mail, await bcrypt.hash(password, 10), nm, `${nm}의 아카이브`, handle])
  setCookie(res, rows[0].id); res.json({ user: pub(rows[0]) })
}))

app.post('/auth/login', wrap(async (req, res) => {
  const { email = '', password = '' } = req.body
  const { rows } = await db.query('select * from users where email=$1', [email.trim().toLowerCase()])
  if (!rows[0] || !(await bcrypt.compare(password, rows[0].password_hash))) return res.status(401).json({ field: 'password', error: '이메일 또는 비밀번호가 맞지 않아요. 다시 확인해주세요.' })
  setCookie(res, rows[0].id); res.json({ user: pub(rows[0]) })
}))

// 데모: 가입 없이 둘러보기. 임시 계정을 만들고, 대표 계정의 공개 그림을 복사해 채워줘요. (원본은 건드리지 않아요)
app.post('/auth/demo', wrap(async (req, res) => {
  await db.query("delete from users where email like 'demo-%@demo.local' and created_at < now() - interval '1 day'")
  const key = Math.random().toString(36).slice(2, 10)
  const handle = 'demo-' + key
  const { rows } = await db.query('insert into users (email, password_hash, name, title, handle) values ($1,$2,$3,$4,$5) returning *',
    [`demo-${key}@demo.local`, await bcrypt.hash(Math.random().toString(36), 4), '데모 체험', '데모 아카이브', handle])
  const uid = rows[0].id
  const owner = await showcaseOwner()
  if (owner) {
    await db.query(`insert into artworks (id, user_id, title, work, character, visibility, pick, sns_url, description, period, w, h, image_path, tags, forms, couples, created_at)
      select gen_random_uuid(), $1, a.title, a.work, a.character, 'public', a.pick, a.sns_url, '', a.period, a.w, a.h, a.image_path, a.tags, a.forms, '[]'::jsonb, a.created_at
      from artworks a join users u on u.id=a.user_id where u.handle=$2 and a.visibility in ('featured','public') and a.image_path is not null`, [uid, owner])
  }
  setCookie(res, uid); res.json({ user: pub(rows[0]) })
}))

app.post('/auth/logout', (req, res) => { res.clearCookie(COOKIE); res.json({ ok: true }) })

app.get('/me', wrap(async (req, res) => {
  const id = who(req); if (!id) return res.json({ user: null })
  const { rows } = await db.query('select * from users where id=$1', [id]); res.json({ user: pub(rows[0]) || null })
}))

app.patch('/me', auth, wrap(async (req, res) => {
  const f = req.body, keys = ['name', 'title', 'bio', 'handle', 'link'].filter(k => typeof f[k] === 'string')
  // 이름 묶음(같은 원작·캐릭터의 여러 표기)은 따로 저장
  // 설정 (예: 공개 페이지에 CP 보여주기)
  if (f.settings && typeof f.settings === 'object') {
    const st = { showCp: !!f.settings.showCp }
    await db.query('update users set settings=$2 where id=$1', [req.uid, JSON.stringify(st)])
    if (!keys.length && !Array.isArray(f.nameGroups)) { const { rows } = await db.query('select * from users where id=$1', [req.uid]); return res.json({ user: pub(rows[0]) }) }
  }
  if (Array.isArray(f.nameGroups)) {
    const clean = f.nameGroups.slice(0, 200).map(g => ({ id: String(g.id || ''), field: ['work', 'character', 'form', 'couple'].includes(g.field) ? g.field : 'work', ko: String(g.ko || '').slice(0, 60), en: String(g.en || '').slice(0, 60), ja: String(g.ja || '').slice(0, 60), aliases: (Array.isArray(g.aliases) ? g.aliases : []).map(x => String(x).slice(0, 60)).slice(0, 50) })).filter(g => g.ko)
    await db.query('update users set name_groups=$2 where id=$1', [req.uid, JSON.stringify(clean)])
    if (!keys.length) { const { rows } = await db.query('select * from users where id=$1', [req.uid]); return res.json({ user: pub(rows[0]) }) }
  }
  if (!keys.length) return res.status(400).json({ error: '바꿀 내용이 없어요.' })
  if (f.handle && !/^[a-z0-9_]{2,20}$/.test(f.handle)) return res.status(400).json({ field: 'handle', error: '영문 소문자·숫자·밑줄(_)로 2~20자만 쓸 수 있어요.' })
  try {
    const { rows } = await db.query(`update users set ${keys.map((k, i) => `${k}=$${i + 2}`).join(', ')} where id=$1 returning *`, [req.uid, ...keys.map(k => f[k])])
    res.json({ user: pub(rows[0]) })
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ field: 'handle', error: '이미 쓰고 있는 주소예요. 다른 주소를 입력해주세요.' })
    throw e
  }
}))

app.get('/users/:handle', wrap(async (req, res) => {
  const { rows } = await db.query('select * from users where handle=$1', [req.params.handle]); res.json({ user: pub(rows[0]) || null })
}))

// ---------- 첫 화면에 흐르는 그림 ----------
// SHOWCASE_HANDLE 에 적은 계정의 대표작·전체 공개 그림만 보내요. 나만 보기 그림과 CP·글 정보는 보내지 않아요.
async function showcaseOwner() {
  if (process.env.SHOWCASE_HANDLE) return process.env.SHOWCASE_HANDLE
  const { rows } = await db.query(`select u.handle from users u join artworks a on a.user_id=u.id
    where a.visibility in ('featured','public') and u.email not like 'demo-%@demo.local'
    group by u.handle order by count(*) desc limit 1`)
  return rows[0]?.handle || ''
}

app.get('/showcase', wrap(async (req, res) => {
  const handle = await showcaseOwner()
  if (!handle) return res.json({ items: [] })
  const { rows } = await db.query(
    `select a.id, a.w, a.h, a.image_path from artworks a join users u on u.id=a.user_id
     where u.handle=$1 and a.visibility in ('featured','public')
     order by coalesce(nullif(a.period->>'date', ''), (a.period->>'year') || '-' || lpad(((a.period->>'q')::int * 3 - 1)::text, 2, '0') || '-15') desc nulls last, a.created_at desc
     limit 24`, [handle])
  res.set('Cache-Control', 'public, max-age=60')
  res.json({ items: rows.map(r => ({ id: r.id, w: r.w, h: r.h, imagePath: r.image_path })) })
}))

// ---------- 작품 ----------
const toApp = r => ({ tags: r.tags || [], id: r.id, title: r.title, work: r.work, character: r.character, visibility: r.visibility, pick: r.pick, snsUrl: r.sns_url, desc: r.description, period: r.period, w: r.w, h: r.h, imagePath: r.image_path, timelapse: r.timelapse, redrawOf: r.redraw_of || null, forms: r.forms || [], couples: r.couples || [], createdAt: new Date(r.created_at).getTime() })

// 내 것이면 전부, 남의 것이면 공개 작품만
app.get('/users/:id/artworks', wrap(async (req, res) => {
  const mine = who(req) === req.params.id
  const { rows } = await db.query(`select * from artworks where user_id=$1 ${mine ? '' : "and visibility <> 'private'"} order by created_at`, [req.params.id])
  let list = rows.map(toApp)
  // 방문자에게는 CP와 그림 설명 글을 보내지 않아요 (글은 원본 게시물에서 봐요)
  if (!mine) list = list.map(a => ({ ...a, couples: [], desc: '' }))
  res.json({ artworks: list })
}))

// 바뀐 작품만 저장
app.put('/artworks', auth, wrap(async (req, res) => {
  const list = Array.isArray(req.body.artworks) ? req.body.artworks : []
  const client = await db.connect()
  try {
    await client.query('begin')
    for (const a of list) {
      let own = await client.query('select a.user_id, u.email from artworks a join users u on u.id=a.user_id where a.id=$1', [a.id])
      // 같은 그림이 임시 데모 계정에 들어 있으면, 그 임시 사본을 지우고 내 계정으로 옮겨요
      if (own.rowCount && own.rows[0].user_id !== req.uid && /^demo-.*@demo\.local$/.test(own.rows[0].email)) {
        await client.query('delete from artworks where id=$1', [a.id]); own = { rowCount: 0, rows: [] }
      }
      if (own.rowCount && own.rows[0].user_id !== req.uid) throw Object.assign(new Error('not owner'), { status: 403 })
      await client.query(`insert into artworks (id, user_id, title, work, character, visibility, pick, sns_url, description, period, w, h, image_path, timelapse, created_at, tags, redraw_of, forms, couples)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14, to_timestamp($15/1000.0), $16, $17, $18, $19)
        on conflict (id) do update set title=$3, work=$4, character=$5, visibility=$6, pick=$7, sns_url=$8, description=$9, period=$10, w=$11, h=$12, image_path=coalesce($13, artworks.image_path), timelapse=$14, tags=$16, redraw_of=$17, forms=$18, couples=$19`,
        [a.id, req.uid, a.title || '', a.work || '', a.character || '', a.visibility || 'public', !!a.pick, a.snsUrl || '', a.desc || '', JSON.stringify(a.period), a.w || 1, a.h || 1, a.imagePath || `${req.uid}/${a.id}`, a.timelapse ? JSON.stringify(a.timelapse) : null, a.createdAt || Date.now(), JSON.stringify(Array.isArray(a.tags) ? a.tags.slice(0, 30) : []), a.redrawOf || null, JSON.stringify(Array.isArray(a.forms) ? a.forms.slice(0, 20) : []), JSON.stringify(Array.isArray(a.couples) ? a.couples.slice(0, 20) : [])])
    }
    await client.query('commit'); res.json({ ok: true })
  } catch (e) { await client.query('rollback'); if (e.status) return res.status(e.status).json({ error: '내 작품만 수정할 수 있어요.' }); throw e }
  finally { client.release() }
}))

app.post('/artworks/delete', auth, wrap(async (req, res) => {
  const ids = req.body.ids || []
  await db.query('delete from artworks where user_id=$1 and id = any($2::uuid[])', [req.uid, ids])
  res.json({ ok: true })
}))

// ---------- 파일 (그림 · 타임랩스) ----------
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_MB * 1024 * 1024 } })
const safe = s => /^[a-zA-Z0-9_-]+$/.test(s)
app.post('/files/:name', auth, upload.single('file'), wrap(async (req, res) => {
  if (!safe(req.params.name) || !req.file) return res.status(400).json({ error: '파일을 올리지 못했어요.' })
  await files.put(req.uid, req.params.name, req.file.buffer, req.file.mimetype || 'application/octet-stream')
  res.json({ path: `${req.uid}/${req.params.name}` })
}))
app.delete('/files/:name', auth, wrap(async (req, res) => {
  if (!safe(req.params.name)) return res.status(400).end()
  await files.del(req.uid, req.params.name)
  res.json({ ok: true })
}))

// 파일 보기: 나만 보기 작품의 그림은 본인만 볼 수 있음
app.get('/files/:uid/:name', wrap(async (req, res) => {
  const { uid, name } = req.params
  if (!safe(uid) || !safe(name)) return res.status(400).end()
  const f = await files.get(uid, name)
  if (!f) return res.status(404).end()
  if (who(req) !== uid) {
    const id = name.replace(/_timelapse$/, '')
    const r = await db.query("select visibility from artworks where id::text=$1 and user_id::text=$2", [id, uid])
    if (!r.rowCount || r.rows[0].visibility === 'private') return res.status(404).end()
  }
  res.type(f.type)
  res.set('Cache-Control', 'private, max-age=3600')
  if (f.buf) res.send(f.buf); else res.sendFile(f.file)
}))

app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: `${MAX_MB}MB 이하 파일만 올릴 수 있어요.` })
  console.error(err); res.status(500).json({ error: '서버에서 문제가 생겼어요.' })
})

// ---------- AI 추천 (그림을 보고 원작·캐릭터·형식 추천) ----------
// 키는 docker-compose.yml 옆 .env 파일의 ANTHROPIC_API_KEY 에서 읽어요 (코드·DB에 저장 안 함)
// AI는 "추천"만 해요. 실제로 넣을지는 사용자가 화면에서 고르고 적용해요.
const AI_KEY = process.env.ANTHROPIC_API_KEY || ''
const AI_MODEL = process.env.AI_MODEL || 'claude-haiku-5-5'
app.get('/ai/status', auth, (req, res) => res.json({ enabled: !!AI_KEY, model: AI_KEY ? AI_MODEL : null }))
app.post('/ai/suggest', auth, wrap(async (req, res) => {
  if (!AI_KEY) return res.status(400).json({ error: 'AI 키가 연결되지 않았어요. .env 파일에 ANTHROPIC_API_KEY를 넣고 다시 실행해주세요.' })
  const { image = '', known = {} } = req.body || {}
  if (!/^[A-Za-z0-9+/=]+$/.test(image) || image.length > 3_000_000) return res.status(400).json({ error: '그림을 읽지 못했어요.' })
  const list = (k, n) => (Array.isArray(known[k]) ? known[k] : []).map(String).slice(0, n).join(', ') || '(없음)'
  const prompt = [
    '이 그림은 한 사람이 그린 팬아트·창작 그림이에요. 그림을 보고 아래를 추천해주세요.',
    '- work: 원작 작품 (모르겠으면 null)',
    '- characters: 그림에 나온 캐릭터 이름 목록 (확실하지 않으면 넣지 말기, 오리지널 캐릭터로 보이면 빈 목록)',
    '- forms: 그림 형식. 이 중에서만 고르기: ' + list('forms', 40),
    '- confidence: 0~1, work와 characters를 얼마나 확신하는지',
    '이름은 가능하면 아래 "이 사람이 쓰는 이름"과 똑같이 적어주세요. 목록에 없으면 한국어 공식 이름으로.',
    '이 사람이 쓰는 원작 이름: ' + list('works', 60),
    '이 사람이 쓰는 캐릭터 이름: ' + list('characters', 150),
    '모르는 건 추측하지 말고 비워두세요. 다른 말 없이 JSON 한 개만 답하세요. 예: {"work":"죠죠의 기묘한 모험","characters":["키라 요시카게"],"forms":["SD","채색"],"confidence":0.8}',
  ].join('\n')
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': AI_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: AI_MODEL, max_tokens: 300, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } }, { type: 'text', text: prompt }] }] }),
    signal: AbortSignal.timeout(45000),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) { console.error('ai', r.status, j?.error?.message); return res.status(502).json({ error: r.status === 401 ? 'AI 키가 맞지 않아요. .env 파일의 키를 확인해주세요.' : 'AI가 지금 답하지 못했어요. 잠시 뒤 다시 해주세요.' }) }
  const text = (j.content || []).map(c => c.text || '').join('')
  let out = {}
  try { out = JSON.parse((text.match(/\{[\s\S]*\}/) || ['{}'])[0]) } catch { out = {} }
  const arr = v => (Array.isArray(v) ? v : []).map(x => String(x).trim()).filter(Boolean).slice(0, 8)
  res.json({ work: out.work ? String(out.work).trim() : null, characters: arr(out.characters), forms: arr(out.forms), confidence: Math.max(0, Math.min(1, Number(out.confidence) || 0)) })
}))

// ---------- X 게시글 링크로 그림 가져오기 ----------
// X 공식 API는 유료라서, 공개 게시글 정보를 읽을 수 있는 곳 3군데를 차례로 시도
const tweetIdOf = u => (String(u).match(/(?:x|twitter|fxtwitter|vxtwitter|fixupx)\.com\/[^/]+\/status(?:es)?\/(\d+)/i) || String(u).match(/^(\d{5,})$/) || [])[1]
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; ARTPOLIO/1.0)' }
async function getJson(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10000) })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  return r.json()
}
const fromSources = [
  // 1) X 임베드용 공개 주소 (X가 직접 운영)
  async id => {
    const token = ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '')
    const j = await getJson(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=ko&token=${token}`)
    const photos = (j.mediaDetails || []).filter(m => m.type === 'photo').map(m => m.media_url_https)
    return { text: j.text || '', date: Date.parse(j.created_at), user: j.user?.screen_name, photos }
  },
  // 2) FxTwitter (외부 무료 서비스)
  async id => {
    const t = (await getJson(`https://api.fxtwitter.com/status/${id}`)).tweet
    return { text: t.text || '', date: (t.created_timestamp || 0) * 1000 || Date.parse(t.created_at), user: t.author?.screen_name, photos: (t.media?.photos || []).map(p => p.url) }
  },
  // 3) vxTwitter (외부 무료 서비스)
  async id => {
    const t = await getJson(`https://api.vxtwitter.com/i/status/${id}`)
    return { text: t.text || '', date: (t.date_epoch || 0) * 1000, user: t.user_screen_name, photos: (t.media_extended || []).filter(m => m.type === 'image').map(m => m.url) }
  },
]
// ---------- 원본 링크 점검 ----------
// SNS가 아닌 링크(노션 등)와, 지워져서 열리지 않는 SNS 게시물 링크를 찾아요. apply=1이면 그 링크를 비워요.
const X_HOSTS = ['x.com', 'twitter.com', 'mobile.twitter.com', 'fxtwitter.com', 'vxtwitter.com', 'fixupx.com']
const SNS_HOSTS = ['pixiv.net', 'instagram.com', 'bsky.app', 'threads.net', 'threads.com', 'tumblr.com', 'posty.pe', 'youtube.com', 'youtu.be', 'tiktok.com', 'facebook.com']
function snsKind(u) {
  let h; try { h = new URL(u).hostname.toLowerCase().replace(/^www\./, '') } catch { return null }
  if (X_HOSTS.includes(h)) return 'x'
  if (SNS_HOSTS.some(d => h === d || h.endsWith('.' + d))) return 'sns'
  return null
}
// { ok: true } 열림 · { ok: false, why } 지워짐이 확실함 · { ok: null } 확인 못 함(그대로 둠)
async function linkAlive(u, kind) {
  if (kind === 'x') {
    const id = tweetIdOf(u); if (!id) return { ok: false, why: '게시글 주소가 아니에요' }
    try {
      const r = await fetch(`https://api.fxtwitter.com/status/${id}`, { headers: UA, signal: AbortSignal.timeout(8000) })
      const j = await r.json().catch(() => null)
      if (j?.tweet) return { ok: true }
      const code = j?.code ?? r.status
      if (code === 404) return { ok: false, why: '게시물이 지워졌어요' }
      if (code === 401) return { ok: true } // 잠금 계정: 팔로워는 볼 수 있으니 그대로 둠
    } catch {}
    return { ok: null }
  }
  try {
    const r = await fetch(u, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(8000) })
    if (r.status === 404 || r.status === 410) return { ok: false, why: '페이지가 없어요' }
    return r.ok ? { ok: true } : { ok: null }
  } catch { return { ok: null } }
}
app.post('/artworks/check-links', auth, wrap(async (req, res) => {
  // 점검 결과에서 고른 링크만 비우기
  if (Array.isArray(req.body?.clear)) {
    const ids = req.body.clear.filter(x => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 5000)
    if (ids.length) await db.query("update artworks set sns_url='' where user_id=$1 and id = any($2::uuid[])", [req.uid, ids])
    return res.json({ cleared: ids.length })
  }
  const { rows } = await db.query("select id, sns_url from artworks where user_id=$1 and sns_url <> ''", [req.uid])
  const notSns = [], dead = [], unknown = []
  const sns = []
  rows.forEach(r => { const k = snsKind(r.sns_url); if (!k) notSns.push(r); else sns.push([r, k]) })
  for (let i = 0; i < sns.length; i += 6) {
    const part = sns.slice(i, i + 6)
    const ok = await Promise.all(part.map(([r, k]) => linkAlive(r.sns_url, k)))
    part.forEach(([r], j) => { if (ok[j].ok === false) dead.push({ ...r, why: ok[j].why }); else if (ok[j].ok === null) unknown.push(r) })
  }
  const pick = l => l.map(r => ({ id: r.id, url: r.sns_url, why: r.why || '' }))
  res.json({ total: rows.length, notSns: pick(notSns), dead: pick(dead), unknown: pick(unknown) })
}))

app.get('/x/status', auth, wrap(async (req, res) => {
  const id = tweetIdOf(req.query.url || '')
  if (!id) return res.status(400).json({ error: 'X 게시글 주소가 아니에요. 예: https://x.com/아이디/status/123…' })
  let last
  for (const src of fromSources) {
    try {
      const t = await src(id)
      if (!t.photos.length) return res.status(404).json({ error: '이 게시글에는 사진이 없어요. (영상·GIF는 가져오지 않아요)' })
      return res.json({ id, url: `https://x.com/${t.user || 'i'}/status/${id}`, text: t.text.replace(/\s*https:\/\/t\.co\/\S+/g, '').trim(), date: t.date || Date.now(), photos: t.photos.map(u => `/api/x/image?u=${encodeURIComponent(u)}`) })
    } catch (e) { last = e }
  }
  console.error('x lookup failed', id, last?.message)
  res.status(502).json({ error: '게시글을 불러오지 못했어요. 삭제됐거나 잠금 계정일 수 있어요.' })
}))
// 그림 파일은 X 이미지 서버(pbs.twimg.com)에서만 받아옴
app.get('/x/image', auth, wrap(async (req, res) => {
  let u; try { u = new URL(req.query.u) } catch { return res.status(400).end() }
  if (u.hostname !== 'pbs.twimg.com') return res.status(400).end()
  if (u.pathname.startsWith('/media/')) { u.searchParams.set('name', 'orig'); if (!u.searchParams.get('format')) { const m = u.pathname.match(/\.(jpg|png|webp)$/); if (m) { u.pathname = u.pathname.replace(/\.(jpg|png|webp)$/, ''); u.searchParams.set('format', m[1]) } } }
  const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) })
  if (!r.ok) return res.status(502).end()
  res.type(r.headers.get('content-type') || 'image/jpeg')
  res.send(Buffer.from(await r.arrayBuffer()))
}))

app.get('/health', (req, res) => res.json({ ok: true }))
// 예전 DB에도 해시태그 칸 추가
// ---------- 시작: 표 만들기 → 칸 추가(예전 DB 맞추기) → 서버 켜기 ----------
const MIGRATIONS = [
  "alter table artworks add column if not exists tags jsonb not null default '[]'",
  "alter table artworks add column if not exists redraw_of text",
  "alter table artworks add column if not exists forms jsonb not null default '[]'",
  "alter table artworks add column if not exists couples jsonb not null default '[]'",
  "alter table users add column if not exists settings jsonb not null default '{}'",
  "alter table users add column if not exists name_groups jsonb not null default '[]'",
  "create table if not exists files (user_id uuid not null, name text not null, type text not null default 'application/octet-stream', data bytea not null, created_at timestamptz not null default now(), primary key (user_id, name))",
]
async function boot() {
  for (let i = 0; i < 20; i++) { try { await db.query('select 1'); break } catch { await new Promise(r => setTimeout(r, 1500)) } }
  try { await db.query(fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')) } catch (e) { console.error('schema', e.message) }
  for (const q of MIGRATIONS) await db.query(q).catch(e => console.error('migrate', e.message))
  app.listen(PORT, () => console.log(`그려온 API: http://localhost:${PORT} · 파일 저장: ${FILE_STORE}`))
}
boot()
