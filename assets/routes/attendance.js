window.MontXRouter.register('attendance.html',function(scope){const window=scope.window,document=scope.document,MutationObserver=scope.MutationObserver;
(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // Constants and helpers
  // ---------------------------------------------------------------------------
  const ATT_KEY = 'montx-attendance-v1';
  const SITE_KEY = 'montx-sites-v1';
  const VENDOR_KEY = 'montx-vendors-v1';
  const PAGE_SIZE = 10;           // number of records shown per batch in the register table


  const $ = id => document.getElementById(id);

  const read = key => {
    try { return JSON.parse(MontXStore.getItem(key) || '[]'); }
    catch { return []; }
  };

  const fmt = n => '₹' + new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(n || 0);

  const fmtDays = n => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n || 0);

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  let rows = read(ATT_KEY);
  let sites = read(SITE_KEY);
  let vendors = read(VENDOR_KEY);
  let visibleLimit = PAGE_SIZE;

  const modalEl = $('attendanceModal');
  const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
  const toast = bootstrap.Toast.getOrCreateInstance($('noticeToast'));

  function notify(message) {
    $('toastMessage').textContent = message;
    toast.show();
  }

  function load() {
    sites = read(SITE_KEY);
    vendors = read(VENDOR_KEY);
  }

  const saveRows = () => MontXStore.setItem(ATT_KEY, JSON.stringify(rows));

  // ---------------------------------------------------------------------------
  // Dropdown helpers
  // ---------------------------------------------------------------------------
  function syncCustomSelect(selectEl) {
    if (!selectEl) return;
    if (typeof selectEl._customSelectRefresh === 'function') {
      selectEl._customSelectRefresh();
    }
    selectEl.dispatchEvent(new Event('custom-select:refresh', { bubbles: true }));
    // Programmatic hydration must not run user-change handlers.
  }

  const types=['karigar','majur'], shifts=[['Full Day','9 hours',1],['Half Day','4.5 hours',.5],['Full & Half','12 hours',1.5],['Double','15 hours',2]];
  let active='karigar', groups={}, stopRepeat=()=>{},editingSnapshot=null,recoveryId=null;
  const draftKey=()=>{const u=MontX.current();return `mx7-draft:${u.company.id}:${u.user.id}:attendance-recovery`;};
  function getRecovery(){try{return JSON.parse(sessionStorage.getItem(draftKey())||'null')}catch{return null;}}
  function saveRecovery(record){const prior=getRecovery();if(prior&&(prior.recordId!==record.id||recoveryId!==record.id))throw Error('Another attendance form is retained. Open it from Notifications → Pending before submitting a new entry.');const user=MontX.current().user;sessionStorage.setItem(draftKey(),JSON.stringify({recordId:record.id,editId:$('entryId').value,editingSnapshot,siteId:record.siteId,vendorId:record.vendorId,date:record.date,notes:record.notes,groups:JSON.parse(JSON.stringify(groups)),role:user.role,epoch:user.accessEpoch??null,at:new Date().toISOString()}));window.dispatchEvent(new Event('montx:pending-changed'));}
  function clearRecovery(id){if(getRecovery()?.recordId===id){sessionStorage.removeItem(draftKey());window.dispatchEvent(new Event('montx:pending-changed'));}}
  function restoreRecovery(){const d=getRecovery();if(!d)return notify('No attendance form retained.');const user=MontX.current().user;if(d.role!==user.role||d.epoch!==(user.accessEpoch??null)||!MontX.can('attendance.html',d.editId?'edit':'add'))return notify('Permissions changed. Export the retained draft for review.');load();rows=read(ATT_KEY);if(!d.editId&&rows.some(r=>r.id===d.recordId)){notify('This attendance ID already exists in the workspace. Review the existing record and sync status; do not submit again.');return;}if(d.editId&&JSON.stringify(rows.find(r=>r.id===d.editId))!==d.editingSnapshot)return notify('Attendance changed on the server. Review the retained draft before editing; no overwrite was made.');if(!sites.some(x=>x.id===d.siteId)||!vendors.some(x=>x.id===d.vendorId&&(x.siteIds||[]).includes(d.siteId)))return notify('Site or vendor access changed. Export the draft for review.');if(!types.every(t=>Array.isArray(d.groups?.[t]?.counts)&&d.groups[t].counts.length===4))return notify('Draft format is not supported. Export the draft for review.');reset();recoveryId=d.recordId;$('entryId').value=d.editId;editingSnapshot=d.editingSnapshot;refreshSelects();$('entryDate').value=d.date;$('entrySite').value=d.siteId;vendorOptions(d.vendorId);if($('entrySite').value!==d.siteId||$('entryVendor').value!==d.vendorId){reset();return notify('Site or vendor is no longer available. Export the retained draft.');}groups=JSON.parse(JSON.stringify(d.groups));$('entryNotes').value=d.notes||'';if(d.editId){$('modalTitle').textContent='Review pending attendance edit';$('saveEntryBtn').textContent='Update attendance';}else $('modalTitle').textContent='Review pending attendance';renderPanel();modal.show();}
  window.addEventListener('montx:restore-attendance',restoreRecovery);
  window.addEventListener('blur',()=>stopRepeat());document.addEventListener('visibilitychange',()=>{if(document.hidden)stopRepeat();});
  const blank=()=>({counts:[0,0,0,0],hourlyWorkers:0,hoursPerWorker:0,hourlyEnabled:false,legacyCount:0,legacyShift:1,legacyHours:0});
  function getVendor(){return vendors.find(v=>v.id===$('entryVendor').value);}
  function normalize(g){const count=g.counts.reduce((a,b)=>a+b,0)+g.legacyCount,days=g.counts.reduce((a,b,i)=>a+b*shifts[i][2],0)+g.legacyCount*g.legacyShift;const hours=g.legacyHours+(g.hourlyEnabled?g.hourlyWorkers*g.hoursPerWorker:0);return {count,shift:count?days/count:1,hours,entries:count+(g.hourlyEnabled?g.hourlyWorkers:0)};}
  function offered(t){const v=getVendor(),old=rows.find(x=>x.id===$('entryId').value&&x.vendorId===v?.id);return !!v&&(MontXBusiness.labourOffered(v,t)||!!(old&&(Number(old[t+'Count'])||Number(old[t+'Hours']))));}
  function calc(vendor){const old=rows.find(x=>x.id===$('entryId').value&&x.vendorId===vendor?.id);const result={};for(const t of types){const g=offered(t)?groups[t]:blank(),n=normalize(g),rate=Number(old?.[t+'Rate']??vendor?.[t+'Rate']??0);result[t]={...n,rate,amount:n.count*n.shift*rate+n.hours*rate/9,detail:{...g,counts:[...g.counts]}};}return result;}
  function stepper(parent,label,g,key,step,max){const box=document.createElement('div');box.className='mx65-stepper';const input=document.createElement('input');input.type='number';input.min='0';input.max=String(max);input.step=String(step);input.inputMode=step===1?'numeric':'decimal';input.setAttribute('aria-label',label);const read=()=>Array.isArray(g)?g[key]:g[key];input.value=read();const update=v=>{g[key]=v;preview();};const set=v=>{const n=Math.max(0,Math.min(max,Math.round((Number(v)||0)/step)*step));input.value=n;update(n);};input.oninput=()=>update(Math.max(0,Math.min(max,Number(input.value)||0)));input.onblur=()=>set(input.value);for(const [sym,dir] of [['−',-1],['+',1]]){const b=document.createElement('button');b.type='button';b.textContent=sym;b.setAttribute('aria-label',(dir>0?'Increase ':'Decrease ')+label);let timer;const stop=()=>{clearTimeout(timer);timer=null;};b.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();stopRepeat();stopRepeat=stop;b.setPointerCapture(e.pointerId);set(Number(input.value)+dir*(label.includes("hours")||label.includes("Hours")?step:1));let n=0;const repeat=()=>{set(Number(input.value)+dir*(label.includes("hours")||label.includes("Hours")?step:1));timer=setTimeout(repeat,Math.max(85,300-++n*18));};timer=setTimeout(repeat,300);};b.oncontextmenu=e=>e.preventDefault();b.ondragstart=e=>e.preventDefault();b.onselectstart=e=>e.preventDefault();b.onpointerup=stop;b.onpointercancel=stop;b.onlostpointercapture=stop;b.onclick=e=>{if(e.detail===0)set(Number(input.value)+dir*(label.includes("hours")||label.includes("Hours")?step:1));};box.append(b);if(dir<0)box.append(input);}parent.append(box);}
  function line(parent,title,hint,g,key,step,max){const row=document.createElement('div');row.className='mx65-shift';const label=document.createElement('div');label.innerHTML=`<b>${esc(title)}</b>${hint?`<small>${esc(hint)}</small>`:''}`;row.append(label);stepper(row,title,g,key,step,max);parent.append(row);}
  function renderPanel(){stopRepeat();const root=$('mx65AttendancePanels');root.replaceChildren();for(const t of types){const g=groups[t],panel=document.createElement('section');panel.id=t+'Panel';panel.className='mx65-att-panel';panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',t+'Tab');panel.hidden=t!==active;root.append(panel);shifts.forEach((s,i)=>line(panel,s[0],s[1],g.counts,i,.5,10000));if(g.legacyCount)line(panel,'Legacy shift',g.legacyShift+'× (original)',g,'legacyCount',.5,g.legacyCount);if(g.legacyHours)line(panel,'Legacy extra hours','Original total worker-hours',g,'legacyHours',.25,g.legacyHours);const toggle=document.createElement('label');toggle.className='mx65-hour-toggle';toggle.textContent='Hourly work';const check=document.createElement('input');check.type='checkbox';check.setAttribute('role','switch');check.checked=g.hourlyEnabled;check.setAttribute('aria-label',t+' hourly work');check.onchange=()=>{g.hourlyEnabled=check.checked;renderPanel();$(t+'Panel').querySelector('[role=switch]').focus();};toggle.append(check);panel.append(toggle);if(g.hourlyEnabled){line(panel,'Hourly workers','',g,'hourlyWorkers',1,10000);line(panel,'Hours per worker','',g,'hoursPerWorker',.5,24);}const sub=document.createElement('div');sub.className='mx65-subtotal';sub.innerHTML=`<small>Subtotal</small><strong id="${t}Subtotal"></strong>`;panel.append(sub);}preview();}
  function preview(){const available=types.filter(offered);if(available.length&&!available.includes(active))active=available[0];const a=calc(getVendor());for(const t of types){const tab=$(t+'Tab');tab.hidden=!!getVendor()&&!available.includes(t);tab.setAttribute('aria-selected',String(t===active));tab.tabIndex=t===active?0:-1;$(t+'Badge').textContent=`${fmtDays(a[t].entries)} workers · ${fmt(a[t].amount)}`;$(t+'Panel')&&($(t+'Panel').hidden=t!==active||!available.includes(t));if($(t+'Subtotal'))$(t+'Subtotal').textContent=fmt(a[t].amount);} $('liveWorkers').textContent=fmtDays(a.karigar.entries+a.majur.entries);$('liveAmount').textContent=fmt(a.karigar.amount+a.majur.amount);}
  for(const t of types){$(t+'Tab').onclick=()=>{active=t;preview();};$(t+'Tab').onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const avail=types.filter(offered);if(avail.length){active=e.key==='Home'?avail[0]:e.key==='End'?avail.at(-1):avail[(avail.indexOf(active)+1)%avail.length];preview();$(active+'Tab').focus();}}};}
  document.addEventListener('visibilitychange',()=>stopRepeat());window.addEventListener('blur',()=>stopRepeat());modalEl.addEventListener('hide.bs.modal',()=>stopRepeat());

  // ---------------------------------------------------------------------------
  // Site / vendor lists
  // ---------------------------------------------------------------------------
  function refreshSelects() {
    load();
    const filterSite = $('filterSite').value || 'all';
    const filterVendor = $('filterVendor').value || 'all';
    const entrySite = $('entrySite').value || '';
    const editing = rows.find(r => r.id === $('entryId').value);

    $('filterSite').innerHTML = '<option value="all">All sites</option>' +
      sites.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
    $('filterVendor').innerHTML = '<option value="all">All vendors</option>' +
      vendors.map(v => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('');
    $('filterSite').value = sites.some(s => s.id === filterSite) ? filterSite : 'all';
    $('filterVendor').value = vendors.some(v => v.id === filterVendor) ? filterVendor : 'all';

    // New entries: active sites only. An entry being edited keeps its own site even if that site is no longer active.
    $('entrySite').innerHTML = '<option value="">Select site</option>' +
      sites.filter(s => s.status === 'Active' || s.id === editing?.siteId)
        .map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
    $('entrySite').value = sites.some(s => s.id === entrySite) ? entrySite : '';
  }

  function vendorOptions(selectedId = '') {
    const siteId = $('entrySite').value;
    const list = vendors.filter(v =>
      v.id === selectedId || (v.status === 'Active' && (v.siteIds || []).includes(siteId) && ['karigar','majur'].some(t=>MontXBusiness.labourOffered(v,t)))
    );
    $('entryVendor').innerHTML = '<option value="">Select vendor</option>' +
      list.map(v => `<option value="${esc(v.id)}" ${v.id === selectedId ? 'selected' : ''}>${esc(v.name)}</option>`).join('');
    preview();
  }

  // ---------------------------------------------------------------------------
  // Form open / reset
  // ---------------------------------------------------------------------------
  function reset() {
    $('attendanceForm').reset();
    $('entryId').value = '';editingSnapshot=null;recoveryId=null;
    $('entryDate').value = MontXToday();
    groups={karigar:blank(),majur:blank()}; active='karigar';renderPanel();
    $('modalTitle').textContent = 'Add attendance entry';
    $('saveEntryBtn').textContent = 'Save attendance';
    refreshSelects();
    $('entrySite').value = '';
    vendorOptions();
  }

  function openForEdit(record) {
    reset();
    $('entryId').value = record.id;editingSnapshot=JSON.stringify(record);
    refreshSelects();                                  // now includes this entry's site even if it is inactive
    $('entryDate').value = record.date;
    $('entrySite').value = record.siteId;
    vendorOptions(record.vendorId);
    for(const t of types){const g=groups[t];if(record.shiftBreakdown?.[t])Object.assign(g,JSON.parse(JSON.stringify(record.shiftBreakdown[t])));else{const i=shifts.findIndex(s=>s[2]===Number(record[t+'Shift']??1));if(i>=0)g.counts[i]=Number(record[t+'Count']||0);else{g.legacyCount=Number(record[t+'Count']||0);g.legacyShift=Number(record[t+'Shift']??1);}g.legacyHours=Number(record[t+'Hours']||0);}}renderPanel();
    $('entryNotes').value = record.notes || '';
    $('modalTitle').textContent = 'Edit attendance entry';
    $('saveEntryBtn').textContent = 'Update attendance';
    preview();
    modal.show();
  }

  // ---------------------------------------------------------------------------
  // Register table + summary cards + pagination
  // ---------------------------------------------------------------------------
  function ensurePaginationBar() {
    let paginationBar = $('tablePagination');
    if (paginationBar) return paginationBar;

    const panel = document.querySelector('.glass.panel');
    if (!panel) return null;

    paginationBar = document.createElement('div');
    paginationBar.id = 'tablePagination';
    paginationBar.className = 'd-flex justify-content-between align-items-center mt-3 pt-2';
    paginationBar.style.cssText = 'border-top:1px solid var(--border);display:none!important';
    paginationBar.innerHTML = `
      <span class="muted" id="visibleCountInfo" style="font-size:11px">Showing 0 of 0 entries</span>
      <div class="d-flex gap-2">
        <button type="button" class="btn btn-outline-soft btn-sm" id="loadMoreRowsBtn" style="font-size:11px">Show 10 more <i class="bi bi-chevron-down ms-1"></i></button>
        <button type="button" class="btn btn-outline-soft btn-sm" id="showAllRowsBtn" style="font-size:11px">Show all</button>
      </div>
    `;
    panel.appendChild(paginationBar);

    $('loadMoreRowsBtn').onclick = () => {
      visibleLimit += PAGE_SIZE;
      render();
    };
    $('showAllRowsBtn').onclick = () => {
      visibleLimit = Infinity;
      render();
    };

    return paginationBar;
  }

  function updatePaginationBar(totalCount) {
    const paginationBar = ensurePaginationBar();
    const infoText = $('visibleCountInfo');
    const loadMoreBtn = $('loadMoreRowsBtn');
    if (!paginationBar) return;

    if (totalCount <= PAGE_SIZE || visibleLimit >= totalCount) {
      paginationBar.style.setProperty('display', 'none', 'important');
      return;
    }

    const currentlyShown = Math.min(visibleLimit, totalCount);
    const remaining = totalCount - currentlyShown;
    if (infoText) infoText.textContent = `Showing ${currentlyShown} of ${totalCount} entries`;
    if (loadMoreBtn) {
      loadMoreBtn.innerHTML = `Show ${Math.min(PAGE_SIZE, remaining)} more <i class="bi bi-chevron-down ms-1"></i>`;
    }
    paginationBar.style.setProperty('display', 'flex', 'important');
  }

  function describe(e,t){const g=e.shiftBreakdown?.[t];return g?g.counts.map((n,i)=>n?`${n} ${shifts[i][0]}`:null).filter(Boolean).concat(g.legacyCount?[`${g.legacyCount} × ${g.legacyShift}`]:[],g.legacyHours?[`${g.legacyHours} legacy h`]:[],g.hourlyEnabled?[`${g.hourlyWorkers} × ${g.hoursPerWorker}h`]:[]).join(" · ")||"0":`${e[t+"Count"]||0} × ${e[t+"Shift"]??1} + ${e[t+"Hours"]||0}h`;}
  function groupSummary(e,t){const g=e.shiftBreakdown?.[t];const workers=(Number(e[t+'Count'])||0)*(Number(e[t+'Shift']??1)||0)+(Number(e[t+'Hours'])||0)/9;return {workers,detail:describe(e,t)};}
  function groupCard(e,t){const {workers,detail}=groupSummary(e,t);const label='Total attendance';return `<strong class="mx67-worker-count">${fmtDays(workers)}</strong><small class="mx67-worker-label">${label}</small><details class="mx67-shifts"><summary>Shift details</summary><span>${esc(detail)}</span></details>`;}
  function render() {
    refreshSelects();
    const date = $('filterDate').value;
    const siteId = $('filterSite').value;
    const vendorId = $('filterVendor').value;

    const list = rows
      .filter(e => (!date || e.date === date) &&
                   (siteId === 'all' || e.siteId === siteId) &&
                   (vendorId === 'all' || e.vendorId === vendorId))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));

    const days = (key, shiftKey) => list.reduce((n, e) => n + (+e[key] || 0) * (+(e[shiftKey] ?? 1) || 0) + (Number(e[key.replace('Count','Hours')])||0)/9, 0);

    $('entryTotal').textContent = list.length;
    $('recordCount').textContent = list.length + ' records';
    $('karigarTotal').textContent = fmtDays(days('karigarCount', 'karigarShift'));
    $('majurTotal').textContent = fmtDays(days('majurCount', 'majurShift'));
    $('amountTotal').textContent = fmt(list.reduce((n, e) => n + (+e.amount || 0), 0));

    const visibleList = list.slice(0, visibleLimit);

    $('attendanceRows').innerHTML = visibleList.map(e => `<tr data-mx74-record="${esc(e.id)}">
      <td>${esc(new Date(e.date+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}))}${MontX.isRecordPending?.(ATT_KEY,e.id)?'<span class="mx74-pending-label">Pending sync</span>':''}</td>
      <td>${esc(e.siteName||sites.find(s=>s.id===e.siteId)?.name||"Unknown site")}</td>
      <td>${esc(e.vendorName)}</td>
      <td>${groupCard(e,'karigar')}</td>
      <td>${groupCard(e,'majur')}</td>
      <td class="mx67-rate-cell"><details class="mx67-shifts"><summary>Saved rates</summary><span>₹${Number(e.karigarRate || 0).toFixed(2)} / ₹${Number(e.majurRate || 0).toFixed(2)}</span></details></td>
      <td class="amount">${fmt(e.amount)}</td>
      <td>
        <button class="btn btn-sm btn-outline-soft" data-edit="${esc(e.id)}" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn btn-sm btn-outline-soft text-danger" data-del="${esc(e.id)}" title="Delete"><i class="bi bi-trash"></i></button>
      </td>
    </tr>`).join('') || '<tr><td colspan="8" class="empty">No attendance records.</td></tr>';

    updatePaginationBar(list.length);
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------
  $('addEntryBtn').onclick = e=>{if(submitting67){e.preventDefault();e.stopImmediatePropagation();notify('Attendance is still syncing.');return;}reset();};
  modalEl?.addEventListener('shown.bs.modal', () => {
    // Never rebuild count lists or reset saved values when the modal opens.
    preview();
    modalEl.querySelectorAll('select').forEach(syncCustomSelect);
  });
  $('entrySite').onchange = () => vendorOptions();
  $('entryVendor').onchange = preview;

  $('attendanceForm').noValidate=true;let submitting67=false;
  $('attendanceForm').onsubmit = async e => {
    e.preventDefault();if(submitting67)return;stopRepeat();const id=$('entryId').value,site=sites.find(s=>s.id===$('entrySite').value),vendor=getVendor(),a=calc(vendor);
    const valid=x=>x.detail.counts.every(n=>Number.isFinite(n)&&n>=0&&Number.isInteger(n*2))&&x.count<=10000&&x.hours<=100000&&Number.isInteger(x.hours*4)&&Number.isFinite(x.amount)&&(!x.detail.hourlyEnabled||Number.isInteger(x.detail.hourlyWorkers)&&Number.isInteger(x.detail.hoursPerWorker*2)&&x.detail.hourlyWorkers<=10000&&x.detail.hoursPerWorker<=24&&x.detail.hourlyWorkers>0&&x.detail.hoursPerWorker>0);
    if(!site||!vendor||!$('entryDate').value||!types.every(t=>valid(a[t]))||types.every(t=>!a[t].count&&!a[t].hours)){notify('Check attendance counts and hourly work.');return;}
    const latest=read(ATT_KEY);const duplicate=latest.find(r=>r.id!==id&&r.date===$('entryDate').value&&r.siteId===site.id&&r.vendorId===vendor.id);if(duplicate){if(MontX.can('attendance.html','edit')&&await MontXDialog.confirm('Attendance already exists. Discard this draft and open the existing entry?'))openForEdit(duplicate);return;}
    const old=rows.find(r=>r.id===id);if(id&&(!old||JSON.stringify(latest.find(r=>r.id===id))!==editingSnapshot)){notify('Attendance changed. Reopen the entry before saving.');return;}
    const record={...old,id:id||recoveryId||(crypto.randomUUID?.()||String(Date.now())),date:$('entryDate').value,siteId:site.id,siteName:site.name,vendorId:vendor.id,vendorName:vendor.name,notes:$('entryNotes').value.trim(),calculationVersion:3,shiftBreakdown:{},amount:a.karigar.amount+a.majur.amount};
    for(const t of types){const x=a[t];for(const [k,v] of Object.entries({Count:x.count,Shift:x.shift,Hours:x.hours,Rate:x.rate,Amount:x.amount}))record[t+k]=v;record.shiftBreakdown[t]=x.detail;if(!x.detail.hourlyEnabled){record.shiftBreakdown[t].hourlyWorkers=0;record.shiftBreakdown[t].hoursPerWorker=0;}}
    if(!id&&latest.some(r=>r.id===record.id)){notify('This attendance ID already exists. Review the existing record and sync status.');return;}const next=id?latest.map(r=>r.id===id?record:r):[...latest,record];const button=$('saveEntryBtn');submitting67=true;button.disabled=true;let queued=false;try{saveRecovery(record);recoveryId=record.id;MontXStore.setItem(ATT_KEY,JSON.stringify(next));queued=true;try{clearRecovery(record.id)}catch{}rows=next;render();window.MontXFluid?.queued(button);modal.hide();}catch(err){notify(err.message+(getRecovery()?.recordId===record.id&&!queued?' · Form retained in Notifications → Pending.':''));if(queued)modal.hide();}finally{button.disabled=false;submitting67=false;window.MontXFluid?.reset(button);}
  };

  $('attendanceRows').onclick = async e => {
    const button = e.target.closest('[data-edit],[data-del]');
    if (!button) return;
    const record = rows.find(x => x.id === (button.dataset.edit || button.dataset.del));
    if (!record) return;

    if (button.dataset.del) {
      if ((await MontXDialog.confirm('Delete attendance entry?'))) {
        rows = rows.filter(x => x.id !== record.id);
        saveRows();
        render();
      }
      return;
    }
    openForEdit(record);
  };

  ['filterDate', 'filterSite', 'filterVendor'].forEach(id => {
    $(id).onchange = () => {
      visibleLimit = PAGE_SIZE;
      render();
    };
  });

  $('clearFilters').onclick = () => {
    $('filterDate').value = '';
    $('filterSite').value = $('filterVendor').value = 'all';
    visibleLimit = PAGE_SIZE;
    render();
  };

  if ($('loadMoreRowsBtn')) {
    $('loadMoreRowsBtn').onclick = () => {
      visibleLimit += PAGE_SIZE;
      render();
    };
  }

  if ($('showAllRowsBtn')) {
    $('showAllRowsBtn').onclick = () => {
      visibleLimit = Infinity;
      render();
    };
  }

  window.addEventListener('montx:sync-result',e=>{if(e.state==='saved')for(const row of document.querySelectorAll('#attendanceRows [data-mx74-record]'))if(!MontX.isRecordPending?.(ATT_KEY,row.dataset.mx74Record))row.querySelector('.mx74-pending-label')?.remove();});

  // Another tab changed the data: reload it first, otherwise this tab would later overwrite the other tab's records.
  window.addEventListener('storage', e => {
    if (e.key === null || e.key === ATT_KEY) rows = read(ATT_KEY);
    render();
  });

  // ---------------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------------
  reset();
  render();
window.addEventListener('montx:remote-data',()=>{load();rows=read(ATT_KEY);render();});
})();

});
