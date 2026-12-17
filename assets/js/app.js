const html=document.documentElement,themeBtn=document.getElementById('themeToggle'),sidebar=document.getElementById('sidebar');
let cashflowChart=null;

function syncChartTheme(){
  if(!cashflowChart)return;
  const styles=getComputedStyle(html);
  const color=name=>styles.getPropertyValue(name).trim();
  cashflowChart.data.datasets[0].backgroundColor=color('--chart-primary');
  cashflowChart.data.datasets[1].backgroundColor=color('--chart-secondary');
  cashflowChart.options.scales.x.ticks.color=color('--chart-label');
  cashflowChart.options.scales.y.ticks.color=color('--chart-label');
  cashflowChart.options.scales.y.grid.color=color('--chart-grid');
  cashflowChart.update('none');
}

function applyTheme(t){
  html.dataset.theme=t;
  localStorage.setItem('montx-theme',t);
  if(themeBtn){themeBtn.innerHTML=t==='dark'?'<i class="bi bi-sun"></i>':'<i class="bi bi-moon-stars"></i>';themeBtn.setAttribute('aria-label',t==='dark'?'Switch to light theme':'Switch to Titanium Black');themeBtn.title=themeBtn.getAttribute('aria-label');}
  syncChartTheme();
}
applyTheme(localStorage.getItem('montx-theme')||'light');
if(themeBtn)themeBtn.addEventListener('click',()=>applyTheme(html.dataset.theme==='dark'?'light':'dark'));

// Mobile sidebar drawer + backdrop
const menuToggle=document.getElementById('menuToggle');
let backdrop=null;
if(sidebar){
  backdrop=document.createElement('div');
  backdrop.className='sidebar-backdrop';
  document.body.appendChild(backdrop);
  const closeMenu=()=>{sidebar.classList.remove('open');backdrop.classList.remove('show');};
  const toggleMenu=()=>{const open=sidebar.classList.toggle('open');backdrop.classList.toggle('show',open);};
  if(menuToggle)menuToggle.addEventListener('click',toggleMenu);
  backdrop.addEventListener('click',closeMenu);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&sidebar.classList.contains('open'))closeMenu();});
}

