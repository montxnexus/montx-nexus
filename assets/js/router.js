
/* V7 persistent workspace router. Static route markup only; company data stays in existing store. */
(()=>{'use strict';
const allowed=new Set(['index.html','sites.html','vendors.html','attendance.html','salary.html','machinery.html','inventory.html','material-inward.html','expenses.html','payments.html','contacts.html','permissions.html','data.html']);
const base=new URL('.',location.href),factories=new Map(),loads=new Map(),views=new Map();
const templates=new Map(),templateLoads=new Map(),styleHints=new Set();
const release=document.querySelector('meta[name=montx-release]')?.content||'7.6-stage04-corbel';
const compact=()=>matchMedia('(max-width:768px)').matches;
let scope=null,hooks=null,current=(location.pathname.split('/').pop()||'index.html').replace(/^(?!.*\.).+$/,'$&.html'),switching=false,routeNodes=[],dirty=false,pendingNavigation=null;
function register(page,factory){if(!allowed.has(page)||typeof factory!=='function')throw Error('Invalid route factory');factories.set(page,factory)}
function factory(page){if(factories.has(page))return Promise.resolve(factories.get(page));if(loads.has(page))return loads.get(page);const promise=new Promise((res,rej)=>{const s=document.createElement('script');s.src=new URL('assets/routes/'+page.replace('.html','.js')+'?v=7.6-stage04-corbel',base);const timer=setTimeout(()=>{s.remove();rej(Error('Workspace module timed out. Retry or reload the website.'));},30000);s.onload=()=>{clearTimeout(timer);factories.has(page)?res(factories.get(page)):rej(Error('Route factory missing'))};s.onerror=()=>{clearTimeout(timer);s.remove();rej(Error('Route module unavailable'))};document.head.append(s)}).catch(e=>{loads.delete(page);throw e});loads.set(page,promise);return promise;}
function createScope(){
 const abort=new AbortController(),observers=[],tracked=[],assigned=new Map(),listeners=[];
 function proxy(target,isDoc){return new Proxy(target,{get(t,k){
  if(k==='addEventListener')return (type,fn,opt)=>{if(abort.signal.aborted)return;const options=typeof opt==='boolean'?{capture:opt}:{...(opt||{})};try{t.addEventListener(type,fn,{...options,signal:abort.signal})}catch{t.addEventListener(type,fn,options)}listeners.push([t,type,fn,!!options.capture])};
  if(k==='removeEventListener')return t.removeEventListener.bind(t);
  if(isDoc&&['querySelector','getElementById','querySelectorAll'].includes(k))return (...args)=>abort.signal.aborted?(k==='querySelectorAll'?[]:null):t[k](...args);
  const v=Reflect.get(t,k,t);return typeof v==='function'?v.bind(t):v;
 },set(t,k,v){if(abort.signal.aborted)return true;if(!assigned.has(k))assigned.set(k,{had:Object.prototype.hasOwnProperty.call(t,k),value:t[k]});return Reflect.set(t,k,v,t)}})}
 class Observer extends MutationObserver{constructor(fn){super((...args)=>{if(!abort.signal.aborted)fn(...args)});observers.push(this)}}
 return {window:proxy(window,false),document:proxy(document,true),MutationObserver:Observer,dispose(){abort.abort();for(const [target,type,fn,capture] of listeners)target.removeEventListener(type,fn,capture);observers.forEach(o=>o.disconnect());tracked.forEach(clearTimeout);for(const [k,v] of assigned){if(v.had)window[k]=v.value;else delete window[k]}}}
}
async function mount(page){let f;try{f=await factory(page)}catch(e){if(navigator.onLine===false)throw e;f=await factory(page)}scope?.dispose();scope=createScope();f(scope);}
function snapshot(){const main=document.querySelector('main');const fields={};for(const el of main.querySelectorAll('input[id],select[id]'))if(!el.closest('form,dialog,.modal')&&!['password','file'].includes(el.type))fields[el.id]=el.value;views.set(current,{fields,scroll:window.scrollY,mainScroll:main.scrollTop});}
function restore(page){const v=views.get(page),main=document.querySelector('main');if(v)for(const [id,value] of Object.entries(v.fields)){const el=document.getElementById(id);if(el&&!el.closest('form,dialog,.modal')&&el.value!==value){el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));el.dispatchEvent(new Event('input',{bubbles:true}));el._customSelectRefresh?.();}}if(compact()){main.scrollTop=0;window.scrollTo({top:Math.min(v?.scroll||0,Math.max(0,document.documentElement.scrollHeight-innerHeight)),behavior:'auto'});}else{window.scrollTo(0,0);main.scrollTop=Math.min(v?.mainScroll||0,Math.max(0,main.scrollHeight-main.clientHeight));}}
function checkDirty(){if(document.querySelector('dialog[open],.modal.show,.mx-dialog-overlay')||[...document.querySelectorAll('button[aria-busy=true]')].some(b=>b.getClientRects().length&&!b.closest('.montx-syncbar')&&!b.matches('[data-mx74-queued-write]') ))return 'Finish or close the current action before switching pages.';const e=new Event('montx:before-route',{cancelable:true});if(!window.dispatchEvent(e))return 'Save or discard the unfinished form before switching pages.';if(dirty)return 'There are unsaved form changes. Save or reload before switching pages.';return '';}
function urlFor(input){const u=new URL(input,location.href),p=(u.pathname.split('/').pop()||'index.html').replace(/^(?!.*\.).+$/,'$&.html');if(u.origin!==base.origin||new URL('.',u).href!==base.href||!allowed.has(p))return null;return {u,p};}
// Static shell only. Warm the selected target as soon as a navigation gesture begins.
function loadTemplate(p){if(templates.has(p))return Promise.resolve(templates.get(p));if(templateLoads.has(p))return templateLoads.get(p);const work=(async()=>{const controller=new AbortController();let timer;const get=async fresh=>{const url=new URL(p+'?v='+encodeURIComponent(release),base);if(fresh)url.searchParams.set('mxretry',String(Date.now()));const response=await fetch(url,{credentials:'same-origin',signal:controller.signal,...(fresh?{cache:'reload'}:{})});if(!response.ok)throw Error('Page is unavailable. Check connection.');const doc=new DOMParser().parseFromString(await response.text(),'text/html');return doc;};const valid=doc=>doc.querySelector('main.main')&&doc.body?.dataset.mx67Page===p.replace('.html','')&&doc.querySelector('meta[name=montx-release]')?.content===release;try{const doc=await Promise.race([(async()=>{let doc=await get(false);if(!valid(doc))doc=await get(true);if(!valid(doc))throw Error('Website update or page mismatch. Reload MontX to continue. Your saved records are unchanged.');return doc;})(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Page request timed out. Check connection and retry.'));},15000)})]);templates.set(p,doc);return doc;}finally{clearTimeout(timer);}})().finally(()=>templateLoads.delete(p));templateLoads.set(p,work);return work;}
function canWarm(p){return p&&p!==current&&MontX.current()&&MontX.can(p,'view')&&navigator.onLine!==false&&!document.hidden&&!navigator.connection?.saveData&&!/^(slow-)?2g$/.test(navigator.connection?.effectiveType||'');}
async function warm(p){if(!canWarm(p))return;await Promise.all([loadTemplate(p).then(doc=>{for(const l of doc.head.querySelectorAll('link[data-mx7-route-css]')){const href=new URL(l.getAttribute('href'),base);if(href.origin!==base.origin||!href.pathname.startsWith(new URL('assets/css/',base).pathname)||styleHints.has(href.href))continue;styleHints.add(href.href);const h=document.createElement('link');h.rel='prefetch';h.as='style';h.href=href.href;h.onerror=()=>{styleHints.delete(href.href);h.remove()};document.head.append(h);}}),factory(p)]).catch(()=>{});}
// One static page at a time after the workspace is ready. No Apps Script reads.
function idleWarm(){if(location.origin!==base.origin)return;const preferred=['attendance.html','machinery.html','material-inward.html','inventory.html','expenses.html','sites.html','vendors.html','salary.html','payments.html','contacts.html','index.html','data.html','permissions.html'];let i=0;const step=async()=>{if(i>=preferred.length||(compact()&&i>=2))return;if(document.hidden||navigator.onLine===false||navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||'')){setTimeout(schedule,5000);return;}if(switching||document.querySelector('dialog[open],.modal.show,form:focus-within,input:focus,textarea:focus')){setTimeout(schedule,1500);return;}const p=preferred[i++];await warm(p);setTimeout(schedule,350);};const schedule=()=>{if(i>=preferred.length||(compact()&&i>=2))return;if('requestIdleCallback'in window)requestIdleCallback(step,{timeout:2500});else setTimeout(step,650);};setTimeout(schedule,compact()?2400:1200);}
async function go(input,{pop=false}={}){
 const target=urlFor(input);if(!target||!hooks)return false;
 const {u,p}=target;
 const navigationStarted=performance.now();
 // Keep the latest user intent during asynchronous route setup; never cancel the active write or bypass guards.
 if(switching){pendingNavigation={href:u.href,pop};return false;}if(p===current){if(!pop&&u.hash){history.pushState({mx7:true},'',u);document.getElementById(u.hash.slice(1))?.scrollIntoView()}return true;}
 if(!MontX.can(p,'view')){MontXDialog.notify('You do not have permission to open this page.');if(pop)history.pushState({mx7:true},'',new URL(current,base));return false;}
 const problem=checkDirty();if(problem){MontXDialog.notify(problem);if(pop)history.pushState({mx7:true},'',new URL(current,base));return false;}
 switching=true;document.body.classList.add('mx-route-loading');let committed=false;const stagedStyles=[];
 try{
  const moduleReady=factory(p);moduleReady.catch(()=>{});
  const doc=await loadTemplate(p),next=doc.querySelector('main.main');
  if(!next||doc.body.dataset.mx67Page!==p.replace('.html',''))throw Error('Unexpected workspace document.');const release=document.querySelector('meta[name=montx-release]')?.content;if(release&&doc.querySelector('meta[name=montx-release]')?.content!==release){templates.delete(p);throw Error('A new website version is available. Reload the workspace before switching pages.');}
  // Load route-only styles in their original cascade position, but do not
  // apply them to the outgoing page. Keep old styles until commit.
  const routeCss=new Set(['route-sites.css','route-vendors.css','route-attendance.css','route-salary.css','route-machinery.css','route-inventory.css','route-expenses.css','route-contacts.css','route-data.css','material-inward.css','payment-queue.css','user-access.css','access-recovery.css']);
  const styleLinks=[...doc.head.querySelectorAll('link[rel=stylesheet]')];
  const oldStyles=[...document.head.querySelectorAll('link[data-mx7-route-css]')];
  const styleReady=[];
  for(const source of styleLinks.filter(l=>l.hasAttribute('data-mx7-route-css'))){
   const href=new URL(source.getAttribute('href'),base);
   if(href.origin!==base.origin||!routeCss.has(href.pathname.split('/').pop())||!href.pathname.startsWith(new URL('assets/css/',base).pathname))throw Error('Unexpected route stylesheet.');
   const anchorSource=styleLinks.slice(styleLinks.indexOf(source)+1).find(l=>!l.hasAttribute('data-mx7-route-css'));
   const anchor=anchorSource?[...document.head.querySelectorAll('link[rel=stylesheet]')].find(l=>l.href===new URL(anchorSource.getAttribute('href'),base).href):null;
   const link=document.createElement('link');link.rel='stylesheet';link.href=href.href;link.dataset.mx7RouteCss='';link.media='not all';stagedStyles.push(link);
   styleReady.push(new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Page styles timed out.')),10000);link.onload=()=>{clearTimeout(timeout);resolve()};link.onerror=()=>{clearTimeout(timeout);reject(Error('Page styles unavailable.'))};document.head.insertBefore(link,anchor||null)}));
  }
  await Promise.all([moduleReady,...styleReady]);
  if(checkDirty())throw Error('Finish the current action before switching pages.');
  snapshot();hooks.before?.();scope?.dispose();scope=null;committed=true;
  document.body.classList.add('mx-route-committing');
  oldStyles.forEach(l=>l.remove());stagedStyles.forEach(l=>l.media='all');
  for(const n of routeNodes){for(const modal of n.matches?.('.modal')?[n]:n.querySelectorAll?.('.modal')||[])window.bootstrap?.Modal.getInstance(modal)?.dispose();n.remove();}
  routeNodes=[];
  const main=document.querySelector('main.main'),header=main.querySelector('.topbar'),sync=main.querySelector('.montx-syncbar');
  for(const child of [...main.children])if(child!==header&&child!==sync)child.remove();
  for(const child of [...next.children])if(!child.matches('.topbar,script')){const copy=document.importNode(child,true);copy.querySelectorAll('script').forEach(s=>s.remove());main.append(copy);}
  const layout=doc.querySelector('.layout');for(const child of [...doc.body.children])if(child!==layout&&child.matches('.modal,.toast-container')){const n=document.importNode(child,true);document.body.append(n);routeNodes.push(n)}
  const crumb=header.querySelector('.crumb b');if(crumb)crumb.textContent=next.querySelector('.crumb b')?.textContent||p;
  for(const cls of ['haven-overview','ledger-print','mx-access-readonly'])document.body.classList.remove(cls);
  if(doc.body.classList.contains('haven-overview'))document.body.classList.add('haven-overview');
  document.body.dataset.mx67Page=doc.body.dataset.mx67Page;document.title=doc.title;current=p;
  if(!pop)history.pushState({mx7:true},'',u);
  hooks.page?.(p);await mount(p);hooks.after?.(p);
  dirty=false;restore(p);if(u.hash)document.getElementById(u.hash.slice(1))?.scrollIntoView();
  document.dispatchEvent(new CustomEvent('montx:route',{detail:{page:p,elapsedMs:Math.round(performance.now()-navigationStarted)}}));
  // The application is interactive immediately after commit. Motion is purely visual
  // and does not delay route initialization, input handling, or network requests.
  document.body.classList.remove('mx-route-committing');
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&typeof Element.prototype.animate==='function'){
   const ease='cubic-bezier(.22,1,.36,1)';
   const visible=el=>!el.closest('[hidden],dialog,.modal')&&el.getClientRects().length>0;
   const headings=[...main.querySelectorAll('.page-head h1,.welcome h1,h1')].filter(visible).slice(0,1);
   const cards=[...main.querySelectorAll('.metrics .metric,.mx753-finance-grid>.metric,.mx7-record')].filter(visible).slice(0,8);
   const charts=[...main.querySelectorAll('.mx-final-charts>article,.mx-overview-extra>article')].filter(visible).slice(0,4);
   // Two-second cinematic rhythm as in the approved reference: reveal, then
   // KPIs, then secondary charts. Animate only opacity/transform for smoothness.
   const reveal=(el,delay,duration,dy)=>{
    const prior=el.getAnimations().filter(a=>a.effect?.target===el);
    prior.forEach(a=>a.cancel());
    el.animate([{opacity:0.18,transform:'translate3d(0,'+dy+'px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}],
      {duration,delay,easing:ease,fill:'backwards'});
   };
   headings.forEach(el=>reveal(el,90,340,9));
   cards.forEach((el,i)=>reveal(el,220+Math.min(i,5)*105,690,12));
   charts.forEach((el,i)=>reveal(el,490+i*180,960,10));
  }
  return true;
 }catch(e){if(committed){document.body.classList.add('montx-locked');MontXDialog.notify('Route initialization failed. Reload to recover: '+e.message);const box=document.createElement('section');box.className='mx-boot-error';const h=document.createElement('h2');h.textContent='Workspace needs to reload';const text=document.createElement('p');text.textContent=e.message;const b=document.createElement('button');b.className='btn btn-primary';b.textContent='Reload workspace';b.onclick=()=>location.reload();box.append(h,text,b);document.body.append(box);}else MontXDialog.notify(e.message);if(pop&&!committed)history.pushState({mx7:true},'',new URL(current,base));return false;}
 finally{document.body.classList.remove('mx-route-committing','mx-route-loading');if(!committed)stagedStyles.forEach(l=>l.remove());switching=false;
  const nextIntent=pendingNavigation;pendingNavigation=null;
  if(nextIntent&&!document.body.classList.contains('montx-locked'))queueMicrotask(()=>{if(nextIntent.href!==location.href||nextIntent.pop)void go(nextIntent.href,{pop:nextIntent.pop});});
 }
}
function install(h){hooks=h;routeNodes=[...document.body.children].filter(x=>x.matches('.modal,.toast-container'));history.replaceState({mx7:true},'',location.href);
 document.addEventListener('pointerdown',e=>{const a=e.target.closest('a[href]');if(a?.closest('.mx7-dock,.sidebar .nav'))warm(urlFor(a.href)?.p);},{passive:true});
 document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target&&a.target!=='_self'||a.hasAttribute('download')||!urlFor(a.href))return;e.preventDefault();e.stopImmediatePropagation();if(a.dataset.mx7Nav==='1')a.closest('#mx7Dialog')?.close();go(a.href)},true);
 document.addEventListener('pointerover',e=>{if(e.pointerType==='touch')return;const a=e.target.closest('a[href]');if(a?.closest('.mx7-dock,.sidebar .nav'))void warm(urlFor(a.href)?.p);},{passive:true});
 window.addEventListener('popstate',()=>go(location.href,{pop:true}));idleWarm();
}
window.MontXRouter={register,mount,install,go,current:()=>current,ready:()=>!!hooks};
})();
