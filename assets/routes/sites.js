window.MontXRouter.register('sites.html',function(scope){const window=scope.window,document=scope.document,MutationObserver=scope.MutationObserver;
(() => {
const KEY='montx-sites-v1';
const $=id=>document.getElementById(id);
const modal=bootstrap.Modal.getOrCreateInstance($('siteModal'));
const toast=bootstrap.Toast.getOrCreateInstance($('noticeToast'),{delay:2400});
const safeRead=()=>{try{return JSON.parse(MontXStore.getItem(KEY)||'[]')}catch{return []}};
let sites=safeRead();
const save=()=>MontXStore.setItem(KEY,JSON.stringify(sites));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function notify(msg){$('toastMessage').textContent=msg;toast.show()}
const mapOK=v=>typeof v==='string'&&v.length<=1500&&/^https:\/\/(?:(?:www\.)?google\.com\/maps(?:[/?#]|$)|maps\.google\.com(?:[/?#]|$)|maps\.app\.goo\.gl\/|goo\.gl\/maps\/)[^\s\\<>]*$/i.test(v);
function links(s){if(!mapOK(s.mapUrl))return '';const msg=encodeURIComponent(`Site: ${s.name}\nLocation: ${s.location}\n${s.mapUrl}`);return `<div class="mx65-map-actions"><a class="btn btn-outline-soft" target="_blank" rel="noopener noreferrer" href="${esc(s.mapUrl)}"><i class="bi bi-geo-alt"></i> Maps</a>${MontX.report("whatsapp")?`<a class="btn btn-outline-soft" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${msg}"><i class="bi bi-whatsapp"></i> Share</a>`:""}</div>`;}
function render(){
 const q=$('siteSearch').value.trim().toLowerCase(),filter=$('statusFilter').value;
 const filtered=sites.filter(s=>(filter==='all'||s.status===filter)&&(`${s.name} ${s.location}`.toLowerCase().includes(q)));
 $('totalSites').textContent=sites.length;$('activeSites').textContent=sites.filter(s=>s.status==='Active').length;$('pausedSites').textContent=sites.filter(s=>s.status==='Paused').length;
 const cutoff=Date.now()-30*86400000;$('recentSites').textContent=sites.filter(s=>new Date(s.createdAt).getTime()>=cutoff).length;
 $('siteCount').textContent=`${filtered.length} of ${sites.length} sites`;
 $('siteGrid').innerHTML=filtered.length?filtered.map(s=>`<article class="site-card glass"><div class="site-card-top"><span class="site-symbol"><i class="bi bi-building"></i></span><div class="d-flex gap-1"><button type="button" class="site-menu" data-edit="${esc(s.id)}" title="Edit site"><i class="bi bi-pencil"></i></button><button type="button" class="site-menu text-danger" data-delete="${esc(s.id)}" title="Delete site"><i class="bi bi-trash"></i></button></div></div><div class="mx67-site-name"><h3>${esc(s.name)}</h3><div class="site-location"><i class="bi bi-geo-alt me-1"></i>${esc(s.location)}</div></div>${links(s)}<div class="site-meta"><span>${Number.isFinite(Date.parse(s.createdAt))?'Added '+new Date(s.createdAt).toLocaleDateString('en-IN'):'Date not recorded'}</span><span class="site-status ${s.status==='Paused'?'paused':''}">${esc(s.status)}</span></div></article>`).join(''):`<div class="empty-state glass"><i class="bi bi-building-add"></i><b>${sites.length?'No matching sites':'Your site list is ready'}</b><div style="font-size:10px;margin-top:5px">${sites.length?'Try another search or status filter.':'Add your first project site to start organising your work.'}</div></div>`;
}
function reset(){ $('siteForm').reset();$('siteId').value='';$('modalTitle').textContent='Add new site';$('saveSiteBtn').textContent='Save site';$('siteStatus').value='Active'}
$('addSiteBtn').addEventListener('click',reset);
$('siteForm').addEventListener('submit',e=>{e.preventDefault();const id=$('siteId').value,name=$('siteName').value.trim(),location=$('siteLocation').value.trim(),status=$('siteStatus').value,mapUrl=$('siteMap').value.trim();if(!name||!location)return;if(mapUrl&&!mapOK(mapUrl))return notify('Enter a valid Google Maps HTTPS link.');if(sites.some(s=>s.id!==id&&s.name.trim().replace(/\s+/g,' ').toLowerCase()===name.replace(/\s+/g,' ').toLowerCase()))return notify('A site with this name already exists.');
 if(id){const item=sites.find(s=>s.id===id);if(item)Object.assign(item,{name,location,status,mapUrl,updatedAt:new Date().toISOString()});notify('Site update queued for sync.')}
 else{sites.unshift({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),name,location,status,mapUrl,createdAt:new Date().toISOString()});notify('New site queued for sync.')}
 save();render();modal.hide();});
// Keep the open card above neighbouring cards so the menu is never obscured.
$('siteGrid').addEventListener('show.bs.dropdown',e=>{const card=e.target.closest('.site-card');if(card)card.classList.add('menu-open')});
$('siteGrid').addEventListener('hidden.bs.dropdown',e=>{const card=e.target.closest('.site-card');if(card)card.classList.remove('menu-open')});
$('siteGrid').addEventListener('click',async e=>{const edit=e.target.closest('[data-edit]'),del=e.target.closest('[data-delete]');if(edit){const s=sites.find(x=>x.id===edit.dataset.edit);if(!s)return;$('siteId').value=s.id;$('siteName').value=s.name;$('siteLocation').value=s.location;$('siteMap').value=s.mapUrl||'';$('siteStatus').value=s.status;$('modalTitle').textContent='Edit site';$('saveSiteBtn').textContent='Update site';modal.show()}if(del){const s=sites.find(x=>x.id===del.dataset.delete);if(!s)return;if(["montx-vendors-v1","montx-attendance-v1","montx-salary-transactions-v1","montx-inventory-movements-v1","montx-expenses-v1","montx-machinery-parties-v1","montx-machinery-attendance-v1","montx-contacts-v1","montx-payment-queue-v1","montx-inward-deliveries-v1","montx-inward-suppliers-v1"].some(k=>JSON.parse(MontXStore.getItem(k)||"[]").some(r=>r.siteId===s.id||r.siteIds?.includes(s.id)||r.fromId===s.id||r.toId===s.id||r.rates?.some(x=>x.siteId===s.id)))){notify("Site has linked records. Pause it instead.");return;}if((await MontXDialog.confirm(`Delete "${s.name}"? This cannot be undone.`))){sites=sites.filter(x=>x.id!==s.id);save();render();notify('Site deletion queued for sync.')}}});
$('siteSearch').addEventListener('input',render);$('statusFilter').addEventListener('change',render);render();
window.addEventListener('montx:remote-data',()=>{sites=safeRead();render();});
})();
});
