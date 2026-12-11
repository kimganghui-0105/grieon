'use client'
import dynamic from 'next/dynamic'
// 브라우저 전용 기능(캔버스, 파일, 해시 주소)을 쓰므로 화면은 브라우저에서만 그림
const App = dynamic(() => import('../src/App.jsx'), { ssr: false })
export default function Page() { return <App /> }
