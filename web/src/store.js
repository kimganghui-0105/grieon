// 데이터 저장: 우리 백엔드(Node.js API + PostgreSQL)와 통신
// 화면(Next.js)에서 /api/... 로 부르면 next.config.js가 백엔드 컨테이너로 넘겨줌
export const mode = 'server'
const API = '/api'

async function call(path, { method = 'GET', body, form } = {}) {
  const res = await fetch(API + path, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: form || (body ? JSON.stringify(body) : undefined),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) { const e = new Error(data.error || '요청에 실패했어요'); e.field = data.field; e.status = res.status; throw e }
  return data
}
const asErr = e => ({ error: { [e.field || 'email']: e.message } })

export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16) }))

// ---------- 계정 ----------
export async function signUp(f) { try { return await call('/auth/signup', { method: 'POST', body: f }) } catch (e) { return asErr(e) } }
export async function demoLogin() { try { return await call('/auth/demo', { method: 'POST', body: {} }) } catch (e) { return asErr(e) } }
export async function logIn(f) { try { return await call('/auth/login', { method: 'POST', body: f }) } catch (e) { return asErr(e) } }
export async function logOut() { await call('/auth/logout', { method: 'POST' }) }
export async function currentUser() { try { return (await call('/me')).user } catch { return null } }
export const checkLinks = () => call('/artworks/check-links', { method: 'POST', body: {} })
export const clearLinks = ids => call('/artworks/check-links', { method: 'POST', body: { clear: ids } })
export async function updateUser(id, patch) {
  const { email, ...rest } = patch
  try { return await call('/me', { method: 'PATCH', body: rest }) } catch (e) { return { error: { [e.field || 'handle']: e.message } } }
}
export async function userByHandle(handle) { return (await call('/users/' + encodeURIComponent(handle))).user }

// 첫 화면에 흐르는 그림 (로그인 없이)
export async function showcase() {
  try { return (await call('/showcase')).items.map(i => ({ ...i, src: `${API}/files/${i.imagePath}` })) } catch { return [] }
}

// ---------- 작품 ----------
const urlCache = new Map()
const fileUrl = p => `${API}/files/${p}`

export async function getArtworks(userId) {
  const { artworks } = await call(`/users/${userId}/artworks`)
  artworks.forEach(a => { if (!urlCache.has(a.id) && a.imagePath) urlCache.set(a.id, fileUrl(a.imagePath)) })
  return artworks
}

// 바뀐 것만 서버에 반영 (추가 · 수정 · 삭제)
const pendingDelete = new Map()
export async function saveArtworks(userId, list, prev = []) {
  const before = new Map(prev.map(a => [a.id, a]))
  const now = new Map(list.map(a => [a.id, a]))
  const changed = list.filter(a => JSON.stringify(a) !== JSON.stringify(before.get(a.id)))
  const removed = prev.filter(a => !now.has(a.id))
  if (changed.length) {
    changed.forEach(a => { clearTimeout(pendingDelete.get(a.id)); pendingDelete.delete(a.id) })
    await call('/artworks', { method: 'PUT', body: { artworks: changed } })
  }
  if (removed.length) {
    await call('/artworks/delete', { method: 'POST', body: { ids: removed.map(a => a.id) } })
    // 되돌리기(5초) 시간이 지나면 파일도 지움
    removed.forEach(a => pendingDelete.set(a.id, setTimeout(() => {
      call('/files/' + a.id, { method: 'DELETE' }).catch(() => {})
      if (a.timelapse?.path) call('/files/' + a.id + '_timelapse', { method: 'DELETE' }).catch(() => {})
      pendingDelete.delete(a.id)
    }, 8000)))
  }
}

async function putFile(name, blob) {
  const form = new FormData()
  form.append('file', blob, name)
  return (await call('/files/' + name, { method: 'POST', form })).path
}

export async function putImage(id, blob) {
  const path = await putFile(id, blob)
  urlCache.set(id, fileUrl(path))
  return path
}
export async function removeImage() {}
export async function imageUrl(id) { return urlCache.get(id) || null }
export function cacheImageUrl(id, url) { urlCache.set(id, url) }

// ---------- 타임랩스 영상 ----------
export async function putVideo(id, file) { return await putFile(id + '_timelapse', file) }
export async function removeVideo(path) { if (path) await call('/files/' + path.split('/').pop(), { method: 'DELETE' }).catch(() => {}) }
export async function videoUrl(tl) { return tl?.path ? fileUrl(tl.path) + '?v=' + (tl.v || '') : null }

// 저장 직전: 새로 고른 타임랩스 영상을 올리고, 뺀 영상은 지움
export async function finalizeTimelapse(a, before) {
  const { tlFile, ...rest } = a
  if (tlFile) {
    const path = await putVideo(a.id, tlFile)
    rest.timelapse = { path, name: tlFile.name, v: Date.now() }
  } else if (!rest.timelapse && before?.timelapse?.path) {
    await removeVideo(before.timelapse.path)
  }
  return rest
}
