// 鬼點子新聞（可獨立部署版）— 零外部套件，Node 22+
// 公開新聞站：首頁/分類/文章/搜尋/熱門排行/RSS/sitemap/AdSense 版位
// 後台 API：POST /api/posts（需 ADMIN_TOKEN），供自動化流程每小時推送新文章，自動去重
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = parseInt(process.env.PORT || '3000', 10);
const SITE = process.env.SITE_URL || 'https://ghostnews.tw';
const ADSENSE_CLIENT = process.env.ADSENSE_CLIENT || '';       // ca-pub-xxxx，審核通過後填
const ADSENSE_PUBLISHER = process.env.ADSENSE_PUBLISHER_ID || ''; // pub-xxxx，ads.txt 用
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const CONTACT_EMAIL = process.env.CONTACT_EMAIL || '';
const DATA_PATH = process.env.DATA_PATH || path.join(root, 'data', 'posts.json');
const CATEGORIES = ['政治','財經','科技','國際','社會','生活','娛樂','體育','健康','遊戲','地方'];

function loadPosts() {
  try { return JSON.parse(fs.readFileSync(DATA_PATH, 'utf8')); } catch {}
  let seed = [];
  for (const f of [path.join(root, 'data', 'seed.json'), path.join(root, 'seed.json')]) {
    try { seed = JSON.parse(fs.readFileSync(f, 'utf8')); break; } catch {}
  }
  savePosts(seed); return seed;
}
function savePosts(posts) {
  fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  fs.writeFileSync(DATA_PATH, JSON.stringify(posts, null, 2));
}
let posts = loadPosts();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate = iso => new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(iso));
const excerpt = (p,n=90) => p.body.replace(/\s+/g,' ').slice(0,n) + '…';
const catColor = {'政治':'#b91c1c','財經':'#b45309','科技':'#1d4ed8','國際':'#0f766e','社會':'#7c2d12','生活':'#15803d','娛樂':'#be185d','體育':'#0369a1','健康':'#059669','遊戲':'#7c3aed','地方':'#6d28d9'};