// Haven-style grouped cashflow bars
let canvas=document.getElementById('cashflowChart');
function initCashflowChart(){
if(canvas&&window.Chart&&!cashflowChart){
  cashflowChart=new Chart(canvas,{
    type:'bar',
    data:{
      labels:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
      datasets:[
        {label:'Income',data:Array(12).fill(0),borderRadius:5,borderSkipped:false,maxBarThickness:26},
        {label:'Total cost',data:Array(12).fill(0),borderRadius:5,borderSkipped:false,maxBarThickness:26}
      ]
    },
    options:{
      responsive:true,
      animation:false,
      maintainAspectRatio:false,
      interaction:{mode:'index',intersect:false},
      plugins:{
        legend:{display:false},
        tooltip:{
          backgroundColor:'#202a23',
          titleColor:'#d8e6db',
          bodyColor:'#FFFFFF',
          borderColor:'#405447',
          borderWidth:1,
          padding:10,
          cornerRadius:10,
          displayColors:true,
          callbacks:{label:c=>` ${c.dataset.label}: ₹${Number(c.parsed.y||0).toLocaleString('en-IN')}k`}
        }
      },
      scales:{
        x:{grid:{display:false},border:{display:false},ticks:{font:{size:11,family:'Inter'}}},
        y:{beginAtZero:true,border:{display:false},grid:{},ticks:{font:{size:11,family:'Inter'},callback:v=>'₹'+v+'k'}}
      }
    }
  });
  window.MontXCashflowChart=cashflowChart;
  syncChartTheme();
  window.dispatchEvent(new Event('montx:chart-ready'));
}
}
function loadCashflowChart(){if(!canvas)return;if(window.Chart){initCashflowChart();return;}const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js';s.async=true;s.onload=()=>{if(window.Chart)initCashflowChart();};s.onerror=()=>{const msg=document.createElement('p');msg.className='mx-chart-message';msg.textContent='Chart unavailable. Refresh to try again.';canvas.after(msg);};document.head.append(s);}

// Server-authenticated workspace gate and admin tools.
(() => {
'use strict';
const routeName=(location.pathname.split('/').pop()||'index.html').toLowerCase();let page=routeName.includes('.')?routeName:routeName+'.html';
if(['login.html','signup.html','companies.html'].includes(page))return;
const label={super_admin:'Super Admin',site_manager:'Supervisor',viewer:'Viewer'};
const $=id=>document.getElementById(id);
function elem(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;}
function btn(text,fn){const b=elem('button',text,'btn btn-outline-soft');b.type='button';b.onclick=fn;return b;}
function dialog(title){$('mxDialog')?.remove();const o=elem('div',null,'mx-dialog-overlay');o.id='mxDialog';const panel=elem('section',null,'mx-dialog');panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',title);const head=elem('div',null,'mx-dialog-head'),close=btn('Close',()=>o.remove());close.classList.add('mx-dialog-close');close.setAttribute('aria-label','Close');close.innerHTML='<svg class="mx-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';const heading=elem('h2',title);heading.tabIndex=-1;head.append(heading,close);panel.append(head);o.append(panel);document.body.append(o);o.onclick=e=>{if(e.target===o)o.remove();};o.onkeydown=e=>{if(e.key==='Escape'){o.remove();}else if(e.key==='Tab'){const list=[...panel.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]')].filter(x=>x.getClientRects().length&&x.tabIndex>=0);if(!list.length)return;const first=list[0],last=list[list.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===heading)){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}};heading.focus({preventScroll:true});return {o,panel};}
function field(form,labelText,type='text',value=''){const l=elem('label',labelText,'mx-field');const i=elem('input',null,'form-control');i.type=type;i.value=value;i.required=true;i.setAttribute('aria-label',labelText);i.autocomplete=type==='password'?'new-password':/username/i.test(labelText)?'username':'off';l.append(i);form.append(l);return i;}
function formAction(form,text,fn){const msg=elem('p',null,'mx-message'),b=elem('button',text,'btn btn-primary');b.type='submit';form.append(b,msg);form.onsubmit=async e=>{e.preventDefault();b.disabled=true;msg.textContent='Saving…';try{await fn();msg.textContent='Saved.';}catch(err){msg.textContent=err.message;}finally{b.disabled=false;}};}
async function usersDialog(){const {panel}=dialog('Manage company users');panel.classList.add('mx-users-panel');const form=elem('form');panel.append(form);const n=field(form,'Full name'),u=field(form,'Username'),p=field(form,'Temporary password (8+ characters)','password');p.minLength=8;p.maxLength=128;const role=elem('select',null,'form-select');for(const [k,v] of Object.entries(label))role.add(new Option(v,k));role.value='viewer';role.setAttribute('aria-label','Account role');const roleField=elem('label','Account role','mx-field');roleField.append(role);form.append(roleField);const list=elem('div',null,'mx-users-list');formAction(form,'Create user',async()=>{MontX.validatePassword(p.value);await MontX.request('createUser',{name:n.value,username:u.value,password:p.value,role:role.value});form.reset();role.value='viewer';role._customSelectRefresh?.();await render();});panel.append(elem('h3','Company users','mx-users-heading'),list);async function render(){const r=await MontX.request('users');list.replaceChildren();for(const user of r.users){const row=elem('div',null,'mx-user-row');const text=elem('div',null,'mx-user-name');text.append(elem('strong',user.name),elem('small','@'+user.username));const sel=elem('select',null,'form-select');for(const [k,v] of Object.entries(label))sel.add(new Option(v,k));sel.value=user.role;sel.setAttribute('aria-label','Role for '+user.name);const own=user.id===MontX.current().user.id;sel.disabled=own;sel.onchange=async()=>{try{await MontX.request('changeRole',{id:user.id,role:sel.value});await render();}catch(e){MontXDialog.notify(e.message);await render();}};const roleBox=elem('div',null,'mx-user-role');roleBox.append(sel);row.append(text,roleBox);if(!own)row.append(btn('Remove',async()=>{if((await MontXDialog.confirm('Remove this company account?')))try{await MontX.request('deleteUser',{id:user.id});await render();}catch(e){MontXDialog.notify(e.message);}}));list.append(row);}}try{await render();}catch(e){list.textContent=e.message;}}
function profile(){const {panel}=dialog('Manage profile'),f=elem('form');panel.append(f);const user=MontX.current().user,n=field(f,'Full name','text',user.name),u=field(f,'Username','text',user.username);formAction(f,'Save profile',async()=>{const r=await MontX.request('profile',{name:n.value,username:u.value});MontX.updateUser(r.user);document.querySelector('.sidebar-bottom .user b').textContent=r.user.name;document.querySelector('.sidebar-bottom .user small').textContent='@'+r.user.username;});}
function password(){const {panel}=dialog('Change password'),f=elem('form');panel.append(f);const a=field(f,'Current password','password'),b=field(f,'New password (8+ characters)','password'),c=field(f,'Confirm new password','password');b.minLength=c.minLength=8;b.maxLength=c.maxLength=128;a.autocomplete='current-password';const requirements=elem('div',null,'mx64-change-requirements');requirements.setAttribute('aria-live','polite');const names=['8–128 characters','Uppercase letter','Lowercase letter','One number','Special character'];const update=()=>{const checks=MontX.passwordChecks(b.value);requirements.replaceChildren(elem('strong',checks.filter(Boolean).length+'/5 password requirements met'));const list=elem('ul');names.forEach((n,i)=>list.append(elem('li',(checks[i]?'✓ ':'○ ')+n,checks[i]?'mx64-rule-pass':'')));requirements.append(list);};b.addEventListener('input',update);update();f.append(requirements);formAction(f,'Update password',async()=>{if(MontX.hasPending())throw Error('Sync or export pending changes first.');MontX.validatePassword(b.value);if(b.value!==c.value)throw Error('Passwords do not match.');await MontX.request('password',{current:a.value,password:b.value});await MontX.logout();});}
async function confirmLogout(){if(MontX.hasPending()){MontXDialog.notify('Unsynced changes remain. Retry save or export pending data before signing out.');return;}if((await MontXDialog.confirm('Sign out of this workspace?'))){if(MontX.hasPending())return MontXDialog.notify('Unsynced changes remain. Retry save or export pending data before signing out.');return MontX.logout();}}
function accountAction(text,description,icon,fn,danger=false){const b=btn('',fn);b.classList.add('mx-account-action');if(danger)b.classList.add('mx-account-danger');const glyph=elem('span',null,'mx-account-icon');glyph.innerHTML='<i class="bi bi-'+icon+'"></i>';const words=elem('span',null,'mx-account-words');words.append(elem('b',text),elem('small',description));b.append(glyph,words,elem('i',null,'bi bi-chevron-right'));return b;}
function setupMenu(user){const userBox=document.querySelector('.sidebar-bottom .user');if(!userBox)return;userBox.querySelector('b').textContent=user.name;userBox.querySelector('small').textContent='@'+user.username+' · '+label[user.role];userBox.style.cursor='pointer';userBox.onclick=()=>{const {panel}=dialog('Account & Workspace');panel.classList.add('mx-account-panel');const identity=elem('div',null,'mx-account-identity');const avatar=elem('span',null,'mx-account-avatar');avatar.innerHTML='<i class="bi bi-person"></i>';const text=elem('div');text.append(elem('b',user.name),elem('small',MontX.current().company.name+' · '+label[user.role]),elem('small','Connected workspace'));identity.append(avatar,text);panel.append(identity,elem('div','PERSONAL SETTINGS','mx-account-label'),accountAction('Manage profile','Name and account details','person',profile),accountAction('Change password','Manage account security','lock',password));if(user.role==='super_admin')panel.append(elem('div','ADMINISTRATION','mx-account-label'),accountAction('Manage users','Create and manage employee accounts','people',usersDialog),accountAction('User Permissions','Page, action and site access','shield-check',()=>{document.getElementById('mxDialog')?.remove();MontXRouter.go('permissions.html')}),accountAction('Company settings','Manage companies and Google Script links','building',()=>location.href='companies.html'),accountAction('Share company access','Login link, QR code and WhatsApp invitation','share',()=>window.MontXGlobal.openShare()),accountAction('Company branding & GST','Manage legal identity and bill logo','building',()=>{document.getElementById('mxDialog')?.remove();MontXRouter.go('data.html#companyBranding')}));if(window.MontXGlobal)panel.append(accountAction('Install MontX','Install on this device or view instructions','download',()=>window.MontXGlobal.install()));panel.append(accountAction('Switch theme','Light or Titanium Black','moon-stars',()=>{document.getElementById('mxDialog')?.remove();document.getElementById('themeToggle')?.click()}));panel.append(accountAction('Switch company','Sign out and select a company','arrow-left-right',confirmLogout),accountAction('Sign out','End this session','box-arrow-right',confirmLogout,true));};}
function gate(user){if(user.role==='super_admin')return true;const access=user.access;if(!access)throw Error('Deploy the V3.15 backend before using this account.');const allowed=Object.keys(access.pages).filter(k=>MontX.can(k,'view',user));if(!allowed.includes(page)){if(!allowed.length)throw Error('No pages assigned. Ask your Super Admin to grant access.');location.replace(allowed[0]);return false;}for(const a of document.querySelectorAll('a[href$=".html"]')){const href=a.getAttribute('href');if(href==='index.html'&&a.classList.contains('brand')){a.href=allowed[0];continue;}if(!allowed.includes(href)&&href!=='login.html')a.style.setProperty('display','none','important');}return true;}
let routeGateStyle=null,routeGateAbort=null;
function gateControls(user){routeGateStyle?.remove();routeGateAbort?.abort();routeGateAbort=new AbortController();if(user.role==='super_admin')return;const add='#addEntryBtn,#addSiteBtn,#addVendorBtn,#addItem,#addEntry,#addWork,#addContact,#addTx,#pqAdd,[data-bs-target="#moveModal"]',edit='[data-edit],[data-edit-item],[data-adjust],[data-supplier-edit]',del='[data-del],[data-delete]',report={pdf:'#exportStatementPdf,#exportEntryPdf,#mHisabPdf,#print,#ledgerPrint,#billPdf,[data-pdf]',whatsapp:'#sendWhatsappPdf,#mHisabWhatsApp,#billWhatsApp,#ledgerWhatsApp,[data-whatsapp]',csv:'#csv,#ledgerCsv,#exportCsv,[data-csv]'};const selectors=[];if(!MontX.can(page,'add',user))selectors.push(add);if(!MontX.can(page,'edit',user))selectors.push(edit);if(!MontX.can(page,'delete',user))selectors.push(del);for(const [k,v] of Object.entries(report))if(!MontX.report(k,user))selectors.push(v);selectors.push('#addParty,#addType,#addSupplier,#partyRows [data-edit],#partyRows [data-party-delete],#supplierCards [data-supplier-edit]');if(page==='inventory.html'&&!MontX.can(page,'add',user))selectors.push('[data-adjust]');const all=selectors.join(',');const style=document.createElement('style');style.textContent=all+'{display:none!important}';document.head.append(style);routeGateStyle=style;document.addEventListener('click',e=>{if(e.target.closest(all)){e.preventDefault();e.stopImmediatePropagation();}},{capture:true,signal:routeGateAbort.signal});if(!['add','edit','delete'].some(a=>MontX.can(page,a,user))){document.body.classList.add('mx-access-readonly');const main=document.querySelector('.page-head');if(main){const info=elem('p','Read-only access · permissions managed by your Super Admin','mx-message');main.after(info);}}}
function setupHeader(){const a=document.querySelector('.top-actions');if(!a)return;const live=a.querySelector('.live');if(live){live.replaceChildren(elem('i'),document.createTextNode(MontX.current().company.name));}a.querySelector('.mini-avatar')?.remove();const out=elem('button',null,'icon-btn mx-logout');out.type='button';out.title='Sign out';out.setAttribute('aria-label','Sign out');out.innerHTML='<i class="bi bi-box-arrow-right"></i>';out.onclick=confirmLogout;a.append(out);if($('themeToggle')){$('themeToggle').setAttribute('aria-label',html.dataset.theme==='dark'?'Switch to light theme':'Switch to Titanium Black');$('themeToggle').title=$('themeToggle').getAttribute('aria-label');}}
function setupNotifications(user){
 const actions=document.querySelector('.top-actions');if(!actions)return;let bell=actions.querySelector('button:has(.bi-bell)');
 if(user.role!=='super_admin'&&(!MontX.can('payments.html','view',user)||user.access?.siteIds!==null||!Object.values(user.access?.finance||{}).every(Boolean))){bell?.remove();return;}
 if(!bell){bell=elem('button',null,'icon-btn');bell.innerHTML='<i class="bi bi-bell"></i>';actions.insertBefore(bell,$('themeToggle')||null);}
 bell.type='button';bell.classList.add('mx-notify');const count=elem('span',null,'mx-notify-count');bell.append(count);
 const rows=()=>window.MontXBilling&&MontX.hasModule('montx-billing-events-v1')?MontXBilling.calculate(MontXBilling.data(),MontXBilling.today()).filter(b=>b.closed&&b.due>0):[];
 const money=n=>'₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 function update(){const n=rows().length;count.textContent=n>99?'99+':String(n);count.hidden=!n;bell.setAttribute('aria-label',`${n} previous outstanding payment alerts`);}
 bell.onclick=()=>{const {panel}=dialog('Previous outstanding payments');const bills=rows();panel.append(elem('p',bills.length?'Total previous unpaid amount: '+money(bills.reduce((n,b)=>n+b.due,0)):'No recorded previous-month outstanding amounts.'));for(const b of bills){const row=elem('div',null,'mx-due-row'),name=elem('div');name.append(elem('b',b.name),elem('small',b.month+' · '+b.kind));row.append(name,elem('strong',money(b.due)));panel.append(row);}panel.append(btn('Open Payment Queue',()=>{document.getElementById('mxDialog')?.remove();MontXRouter.go('payments.html')}));};update();window.addEventListener('montx:data-changed',update);
}
// Warm only same-origin static HTML on intentional navigation hover/focus. No data or API prefetch.
function prepareNavigation(){const nav=document.querySelector('.sidebar .nav');if(!nav||!/^https?:$/.test(location.protocol))return;const connection=navigator.connection;if(connection?.saveData||/^(slow-)?2g$/.test(connection?.effectiveType||''))return;const warmed=new Set();const warm=e=>{if(e.type==='pointerover'&&e.pointerType==='touch')return;const a=e.target.closest('a.nav-link[href]');if(!a||a.getAttribute('aria-current')==='page'||a.classList.contains('active')||!a.getClientRects().length)return;const url=new URL(a.href,location.href);if(url.origin!==location.origin||!url.pathname.endsWith('.html')||warmed.has(url.href)||warmed.size>=10)return;warmed.add(url.href);const link=document.createElement('link');link.rel='prefetch';link.href=url.href;document.head.append(link);};nav.addEventListener('pointerover',warm,{passive:true});nav.addEventListener('focusin',warm);}
async function runModules(){if(window.MontXRouter)return MontXRouter.mount(page);for(const old of document.querySelectorAll('script[type="text/montx"]')){const s=document.createElement('script');if(old.src){s.src=old.src;await new Promise((resolve,reject)=>{s.onload=resolve;s.onerror=()=>reject(Error('Unable to load '+old.src));document.body.append(s);});}else{s.textContent=old.textContent;document.body.append(s);}}}
async function start(){window.MontXStartupStarted=true;if(document.getElementById('mx-shell-stalled')){document.getElementById('mx-shell-stalled').remove();document.body.classList.add('montx-loading');}let stage='Company connection';const loader=document.querySelector('.mx-infinity-loader');const progress=(message,kind)=>{if(!loader)return;let text=loader.querySelector('.mx-startup-progress');if(!text){text=elem('p',null,'mx-startup-progress');loader.append(text);}text.textContent=message;loader.setAttribute('aria-label',message);};progress('Connecting to your company…');const fail=e=>{if(document.querySelector('.mx-boot-error'))return;document.body.classList.remove('montx-loading');const overlay=elem('section',null,'mx-boot-error');const description=elem('p',stage+': '+(e?.message||'Unknown startup error.')+(e?.code?' ['+e.code+']':''));const g=MontX.recoveryStatus?.(),temporary=stage==='Company connection'&&g&&!g.hard&&['NETWORK','OFFLINE','TIMEOUT','CONNECTION_PAUSED','HTTP','RESPONSE','QUOTA','DATABASE_UNAVAILABLE','BUSY','SERVER'].includes(e?.code);if(temporary){
 let running=false;
 const recovery=MontX.recoveryStatus?.()||{},hasPending=!!recovery.pending;
 const title=elem('h2','Connecting to MontX');
 const note=elem('p','','mx8-connection-message');
 note.setAttribute('role','status');
 note.setAttribute('aria-live','polite');
 const retry=btn('Try connecting now',attempt);retry.classList.add('mx8-connection-retry');
 const details=elem('details','','mx8-connection-details');
 details.append(elem('summary','Connection details'),description);
 const secondary=elem('details','','mx8-connection-options');
 secondary.append(elem('summary','More options'));
 const actions=elem('div','','mx8-connection-actions');
 if(hasPending)actions.append(btn('Export unsynced entries',()=>MontX.exportPending()));
 actions.append(btn('Return to sign in',()=>MontX.recoveryLogin()));
 secondary.append(actions);
 overlay.classList.add('mx8-connection-recovery');
 overlay.append(title,note,retry);
 if(hasPending)overlay.append(elem('p','Unsynced entries remain on this device. Do not clear your browser data.','mx8-connection-safety'));
 overlay.append(secondary);
 if(MontX.current()?.user.role==='super_admin')overlay.append(details);
 document.body.append(overlay);
 const events=['online','focus'];let timer=null;
 const stop=()=>{if(timer!==null)clearInterval(timer);events.forEach(n=>window.removeEventListener(n,tick));document.removeEventListener('visibilitychange',tick);};
 function attempt(){if(running||!overlay.isConnected||document.hidden)return;const r=MontX.recoveryStatus();if(!r.online||r.seconds||r.hard)return;running=true;stop();overlay.remove();document.body.classList.add('montx-loading');void start();}
 function tick(){if(!overlay.isConnected){stop();return;}const r=MontX.recoveryStatus();retry.disabled=!r.online||r.seconds>0||r.hard;
 note.textContent=!r.online?'Your device is offline. MontX will reconnect when internet returns.':r.hard?'The company server needs administrator attention.':r.seconds?'The company server is taking longer than expected. MontX will try again automatically.':'Checking the company server automatically…';
 if(!retry.disabled)attempt();
 }
 timer=setInterval(tick,1000);events.forEach(n=>window.addEventListener(n,tick));document.addEventListener('visibilitychange',tick);tick();
 }else{overlay.append(elem('h2','Unable to open workspace'),description,btn('Retry workspace',()=>{try{sessionStorage.setItem('mx753-manual-retry','1');}catch{}location.reload();}),btn('Export pending',()=>MontX.exportPending()),btn('Return to login',()=>MontX.recoveryLogin()));document.body.append(overlay);}};try{if(!await MontX.boot(progress))return;stage='Account permissions';progress('Checking account permissions…');const user=MontX.current().user;if(!gate(user))return;stage='Workspace navigation';progress('Preparing workspace…');gateControls(user);setupMenu(user);setupHeader();setupNotifications(user);stage='Workspace page';progress('Opening dashboard…');await runModules();document.body.classList.remove('montx-locked');document.body.classList.remove('montx-loading');document.body.classList.add('mx-page-ready');void MontX.revalidate();if(canvas)requestAnimationFrame(()=>loadCashflowChart());
 if(window.MontXRouter)MontXRouter.install({before(){cashflowChart?.destroy();cashflowChart=null;window.MontXCashflowChart=null;routeGateStyle?.remove();routeGateAbort?.abort();},page(p){page=p;gateControls(MontX.current().user);canvas=document.getElementById('cashflowChart');},after(){if(canvas)requestAnimationFrame(()=>loadCashflowChart());void MontX.revalidate();}});
 }catch(e){fail(e);}}
window.addEventListener('error',e=>{if(e.error&&/permission|sync issue|storage is full/.test(e.error.message))MontXDialog.notify(e.error.message);});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
