/* custom-select.js */
/* MontX Custom Select v3: responsive custom dropdown system for every module
   - Consistent light/dark styling across all pages
   - Touch-optimized for mobile/tablet/desktop
   - Fixed background-repeat tiling bug (forced one non-repeating arrow)
   - Mobile-optimized with proper form sizing
   - Standardised modal and form sizing across all viewport sizes
   - Attendance form width and text fixes implemented
   - Shared across all ten HTML pages */
(() => {
  'use strict';
  const SELECTOR = 'select:not([multiple]):not([size]):not([data-native-select])';
  let openWidget = null;
  const widgets = new WeakMap();
  const activeWidgets=new Set();

  const labelFor = (select) => {
    const explicit = select.getAttribute('aria-label');
    if (explicit) return explicit;
    if (select.id) {
      const label = document.querySelector(`label[for="${CSS.escape(select.id)}"]`);
      if (label) return label.textContent.trim();
    }
    return 'Choose an option';
  };

  function sync(widget) {
    const { select, button, value, menu } = widget;
    const selected = select.options[select.selectedIndex];
    const displayed=selected?selected.textContent.trim():'Select an option';if(value.textContent!==displayed)value.textContent=displayed;
    if(select.required){select.dataset.montxRequired='true';select.required=false;button.setAttribute('aria-required','true');}
    button.disabled = select.disabled;
    button.setAttribute('aria-expanded', String(widget.open));
    button.setAttribute('aria-label', `${labelFor(select)}: ${value.textContent}`);
    button.classList.toggle('is-placeholder', !selected || selected.value === '');
    if (!widget.open) return;
    menu.replaceChildren();
    [...select.options].forEach((option, index) => {
      if (option.hidden) return;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'montx-option';
      item.role = 'option';
      item.textContent = option.textContent.trim();
      item.disabled = option.disabled;
      item.setAttribute('aria-selected', String(index === select.selectedIndex));
      item.dataset.index = String(index);
      item.id=button.getAttribute('aria-controls')+'-option-'+index;
      item.tabIndex=-1;
      item.addEventListener('click', () => {
        if (option.disabled) return;
        select.selectedIndex = index;
        for(const type of ['input','change']){const event=new Event(type,{bubbles:true});event.mx761UserInput=true;select.dispatchEvent(event);}
        button.classList.remove('montx-invalid');
        button.removeAttribute('aria-invalid');
        sync(widget);
        close(widget);
        button.focus({preventScroll:true});
      });
      menu.append(item);
    });
  }

  function position(widget) {
    const r = widget.button.getBoundingClientRect();
    if (!r.width || !r.height) return close(widget);
    const vv=window.visualViewport, left=vv?.offsetLeft||0, top=vv?.offsetTop||0;
    const width=vv?.width||window.innerWidth, height=vv?.height||window.innerHeight;
    const narrow=widget.select.closest('.mx-clock-select');
    const menuWidth=Math.min(width-16,Math.max(Math.min(r.width,360),narrow?104:200));
    widget.menu.style.width=`${menuWidth}px`;
    widget.menu.style.maxHeight='280px';
    const desired=Math.min(widget.menu.scrollHeight+2,280);
    const below=top+height-r.bottom-14, above=r.top-top-14;
    const useBelow=below>=desired||below>=above;
    const maxHeight=Math.min(280,Math.max(48,useBelow?below:above),height-16);
    widget.menu.style.maxHeight=`${maxHeight}px`;
    const actual=Math.min(desired,maxHeight);
    widget.menu.style.left=`${Math.max(left+8,Math.min(r.left,left+width-menuWidth-8))}px`;
    widget.menu.style.top=`${Math.max(top+8,Math.min(useBelow?r.bottom+6:r.top-actual-6,top+height-actual-8))}px`;
  }

  function close(widget) {
    widget.open = false;
    if(widget.menu.hasAttribute('popover')&&widget.menu.matches(':popover-open'))widget.menu.hidePopover();
    widget.menu.hidden = true;
    widget.button.setAttribute('aria-expanded', 'false');
    widget.button.removeAttribute('aria-activedescendant');
    widget.wrap.classList.remove('is-open');
    if (openWidget === widget) openWidget = null;
  }

  function open(widget) {
    if (widget.select.disabled) return;
    if (openWidget && openWidget !== widget) close(openWidget);
    widget.open = true;
    sync(widget);
    widget.menu.hidden = false;
    if(widget.menu.hasAttribute('popover'))widget.menu.showPopover();
    widget.wrap.classList.add('is-open');
    widget.button.setAttribute('aria-expanded', 'true');
    openWidget = widget;
    position(widget);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&widget.menu.animate){
      const below=widget.menu.getBoundingClientRect().top>=widget.button.getBoundingClientRect().bottom;
      widget.menu.animate([{opacity:0,transform:`translateY(${below?-4:4}px) scale(.985)`},{opacity:1,transform:'none'}],{duration:190,easing:'cubic-bezier(.2,.8,.2,1)'});
    }
    const active = widget.menu.querySelector('[aria-selected="true"]:not(:disabled)') ||
      widget.menu.querySelector('.montx-option:not(:disabled)');
    if (active) {active.classList.add('is-current');widget.button.setAttribute('aria-activedescendant',active.id);}
  }

  function enhance(select) {
    if (widgets.has(select) || select.multiple || select.size > 1) return;
    const dialog=select.closest('dialog');
    const owner=dialog||select.closest('.modal,.mx-dialog');
    if(dialog&&!('showPopover' in HTMLElement.prototype))return;
    const wrap = document.createElement('div');
    wrap.className = 'montx-select-wrap';
    const button = document.createElement('button');
    button.type = 'button';
    // Only use montx-select-trigger class — do NOT copy the select's form-select class,
    // otherwise the button inherits the native background-image arrow and shows 2 arrows.
    button.className = 'montx-select-trigger';
    button.setAttribute('role', 'combobox');
    button.setAttribute('aria-haspopup', 'listbox');button.setAttribute('aria-autocomplete','none');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', `montx-list-${Math.random().toString(36).slice(2, 9)}`);
    const value = document.createElement('span');
    value.className = 'montx-select-value';
    const chevron = document.createElement('span');
    chevron.className = 'montx-select-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    button.append(value, chevron);
    const menu = document.createElement('div');
    menu.className = 'montx-select-menu';
    menu.id = button.getAttribute('aria-controls');
    menu.role = 'listbox';
    menu.hidden = true;
    if('showPopover' in HTMLElement.prototype){menu.setAttribute('popover','manual');(owner||document.body).append(menu);}else document.body.append(menu);
    select.parentNode.insertBefore(wrap, select);
    wrap.append(button, select);
    select.classList.add('montx-native-select');
    if (select.required) {
      select.dataset.montxRequired = 'true';
      select.required = false;
      button.setAttribute('aria-required', 'true');
    }
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    select.addEventListener('focus',()=>button.focus({preventScroll:true}));
    const widget = { select, wrap, button, value, menu, open: false };
    widgets.set(select, widget);activeWidgets.add(widget);
    select._customSelectRefresh=()=>sync(widget);
    if (select.form && select.dataset.montxRequired === 'true' && !select.form.dataset.montxValidation) {
      select.form.dataset.montxValidation = 'true';
      select.form.addEventListener('submit', (event) => {
        const invalid = [...select.form.querySelectorAll('select[data-montx-required="true"]')]
          .find(field => !field.disabled && !field.closest('[hidden]') && field.value === '');
        if (invalid) {
          event.preventDefault();
          event.stopImmediatePropagation();
          const invalidWidget = widgets.get(invalid);
          if (invalidWidget) {
            invalidWidget.button.classList.add('montx-invalid');
            invalidWidget.button.focus();
            invalidWidget.button.setAttribute('aria-invalid', 'true');
          }
        }
      }, true);
    }
    button.addEventListener('click', () => widget.open ? close(widget) : open(widget));
    button.addEventListener('keydown', (event) => {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        if (!widget.open) open(widget);
        else {
          const options = [...menu.querySelectorAll('.montx-option:not(:disabled)')];
          const current = options.indexOf(menu.querySelector('.is-current'));
          let next = event.key === 'ArrowUp' ? current - 1 : current + 1;
          if (event.key === 'Enter' || event.key === ' ') {
            const selected = menu.querySelector('.is-current');
            if (selected) selected.click();
            return;
          }
          next = Math.max(0, Math.min(options.length - 1, next));
          options.forEach(o => o.classList.remove('is-current'));
          if (options[next]) {
            options[next].classList.add('is-current');button.setAttribute('aria-activedescendant',options[next].id);
            options[next].scrollIntoView({ block: 'nearest' });
          }
        }
      } else if (event.key === 'Escape'||event.key==='Tab') close(widget);
      else if(event.key.length===1&&!event.ctrlKey&&!event.metaKey&&!event.altKey){event.preventDefault();if(!widget.open)open(widget);const list=[...menu.querySelectorAll('.montx-option:not(:disabled)')];const now=Date.now();widget.query=now-(widget.queryAt||0)>700?event.key.toLowerCase():(widget.query||'')+event.key.toLowerCase();widget.queryAt=now;const match=list.find(x=>x.textContent.toLowerCase().startsWith(widget.query));if(match){list.forEach(x=>x.classList.toggle('is-current',x===match));button.setAttribute('aria-activedescendant',match.id);match.scrollIntoView({block:'nearest'});}}
    });
    select.addEventListener('change', () => sync(widget));
    const observer = new MutationObserver(() => sync(widget));
    observer.observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'label', 'value', 'selected', 'hidden'] });
    widget.observer = observer;
    sync(widget);
  }

  const refreshVisible=()=>document.querySelectorAll(SELECTOR).forEach(s=>{if(!widgets.get(s)?.open&&s.getClientRects().length)s._customSelectRefresh?.();});
  document.addEventListener('click',()=>queueMicrotask(refreshVisible));
  document.addEventListener('change',()=>queueMicrotask(refreshVisible));
  document.addEventListener('show.bs.modal',()=>queueMicrotask(refreshVisible));
  document.addEventListener('shown.bs.modal',refreshVisible);
  document.addEventListener('focusin',e=>{const w=e.target.closest?.('.montx-select-wrap');if(w&&!w.classList.contains('is-open'))w.querySelector('select')?._customSelectRefresh?.();});
  window.visualViewport?.addEventListener('resize',()=>{if(openWidget)position(openWidget);});
  document.addEventListener('close',e=>{if(openWidget&&e.target.contains(openWidget.select))close(openWidget);},true);
  document.addEventListener('hidden.bs.modal',e=>{if(openWidget&&e.target.contains(openWidget.select))close(openWidget);});
  document.addEventListener('reset',e=>queueMicrotask(()=>e.target.querySelectorAll(SELECTOR).forEach(s=>s._customSelectRefresh?.())),true);
  function scan(node = document) {
    if (node.matches?.(SELECTOR)) enhance(node);
    node.querySelectorAll?.(SELECTOR).forEach(enhance);
  }

  document.addEventListener('click', (event) => {
    // A wrapping label must not invoke the hidden native select as a second picker.
    const label=event.target.closest?.('label');
    if(label&&!event.target.closest('button,input,select,textarea,a')){const native=label.control;if(native&&widgets.has(native)){event.preventDefault();const w=widgets.get(native);w.button.focus({preventScroll:true});if(!w.open)open(w);return;}}
    if (!openWidget) return;
    if (!openWidget.wrap.contains(event.target) && !openWidget.menu.contains(event.target)) close(openWidget);
  });
  window.addEventListener('resize', () => { if (openWidget) position(openWidget); });
  window.addEventListener('scroll', () => { if (openWidget) position(openWidget); }, true);
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && openWidget) close(openWidget); });
  let cleanupQueued=false;new MutationObserver(records => {let removed=false;for(const record of records){record.addedNodes.forEach(node=>{if(node.nodeType===1)scan(node);});if(record.removedNodes.length)removed=true;}if(removed&&!cleanupQueued){cleanupQueued=true;queueMicrotask(()=>{cleanupQueued=false;for(const w of activeWidgets){if(w.select.isConnected)continue;if(w.open)close(w);w.observer.disconnect();w.menu.remove();activeWidgets.delete(w);widgets.delete(w.select);}});}}).observe(document.documentElement,{childList:true,subtree:true});
  window.MontXSelect={scan};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => scan());
  else scan();
})();