function cover(p, cls='cover') {
  if (p.coverImageUrl && /^https?:\/\//.test(p.coverImageUrl))
    return `<div class="${cls}"><img src="${esc(p.coverImageUrl)}" alt="${esc(p.title)}" loading="lazy"></div>`;
  const c = catColor[p.category] || '#334155';
  return `<div class="${cls} cover-art" style="background:linear-gradient(135deg,${c},#111827)"><span>${esc(p.category)}</span><b>鬼點子新聞</b></div>`;
}
function adSlot(label) {
  if (ADSENSE_CLIENT) return `<div class="ad"><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(ADSENSE_CLIENT)}" data-ad-slot="" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>`;
  return `<div class="ad ad-placeholder">廣告版位（${label}）<small>AdSense 審核通過後自動啟用</small></div>`;
}
function layout(title, desc, body, extraHead='') {
  const nav = CATEGORIES.map(c=>`<a href="/category/${encodeURIComponent(c)}">${c}</a>`).join('');
  return `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:site_name" content="鬼點子新聞"><meta property="og:locale" content="zh_TW">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}">
<link rel="alternate" type="application/rss+xml" title="鬼點子新聞 RSS" href="${esc(SITE)}/rss.xml">
<link rel="stylesheet" href="/style.css">
${ADSENSE_CLIENT?`<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(ADSENSE_CLIENT)}" crossorigin="anonymous"></script>`:''}
${extraHead}</head><body>
<header><a class="logo" href="/">👻 鬼點子新聞</a>
<form action="/search" class="search"><input name="q" placeholder="搜尋新聞…" aria-label="搜尋"><button>搜尋</button></form></header>
<nav>${nav}</nav>${body}
<footer><a href="/about">關於我們</a>・<a href="/privacy">隱私權政策</a>・<a href="/contact">聯絡我們</a>・<a href="/rss.xml">RSS</a>
<p>© 鬼點子新聞。文章來源均標示於各篇文末，版權屬原媒體所有。</p></footer>
</body></html>`;
}
function card(p) {
  return `<article class="card"><a href="/article/${p.id}">${cover(p)}<div class="card-body">
<span class="tag" style="background:${catColor[p.category]||'#334155'}">${esc(p.category)}</span>
<h3>${esc(p.title)}</h3><p>${esc(excerpt(p))}</p>
<small>${fmtDate(p.createdAt)}・👁 ${p.views||0}・❤ ${p.likes||0}</small></div></a></article>`;
}
function homePage() {
  const sorted=[...posts].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
  const hot=[...posts].sort((a,b)=>(b.views+b.likes*3)-(a.views+a.likes*3)).slice(0,5);
  const ticker=sorted.slice(0,6).map(p=>`<a href="/article/${p.id}">${esc(p.title)}</a>`).join('<span>◆</span>');
  const head=sorted[0];
  return layout('鬼點子新聞｜即時新聞、政治、財經、科技','鬼點子新聞：每小時更新的即時新聞，政治、財經、科技、國際、社會、生活分類整理。',`
<div class="ticker"><b>快訊</b><div class="ticker-track">${ticker}</div></div>
<main>
${head?`<section class="headline"><a href="/article/${head.id}">${cover(head,'cover cover-big')}<h1>${esc(head.title)}</h1><p>${esc(excerpt(head,160))}</p></a></section>`:''}
${adSlot('首頁')}
<div class="cols"><section class="grid">${sorted.slice(1).map(card).join('')||'<p>尚無文章</p>'}</section>
<aside><h2>🔥 熱門排行</h2><ol class="hot">${hot.map(p=>`<li><a href="/article/${p.id}">${esc(p.title)}</a><small>👁 ${p.views||0}</small></li>`).join('')}</ol>${adSlot('側欄')}</aside></div>
</main>`);
}
function articlePage(p) {
  const paras=p.body.split(/\n+/).filter(Boolean).map(t=>`<p>${esc(t)}</p>`).join('');
  const related=posts.filter(x=>x.id!==p.id&&x.category===p.category).slice(0,4);
  const ld=JSON.stringify({'@context':'https://schema.org','@type':'NewsArticle',headline:p.title,datePublished:p.createdAt,dateModified:p.createdAt,image:p.coverImageUrl||undefined,mainEntityOfPage:`${SITE}/article/${p.id}`,author:{'@type':'Organization',name:'鬼點子新聞'},publisher:{'@type':'Organization',name:'鬼點子新聞'}});
  const shareUrl=encodeURIComponent(`${SITE}/article/${p.id}`), shareTitle=encodeURIComponent(p.title);
  return layout(`${p.title}｜鬼點子新聞`,excerpt(p,140),`
<main class="article"><span class="tag" style="background:${catColor[p.category]||'#334155'}">${esc(p.category)}</span>
<h1>${esc(p.title)}</h1><small class="meta">${fmtDate(p.createdAt)}・👁 ${p.views||0}・❤ <span id="likes">${p.likes||0}</span></small>
${cover(p,'cover cover-big')}
${p.coverCredit?`<small class="credit">封面來源：${esc(p.coverCredit)}</small>`:''}
${adSlot('文章上方')}<div class="body">${paras}</div>${adSlot('文章下方')}
${p.sourceUrl?`<p class="source">原始來源：<a href="${esc(p.sourceUrl)}" rel="noopener" target="_blank">${esc(p.sourceUrl)}</a></p>`:''}
<button class="like" onclick="fetch('/api/posts/${p.id}/like',{method:'POST'}).then(r=>r.json()).then(j=>document.getElementById('likes').textContent=j.likes)">❤ 按讚</button>
<p class="share">分享這篇：
<a href="https://social-plugins.line.me/lineit/share?url=${shareUrl}" target="_blank" rel="noopener">LINE</a>・
<a href="https://www.facebook.com/sharer/sharer.php?u=${shareUrl}" target="_blank" rel="noopener">Facebook</a>・
<a href="https://www.threads.net/intent/post?text=${shareTitle}%20${shareUrl}" target="_blank" rel="noopener">Threads</a>・
<a href="#" onclick="navigator.clipboard&&navigator.clipboard.writeText('${SITE}/article/${p.id}');this.textContent='已複製連結';return false">複製連結</a></p>
${related.length?`<h2>相關新聞</h2><section class="grid">${related.map(card).join('')}</section>`:''}
</main><script>fetch('/api/posts/${p.id}/view',{method:'POST'})</script>`,
`<link rel="canonical" href="${esc(SITE)}/article/${p.id}"><meta property="og:url" content="${esc(SITE)}/article/${p.id}"><meta property="og:type" content="article">${p.coverImageUrl?`<meta property="og:image" content="${esc(p.coverImageUrl)}"><meta name="twitter:image" content="${esc(p.coverImageUrl)}">`:''}<script type="application/ld+json">${ld}</script>`);
}
const send=(res,code,type,body)=>{res.writeHead(code,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer-when-downgrade'});res.end(body);};
const sendJson=(res,code,obj)=>send(res,code,'application/json; charset=utf-8',JSON.stringify(obj));

const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://x'); const pathName=decodeURIComponent(url.pathname);
  if(pathName==='/api/health') return sendJson(res,200,{ok:true,site:'ghost-news',articles:posts.length});
  if(pathName==='/style.css') return send(res,200,'text/css; charset=utf-8',fs.readFileSync(fs.existsSync(path.join(root,'public','style.css')) ? path.join(root,'public','style.css') : path.join(root,'style.css')));
  if(pathName==='/robots.txt') return send(res,200,'text/plain',`User-agent: *\nAllow: /\n${SITE?`Sitemap: ${SITE}/sitemap.xml\n`:''}`);
  if(pathName==='/ads.txt') return send(res,200,'text/plain',ADSENSE_PUBLISHER?`google.com, ${ADSENSE_PUBLISHER}, DIRECT, f08c47fec0942fa0\n`:'# AdSense 審核通過後，在環境變數填 ADSENSE_PUBLISHER_ID 即自動產生\n');
  if(pathName==='/sitemap.xml'){
    const urls=['/',...CATEGORIES.map(c=>'/category/'+encodeURIComponent(c))].map(u=>`<url><loc>${esc(SITE+u)}</loc></url>`)
      .concat(posts.map(p=>`<url><loc>${esc(SITE+'/article/'+p.id)}</loc><lastmod>${new Date(p.createdAt).toISOString()}</lastmod></url>`));
    return send(res,200,'application/xml',`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
  }
  if(pathName==='/news-sitemap.xml'){
    const recent=posts.filter(p=>Date.now()-new Date(p.createdAt)<48*3600*1000);
    const items=recent.map(p=>`<url><loc>${esc(SITE+'/article/'+p.id)}</loc><news:news><news:publication><news:name>鬼點子新聞</news:name><news:language>zh-tw</news:language></news:publication><news:publication_date>${new Date(p.createdAt).toISOString()}</news:publication_date><news:title>${esc(p.title)}</news:title></news:news></url>`).join('');
    return send(res,200,'application/xml',`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${items}</urlset>`);
  }
  if(pathName==='/rss.xml'){
    const items=[...posts].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).slice(0,50)
      .map(p=>`<item><title>${esc(p.title)}</title><link>${esc((SITE||'')+'/article/'+p.id)}</link><description>${esc(excerpt(p,200))}</description><pubDate>${new Date(p.createdAt).toUTCString()}</pubDate></item>`).join('');
    return send(res,200,'application/rss+xml',`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>鬼點子新聞</title><link>${esc(SITE||'/')}</link><description>即時新聞</description>${items}</channel></rss>`);
  }
  if(pathName==='/api/posts'&&req.method==='GET') return sendJson(res,200,{posts:[...posts].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt))});
  if(pathName==='/api/posts'&&req.method==='POST'){
    if(!ADMIN_TOKEN) return sendJson(res,503,{error:'尚未設定 ADMIN_TOKEN，推送功能停用'});
    if(req.headers.authorization!==`Bearer ${ADMIN_TOKEN}`) return sendJson(res,401,{error:'未授權'});
    let raw=''; req.on('data',c=>raw+=c); req.on('end',()=>{
      try{
        const b=JSON.parse(raw);
        if(!b.title||!b.body) return sendJson(res,400,{error:'需要 title 與 body'});
        const dup=posts.find(p=>(b.sourceUrl&&p.sourceUrl===b.sourceUrl)||p.title===b.title);
        if(dup){
          let changed=false;
          if(b.coverImageUrl&&/^https?:\/\//.test(b.coverImageUrl)&&dup.coverImageUrl!==b.coverImageUrl){dup.coverImageUrl=b.coverImageUrl;changed=true;}
          if(b.coverCredit&&dup.coverCredit!==b.coverCredit){dup.coverCredit=b.coverCredit;changed=true;}
          if(b.title&&dup.title!==b.title){dup.title=String(b.title);changed=true;}
          if(b.body&&dup.body!==b.body){dup.body=String(b.body);changed=true;}
          if(b.category&&CATEGORIES.includes(b.category)&&dup.category!==b.category){dup.category=b.category;changed=true;}
          if(changed) savePosts(posts);
          return sendJson(res,200,{ok:true,duplicate:true,updated:changed,id:dup.id});
        }
        const p={id:Math.max(0,...posts.map(x=>x.id))+1,title:String(b.title),body:String(b.body),
          category:CATEGORIES.includes(b.category)?b.category:'生活',sourceUrl:b.sourceUrl||null,
          coverCredit:b.coverCredit||null,coverImageUrl:b.coverImageUrl||null,views:0,likes:0,
          createdAt:new Date().toISOString(),status:'published'};
        posts.push(p); savePosts(posts); return sendJson(res,201,{ok:true,id:p.id});
      }catch{ return sendJson(res,400,{error:'JSON 格式錯誤'}); }
    }); return;
  }
  const mDel=pathName.match(/^\/api\/posts\/(\d+)$/);
  if(mDel&&req.method==='DELETE'){
    if(!ADMIN_TOKEN) return sendJson(res,503,{error:'尚未設定 ADMIN_TOKEN'});
    if(req.headers.authorization!==`Bearer ${ADMIN_TOKEN}`) return sendJson(res,401,{error:'未授權'});
    const i=posts.findIndex(x=>x.id===+mDel[1]); if(i<0) return sendJson(res,404,{error:'找不到文章'});
    posts.splice(i,1); savePosts(posts); return sendJson(res,200,{ok:true,deleted:+mDel[1]});
  }
  const mLike=pathName.match(/^\/api\/posts\/(\d+)\/(view|like)$/);
  if(mLike&&req.method==='POST'){
    const p=posts.find(x=>x.id===+mLike[1]); if(!p) return sendJson(res,404,{error:'找不到文章'});
    if(mLike[2]==='view') p.views=(p.views||0)+1; else p.likes=(p.likes||0)+1;
    savePosts(posts); return sendJson(res,200,{views:p.views,likes:p.likes});
  }
  if(pathName==='/') return send(res,200,'text/html; charset=utf-8',homePage());
  const mCat=pathName.match(/^\/category\/(.+)$/);
  if(mCat){ const list=posts.filter(p=>p.category===mCat[1]);
    return send(res,200,'text/html; charset=utf-8',layout(`${mCat[1]}新聞｜鬼點子新聞`,`鬼點子新聞${mCat[1]}分類即時新聞`,`<main><h1>${esc(mCat[1])}新聞</h1><section class="grid">${list.map(card).join('')||'<p>這個分類尚無文章，新文章進來會自動出現在這裡。</p>'}</section></main>`)); }
  const mArt=pathName.match(/^\/article\/(\d+)$/);
  if(mArt){ const p=posts.find(x=>x.id===+mArt[1]);
    if(!p) return send(res,404,'text/html; charset=utf-8',layout('找不到文章｜鬼點子新聞','', '<main><h1>找不到這篇文章</h1><p><a href="/">回首頁</a></p></main>'));
    return send(res,200,'text/html; charset=utf-8',articlePage(p)); }
  if(pathName==='/search'){ const q=(url.searchParams.get('q')||'').trim();
    const list=q?posts.filter(p=>p.title.includes(q)||p.body.includes(q)):[];
    return send(res,200,'text/html; charset=utf-8',layout(`搜尋「${q}」｜鬼點子新聞`,'',`<main><h1>搜尋「${esc(q)}」</h1><section class="grid">${list.map(card).join('')||'<p>沒有找到相關新聞。</p>'}</section></main>`)); }
  if(pathName==='/about') return send(res,200,'text/html; charset=utf-8',layout('關於我們｜鬼點子新聞','鬼點子新聞介紹',`<main class="article"><h1>關於鬼點子新聞</h1><p>鬼點子新聞整理每小時最新時事，以政治、財經、科技、國際、社會、生活等分類呈現，幫讀者快速掌握重點。每篇文章均標示原始來源，版權屬原媒體所有。</p></main>`));
  if(pathName==='/privacy') return send(res,200,'text/html; charset=utf-8',layout('隱私權政策｜鬼點子新聞','鬼點子新聞隱私權政策',`<main class="article"><h1>隱私權政策</h1><p>本網站使用 Google AdSense 廣告服務，Google 可能使用 Cookie 依您的瀏覽紀錄顯示個人化廣告。您可至 Google 廣告設定停用個人化廣告。本站僅統計文章瀏覽與按讚數，不蒐集您的姓名、電話等個人資料。</p></main>`));
  if(pathName==='/contact') return send(res,200,'text/html; charset=utf-8',layout('聯絡我們｜鬼點子新聞','聯絡鬼點子新聞',`<main class="article"><h1>聯絡我們</h1><p>${CONTACT_EMAIL?`來信：<a href="mailto:${esc(CONTACT_EMAIL)}">${esc(CONTACT_EMAIL)}</a>`:'聯絡信箱即將公布（站長在部署環境變數填 CONTACT_EMAIL 後自動顯示）。'}</p><p>如文章來源或版權有疑慮，請來信告知，我們會儘速處理。</p></main>`));
  return send(res,404,'text/html; charset=utf-8',layout('找不到頁面｜鬼點子新聞','','<main><h1>找不到頁面</h1><p><a href="/">回首頁</a></p></main>'));
});
server.listen(PORT,()=>console.log(`鬼點子新聞 listening on http://localhost:${PORT}（${posts.length} 篇文章）`));
