// 화면에서 /api/... 로 부르면 백엔드 컨테이너(api:4000)로 넘겨줌
// → 폰에서도 주소 하나(노트북IP:3000)만 열면 됨
const API = process.env.API_INTERNAL_URL || 'http://localhost:4000'
module.exports = {
  output: 'standalone',
  async rewrites() { return [{ source: '/api/:path*', destination: `${API}/:path*` }] },
  experimental: { proxyTimeout: 120000 },
}