;
/* dialogs.js */
/* V4.1 — accessible, promise-based confirmation and input dialogs. No native browser popups. */
(()=>{'use strict';
let active=null;
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const icons={trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',logout:'<path d="M10 3H4v18h6m4-15 6 6-6 6m-6-6h12"/>',warning:'<path d="M12 3 2 21h20L12 3ZM12 9v5m0 3v.1"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/>',check:'<path d="m5 12 4 4 10-10"/>',edit:'<path d="m14 5 5 5M4 20l4-1 12-12a2 2 0 0 0-4-4L4 15Z"/>'};
function icon(kind){const i=make('span','mx-feedback-icon');i.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[kind]||icons.info}</svg>`;return i;}
function describe(message,input){const m=message.toLowerCase();if(input)return {title:/whatsapp|number/.test(m)?'Confirm recipient':/url/.test(m)?'Google Script connection':/reason/.test(m)?'Correction reason':'Enter details',action:'Continue',tone:'normal',icon:'edit'};
if(/^delete|^remove|^archive/.test(m))return {title:message.split('?')[0]+'?',action:/^archive/.test(m)?'Archive':/^remove/.test(m)?'Remove':'Delete',tone:'danger',icon:'trash'};
if(/sign out/.test(m))return {title:'Sign out?',action:'Logout',tone:'danger',icon:'logout'};
if(/discard|restore|clear|reverse|stop automatic/.test(m))return {title:/restore/.test(m)?'Restore backup?':/reverse/.test(m)?'Reverse payment?':/discard/.test(m)?'Discard changes?':/stop automatic/.test(m)?'Stop automatic backup?':'Confirm change',action:/restore/.test(m)?'Restore':/reverse/.test(m)?'Reverse':/discard/.test(m)?'Discard':'Continue',tone:'warning',icon:'warning'};
return {title:/whatsapp/.test(m)?'Open WhatsApp?':/payment|actually paid|mark this payment/.test(m)?'Confirm payment':/permissions/.test(m)?'Save permissions?':/recover/.test(m)?'Recover pending changes?':'Confirm action',action:/whatsapp/.test(m)?'Open WhatsApp':/permissions/.test(m)?'Save permissions':'Confirm',tone:'normal',icon:'check'};}
function ask(message,input=false,initial=''){message=String(message??'');return new Promise(resolve=>{
 // A second click or programmatic request must never approve an existing operation.
 if(active){resolve(input?null:false);return;}
 const d=make('dialog','mx-confirm-dialog'),cfg=describe(message,input),prior=document.activeElement;d.dataset.tone=cfg.tone;d.setAttribute('aria-labelledby','mxConfirmTitle');d.setAttribute('aria-describedby','mxConfirmMessage');if(!input)d.setAttribute('role','alertdialog');
 const close=make('button','mx-confirm-close','×');close.type='button';close.setAttribute('aria-label','Close');const body=make('div','mx-confirm-body');const heading=make('h2',null,cfg.title);heading.id='mxConfirmTitle';const copy=make('p',null,message);copy.id='mxConfirmMessage';if(cfg.title===message)copy.textContent='Please confirm before continuing. Cancel to keep the existing record unchanged.';body.append(icon(cfg.icon),heading,copy);const form=make('form','mx-confirm-form');let field;
 if(input){field=make('input','mx-confirm-input');field.type='text';field.value=String(initial??'');field.setAttribute('aria-label',cfg.title);field.autocomplete='off';if(/whatsapp|number/i.test(message))field.inputMode='tel';if(/url/i.test(message))field.inputMode='url';form.append(field);}
 const footer=make('div','mx-confirm-footer');const cancel=make('button','mx-confirm-cancel','Cancel'),ok=make('button','mx-confirm-ok',cfg.action);cancel.type='button';ok.type='submit';footer.append(cancel,ok);form.append(footer);d.append(close,body,form);
 // Keep the popup inside an existing modal's focus scope (Bootstrap / native dialog / account panel).
 const host=[...document.querySelectorAll('.modal.show, dialog[open], #mxDialog .mx-dialog')].at(-1)||document.body;host.append(d);active=d;let done=false;
 function finish(value){if(done)return;done=true;active=null;d.close();d.remove();if(prior?.isConnected)prior.focus({preventScroll:true});resolve(value);}
 close.onclick=cancel.onclick=()=>finish(input?null:false);d.addEventListener('keydown',e=>e.stopPropagation());d.addEventListener('cancel',e=>{e.preventDefault();finish(input?null:false);});d.addEventListener('close',()=>{if(!done)finish(input?null:false);});form.onsubmit=e=>{e.preventDefault();finish(input?field.value:true);};try{d.showModal();(field||cancel).focus({preventScroll:true});if(field)field.select();}catch{d.remove();active=null;resolve(input?null:false);notify('Unable to open confirmation. No changes were made.');}
 });}
function notify(message){message=String(message??'');let host=document.querySelector('dialog[open].mx-confirm-dialog')||[...document.querySelectorAll('dialog[open],.modal.show,#mxDialog .mx-dialog')].at(-1)||document.body;let stack=host.querySelector(':scope > .mx-feedback-stack');if(!stack){stack=make('div','mx-feedback-stack');stack.setAttribute('aria-live','polite');host.append(stack);}const bad=/error|fail|cannot|could not|invalid|insufficient|not found|permission|unsynced|not saved/i.test(message),success=/successfully|\bsaved\b|\bdeleted\b/i.test(message)&&!bad&&!/pending|queued|offline|not confirmed|locally|on this device/i.test(message);const toast=make('div','mx-feedback-toast');toast.dataset.tone=bad?'danger':success?'normal':'warning';toast.setAttribute('role',bad?'alert':'status');const text=make('div','mx-feedback-text');text.append(make('strong',null,bad?'Attention needed':success?'Completed':'MontX notice'),make('p',null,message));const close=make('button','mx-feedback-dismiss','×');close.type='button';close.setAttribute('aria-label','Dismiss notification');close.onclick=()=>toast.remove();toast.append(icon(bad?'warning':success?'check':'info'),text,close);stack.append(toast);while(stack.children.length>4)stack.firstChild.remove();if(!bad)setTimeout(()=>toast.remove(),8000);}
window.MontXDialog={confirm:message=>ask(message),prompt:(message,initial)=>ask(message,true,initial),notify,isOpen:()=>!!active};
})();

;
/* workspace.js */
/* MontX multi-company client. Company directory is browser-local; authority is Apps Script. */
(() => {
'use strict';
const DIR='montx-company-directory-v2', SESSION='montx-company-session-v2', TAB='montx-tab-v2', SNAPSHOT='montx-fast-snapshot-v2';
const FRESH_MS=60000, CHECK_MS=20000;
const isOnline=()=>typeof navigator==='undefined'||navigator.onLine!==false;
const pageNow=()=>{const name=location.pathname?.split('/').pop()||'index.html';return name.includes('.')?name:name+'.html';};
const writePage={0:'sites.html',1:'vendors.html',2:'attendance.html',4:'inventory.html',5:'inventory.html',6:'expenses.html',8:'machinery.html',9:'contacts.html',12:'material-inward.html'};
const can=(page,action='view',user=session()?.user)=>user?.role==='super_admin'||user?.access?.pages?.[page]?.[action]===true;
const home=user=>Object.keys(user?.access?.pages||{}).find(k=>can(k,'view',user))||'index.html';
const report=(kind,user=session()?.user)=>user?.role==='super_admin'||user?.access?.reports?.[kind]===true;
// Cache lives only in this signed-in browser tab, never in the shared company directory.
function clearCache(){try{sessionStorage.removeItem(SNAPSHOT)}catch{}}
function readCache(s){try{const c=JSON.parse(sessionStorage.getItem(SNAPSHOT));if(c&&c.companyId===s.company.id&&c.url===s.company.url&&c.userId===s.user.id&&c.role===s.user.role&&c.token===s.token&&Number.isInteger(c.revision)&&c.data&&typeof c.data==='object'&&(s.user.role==='site_manager'||Array.isArray(c.data['montx-payment-queue-v1']))&&Array.isArray(c.data['montx-inward-types-v1'])&&Array.isArray(c.data['montx-inward-deliveries-v1'])&&(s.user.role==='site_manager'||Array.isArray(c.data['montx-billing-events-v1']))&&Array.isArray(c.data['montx-inward-suppliers-v1'])&&Number.isFinite(c.checked)&&Date.now()>=c.checked)return c;}catch{}return null;}
function writeCache(s,data,revision,checked=Date.now()){if(s.user.role!=='super_admin'){clearCache();return;}try{const value=JSON.stringify({companyId:s.company.id,url:s.company.url,userId:s.user.id,role:s.user.role,token:s.token,revision,checked,data});if(value.length>2000000){clearCache();return;}sessionStorage.setItem(SNAPSHOT,value);}catch{clearCache();}}
const keys=['montx-sites-v1','montx-vendors-v1','montx-attendance-v1','montx-salary-transactions-v1','montx-inventory-items-v1','montx-inventory-movements-v1','montx-expenses-v1','montx-machinery-parties-v1','montx-machinery-attendance-v1','montx-contacts-v1','montx-payment-queue-v1','montx-inward-types-v1','montx-inward-deliveries-v1','montx-billing-events-v1','montx-inward-suppliers-v1'];
const parse=(s,f)=>{try{return JSON.parse(s)||f}catch{return f}};
const readDir=()=>parse(localStorage.getItem(DIR),[]);
const session=()=>parse(sessionStorage.getItem(SESSION),null);
const urlCheck=value=>{const u=new URL(String(value).trim());if(u.origin!=='https://script.google.com'||!/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u.pathname)||u.search||u.hash||u.username||u.password)throw Error('Enter the deployed Google Apps Script /exec URL.');return u.href;};
const passwordChecks=pw=>[pw.length>=8&&pw.length<=128,/[A-Z]/.test(pw),/[a-z]/.test(pw),/[0-9]/.test(pw),/[!-/:-@\x5b-`{-~]/.test(pw)];
function validatePassword(pw){if(!passwordChecks(pw).every(Boolean))throw Error('Use 8–128 characters with uppercase, lowercase, a digit and a special character.');}
// Per-deployment safety gate. Stores only failure codes/times, never records or credentials.
const gates=new Map(),gatePrefix='montx-connection-safety-v1:';
const hardCodes=new Set(['POLICY_RESTRICTED','SERVICE_ACCESS']);
const transientCodes=new Set(['NETWORK','TIMEOUT','HTTP','RESPONSE','QUOTA','DATABASE_UNAVAILABLE','BUSY','SERVER']);
const readActions=new Set(['load']);
function connError(code,message){return Object.assign(Error(message),{code});}
function gateDelay(code,count){const base=code==='BUSY'?3000:code==='QUOTA'||hardCodes.has(code)?60000:10000;return Math.min(code==='BUSY'?30000:code==='QUOTA'||hardCodes.has(code)?900000:120000,base*2**Math.max(0,count-1));}
function probeGap(g){return g.code==='BUSY'?3000:15000;}
function normalizeGate(g){return {...g,until:Math.min(g.until,(g.lastProbe||g.until)+gateDelay(g.code,g.count))};}
function gateRead(url){if(gates.has(url))return gates.get(url);try{const raw=localStorage.getItem(gatePrefix+url);if(raw){const g=JSON.parse(raw);if((hardCodes.has(g.code)||transientCodes.has(g.code))&&Number.isFinite(g.until)&&Number.isFinite(g.count))return normalizeGate(g);}}catch{}return null;}
function gateWrite(url,g){try{if(g)localStorage.setItem(gatePrefix+url,JSON.stringify(g));else localStorage.removeItem(gatePrefix+url);gates.delete(url);}catch{gates.set(url,g);}}
function gateMessage(g){if(g.code==='POLICY_RESTRICTED')return 'Google reported a Terms of Service restriction. Automatic synchronization paused. Company owner must resolve the restriction with Google before checking the connection again. Pending changes are retained.';if(g.code==='SERVICE_ACCESS')return 'Google denied access to the deployment or company database. Automatic synchronization paused. Ask the owner to verify access; then check connection. Pending changes are retained.';return 'Google connection paused after '+g.code+'. Pending changes are retained. Check connection after the cooldown ('+Math.max(0,Math.ceil((g.until-Date.now())/1000))+' s remaining).';}
function gateFail(url,e){if(!hardCodes.has(e.code)&&!transientCodes.has(e.code))return;const old=gateRead(url);const code=hardCodes.has(old?.code)?old.code:e.code,count=Math.min(8,(old?.count||0)+1);gateWrite(url,{code,count,until:Date.now()+gateDelay(code,count),lastProbe:Date.now()});if(session()?.company.url===url&&ready)status('Not synced: '+gateMessage(gateRead(url)));}
function gateBefore(url,action,manual){if(!isOnline())throw connError('OFFLINE','No internet connection. Changes on this device are retained.');const g=gateRead(url);if(!g)return;const allowed=manual?['load','login'].includes(action):(readActions.has(action)||action==='login')&&!hardCodes.has(g.code);const safeReadProbe=['load','login'].includes(action)&&!hardCodes.has(g.code)&&g.code!=='QUOTA'&&Date.now()>=(g.lastProbe||0)+probeGap(g);if(!allowed||Date.now()<(g.lastProbe||0)+probeGap(g)||(!safeReadProbe&&!hardCodes.has(g.code)&&Date.now()<g.until))throw connError('CONNECTION_PAUSED',gateMessage(g));g.lastProbe=Date.now();gateWrite(url,g);}
function gateClear(url,action){if(['load','login','mx7List'].includes(action))gateWrite(url,null);}
function connectionState(){const s=session();return s?gateRead(s.company.url):null;}
function connectionText(){const g=connectionState();return g?gateMessage(g):'No connection pause recorded.';}
// Direct simple POST; no authorization headers, cookies, JSONP or proxy.
async function transport(url,method,payload,timeout=30000){
 const endpoint=urlCheck(url),controller=new AbortController();let timer;const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{reject(connError('TIMEOUT',payload?.action==='login'?'Sign-in response timed out. No login confirmation was received. Retry after the connection cooldown.': 'Google did not respond in time. Pending entries are retained; retry the same operation.'));controller.abort();},timeout);});
 try{return await Promise.race([deadline,(async()=>{const r=await fetch(endpoint,{method,...(method==='POST'?{body:JSON.stringify(payload),headers:{'Content-Type':'text/plain;charset=UTF-8'}}:{}),redirect:'follow',signal:controller.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
 let j,body='';try{if(typeof r.text==='function'){body=await r.text();try{j=JSON.parse(body)}catch{}}else j=await r.json();}catch(e){if(e.name==='AbortError'||e instanceof TypeError)throw e;}
 if(!j&&/violation of (?:our|google(?:’|')s) terms of service|violat(?:es|ion of) (?:google(?:’|')s |our )?terms of service/i.test(body.slice(0,32000).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ')))throw connError('POLICY_RESTRICTED','Google reported a Terms of Service restriction. Contact the company owner and request Google review.');
 if(r.ok===false){if([401,403,404,410,451].includes(r.status))throw connError('SERVICE_ACCESS','Google returned HTTP '+r.status+'. The deployment or database is unavailable or access is denied.');if(r.status===429)throw connError('QUOTA','Google returned HTTP 429. Request rate limited.');throw connError('HTTP','Google returned HTTP '+r.status+'. Save status is unknown.');}
 if(!j){if(/accounts\.google\.com|you have been signed out|sign in to continue/i.test((r.url||'')+' '+body.slice(0,16000)))throw connError('SERVICE_ACCESS','Google requires sign-in or deployment authorization. Ask the owner to verify access.');throw connError('RESPONSE','Google did not return MontX JSON. Check the /exec URL and deployment access.');}
 if(!j||typeof j!=='object'||Array.isArray(j))throw Object.assign(Error('Invalid MontX response.'),{code:'RESPONSE'});return j;})()]);
 }catch(e){if(e.name==='AbortError')throw Object.assign(Error('Google Sheets did not respond in time. Save status is unknown; retry the same pending entry.'),{code:'TIMEOUT'});if(e instanceof TypeError)throw Object.assign(Error(isOnline()?'Your browser could not read Google’s response. Connection, deployment access or browser restrictions may be responsible. Save status is unknown.':'Internet disconnected. Pending entry is not confirmed.'),{code:isOnline()?'NETWORK':'OFFLINE'});throw e;}finally{clearTimeout(timer);}
}
const requestQueues=new Map();
function api(url,action,args={},manual=false){url=urlCheck(url);const prior=requestQueues.get(url)||Promise.resolve();const snapshot=JSON.parse(JSON.stringify(args));const next=prior.catch(()=>{}).then(async()=>{gateBefore(url,action,manual);try{const result=await apiDirect(url,action,snapshot);gateClear(url,action);return result;}catch(e){gateFail(url,e);throw e;}});requestQueues.set(url,next);const clear=()=>{if(requestQueues.get(url)===next)requestQueues.delete(url);};next.then(clear,clear);return next;}
async function apiDirect(url,action,args={}){
 const payload={...args,action};let j;const max=['load','login'].includes(action)?2:4;for(let attempt=0;attempt<max;attempt++){j=await transport(url,'POST',payload,action==='setup'?120000:action==='load'?25000:action==='login'?35000:60000);if(j.ok||j.code!=='BUSY'||attempt===max-1)break;await new Promise(resolve=>setTimeout(resolve,1000*2**attempt+Math.floor(Math.random()*250)));}
 if(!j.ok){const unknown=j.code==='UNKNOWN_ACTION'||/^Unknown action\.?$/i.test(String(j.error||''));const e=Error(unknown&&['exportAccess','restoreAccess','accessSettings','saveAccess'].includes(action)?'This company’s deployed Apps Script does not support this permission action. Update its backend, deploy a New version, and sign in again.':j.error||'Request failed');e.code=unknown?'UNKNOWN_ACTION':j.code;throw e;}return j;
}
async function diagnose(url,progress=()=>{}){
 url=urlCheck(url);progress('URL','Valid HTTPS /exec URL');
 let getOK=false;try{const g=await transport(url,'GET',null,15000);if(!g.ok||g.service!=='MontX')throw Error('Not a MontX health response.');getOK=true;progress('GET','OK · backend '+String(g.version||'unknown'));}catch(e){progress('GET','Not readable · '+e.message);}
 const nonce=crypto.randomUUID?.()||String(Date.now())+'-challenge';let r;try{r=await api(url,'ping',{nonce});if(r.service!=='MontX'||r.nonce!==nonce)throw Error('POST challenge mismatch.');progress('POST','OK · challenge returned · '+r.version);}catch(e){progress('POST','Failed · '+e.message);throw e;}
 const info=await api(url,'info');if(info.version!=='6.2'||info.capabilities?.secureSetup!==1||!info.companyId)throw Error('Deploy V6.2 Code.gs as a New version and initialize the sheet.');progress('Identity','OK · V6.2 company identity verified');return {info,getOK};
}
async function verifySetup(url,companyId,setupCode){const v=await api(url,'verifySetup',{companyId,setupCode});if(v.companyId!==companyId)throw Error('Company identity mismatch.');return v;}
function saveCompany(c){const list=readDir(),other=list.find(x=>x.url===c.url&&x.id!==c.id);if(other)throw Error('This URL is already connected to another company.');localStorage.setItem(DIR,JSON.stringify([...list.filter(x=>x.id!==c.id),c]));}
async function connect(url,expectedId=null){url=urlCheck(url);const r=await api(url,'info');if(!r.initialized)throw Error('Company not initialized. Use Create company.');if(typeof r.companyId!=='string'||!r.companyId||typeof r.companyName!=='string'||!r.companyName)throw Error('Invalid company identity.');if(expectedId!==null&&r.companyId!==expectedId)throw Error('Company access link does not match this deployment.');const c={id:r.companyId,name:r.companyName,url};if(expectedId!==null){const previous=readDir().find(x=>x.id===expectedId);if(previous&&previous.url!==url)throw Error('This company already has a different saved connection. Ask your Super Admin to verify or update the link.');}saveCompany(c);return c;}
async function create(url,details){url=urlCheck(url);const r=await api(url,'setup',details);if(details.companyId&&r.companyId!==details.companyId)throw Error('Company identity mismatch.');const c={id:r.companyId,name:r.companyName,url};saveCompany(c);return c;}
async function recoverCreated(url,info,username,password){url=urlCheck(url);if(!info.initialized||!info.companyId)throw Error('Setup is not complete yet.');const r=await api(url,'login',{companyId:info.companyId,username,password,deviceId:browserIdentity(),device:navigator.userAgent});try{if(r.user?.role!=='super_admin')throw Error('Use the original Super Admin credentials.');const c={id:info.companyId,name:info.companyName,url};saveCompany(c);return c;}finally{if(r.token)await api(url,'logout',{companyId:info.companyId,token:r.token}).catch(()=>{});}}
// Browser identity is a random correlation identifier, never an authentication credential.
function browserIdentity(){try{const key='montx-browser-identity-v1';let id=localStorage.getItem(key);if(!/^[a-f0-9]{64}$/.test(id||'')){const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);id=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');localStorage.setItem(key,id);id=localStorage.getItem(key);}return /^[a-f0-9]{64}$/.test(id||'')?id:'';}catch{return '';}}
async function login(id,username,password){const c=readDir().find(x=>x.id===id);if(!c)throw Error('Select a company first.');if(!isOnline())throw connError('NETWORK','Internet disconnected. Connect to the internet before signing in.');try{sessionStorage.setItem('mx-login-storage-check','1');sessionStorage.removeItem('mx-login-storage-check');}catch{throw connError('STORAGE','This browser does not allow session storage. Open MontX in a normal browser tab and allow website storage.');}const old=session();const same=old?.company.id===c.id&&old?.company.url===c.url;const r=await api(c.url,'login',{companyId:c.id,username,password,device:typeof navigator==='undefined'?'Browser':navigator.userAgent,deviceId:browserIdentity(),...(same?{previousToken:old.token}:{})},true);if(!r.token||typeof r.token!=='string'||!r.user?.id||!r.user?.role)throw connError('RESPONSE','Invalid sign-in response. No workspace was opened.');if(old&&!r.replacedPrevious)api(old.company.url,'logout',{companyId:old.company.id,token:old.token}).catch(()=>{});clearCache();const next={company:c,token:r.token,user:r.user};try{sessionStorage.setItem(SESSION,JSON.stringify(next));if(session()?.token!==next.token)throw Error('Session storage did not retain the token.');}catch{throw connError('STORAGE','Sign-in was verified but this browser could not retain the session. Allow website storage in a normal browser tab.');}if(r.data&&Number.isInteger(r.revision))writeCache(next,r.data,r.revision);return r.user;}
const current=()=>session();
async function request(action,args={},manual=false){const s=session();if(!s)throw Error('Sign in first.');try{return await api(s.company.url,action,{...args,companyId:s.company.id,token:s.token},manual);}catch(e){if(e.code==='AUTH')clearCache();throw e;}}
function checkConnection(manual=true){if(probeTask)return probeTask;const task=checkConnectionCore(manual);probeTask=task;const clear=()=>{if(probeTask===task)probeTask=null;updateBar();scheduleRetry();};task.then(clear,clear);return task;}
async function checkConnectionCore(manual=true){const s=session();if(!s)throw Error('Sign in again.');const r=await request('load',{knownRevision:revision,knownRole:s.user.role,schema:6},manual);if(!r.user||r.user.id!==s.user.id||r.user.role!==s.user.role||r.user.accessEpoch!==s.user.accessEpoch){blockWorkspace('AUTH','Account permissions changed. Export pending changes and sign in again.');throw connError('AUTH','Account permissions changed. Export pending changes and sign in again.');}if(!pending&&ready&&r.revision!==revision){blockWorkspace('stale','New server data available • Refresh before editing');}else if(!blocked)status(pending?'Connection verified • pending entries retained':'Connection verified');return r;}
async function logout(){const s=session();if(s){const prefix=`mx7-draft:${s.company.id}:${s.user.id}:`;for(let i=0;i<(sessionStorage.length||0);i++){const key=sessionStorage.key(i);if(key?.startsWith(prefix)){let draft;try{draft=JSON.parse(sessionStorage.getItem(key)||'null')}catch{}if(draft){window.MontXDialog?.notify('Pending form data exists. Review or export it in Notifications → Pending before signing out.');return;}}}}if(pending||inflight){window.MontXDialog?.notify('Resolve pending changes before signing out.');return;}document.body.classList.add('mx7-signing-out');try{await request('logout')}catch{}clearCache();sessionStorage.removeItem(SESSION);document.body.classList.add('mx7-signed-out');await new Promise(r=>setTimeout(r,typeof matchMedia==='undefined'||matchMedia('(prefers-reduced-motion: reduce)').matches?0:240));location.replace('login.html');}
let retryTimer=null,retryAt=0,flushTask=null,probeTask=null,recoveryPrompted=false;
let data={},confirmed={},revision=0,pending=null,inflight=false,blocked=false,ready=false,notice=null,bar=null,barButtons={},lastChecked=0,checking=false,blockKind="",blockReason="";
function blockWorkspace(kind,reason){blocked=true;blockKind=kind;blockReason=reason;clearCache();status(reason);}
const serialized=new Map();
let tab=sessionStorage.getItem(TAB);if(!tab){tab=crypto.randomUUID?.()||String(Date.now())+Math.random();sessionStorage.setItem(TAB,tab);}
const scope=()=>{const s=session();if(!s)return '';const prefix=`montx-outbox-v2:${s.company.id}:${s.user.id}:`;return s.user.role==='super_admin'?prefix:prefix+String(s.user.accessEpoch??'legacy')+':';};
const pendingKey=()=>scope()+tab;
const activityKey=()=>`montx-company-activity-v2:${session()?.company.id||'none'}:${session()?.user.id||'none'}`;
const canWrite=k=>{const u=session()?.user;if(u?.role==='super_admin')return true;const p=writePage[keys.indexOf(k)];return u?.role==='site_manager'&&!!p&&['add','edit','delete'].some(a=>can(p,a,u));};
function checkChanges(k,next){if(session()?.user.role==='super_admin')return;const p=writePage[keys.indexOf(k)],old=new Map((data[k]||[]).map(r=>[String(r.id),r])),rows=new Map(next.map(r=>[String(r.id),r]));for(const [id,r] of rows){if(!old.has(id)&&!can(p,'add')||old.has(id)&&JSON.stringify(old.get(id))!==JSON.stringify(r)&&!can(p,'edit'))throw Error('You do not have permission for this change.');}for(const id of old.keys())if(!rows.has(id)&&!can(p,'delete'))throw Error('You do not have delete permission.');}
function persist(){if(pending)localStorage.setItem(pendingKey(),JSON.stringify(pending));else localStorage.removeItem(pendingKey());}
function updateBar(){if(!bar)return;const state=blocked?'blocked':inflight?'saving':!isOnline()?'offline':connectionState()?(hardCodes.has(connectionState()?.code)?'error':pending?'pending':'error'):/failed|not synced/i.test(notice?.textContent||'')?'error':pending?'pending':/checking connection|offline/i.test(notice?.textContent||'')?'checking':'connected';bar.dataset.state=state;const island=bar.querySelector?.('.mx-final-island');if(island){const text=({connected:'Connected',saving:'Saving…',pending:'Waiting to save',offline:'Offline',error:'Check connection',blocked:'Review pending saves',checking:'Checking connection…'})[state]||'Check connection';if(island.textContent!==text)island.textContent=text;island.dataset.state=state;const floating=document.getElementById('mx41Activity');if(floating){floating.dataset.state=state;floating.textContent=text;floating.hidden=state==='connected';}}const dot=document.querySelector('.mx72-connection');if(dot){dot.dataset.state=state;dot.title=session()?.company.name+' · '+smartStatus();dot.setAttribute('aria-label',dot.title);dot.textContent=({saving:'Syncing…',pending:'Pending',offline:'Offline',error:'Not synced',blocked:'Review sync',checking:'Checking…'})[state]||'';}for(const k of ['retry','export','discard'])barButtons[k].hidden=!pending;barButtons.retry.disabled=inflight||blocked;barButtons.discard.disabled=inflight;}
let syncWaiters=[],lastSyncTiming=null;function syncError(e){const reasons={AUTH:'Session expired. Export pending changes before signing in again.',FORBIDDEN:'Permission denied. Ask the administrator to review access.',CONFLICT:'Server records changed. Pending edits need review; do not discard without exporting.',INVALID:'Server rejected the entry: '+e.message,INTEGRITY:'Database integrity check failed. Contact the administrator.',BUSY:'Google backend is busy. The same pending batch will retry.',HTTP:e.message,RESPONSE:e.message,TIMEOUT:e.message,NETWORK:e.message};return reasons[e.code]||e.message;}
function syncSignal(state,message){const e=new Event('montx:sync-result');e.state=state;e.message=message;window.dispatchEvent(e);if(state!=='saving'){const q=syncWaiters;syncWaiters=[];q.forEach(resolve=>resolve({state,message}));}}
function waitForSync(){if(!pending&&!inflight)return Promise.resolve({state:'saved'});if(blocked)return Promise.resolve({state:'error',message:'Sync blocked; export or resolve pending changes.'});if((connectionState()||!isOnline())&&!inflight)return Promise.resolve({state:'queued',message:smartStatus()});return new Promise(resolve=>syncWaiters.push(resolve));}
function smartStatus(){const g=connectionState();if(blocked&&!(pending?.autoReconcile&&!hardCodes.has(g?.code)))return 'Needs your attention';if(g&&hardCodes.has(g.code))return 'Connection needs administrator attention';if(inflight||probeTask)return 'Saving…';if(!isOnline())return pending?'Saved on this device • will sync when online':'Offline';if(g)return pending?'Saved on this device • automatic retry scheduled':'Connection temporarily unavailable';if(pending)return 'Saved on this device • waiting to sync';return ready?'All queued saves complete':'Connecting to your workspace';}
function scheduleRetry(){const g=connectionState();const eligible=ready&&pending&&isOnline()&&!document.hidden&&!inflight&&!checking&&!flushTask&&!probeTask&&(!blocked||pending.autoReconcile&&canResumeRejected())&&!hardCodes.has(g?.code);if(!eligible){if(retryTimer!==null)clearTimeout(retryTimer);retryTimer=null;retryAt=0;return;}const when=g?Math.max(g.until,(g.lastProbe||0)+probeGap(g),Date.now()+250):Date.now()+(pending.autoReconcile?1000:5000);if(retryTimer!==null&&retryAt<=when)return;if(retryTimer!==null)clearTimeout(retryTimer);retryAt=when;retryTimer=setTimeout(async()=>{retryTimer=null;retryAt=0;if(document.hidden||!isOnline()||!ready||!pending)return;if(inflight||checking||flushTask||probeTask){scheduleRetry();return;}try{if(blocked&&pending?.autoReconcile&&canResumeRejected()){await recoverRejected(true);}else await flush();}catch(e){/* Retain original batch; retry only after a new transient gate. */if(blocked&&pending&&canResumeRejected()&&connectionState()&&!hardCodes.has(connectionState().code)){pending.autoReconcile=true;try{persist()}catch{}}}finally{updateBar();scheduleRetry();}},Math.max(0,when-Date.now()));retryTimer?.unref?.();}
function status(t){if(notice){const human=session()?.user?.role!=='super_admin'&&(/not synced|connection check failed/i.test(t)||connectionState())?smartStatus():t;if(notice.textContent!==human)notice.textContent=human;}updateBar();scheduleRetry();}
function activity(k,before,after){try{const a=parse(localStorage.getItem(activityKey()),[]);a.push({id:crypto.randomUUID?.()||String(Date.now()),at:new Date().toISOString(),action:'Records changed',module:k.replace(/^montx-|\-v1$/g,''),detail:`${before.length} → ${after.length} records`});localStorage.setItem(activityKey(),JSON.stringify(a.slice(-300)));}catch{}}
// V7.6 Foundation: persist the original authorized rows for each edited module.
// A stale revision is not proof of a conflicting record. Never rebase an uncertain write.
const rowJSON=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
function rowMap(rows){if(!Array.isArray(rows)||rows.some(r=>!r||r.id==null))return null;const m=new Map(rows.map(r=>[String(r.id),r]));return m.size===rows.length?m:null;}
// Only independently editable descriptive fields are eligible for same-row auto merge.
const independentModules=new Set([keys[0],keys[1],keys[7],keys[9]]),independentFields=new Set(['name','phone','mobile','email','address','notes','contactPerson','description']);
const changedFields=(a,b)=>Object.keys({...a,...b}).filter(f=>f!=='id'&&rowJSON(a?.[f])!==rowJSON(b?.[f]));
function independent(k,a,b,c){return independentModules.has(k)&&a&&b&&c&&changedFields(a,b).every(f=>independentFields.has(f))&&changedFields(a,c).every(f=>independentFields.has(f));}
function putField(target,source,f){if(Object.hasOwn(source,f))Object.defineProperty(target,f,{value:clone(source[f]),enumerable:true,writable:true,configurable:true});else delete target[f];}
function rebaseRows(before,desired,latest,k){const a=rowMap(before),b=rowMap(desired),c=rowMap(latest);if(!a||!b||!c)return null;
 // Preserve server ordering; don't guess about deliberate local reorder operations.
 const oldOrder=[...a.keys()].filter(id=>b.has(id)),newOrder=[...b.keys()].filter(id=>a.has(id));if(rowJSON(oldOrder)!==rowJSON(newOrder))return null;
 const touched=[...new Set([...a.keys(),...b.keys()])].filter(id=>rowJSON(a.get(id))!==rowJSON(b.get(id)));
 for(const id of touched){const old=a.get(id),local=b.get(id),server=c.get(id);if(rowJSON(old)===rowJSON(server)){if(b.has(id))c.set(id,local);else c.delete(id);continue;}if(!independent(k,old,local,server))return null;const fields=changedFields(old,local),remote=changedFields(old,server);if(fields.some(f=>remote.includes(f)&&rowJSON(local[f])!==rowJSON(server[f])))return null;const merged=clone(server);for(const f of fields)putField(merged,local,f);c.set(id,merged);}return [...c.values()];}
const clone=v=>JSON.parse(JSON.stringify(v));
const authTag=s=>JSON.stringify([s?.company.id,s?.company.url,s?.user.id,s?.user.role,s?.user.accessEpoch??null]);
async function rebaseRejected(sent){
 const original=pending,s=session();if(!original||original.sending!==sent||original.restore||sent.restore||original.rebased||Object.keys(original.changes).length||!sent.before||original.auth!==authTag(s))return false;
 const r=await request('load',{});if(session()?.token!==s.token||authTag(session())!==authTag(s)||!r.user||authTag({...s,user:r.user})!==authTag(s)||!Number.isSafeInteger(r.revision)||r.revision<=sent.base||!r.data||pending!==original||Object.keys(pending.changes).length)return false;
 const changes={};for(const [k,rows] of Object.entries(sent.changes)){if(!canWrite(k)||!Object.hasOwn(sent.before,k))return false;const merged=rebaseRows(sent.before[k],rows,r.data[k],k);if(!merged)return false;changes[k]=merged;}
 // The original operation returned an explicit CONFLICT on its first attempt.
 // Persist a new operation before releasing the old one; normal server validation and CAS still apply.
 const next={base:r.revision,changes,sending:null,before:Object.fromEntries(Object.keys(changes).map(k=>[k,clone(r.data[k])])),auth:authTag(s),rebased:true};
 pending=next;try{persist()}catch(e){pending=original;throw e;}
 confirmed={...r.data};data={...confirmed,...changes};serialized.clear();revision=r.revision;lastChecked=Date.now();clearCache();status('Concurrent changes reconciled • saving…');return true;
}
function setMany(changes,{restore=false}={}){if(!ready)throw Error('Workspace is still initializing. Wait for verified company data.');if(blocked)throw Error(blockKind==='CONFLICT'?'Your earlier entry needs attention. Choose Fix now to finish saving.':(blockReason||'Workspace changes are blocked.')+' Open Notifications → Pending for recovery.');if(hardCodes.has(connectionState()?.code))throw Error(connectionText());for(const [k,v] of Object.entries(changes)){if(!keys.includes(k)||!canWrite(k)||!Array.isArray(v))throw Error('You do not have permission to change this module.');checkChanges(k,v);}const p=pending?{...pending,changes:{...pending.changes},before:{...pending.before}}:{base:revision,changes:{},sending:null,before:{},auth:authTag(session())};for(const [k,v] of Object.entries(changes)){if(!Object.hasOwn(p.before,k)&&p.base===revision&&Array.isArray(confirmed[k]))p.before[k]=clone(confirmed[k]);p.changes[k]=v;}if(restore)p.restore=true;const old=pending;pending=p;try{persist()}catch(e){pending=old;throw Error('Browser storage is full. Changes were not saved.');}window.MontXPhase1?.durableQueue?.(Object.keys(changes));for(const [k,v] of Object.entries(changes)){activity(k,data[k]||[],v);data[k]=v;serialized.delete(k);}status(isOnline()?'Changes queued • saving…':'Saved on this device • awaiting synchronization');syncSignal(isOnline()?'saving':'queued',isOnline()?'Saving to Google Sheets':'Saved on this device • awaiting synchronization');window.dispatchEvent(new Event('montx:data-changed'));if(isOnline())flush();}
const store={getItem(k){if(k==='montx-activity-v1')return localStorage.getItem(activityKey());if(!keys.includes(k))return null;if(!serialized.has(k))serialized.set(k,JSON.stringify(data[k]||[]));return serialized.get(k);},setItem(k,v){if(k==='montx-activity-v1'){localStorage.setItem(activityKey(),v);return;}setMany({[k]:JSON.parse(v)});},removeItem(k){if(k==='montx-activity-v1')localStorage.removeItem(activityKey());else setMany({[k]:[]});}};
function flush(){if(flushTask)return flushTask;const task=flushCore();flushTask=task;const clear=()=>{if(flushTask===task)flushTask=null;scheduleRetry();};task.then(clear,clear);return task;}
async function flushCore(){if(!pending||inflight||blocked||!ready||!isOnline())return;const g=connectionState();if(g){status('Not synced: '+connectionText());if(hardCodes.has(g.code)||Date.now()<Math.max(g.until,(g.lastProbe||0)+probeGap(g))){syncSignal('queued',smartStatus());return;}try{await checkConnection(false);}catch(e){if(['AUTH','FORBIDDEN'].includes(e.code))blockWorkspace(e.code,'Sign in again or ask your administrator. Pending entries retained.');else status('Not synced: '+e.message);syncSignal(!blocked&&connectionState()&&!hardCodes.has(connectionState().code)?'queued':'error',blocked?blockReason:connectionState()?smartStatus():e.message);return;}if(inflight||blocked||!pending||connectionState())return;}inflight=true;const started=Date.now();let sent=null,firstAttempt=false;updateBar();try{if(!pending.sending){pending.sending={op:crypto.randomUUID?.()||String(Date.now())+Math.random(),base:pending.base,changes:pending.changes,restore:!!pending.restore,before:pending.before,attempted:false};pending.changes={};pending.before={};pending.restore=false;persist();}sent=pending.sending;firstAttempt=sent.attempted===false;sent.attempted=true;persist();const {before,attempted,...wire}=sent;const r=await request('save',wire);if(!Number.isSafeInteger(r.revision)||r.revision!==sent.base+1)throw Error('Save acknowledgement is invalid. Retry the same request.');revision=r.revision;const canonical=r.committed||sent.changes;Object.assign(confirmed,canonical);for(const [k,v] of Object.entries(canonical))if(!Object.prototype.hasOwnProperty.call(pending.changes,k)){data[k]=v;serialized.delete(k);}lastChecked=Date.now();writeCache(session(),confirmed,revision,lastChecked);pending.base=revision;pending.sending=null;pending.before=Object.fromEntries(Object.keys(pending.changes).filter(k=>Array.isArray(confirmed[k])).map(k=>[k,clone(confirmed[k])]));if(!Object.keys(pending.changes).length)pending=null;persist();status(pending?'Changes queued • saving…':'Saved to Google Sheets');if(!pending){syncSignal('saved','Saved to Google Sheets');window.dispatchEvent(new Event('montx:data-changed'));}}catch(e){let reconciled=false;if(e.code==='CONFLICT'&&firstAttempt&&sent){try{pending.rejectedOp=sent.op;persist();reconciled=await rebaseRejected(sent)}catch{const gate=connectionState();if(gate&&!hardCodes.has(gate.code)&&canResumeRejected()){pending.autoReconcile=true;try{persist()}catch{}}}}if(reconciled){syncSignal('saving','Reconciled different records; confirming save.');}else{if(e.code==='CONFLICT'&&pending){pending.conflict=true;try{persist()}catch{}}if(['CONFLICT','FORBIDDEN','INVALID','AUTH','INTEGRITY'].includes(e.code)){blockWorkspace(e.code,'Sync blocked: '+e.message+' • export pending changes before discarding.');}else status('Not synced: '+syncError(e)+' • retry or export pending changes.');const waiting=!blocked&&!hardCodes.has(connectionState()?.code)&&(!!connectionState()||e.code==='OFFLINE'||!isOnline());syncSignal(waiting?'queued':'error',waiting?smartStatus():syncError(e));}}finally{lastSyncTiming={elapsedMs:Date.now()-started,at:new Date().toISOString(),pending:!!pending};inflight=false;updateBar();}if(pending&&!pending.sending&&!blocked&&isOnline())await flushCore();}
// V7.6 recovery: report every early exit; never replace an uncertain operation or bypass a block.
function recoveryStatus(){const g=connectionState(),hard=!!g&&hardCodes.has(g.code),seconds=g?Math.max(0,Math.ceil((Math.max(g.until,(g.lastProbe||0)+probeGap(g))-Date.now())/1000)):0;return {pending:!!pending,blocked,ready,busy:inflight||checking||!!probeTask,online:isOnline(),autoRetry:!!pending&&!hard&&(!blocked||!!pending.autoReconcile),simple:smartStatus(),reviewKey:pending?.sending?.op|| (pending?String(pending.base):''),hard,seconds,reason:blocked?(blockReason||notice?.textContent||'Workspace needs review.'):notice?.textContent||'',blockKind,connection:g?connectionText():''};}
// A stale read-only snapshot is not a queued write or a true save conflict.
async function recoverFreshWorkspace(){if(!ready||!blocked||blockKind!=='stale'||pending||inflight||checking)throw Error('Refresh recovery is only available for a stale workspace without queued writes.');if(!isOnline()||connectionState())throw Error('Verify the connection first.');if(!await MontXDialog.confirm('Reload verified company records? Export pending drafts first. Saved form drafts in this tab are retained. Other unsaved form values may be lost.'))return false;if(pending||inflight||checking||blockKind!=='stale')throw Error('Workspace changed during review. Try again.');clearCache();location.reload();return true;}
// Only current-tab, current-account pending data. Never split an atomic save batch.
const recoveryNames={'montx-sites-v1':'Sites','montx-vendors-v1':'Labour vendors','montx-attendance-v1':'Labour attendance','montx-salary-transactions-v1':'Salary','montx-inventory-items-v1':'Inventory items','montx-inventory-movements-v1':'Stock movements','montx-expenses-v1':'Income & expenses','montx-machinery-parties-v1':'Machinery parties','montx-machinery-attendance-v1':'Machinery attendance','montx-contacts-v1':'Contacts','montx-payment-queue-v1':'Payments','montx-inward-types-v1':'Material types','montx-inward-deliveries-v1':'Material inward','montx-billing-events-v1':'Billing','montx-inward-suppliers-v1':'Supplier master'};
const draftRoutes={'smart-purchase':['Quick Request','material-inward.html'],'universal-requirement':['Legacy Quick Request','material-inward.html'],'DPR':['Daily Progress','sites.html'],'material movement':['Material movement','material-inward.html'],'petty cash':['Petty cash','expenses.html'],'attendance-recovery':['Labour attendance','attendance.html']};
function draftPrefix(){const s=session();return s?`mx7-draft:${s.company.id}:${s.user.id}:`:'';}
function pendingInventory(){const s=session(),prefix=draftPrefix(),drafts=[],batches=[];if(!s)return {drafts,batches,count:0};for(let i=0;i<(sessionStorage.length||0);i++){const key=sessionStorage.key(i);if(!key?.startsWith(prefix))continue;const d=parse(sessionStorage.getItem(key),null);if(!d||typeof d!=='object'||(d.activeRecovery&&!d.op&&!d.attempted))continue;const id=key.slice(prefix.length),route=draftRoutes[id];const allowed=!!route&&can(route[1],'view')&&(can(route[1],'add')||can(route[1],'edit'));drafts.push({id,label:route?.[0]||(d.kind==='phase1-form'&&typeof d.label==='string'?d.label+' draft':'Saved form draft'),state:d.kind==='phase1-form'&&d.attempted?'Check saved records first':d.op?(d.blocked?'Needs review':'Unconfirmed submission'):'Local draft',canOpen:allowed&&id!=='petty cash',at:d.at||null});}
 if(pending){const permitted=!pending.auth||pending.auth===authTag(s);const parts=[pending.sending?{changes:pending.sending.changes,before:pending.sending.before}:null,{changes:pending.changes,before:pending.before}].filter(Boolean);for(const k of new Set(parts.flatMap(x=>Object.keys(x.changes||{})))){let ids=new Set(),known=true;for(const part of parts){if(!Object.hasOwn(part.changes||{},k))continue;const before=part.before?.[k],after=part.changes[k];if(!Array.isArray(before)||!Array.isArray(after)||[before,after].some(rows=>rows.some(r=>r?.id==null)||new Set(rows.map(r=>String(r.id))).size!==rows.length)){known=false;continue;}const a=new Map(before.map(r=>[String(r.id),JSON.stringify(r)])),b=new Map(after.map(r=>[String(r.id),JSON.stringify(r)]));for(const id of new Set([...a.keys(),...b.keys()]))if(a.get(id)!==b.get(id))ids.add(id);}
 batches.push({key:k,label:permitted?(recoveryNames[k]||'Queued module'):'Restricted queued module',count:known?ids.size:null,state:blocked?'Needs review':inflight?'Saving':pending.sending?'Unconfirmed save':'Queued save'});}}
 return {drafts,batches,count:drafts.length+(pending?Math.max(1,batches.reduce((n,b)=>n+(b.count??1),0)):0)};}
// B3: an explicit, read-only comparison can inspect older full-module snapshots.
// Unknown baseline means unknown intent; never infer a delete or overwrite.
let reviewTicket=null;
function canReviewPending(){const s=session(),p=pending;return !!(ready&&s&&p&&(s.user.role==='super_admin'||(s.user.role==='site_manager'&&p.auth===authTag(s)&&p.sending?.before&&p.rejectedOp===p.sending.op&&Object.keys(p.sending.changes||{}).every(k=>independentModules.has(k)&&!!rowMap(p.sending.before[k])&&can(writePage[keys.indexOf(k)],'view')&&can(writePage[keys.indexOf(k)],'edit'))))&&blocked&&blockKind==='CONFLICT'&&(!p.auth||p.auth===authTag(s))&&!p.restore&&!p.sending?.restore&&(!p.sending||!Object.keys(p.changes||{}).length)&&Object.keys((p.sending||p).changes||{}).length&&Object.keys((p.sending||p).changes||{}).every(k=>keys.includes(k)&&k!=='montx-billing-events-v1'&&canWrite(k)));}
async function verifiedReviewLoad(s,p,raw){const r=await request('load',{});if(pending!==p||JSON.stringify(p)!==raw||localStorage.getItem(pendingKey())!==raw||session()?.token!==s.token||authTag(session())!==authTag(s)||!r.user||authTag({...s,user:r.user})!==authTag(s)||!r.data||!Number.isSafeInteger(r.revision)||r.revision<p.base)throw Error('Workspace or permissions changed. Compare again after verification.');return r;}
async function comparePending(){if(!canReviewPending()||inflight||checking)throw Error('This batch requires manual review by an authorized administrator. Restore, billing and additional staged batches cannot use this recovery.');if(!isOnline()||recoveryStatus().hard||recoveryStatus().seconds)throw Error('MontX is waiting for the connection. Your entry is retained.');reviewTicket=null;const s=session(),p=pending,raw=JSON.stringify(p);checking=true;try{const r=await verifiedReviewLoad(s,p,raw),part=p.sending||p,records=[];let unknown=false;for(const [k,rows] of Object.entries(part.changes)){const a=p.auth?rowMap(part.before?.[k]):null,b=rowMap(rows),c=rowMap(r.data[k]);if(!b||!c)throw Error('Record IDs are missing or duplicated. Export the batch for administrator review.');if(!a)unknown=true;for(const id of new Set([...(a?a.keys():c.keys()),...b.keys()])){const old=a?.get(id),local=b.get(id),server=c.get(id);if(a&&rowJSON(old)===rowJSON(local))continue;if(rowJSON(local)===rowJSON(server))continue;const fieldMode=!!(a&&independent(k,old,local,server));const conflictFields=fieldMode?changedFields(old,local).filter(f=>changedFields(old,server).includes(f)&&rowJSON(local[f])!==rowJSON(server[f])):[];records.push({fieldMode,conflictFields,key:k,module:recoveryNames[k]||'Queued module',id,local:local??null,server:server??null,baseline:old??null,known:!!a,localChanged:Object.keys({...old,...local}).filter(f=>rowJSON(old?.[f])!==rowJSON(local?.[f])),serverChanged:Object.keys({...old,...server}).filter(f=>rowJSON(old?.[f])!==rowJSON(server?.[f])),canApply:!!local,state:!local?'Server record retained (no automatic deletion)':!server?'Pending-only record; confirm it is not a duplicate':a&&rowJSON(old)===rowJSON(server)?'Server row unchanged':'Different record values; choose explicitly'});}}const ticket=crypto.randomUUID?.()||String(Date.now())+Math.random();reviewTicket={ticket,p,raw,s,revision:r.revision,records,server:r.data};return clone({ticket,revision:r.revision,records,unknown,additionalChanges:false});}finally{checking=false;updateBar();scheduleRetry();}}
async function applyPendingReview(ticket,choices){const t=reviewTicket;if(!t||t.ticket!==ticket||!canReviewPending()||checking||inflight||!isOnline()||connectionState())throw Error('Review expired or connection unavailable. Compare again.');if(!Array.isArray(choices)||choices.length!==t.records.length||choices.some((x,i)=>{const row=t.records[i];if(x==='server'||x==='local'&&row.canApply)return false;return !row.fieldMode||!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==row.conflictFields.length||row.conflictFields.some(f=>!Object.hasOwn(x,f)||!['local','server'].includes(x[f]));}))throw Error('Choose an outcome for every differing record. Deletions must be reviewed separately.');reviewTicket=null;inflight=true;updateBar();let wrote=false;try{const r=await verifiedReviewLoad(t.s,t.p,t.raw);if(r.revision!==t.revision||Object.keys((t.p.sending||t.p).changes).some(k=>rowJSON(r.data[k])!==rowJSON(t.server[k])))throw Error('Server records changed during review. Compare again; no changes were written.');const changes={};for(let i=0;i<t.records.length;i++){const choice=choices[i];if(choice==='server')continue;const row=t.records[i];if(!Object.hasOwn(changes,row.key))changes[row.key]=clone(r.data[row.key]);const rows=changes[row.key],index=rows.findIndex(x=>String(x.id)===row.id);if(index<0)rows.push(clone(row.local));else if(row.known&&row.baseline&&row.server){const merged=clone(rows[index]);for(const field of row.localChanged){if(field==='id'||(typeof choice==='object'&&row.conflictFields.includes(field)&&choice[field]!=='local'))continue;putField(merged,row.local,field);}rows[index]=merged;}else rows[index]=clone(row.local);}
for(const k of Object.keys(changes))if(rowJSON(changes[k])===rowJSON(r.data[k]))delete changes[k];const next=Object.keys(changes).length?{base:r.revision,changes,before:Object.fromEntries(Object.keys(changes).map(k=>[k,clone(r.data[k])])),sending:null,auth:authTag(t.s),rebased:true,recoveryOriginal:t.p}:null;pending=next;try{persist()}catch(e){pending=t.p;throw Error('Browser storage could not retain the recovery. Original pending batch kept.');}confirmed={...r.data};data={...confirmed,...changes};serialized.clear();revision=r.revision;lastChecked=Date.now();blocked=false;blockKind='';blockReason='';clearCache();wrote=!!next;status(wrote?'Reviewed changes queued • saving…':'Review complete • server records retained');window.dispatchEvent(new Event('montx:data-changed'));if(!wrote)syncSignal('reviewed','Review complete. No new save was sent.');}finally{inflight=false;updateBar();}if(!wrote)return {state:'reviewed',message:'Review complete. Verified server records retained; no new save was sent.'};await flush();return pending?{state:blocked?'blocked':'queued',message:blockReason||'Reviewed changes retained; awaiting save confirmation.'}:{state:'saved',message:'Reviewed records saved to Google Sheets.'};}
function exportDraft(id){const prefix=draftPrefix(),s=session();if(!prefix||!s||typeof id!=='string')return;const d=parse(sessionStorage.getItem(prefix+id),null);if(!d)throw Error('Draft no longer exists.');const b=new Blob([JSON.stringify({format:'montx-form-draft-v1',companyId:s.company.id,userId:s.user.id,mode:id,draft:d},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='MontX_form_draft.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
async function discardDraft(id){const prefix=draftPrefix();if(!prefix)return false;const key=prefix+id,raw=sessionStorage.getItem(key),d=parse(raw,null);if(!d||d.op)throw Error('An unconfirmed submission cannot be discarded here. Verify the original operation first.');if(!await MontXDialog.confirm('Discard this unsent form draft? Export it first if needed.'))return false;if(prefix!==draftPrefix()||raw!==sessionStorage.getItem(key))throw Error('Draft changed during review.');sessionStorage.removeItem(key);window.dispatchEvent(new Event('montx:pending-changed'));return true;}
let manualRetry=null;
function retryPending(){if(manualRetry)return manualRetry;const run=async()=>{let x=recoveryStatus();if(!x.pending)return {state:'empty',message:'No queued record. Reopen the original form for any unsent draft.'};if(x.busy)return {state:'busy',message:'A synchronization is already in progress.'};if(!x.ready||x.blocked)return {state:'blocked',message:x.reason||'Workspace needs review. Export pending records before recovery.'};if(!x.online)return {state:'queued',message:'Internet disconnected. Your pending record is retained.'};if(x.hard)return {state:'blocked',message:x.connection};if(x.seconds)return {state:'queued',message:x.connection};if(connectionState()){try{await checkConnection(true);}catch(e){return {state:'queued',message:e.message};}}await flush();x=recoveryStatus();return !x.pending?{state:'saved',message:'Saved to Google Sheets.'}:{state:x.blocked?'blocked':x.busy?'busy':'queued',message:x.connection||x.reason||'Pending record retained. Check synchronization status.'};};manualRetry=run().finally(()=>{manualRetry=null});return manualRetry;}
// Explicit recovery of a first-attempt rejection after a failed reconciliation read.
// Legacy batches and uncertain writes cannot acquire this proof retroactively.
function canResumeRejected(){const s=session();return !!(s&&pending?.sending&&pending.rejectedOp===pending.sending.op&&pending.auth===authTag(s)&&pending.sending.before&&!pending.restore&&!pending.sending.restore&&!pending.rebased&&!Object.keys(pending.changes||{}).length);}
async function recoverRejected(automatic=false){if(!canResumeRejected()||!ready||!blocked||blockKind!=='CONFLICT'||inflight||checking)throw Error('This batch cannot be safely reconciled automatically. Export it and review against Google Sheets.');if(!isOnline())throw Error('Connect to the internet first.');if(connectionState()&&!automatic)await checkConnection();if(!canResumeRejected()||inflight||checking||blockKind!=='CONFLICT')throw Error('Recovery state changed. Review again.');inflight=true;let merged=false;try{if(pending.autoReconcile){delete pending.autoReconcile;persist();}merged=await rebaseRejected(pending.sending);if(!merged)return {state:'blocked',message:'Server data differs or the original baseline cannot be verified. Export and review; no records overwritten.'};blocked=false;blockKind='';blockReason='';}finally{inflight=false;updateBar();}await flush();return pending?{state:blocked?'blocked':'queued',message:blockReason||'Original edits retained. Review synchronization status.'}:{state:'saved',message:'Independent changes reconciled and saved to Google Sheets.'};}
function exportPending(){const s=session();if(!s)return;if(!pending)pending=parse(localStorage.getItem(pendingKey()),null);const drafts={};const prefix=`mx7-draft:${s.company.id}:${s.user.id}:`;for(let i=0;i<(sessionStorage.length||0);i++){const k=sessionStorage.key(i);if(k?.startsWith(prefix)){const v=parse(sessionStorage.getItem(k),null);if(v)drafts[k.slice(prefix.length)]=v;}}if(!pending&&!Object.keys(drafts).length){MontXDialog.notify('No pending changes in this tab.');return;}const b=new Blob([JSON.stringify({format:'montx-pending-v2',company:s.company,userId:s.user.id,base:pending?.base??null,changes:{...pending?.sending?.changes,...pending?.changes},outbox:pending,drafts,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='MontX_pending_'+s.company.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
async function discard(){if(inflight)return MontXDialog.notify('A save is in progress.');if(!(await MontXDialog.confirm('Discard unsynced edits in this tab and reload the server copy? Export them first if needed.')))return;if(inflight)return MontXDialog.notify('A save is in progress. Wait for the sync status before discarding.');pending=null;persist();clearCache();location.reload();}
function addBar(){bar=document.createElement('div');bar.className='montx-syncbar';const identity=document.createElement('div');identity.className='mx-sync-identity';const dot=document.createElement('i');dot.className='mx-sync-dot';dot.setAttribute('aria-hidden','true');const label=document.createElement('strong');label.textContent=session().company.name;notice=document.createElement('span');notice.className='mx-sync-notice';notice.setAttribute('role','status');identity.append(dot,label,notice);const island=document.createElement('span');island.className='mx-final-island';island.setAttribute('role','status');identity.append(island);const floating=document.createElement('div');floating.id='mx41Activity';floating.setAttribute('role','status');floating.hidden=true;document.body.append(floating);const actions=document.createElement('div');actions.className='mx-sync-actions';for(const [k,t,fn] of [['retry','Retry save',async()=>{if(blocked)return;try{if(connectionState())await checkConnection();await flush();}catch(e){status('Not synced: '+e.message);}}],['refresh','Refresh',()=>{clearCache();location.reload();}],['export','Export pending',exportPending],['discard','Discard pending',discard]]){const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=fn;barButtons[k]=b;actions.append(b);}bar.append(identity,actions);const main=document.querySelector('main'),header=main?.querySelector('.topbar');if(header)header.after(bar);else main?.prepend(bar);const crumb=header?.querySelector('.crumb');if(crumb){const indicator=document.createElement('span');indicator.className='mx72-connection';indicator.setAttribute('role','status');crumb.prepend(indicator);}status('Connected');}
function loadArgs(c,s){return c&&s.user.role==='super_admin'?{knownRevision:c.revision,knownRole:s.user.role,schema:6}:{};}
function acceptUser(s,user){if(!user||user.id!==s.user.id)throw Error('Account changed. Sign in again.');if(user.role!=='super_admin'&&!user.access)throw Error('Update the Google Apps Script to V3.15 before using restricted accounts.');s.user=user;sessionStorage.setItem(SESSION,JSON.stringify(s));}
async function boot(progress=()=>{}){
 const s=session();if(!s){clearCache();location.replace('login.html');return false;}
 pending=parse(localStorage.getItem(pendingKey()),null);
 if(!pending&&!recoveryPrompted){recoveryPrompted=true;const others=Object.keys(localStorage).filter(k=>k.startsWith(scope())&&k!==pendingKey());if(others.length){progress('Pending changes — choose whether to recover','choice');}if(others.length&&(await MontXDialog.confirm('Unsynced changes from another tab or earlier session exist. Recover one batch in this tab? Close other MontX tabs first.'))){const k=others[0];pending=parse(localStorage.getItem(k),null);if(pending){persist();localStorage.removeItem(k);}}}
 progress('Loading verified company data');
 const c=readCache(s),reload=performance.getEntriesByType?.('navigation')?.[0]?.type==='reload';
 if(s.user.role==='super_admin'&&c&&!pending&&!reload&&!connectionState()&&Date.now()-c.checked<FRESH_MS){
  confirmed={...c.data};revision=c.revision;lastChecked=c.checked;
 }else{
  let manual=false;try{manual=sessionStorage.getItem('mx753-manual-retry')==='1';sessionStorage.removeItem('mx753-manual-retry')}catch{}let r;try{r=await request('load',loadArgs(c,s),manual);}catch(e){if(e.code==='TIMEOUT')throw connError('TIMEOUT','Google workspace did not respond in time. Retry after the connection cooldown. Pending data has not been discarded.');throw e;}acceptUser(s,r.user);
  if(r.unchanged&&c&&r.revision===c.revision&&r.user.role===c.role&&s.user.role==='super_admin')confirmed={...c.data};
  else if(r.data&&Number.isInteger(r.revision))confirmed={...r.data};
  else throw Error('Invalid workspace response. Refresh or sign in again.');
  revision=r.revision;lastChecked=Date.now();writeCache(s,confirmed,revision,lastChecked);
 }
 data={...confirmed};if(pending){const edits={...pending.sending?.changes,...pending.changes};if((pending.auth&&pending.auth!==authTag(session()))||Object.keys(edits).some(k=>!canWrite(k))){blocked=true;}else if(pending.conflict){blocked=true;blockKind='CONFLICT';blockReason='Workspace change conflict • review pending records.';}else if(pending.base===revision)Object.assign(data,edits);}
 ready=true;addBar();setInterval(()=>{if(!document.hidden&&isOnline()){if(pending&&!blocked&&!inflight)flush();else revalidate();}},60000);if(pending){if(blocked)status(blockReason||'Pending edits exceed current permissions • export or discard');else{status('Recovering unsynced changes…');flush();}}scheduleRetry();
 return true;
}
// Check in the background while navigating or returning to the tab. Never replace
// an active form or silently merge changes from a different server revision.
async function revalidate(force=false){
 if(!ready||checking||pending||inflight||probeTask||requestQueues.has(session()?.company.url)||blocked||!isOnline()||document.hidden||hardCodes.has(connectionState()?.code)||(!force&&Date.now()-lastChecked<CHECK_MS))return;
 const s=session();if(!s)return;const base=revision,role=s.user.role;checking=true;
 try{
  const r=await request('load',{knownRevision:base,knownRole:role,schema:6});
  if(session()?.token!==s.token)return;
  if(!r.user||r.user.id!==s.user.id||r.user.role!==role||r.user.accessEpoch!==s.user.accessEpoch){clearCache();blocked=true;status('Account permissions changed • sign in again');document.body.classList.add('montx-locked');sessionStorage.removeItem(SESSION);location.replace('login.html');return;}
  if(pending||inflight||base!==revision||blocked)return;
  if(r.revision!==base){if(window.MontXGlobal?.canAutoRefresh?.()&&r.data&&Number.isSafeInteger(r.revision)&&r.revision>base){const main=document.querySelector('main'),scroll=window.scrollY,inner=main?.scrollTop||0;acceptUser(s,r.user);confirmed={...r.data};data={...confirmed};serialized.clear();revision=r.revision;lastChecked=Date.now();writeCache(s,confirmed,revision,lastChecked);status('Workspace updated');window.dispatchEvent(new Event('montx:remote-data'));window.dispatchEvent(new Event('montx:data-changed'));if(main)main.scrollTop=inner;if(window.scrollY!==scroll)window.scrollTo({top:scroll,behavior:'auto'});return;}if(window.MontXGlobal?.supportsAutoRefresh?.()&&r.data&&Number.isSafeInteger(r.revision)&&r.revision>base){lastChecked=Date.now();status('New changes available · will refresh automatically');return;}blockWorkspace('stale','New server data available • Refresh before editing');return;}
  if(!r.unchanged&&!r.data)throw Error('Invalid workspace response.');
  acceptUser(s,r.user);lastChecked=Date.now();writeCache(s,confirmed,revision,lastChecked);status('Connected');
 }catch(e){
  if(e.code==='AUTH'||e.code==='FORBIDDEN'){clearCache();blocked=true;if(pending){status('Session expired • export pending changes before signing in again');}else{document.body.classList.add('montx-locked');sessionStorage.removeItem(SESSION);location.replace('login.html');}}
  else if(!pending&&!inflight&&!blocked)status('Connection check failed • '+(connectionState()?connectionText():e.message));
 }finally{checking=false;scheduleRetry();}
}
window.addEventListener('online',()=>{status('Checking connection…');if(pending&&!blocked)flush();else if(!pending)revalidate(true);scheduleRetry();});window.addEventListener('offline',()=>{status('Offline · changes are not confirmed');if(pending&&!inflight)syncSignal('queued','Saved on this device • awaiting synchronization');});const resume=()=>{if(!document.hidden&&isOnline()){if(pending&&!blocked)flush();else if(!pending)revalidate();}scheduleRetry();};window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);window.addEventListener('storage',e=>{if(e.key===gatePrefix+session()?.company.url){updateBar();scheduleRetry();}});window.addEventListener('beforeunload',e=>{if(pending){e.preventDefault();e.returnValue='';}});
function acceptReceiptCommit(c,target){if(Number.isSafeInteger(target)&&target===revision)return true;if(!c||!ready||pending||inflight||blocked||checking||!Number.isSafeInteger(c.base)||!Number.isSafeInteger(c.revision)||c.revision!==c.base+1||!Array.isArray(c.rows)){if(Number.isSafeInteger(target)&&target>revision&&!pending&&!inflight){blockWorkspace('stale','New server data available • Refresh before editing');}return false;}if(revision===c.revision)return true;if(revision!==c.base){blockWorkspace('stale','New server data available • Refresh before editing');return false;}const key='montx-inward-deliveries-v1';confirmed={...confirmed,[key]:c.rows};data={...data,[key]:c.rows};serialized.delete(key);revision=c.revision;lastChecked=Date.now();writeCache(session(),confirmed,revision,lastChecked);status('Material receipt confirmed');window.dispatchEvent(new Event('montx:data-changed'));return true;}
async function recoveryLogin(){if(!(await MontXDialog.confirm('Return to login without discarding pending records? Sign in again to the same company and account in this tab. Export pending changes first if possible.')))return;const s=session();if(s&&!connectionState())try{await request('logout')}catch{}clearCache();sessionStorage.removeItem(SESSION);location.replace('login.html');}
function syncDetails(){const batches=pendingInventory().batches,records=batches.some(b=>b.count===null)?null:batches.reduce((n,b)=>n+b.count,0);let drafts=0,submissions=0;const user=session();if(user){const prefix=`mx7-draft:${user.company.id}:${user.user.id}:`;for(let i=0;i<sessionStorage.length;i++){const key=sessionStorage.key(i);if(!key?.startsWith(prefix))continue;const d=parse(sessionStorage.getItem(key),null);if(d?.op)submissions++;else if(d&&!d.activeRecovery)drafts++;}}return {records,submissions,drafts,verifiedAt:lastChecked||null};}
window.MontX={canResumeRejected,recoverRejected,canReviewPending,comparePending,applyPendingReview,pendingInventory,exportDraft,discardDraft,recoverFreshWorkspace,recoveryStatus,retryPending,syncDetails,recoveryLogin,connectionState,connectionText,checkConnection,exportPending,acceptReceiptCommit,passwordChecks,validatePassword,keys,can,home,report,hasModule:k=>Array.isArray(confirmed[k]),readDir,inspect:url=>api(url,"info"),diagnose,verifySetup,recoverCreated,connect,create,login,current,request,logout,boot,revalidate,store,setMany,flush,waitForSync,hasPending:()=>!!pending,isRecordPending:(key,id)=>{if(!pending)return false;const rows=data[key]||[],old=confirmed[key]||[];return JSON.stringify(rows.find(r=>String(r.id)===String(id)))!==JSON.stringify(old.find(r=>String(r.id)===String(id)));},normalizeMobile:(value,prior='')=>{const raw=String(value||'').trim();if(raw===String(prior||''))return raw;const n=raw.replace(/[\s()-]/g,'').replace(/^\+91/,'').replace(/^0091/,'');if(n&&!/^[6-9]\d{9}$/.test(n))throw Error('Enter a valid Indian mobile number: 10 digits starting 6–9, or leave blank.');return n?'+91'+n:'';},syncTiming:()=>lastSyncTiming,revision:()=>revision,billingReady:()=>ready&&!pending&&!inflight&&!blocked&&!checking&&!connectionState(),refreshFresh:()=>{clearCache();location.reload();},updateUser:user=>{const s=session();s.user=user;sessionStorage.setItem(SESSION,JSON.stringify(s));clearCache();},urlCheck};window.MontXStore=store;
window.MontXToday=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
})();

;
/* business.js */
/* Shared, pure financial calculations. No storage or DOM dependencies. */
(function(root){'use strict';
function parseTime(s){const m=String(s??'').trim().match(/^(0?[1-9]|1[0-2])(?::([0-5][0-9]))?\s*(AM|PM)$/i);if(!m)throw Error('Use AM/PM times, e.g. 8 AM or 3:30 PM.');return String((Number(m[1])%12)+(m[3].toUpperCase()==='PM'?12:0)).padStart(2,'0')+':'+(m[2]||'00');}
function formatTime(s){if(!s)return '';const [h,m]=s.split(':').map(Number);return (h%12||12)+':'+String(m).padStart(2,'0')+' '+(h<12?'AM':'PM');}
function equipmentCost(type,rate,start,end,start2='',end2='',quantity=1){if(!Number.isFinite(rate)||rate<0||rate>1e8)throw Error('Enter a valid rate.');if(type==='Tractor'){if(!Number.isInteger(quantity)||quantity<1||quantity>10000)throw Error('Enter a whole tractor count from 1 to 10000.');return {minutes:0,amount:Math.round(rate*quantity*100)/100};}if(quantity!==1)throw Error('JCB quantity must be one.');if(type!=='JCB')throw Error('Invalid equipment type.');const mins=s=>{if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(s||''))throw Error('Enter valid start and end times.');return +s.slice(0,2)*60 + +s.slice(3)};const session=(a,b)=>{a=mins(a);b=mins(b);if(b<=a)throw Error('End time must be after start time.');return [a,b]};const sessions=[session(start,end)];if(start2||end2){if(!start2||!end2)throw Error('Enter both times for session 2.');const second=session(start2,end2);if(second[0]<sessions[0][1])throw Error('Session 2 must start after session 1 ends (no overlap).');sessions.push(second);}const minutes=sessions.reduce((n,[a,b])=>n+b-a-Math.max(0,Math.min(b,840)-Math.max(a,780)),0);if(minutes<=0)throw Error('No billable work time.');return {minutes,amount:Math.round(minutes*rate/60*100)/100};}
function vendorBalances(attendance,transactions,vendors,cutoff){const map=new Map(),names=new Map(vendors.map(v=>[String(v.id),v.name]));for(const [rows,sign] of [[attendance,1],[transactions,-1]])for(const r of rows){if(!r.vendorId||!r.date||r.date>cutoff)continue;const id=String(r.vendorId),row=map.get(id)||{id,name:names.get(id)||r.vendorName||'Vendor',opening:0,current:0,balance:0};const cents=Math.round((Number(r.amount)||0)*100)*sign;if(r.date.slice(0,7)<cutoff.slice(0,7))row.opening+=cents;else row.current+=cents;map.set(id,row);}return [...map.values()].map(r=>({...r,opening:r.opening/100,current:r.current/100,balance:(r.opening+r.current)/100})).sort((a,b)=>b.balance-a.balance);}
function labourOffered(v,type){if(!v)return false;const flag=v[type==='karigar'?'hasKarigar':'hasMajur'];if(typeof flag==='boolean')return flag;const k=Number(v.karigarRate)>0,m=Number(v.majurRate)>0;return k||m?(type==='karigar'?k:m):true;}
root.MontXBusiness={equipmentCost,vendorBalances,parseTime,formatTime,labourOffered};})(typeof window==='undefined'?globalThis:window);
/* Deterministic monthly bills. Amounts use integer paise; source records remain authoritative. */
function mxBilling(data,today){
 const read=k=>data['montx-'+k+'-v1']||[], month=today.slice(0,7), norm=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase(), cents=n=>Math.round(Number(n)*100), id=(kind,party,m)=>JSON.stringify([kind,party,m]);
 const bills=new Map(), siteNames=new Map(read('sites').map(s=>[String(s.id),s.name])), vendors=new Map(read('vendors').map(v=>[String(v.id),v])), parties=new Map(read('machinery-parties').map(v=>[String(v.id),v])), events=read('billing-events');
 const bill=(kind,party,name,m)=>{const key=id(kind,party,m);if(!bills.has(key))bills.set(key,{id:key,kind,party,name,month:m,sites:[],lines:[],gross:0,paid:0,due:0,missing:0,approved:false,credit:0});return bills.get(key);};
 const site=(b,s)=>{s=String(s||'');let x=b.sites.find(x=>x.id===s);if(!x){x={id:s,name:siteNames.get(s)||'General / Office',gross:0,paid:0,due:0,missing:0};b.sites.push(x);}return x;};
 const add=(b,r,label,amount,quantity='',rate=null)=>{const x=site(b,r.siteId);if(amount===null){b.missing++;x.missing++;}else{b.gross+=amount;x.gross+=amount;}b.lines.push({id:String(r.id),date:r.date,siteId:x.id,site:x.name,label,amount,quantity,rate});};
 const validDate=r=>typeof r.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&r.date<=today;
 const validMoney=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 for(const r of read('attendance'))if(validDate(r)&&r.vendorId){const k=String(r.vendorId),b=bill('labour',k,vendors.get(k)?.name||r.vendorName||'Unknown vendor',r.date.slice(0,7));add(b,r,'Labour attendance',validMoney(r.amount)?cents(r.amount):null);}
 for(const r of read('machinery-attendance'))if(validDate(r)&&(r.vendorId||r.partyId)){const k=(r.vendorId?'vendor:':'party:')+String(r.vendorId||r.partyId),v=r.vendorId?vendors.get(String(r.vendorId)):parties.get(String(r.partyId)),b=bill('machinery',k,v?.name||'Unknown machinery vendor',r.date.slice(0,7));add(b,r,r.type,validMoney(r.amount)?cents(r.amount):null,r.type==='JCB'?`${Number(r.minutes||0)/60} h`:`${r.quantity||1} tractor-day(s)`,r.rate??null);}
 for(const r of read('inward-deliveries'))if(validDate(r)&&norm(r.supplier)){const b=bill('supplier',norm(r.supplier),r.supplier,r.date.slice(0,7));for(const l of r.lines?.length?r.lines:[{size:r.variant,qty:r.qty,rate:r.rate}]){const rate=l.rate;add(b,r,[r.material,l.size,r.brand,'Challan '+r.challan].filter(Boolean).join(' · '),validMoney(rate)&&validMoney(l.qty)?cents(l.qty*rate):null,`${l.qty} ${r.unit}`,rate??null);}}
 const ordered=[...bills.values()].sort((a,b)=>a.month.localeCompare(b.month)||a.id.localeCompare(b.id));
 // Existing salary withdrawals and payments are credits, assigned oldest first within their site.
 // General-office credits then cover remaining vendor bills, oldest month/site first.
 const credits=new Map();for(const r of read('salary-transactions'))if(validDate(r)&&r.vendorId&&(validMoney(r.amount)||r.billingReversal&&typeof r.amount==='number'&&Number.isFinite(r.amount)&&r.amount<0)){const k=JSON.stringify([String(r.vendorId),String(r.siteId||'')]);credits.set(k,(credits.get(k)||0)+cents(r.amount));}
 const allocate=(party,siteId,amount)=>{for(const b of ordered){if(b.kind!=='labour'||b.party!==party)continue;for(const s of b.sites.slice().sort((a,b)=>a.id.localeCompare(b.id))){if(siteId&&s.id!==siteId)continue;const n=Math.min(amount,Math.max(0,s.gross-s.paid));s.paid+=n;amount-=n;if(!amount)return 0;}}return amount;};
 for(const general of [false,true])for(const [key,n] of credits){const [party,s]=JSON.parse(key);if((!s)!==general)continue;const left=allocate(party,s,Math.max(0,n));if(left){const b=ordered.filter(b=>b.kind==='labour'&&b.party===party).slice(-1)[0];if(b)b.credit+=left;}}
 for(const e of events){const b=bills.get(e.billId);if(!b)continue;if(e.kind==='approval')b.approved=e.approved===true;if(['payment','reversal'].includes(e.kind)&&b.kind!=='labour')for(const a of e.allocations||[]){const s=site(b,a.siteId);s.paid+=(e.kind==='reversal'?-1:1)*a.cents;}}
 for(const b of ordered){for(const s of b.sites){s.due=Math.max(0,s.gross-s.paid);b.paid+=s.paid;b.due+=s.due;if(s.paid>s.gross)b.credit+=s.paid-s.gross;}b.status=b.missing?'unpaid':b.due===0?'paid':b.approved||b.paid>0?'in_process':'unpaid';b.closed=b.month<month;}
 return ordered;
}
(typeof window==='undefined'?globalThis:window).MontXBilling={calculate:mxBilling,today:()=>new Date(Date.now()+19800000).toISOString().slice(0,10),data:()=>Object.fromEntries(MontX.keys.map(k=>[k,JSON.parse(MontXStore.getItem(k)||"[]")]))};

;
/* global-connect.js */
/* MontX V6.6: private company invitations and installable, online-first workspace. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const page=()=>{const name=document.body?.dataset?.mx67Page||location.pathname.split('/').pop()||'index.html';return name.includes('.')?name:name+'.html';};
const identityOK=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(id);
const deploymentOK=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,250}$/.test(id);
const base=()=>new URL('./',location.href);
function makeLink(c){const endpoint=MontX.urlCheck(c.url),deployment=new URL(endpoint).pathname.split('/')[3];if(!identityOK(c.id)||!deploymentOK(deployment))throw Error('Invalid company connection.');const link=new URL('login.html',base());link.hash=new URLSearchParams({mx:'1',company:c.id,deployment}).toString();return link.href;}
function hasInvite(){return /^#mx(?:=|&|$)/.test(location.hash);}
function parseInvite(hash){if(hash.length>650)throw Error('Invalid company access link.');const params=new URLSearchParams(hash.slice(1));if([...params.keys()].length!==3||params.getAll('mx').length!==1||params.getAll('company').length!==1||params.getAll('deployment').length!==1||params.get('mx')!=='1')throw Error('Invalid company access link.');const id=params.get('company'),deployment=params.get('deployment');if(!identityOK(id)||!deploymentOK(deployment))throw Error('Invalid company access link.');return {id,url:`https://script.google.com/macros/s/${deployment}/exec`};}
async function receiveInvite(){const invitation=parseInvite(location.hash);const c=await MontX.connect(invitation.url,invitation.id);history.replaceState(null,'',location.pathname+location.search);return c;}
function pastedInvite(value){let u;try{u=new URL(String(value).trim());}catch{throw Error('Paste the full company access link from your Super Admin.');}const login=new URL('login.html',base()),short=new URL('login',base());if(u.origin!==login.origin||![login.pathname,short.pathname].includes(u.pathname)||u.username||u.password||u.search)throw Error('Use a company access link from this MontX website.');parseInvite(u.hash);return u.hash;}
function openJoin(){const d=dialog('Connect with company link');const desc=node('p','Paste the trusted login link shared by your Super Admin. This works even if the installed MontX app has separate browser storage.');const input=node('textarea',null,'mx-global-link');input.rows=4;input.placeholder='Paste company access link';input.setAttribute('aria-label','Company access link');const status=node('p',null,'mx-global-status');status.setAttribute('role','alert');d.append(desc,input,button('Connect company',()=>{try{const hash=pastedInvite(input.value);const login=new URL('login.html',base());login.hash=hash;location.assign(login.href);}catch(e){status.textContent=e.message;}}),status);input.focus();}
function addCancelInvite(el){const b=document.createElement('button');b.type='button';b.className='mx-global-button';b.textContent='Return to normal login';b.onclick=()=>location.replace(new URL('login.html',base()).href);el.append(document.createElement('br'),b);}
function node(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;}
function button(text,fn){const b=node('button',text,'mx-global-button');b.type='button';b.onclick=fn;return b;}
function dialog(title){$('mxGlobalDialog')?.close();const d=node('dialog',null,'mx-global-dialog');d.id='mxGlobalDialog';d.setAttribute('aria-labelledby','mxGlobalTitle');const h=node('h2',title);h.id='mxGlobalTitle';const close=button('Close',()=>d.close());d.append(h,close);d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();return d;}
let qrPromise;
function loadQR(){if(window.MontXQR)return Promise.resolve(window.MontXQR);if(!qrPromise)qrPromise=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=new URL('assets/vendor/montx-qr.js?v=6.6',base()).href;s.onload=()=>resolve(window.MontXQR);s.onerror=()=>{qrPromise=null;s.remove();reject(Error('QR encoder unavailable. You can still copy the company link.'));};document.head.append(s);});return qrPromise;}
async function renderQR(link,canvas){const QR=await loadQR();const qr=new QR(-1,0);qr.addData(link);qr.make();const n=qr.getModuleCount(),scale=Math.max(3,Math.floor(300/(n+8)));canvas.width=canvas.height=(n+8)*scale;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))ctx.fillRect((c+4)*scale,(r+4)*scale,scale,scale);canvas.hidden=false;}
async function openShare(){const d=dialog('Share company access');const status=node('p','Verifying your Super Admin permissions…','mx-global-status');status.setAttribute('role','status');d.append(status);try{const s=MontX.current();if(!s||s.user.role!=='super_admin')throw Error('Sign in as this company’s Super Admin.');await MontX.request('users');if(MontX.current()?.token!==s.token)throw Error('Your session changed. Sign in again.');if(!d.open)return;const link=makeLink(s.company);const name=node('h3',s.company.name);const desc=node('p','Share only with trusted employees. The link identifies your company; each user must sign in with their own username and password. No setup code or password is included.');const field=node('textarea',null,'mx-global-link');field.readOnly=true;field.rows=3;field.value=link;field.setAttribute('aria-label','Company access link');const canvas=node('canvas',null,'mx-global-qr');canvas.hidden=true;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','QR code for this company login link');const actions=node('div',null,'mx-global-actions');actions.append(button('Copy login link',async()=>{try{await navigator.clipboard.writeText(link);status.textContent='Login link copied.';}catch{field.focus();field.select();status.textContent='Select and copy the highlighted link.';}}),button('Share on WhatsApp',()=>{const target='https://wa.me/?text='+encodeURIComponent('MontX company access — '+s.company.name+'\n'+link+'\nSign in with your own MontX account.');window.open(target,'_blank','noopener,noreferrer');}),button('Share link',async()=>{try{if(navigator.share){await navigator.share({title:'MontX — '+s.company.name,text:'Open this company workspace and sign in with your own account.',url:link});status.textContent='Share sheet closed.';}else{await navigator.clipboard.writeText(link);status.textContent='Link copied. Share it in your preferred app.';}}catch(e){if(e.name!=='AbortError'){field.focus();field.select();status.textContent='Copy the selected link to share.';}}}),button('Download QR code',()=>{if(canvas.hidden){status.textContent='QR code is not ready. Copy the link instead.';return;}const a=node('a');a.download='MontX-company-access.png';a.href=canvas.toDataURL('image/png');a.click();}));d.append(name,desc,field,actions,canvas);status.textContent='Company access link ready.';try{await renderQR(link,canvas);}catch(e){status.textContent=e.message;}}catch(e){status.textContent=e.message;}}
let installPrompt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
window.addEventListener('hashchange',()=>{if(page()==='login.html'&&hasInvite())location.reload();});
window.addEventListener('appinstalled',()=>{installPrompt=null;});
async function install(){if(installPrompt){const p=installPrompt;installPrompt=null;try{await p.prompt();return;}catch{}}const d=dialog('Install MontX');const standalone=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;d.append(node('p',standalone?'MontX is already running in installed mode.':'Install from your browser. No app store or paid service is required.'),node('p','Android: Chrome menu → Install app or Add to Home screen.'),node('p','iPhone or iPad: Safari → Share → Add to Home Screen.'),node('p','Desktop: use the install icon in the Chrome or Edge address bar, if available.'),node('p','An internet connection is required to read and save live company records. New devices still need the trusted company access link once.'))}
const refreshPages=new Set(['index.html','sites.html','vendors.html','attendance.html','salary.html','machinery.html','inventory.html','material-inward.html','expenses.html','payments.html','contacts.html']);
function supportsAutoRefresh(){return refreshPages.has(page());}
function canAutoRefresh(){return supportsAutoRefresh()&&document.body.classList.contains('mx-page-ready')&&!document.hidden&&!document.body.classList.contains('mx-route-loading')&&!document.body.classList.contains('mx7-extension-open')&&!document.querySelector('dialog[open],.modal.show,.mx-dialog-overlay,.montx-select-wrap.is-open,.montx-select-menu.show,.mx761-filter.mx761-open,form:focus-within,input:focus,select:focus,textarea:focus,[contenteditable=true]:focus,main [aria-busy=true]');}
function init(){if(['login.html','signup.html','companies.html'].includes(page())){const paths=document.querySelector('.forminner');if(paths){if(page()==='login.html'){const join=button('Connect with company link',openJoin);join.classList.add('mx-global-install');if(document.body.dataset?.mx67Page==='login'){join.textContent='Company link';(paths.querySelector('.mx67-connect-actions')||paths).append(join);}else paths.append(join);}const b=button('Install MontX Nexus on this device',install);b.classList.add('mx-global-install');paths.append(b);}}if(page()==='companies.html'){const area=$('companyList');const s=window.MontX?.current();if(area&&s?.user.role==='super_admin'){const b=button('Share current company access',openShare);area.after(b);}}if('serviceWorker' in navigator&&window.isSecureContext){const register=()=>navigator.serviceWorker.register(new URL('sw.js',base()),{updateViaCache:'none'}).catch(()=>{});const idle=()=>{'requestIdleCallback'in window?requestIdleCallback(register,{timeout:4000}):setTimeout(register,1000)};if(document.readyState==='complete')idle();else window.addEventListener('load',idle,{once:true});}}
window.MontXGlobal={makeLink,hasInvite,parseInvite,pastedInvite,receiveInvite,addCancelInvite,openShare,install,canAutoRefresh,supportsAutoRefresh};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

