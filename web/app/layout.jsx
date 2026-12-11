import '../src/styles.css'
export const metadata = {
  title: '그려온',
  description: '흩어진 내 그림을, 그린 순서대로',
  manifest: '/manifest.json',
}
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#111111' }
export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <head>
        {/* 글꼴: Pretendard를 실제로 불러와요 (없으면 윈도우 기본 글꼴인 맑은 고딕으로 보였어요) */}
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
      </head>
      <body>{children}</body>
    </html>
  )
}
