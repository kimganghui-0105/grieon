import React, { useState } from 'react'
import * as store from '../store.js'
import { useApp } from '../components.jsx'

export default function Auth({ onDone, initialTab = 'login', onBack }) {
  const { showToast } = useApp()
  const [tab, setTab] = useState(initialTab)
  const [f, setF] = useState({ email: '', password: '', password2: '', name: '', agree: false })
  const [err, setErr] = useState({})
  const [busy, setBusy] = useState(false)
  const set = k => e => { setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }); setErr({ ...err, [k]: null }) }

  const validate = () => {
    const e = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = '이메일 형식이 아니에요. 예: name@email.com'
    if (f.password.length < 8) e.password = '비밀번호는 8자 이상이어야 해요.'
    if (tab === 'signup') {
      if (!f.name.trim()) e.name = '활동명을 입력해주세요. 공개 페이지에 보여요.'
      if (f.password2 !== f.password) e.password2 = '비밀번호가 서로 달라요. 다시 확인해주세요.'
      if (!f.agree) e.agree = '이용약관과 개인정보 처리방침에 동의해야 가입할 수 있어요.'
    }
    return e
  }

  const submit = async ev => {
    ev.preventDefault()
    const e = validate(); setErr(e)
    if (Object.keys(e).length) return
    setBusy(true)
    const r = tab === 'login' ? await store.logIn(f) : await store.signUp({ email: f.email, password: f.password, name: f.name.trim() })
    setBusy(false)
    if (r.error) return setErr(r.error)
    onDone(r.user)
  }

  const demo = async () => {
    setBusy(true)
    const r = await store.demoLogin()
    setBusy(false)
    if (r.error) return showToast('데모를 열지 못했어요. 잠시 뒤 다시 해주세요.')
    onDone(r.user)
  }

  return (
    <div className="auth">
      <form className="auth-card" onSubmit={submit} noValidate>
        {onBack && <button type="button" className="btn link" style={{ marginBottom: 10, padding: 0 }} onClick={onBack}>← 소개로 돌아가기</button>}
        <div className="logo" style={{ fontSize: 22 }}>그려온</div>
        <p className="sub" style={{ margin: '6px 0 0' }}>흩어진 내 그림을, 그린 순서대로</p>
        <div className="tabs">
          <button type="button" className={tab === 'login' ? 'on' : ''} onClick={() => { setTab('login'); setErr({}) }}>로그인</button>
          <button type="button" className={tab === 'signup' ? 'on' : ''} onClick={() => { setTab('signup'); setErr({}) }}>회원가입</button>
        </div>
        <div className="field">
          <label htmlFor="email">이메일</label>
          <input id="email" className={'input' + (err.email ? ' err' : '')} type="email" placeholder="name@email.com" value={f.email} onChange={set('email')} autoComplete="email" />
          {err.email && <span className="err-msg">! {err.email}</span>}
        </div>
        {tab === 'signup' && (
          <div className="field">
            <label htmlFor="name">활동명 (공개 페이지 이름)</label>
            <input id="name" className={'input' + (err.name ? ' err' : '')} placeholder="예: 한서윤" value={f.name} onChange={set('name')} />
            {err.name && <span className="err-msg">! {err.name}</span>}
          </div>
        )}
        <div className="field">
          <label htmlFor="pw">비밀번호</label>
          <input id="pw" className={'input' + (err.password ? ' err' : '')} type="password" placeholder="8자 이상 입력" value={f.password} onChange={set('password')} autoComplete={tab === 'login' ? 'current-password' : 'new-password'} />
          {err.password && <span className="err-msg">! {err.password}</span>}
        </div>
        {tab === 'signup' && (
          <>
            <div className="field">
              <label htmlFor="pw2">비밀번호 확인</label>
              <input id="pw2" className={'input' + (err.password2 ? ' err' : '')} type="password" placeholder="비밀번호를 한 번 더 입력" value={f.password2} onChange={set('password2')} autoComplete="new-password" />
              {err.password2 && <span className="err-msg">! {err.password2}</span>}
            </div>
            <label className="check" style={{ marginBottom: 6 }}><input type="checkbox" checked={f.agree} onChange={set('agree')} /> 이용약관과 개인정보 처리방침에 동의해요 (필수)</label>
            {err.agree && <span className="err-msg">! {err.agree}</span>}
          </>
        )}
        <button className="btn block" style={{ marginTop: 18, height: 46 }} disabled={busy}>{tab === 'login' ? '로그인' : '가입하기'}</button>
        <div className="or">또는</div>
        <button type="button" className="btn ghost block" disabled={busy} onClick={demo}>가입 없이 둘러보기</button>
        <p className="t-micro" style={{ textAlign: 'center', marginTop: 20 }}>업로드한 작품은 AI 학습에 쓰이지 않아요</p>
      </form>
    </div>
  )
}
