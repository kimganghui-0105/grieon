// X 미디어 탭에서 스크롤하는 동안 보이는 "내 게시글 주소"를 모으는 북마크 버튼
// 1번 누르면 모으기 시작, 다시 누르면 모은 링크를 복사
const code = `(()=>{const K='__artpolioLinks';
if(window[K]){const s=window[K];s.obs.disconnect();clearInterval(s.t);const txt=[...s.set].join('\\n');delete window[K];
const done=m=>{s.box.textContent=m;setTimeout(()=>s.box.remove(),5000)};
navigator.clipboard.writeText(txt).then(()=>done('그려온: 링크 '+s.set.size+'개를 복사했어요. 업로드 화면에 붙여넣으세요')).catch(()=>{s.box.remove();prompt('아래 링크를 복사해서 그려온에 붙여넣으세요',txt)});return}
const m=location.pathname.match(/^\\/([A-Za-z0-9_]+)/);const me=m?m[1].toLowerCase():'';
if(!/(^|\\.)(x|twitter)\\.com$/.test(location.hostname)){alert('X(트위터)의 내 미디어 탭에서 눌러주세요');return}
const set=new Set();const box=document.createElement('div');
Object.assign(box.style,{position:'fixed',right:'16px',bottom:'16px',zIndex:2147483647,background:'#111',color:'#fff',padding:'12px 16px',borderRadius:'10px',font:'600 14px sans-serif',boxShadow:'0 6px 20px rgba(0,0,0,.3)',maxWidth:'320px',lineHeight:'1.5'});
document.body.appendChild(box);
const grab=()=>{document.querySelectorAll('a[href*="/status/"]').forEach(a=>{const h=(a.getAttribute('href')||'').match(/^\\/([A-Za-z0-9_]+)\\/status\\/(\\d+)/);if(h&&(!me||h[1].toLowerCase()===me))set.add('https://x.com/'+h[1]+'/status/'+h[2])});
const t='그려온: 링크 '+set.size+'개 모음 · 끝까지 스크롤한 뒤 북마크 버튼을 한 번 더 누르세요';if(box.textContent!==t)box.textContent=t};
grab();const obs=new MutationObserver(grab);obs.observe(document.body,{childList:true,subtree:true});
window[K]={set,box,obs,t:setInterval(grab,1500)}})()`
export const BOOKMARKLET = 'javascript:' + encodeURIComponent(code.replace(/\n/g, ''))
