/* Mobile workspace navigation. Links are derived from the authenticated sidebar. */
(()=>{'use strict';
const $=s=>document.querySelector(s),make=(t,c)=>{const e=document.createElement(t);if(c)e.className=c;return e;};
const icons={menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>'};
const icon=k=>icons[k]?`<svg class="mx-svg" viewBox="0 0 24 24" aria-hidden="true">${icons[k]}</svg>`:window.MontXIcon?.(k)||'';
function init(){
 if(document.body.classList.contains('montx-locked')||$('.mx-mobile-dock')||!$('.sidebar .nav'))return;
 const links=[...document.querySelectorAll('.sidebar .nav a[href]')].filter(a=>a.style.display!=='none'&&(!window.MontX?.can||MontX.can(a.getAttribute('href'),'view')));
 const page=$('.sidebar .nav a[aria-current=page]')?.getAttribute('href')||$('.sidebar .nav a.active')?.getAttribute('href')||location.pathname.split('/').pop()||'index.html';
 const dock=make('nav','mx-mobile-dock');dock.setAttribute('aria-label','Mobile workspace navigation');
 const catalog={'index.html':['Home','grid'],'sites.html':['Sites','building'],'vendors.html':['Vendors','users'],'attendance.html':['Labour','calendar'],'salary.html':['Salary','wallet'],'payments.html':['Queue','kanban'],'inventory.html':['Stock','box'],'material-inward.html':['Materials','truck'],'expenses.html':['Expenses','file'],'machinery.html':['JCB','tractor'],'contacts.html':['Contacts','phone'],'permissions.html':['Access','shield'],'data.html':['Backup','download']};
 const rail=make('div','mx-dock-track');rail.setAttribute('aria-label','Swipe to browse all workspace pages');
 const create=(tag,label,key,full=label)=>{const e=make(tag,'mx-dock-item');e.innerHTML=icon(key);const text=make('span');text.textContent=label;e.append(text);e.setAttribute('aria-label',full);e.title=full;return e;};
 // Use the authenticated, permission-filtered navigation as the sole source of pages.
 for(const link of links){const href=link.getAttribute('href');const full=link.textContent.trim();const [label,key]=catalog[href]||[full,'grid'];const a=create('a',label,key,full);a.href=href;if(href===page){a.classList.add('active');a.setAttribute('aria-current','page');}rail.append(a);}
 const account=$('.sidebar-bottom .user');if(account){const action=create('button','Account','settings','Account & Workspace');action.type='button';action.addEventListener('click',()=>account.click());rail.append(action);}
 dock.append(rail);document.body.append(dock);
 const mobile=matchMedia('(max-width:768px), (hover:none) and (pointer:coarse)');
 const reveal=(behavior='instant')=>{if(!mobile.matches)return;const active=rail.querySelector('[aria-current=page]');if(active)rail.scrollTo({left:active.offsetLeft+active.offsetWidth/2-rail.clientWidth/2,behavior:behavior==='instant'?'auto':behavior});};
 requestAnimationFrame(()=>reveal());mobile.addEventListener?.('change',()=>requestAnimationFrame(()=>reveal()));window.addEventListener('pageshow',()=>requestAnimationFrame(()=>reveal()));let lastWidth=window.innerWidth;window.addEventListener('resize',()=>{if(window.innerWidth!==lastWidth){lastWidth=window.innerWidth;requestAnimationFrame(()=>reveal());}},{passive:true});
 rail.addEventListener('focusin',e=>{const item=e.target.closest('.mx-dock-item');if(item&&mobile.matches){const x=item.offsetLeft;if(x<rail.scrollLeft||x+item.offsetWidth>rail.scrollLeft+rail.clientWidth)rail.scrollTo({left:Math.max(0,x-(rail.clientWidth-item.offsetWidth)/2),behavior:'auto'});}});
 rail.addEventListener('wheel',e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&rail.scrollWidth>rail.clientWidth){e.preventDefault();rail.scrollLeft+=e.deltaY;}},{passive:false});
 // Search is navigation only: never expose restricted records or pages.
 const welcome=$('.haven-overview .welcome');if(welcome){
  const wrap=make('div','mx-mobile-search');const input=make('input');input.type='search';input.placeholder='Search pages…';input.setAttribute('aria-label','Search accessible workspace pages');input.autocomplete='off';const trigger=make('button');trigger.type='button';trigger.innerHTML=icon('search');trigger.setAttribute('aria-label','Search pages');const results=make('div','mx-mobile-search-results');results.hidden=true;
  const render=()=>{const q=input.value.trim().toLowerCase();results.replaceChildren();for(const a of links.filter(a=>a.textContent.trim().toLowerCase().includes(q))){const l=make('a');l.href=a.getAttribute('href');l.textContent=a.textContent.trim();results.append(l);}if(!results.children.length){const p=make('span');p.textContent='No matching pages';results.append(p);}results.hidden=false;};
  input.addEventListener('input',render);input.addEventListener('focus',render);trigger.onclick=()=>{input.focus();render();};input.addEventListener('keydown',e=>{if(e.key==='Escape')results.hidden=true;if(e.key==='Enter'&&results.querySelector('a'))location.href=results.querySelector('a').href;});document.addEventListener('pointerdown',e=>{if(!wrap.contains(e.target))results.hidden=true;});wrap.append(input,trigger,results);welcome.firstElementChild.after(wrap);
  const greeting=$('#overviewGreeting'),first=MontX.current()?.user?.name?.trim().split(/\s+/)[0];if(greeting&&first){const text=make('span','mx-mobile-greeting');text.textContent='Hello, '+first+'!';greeting.after(text);}
  const quick=welcome.querySelector('.quick-actions'),metrics=$('.haven-overview .metrics');if(quick&&metrics){const mq=matchMedia('(max-width:768px)');const place=()=>{if(mq.matches){quick.classList.add('mx-mobile-quick');metrics.after(quick);}else{quick.classList.remove('mx-mobile-quick');welcome.append(quick);}};mq.addEventListener?.('change',place);place();}
  const metricIcons={metricProjects:'building',metricWorkforce:'users',metricMonthlyCost:'wallet',metricPending:'clock',metricJcb:'tractor',metricTractor:'truck'};document.querySelectorAll('.haven-overview .metric-head').forEach(h=>{const old=h.querySelector('i');if(old){const el=make('span','mx-mobile-metric-icon');el.innerHTML=icon(metricIcons[h.parentElement.querySelector('strong')?.id]||'grid');old.replaceWith(el);}});
 }
}
if(document.body.classList.contains('mx-page-ready'))init();else{const obs=new MutationObserver(()=>{if(document.body.classList.contains('mx-page-ready')){obs.disconnect();init();}});obs.observe(document.body,{attributes:true,attributeFilter:['class']});}
})();
