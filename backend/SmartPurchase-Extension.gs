/* MontX V8 Smart Purchase — Code.gs additive helper.
 * This file documents the helper included in the downloadable full Code.gs.
 * When using full Code.gs, do not paste this function again.
 */
function mx8SupplierSuggestions_(u,d,events){
 const eligibleSite=id=>mx7Can_(u,d,String(id),'material-inward.html','view');
 const suppliers=new Map((d[SUPPLIER_KEY]||[]).map(s=>[mxSupplierKey(s.name),s]));
 const known=new Map();
 const add=(siteId,material,variant,name,when,source)=>{
  siteId=String(siteId||'');material=String(material||'');variant=String(variant||'');name=String(name||'').trim();
  if(!siteId||!material||!name||!eligibleSite(siteId))return;
  const master=suppliers.get(mxSupplierKey(name));
  if(master&&(master.active===false||(master.siteIds||[]).length&&!(master.siteIds||[]).includes(siteId)))return;
  const key=JSON.stringify([siteId,material,variant,mxSupplierKey(name)]),at=String(when||'');
  const prior=known.get(key);
  if(!prior||at>prior.at)known.set(key,{siteId,material,variant,name,at,source});
 };
 for(const r of d[MODULES[12]]||[]){
  if(Array.isArray(r.lines)&&r.lines.length){for(const line of r.lines)add(r.siteId,r.material,line.size,r.supplier,r.date,'inward');}
  else add(r.siteId,r.material,r.variant,r.supplier,r.date,'inward');
 }
 const requests=new Map(mx7Requests_(events).map(r=>[r.id,r]));
 for(const e of events){
  if(e.kind!=='requestEvent'||e.status!=='ordered'||!e.supplier)continue;
  const r=requests.get(e.requestId);if(!r)continue;
  add(r.siteId,r.material,r.variant,e.supplier,e.at,'order');
 }
 return [...known.values()].sort((a,b)=>b.at.localeCompare(a.at)||a.name.localeCompare(b.name)).slice(0,1500).map(({at,source,...item})=>({...item,source}));
}
