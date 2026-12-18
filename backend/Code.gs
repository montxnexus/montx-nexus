/* Deploy one copy per company, bound to a dedicated Google spreadsheet. */
const MODULES=['montx-sites-v1','montx-vendors-v1','montx-attendance-v1','montx-salary-transactions-v1','montx-inventory-items-v1','montx-inventory-movements-v1','montx-expenses-v1','montx-machinery-parties-v1','montx-machinery-attendance-v1','montx-contacts-v1','montx-payment-queue-v1','montx-inward-types-v1','montx-inward-deliveries-v1','montx-billing-events-v1','montx-inward-suppliers-v1'];
const ADMIN='super_admin', MANAGER='site_manager', VIEWER='viewer';
function props_(){return PropertiesService.getScriptProperties();}
function random_(){return Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'');}
// V6.2: blank source ID optional for direct installation; REQUIRED before sharing a copy template.
const MONTX_TEMPLATE_SOURCE_ID = '';
const MX62_TTL = 24*60*60*1000;
function initializeMontX(){const code=withBackupLock_(()=>mx62Initialize_());mx62CodeDialog_(code);}
function fail_(message,code){const e=Error(message);e.code=code||'INVALID';throw e;}
function output_(x){return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return output_({ok:true,service:'MontX',version:'6.2',message:'Use POST API.'});}
function mx752ServiceError_(err){const m=String(err?.message||'');if(/violation of (?:our|google(?:’|')s) terms of service|violat(?:es|ion of) (?:google(?:’|')s |our )?terms of service/i.test(m))return {code:'POLICY_RESTRICTED',message:'Google reported a Terms of Service restriction. Owner must resolve with Google.'};if(/service invoked too many times|quota exceeded|rate limit|too many scripts running|script invoked too many times|limit exceeded/i.test(m))return {code:'QUOTA',message:'Google service quota or rate limit reached. Pause and retry after cooldown.'};if(/permission denied|access denied|do not have permission|not authorized|authorization is required|you do not have access|you have been signed out/i.test(m))return {code:'SERVICE_ACCESS',message:'Google denied service or file access. Owner must verify authorization and file access.'};if(/service spreadsheets failed|spreadsheet service|spreadsheets service|service unavailable|internal error|document is missing/i.test(m))return {code:'DATABASE_UNAVAILABLE',message:'Google database is unavailable. Owner should check the file and Apps Script executions.'};return null;}
// Company-wide guard for explicit core Google policy/quota failures. Does not grant access.
function mx752Pause_(){const raw=props_().getProperty('mx752ServicePause');if(!raw)return null;let p;try{p=JSON.parse(raw);}catch{return null;}if(p.code==='POLICY_RESTRICTED'||p.code==='QUOTA'&&Number(p.until)>Date.now())return p;return null;}
function mx752AssertService_(){const p=mx752Pause_();if(p)fail_(p.code==='POLICY_RESTRICTED'?'Company database paused after Google reported a policy restriction. Owner must resolve with Google and run MontX System Health.':'Company Google service quota reached. Automatic requests paused temporarily. Retry after the cooldown.',p.code);}
function mx752PauseService_(service){if(!service||!['POLICY_RESTRICTED','QUOTA'].includes(service.code))return;const old=mx752Pause_();if(old?.code==='POLICY_RESTRICTED')return;props_().setProperty('mx752ServicePause',JSON.stringify({code:service.code,until:service.code==='QUOTA'?Date.now()+120000:0}));}
function sheet_(name){const ss=SpreadsheetApp.openById(props_().getProperty('spreadsheetId'));return ss.getSheetByName(name)||ss.insertSheet(name);}
// Account data, role defaults, and access version share one verified commit.
let userRequest_=false,userStateCache_=null;
function readUserBank_(sh){const last=sh.getLastRow();if(last<1)fail_('Committed user bank is missing.','INTEGRITY');const rows=sh.getRange(1,1,last,1).getValues().flat();const meta=JSON.parse(rows[0]);if(!meta||meta.format!=='montx-users-v47'||typeof meta.version!=='string'||!meta.roles)fail_('Invalid user bank header.','INTEGRITY');return {version:meta.version,roles:meta.roles,users:rows.slice(1).filter(Boolean).map(JSON.parse)};}
function readUserState_(){if(userRequest_&&userStateCache_)return userStateCache_;const p=props_(),raw=p.getProperty('userHeadV47');let state;if(raw){const h=JSON.parse(raw);if(!['A','B'].includes(h.bank)||!/^[a-f0-9]{64}$/.test(h.digest))fail_('Invalid account commit marker.','INTEGRITY');state=readUserBank_(sheet_('MontX Users '+h.bank));if(hash_(JSON.stringify(state))!==h.digest)fail_('Account data failed integrity verification. Contact the spreadsheet owner.','INTEGRITY');}else{const sh=sheet_('MontX Users'),roles={};for(const role of ['site_manager','viewer']){const r=p.getProperty('accessRole:'+role);if(r)roles[role]=JSON.parse(r);}state={version:p.getProperty('accessVersion')||'0',roles,users:sh.getLastRow()<2?[]:sh.getRange(2,1,sh.getLastRow()-1,1).getValues().flat().filter(Boolean).map(JSON.parse)};}if(userRequest_)userStateCache_=state;return state;}
function readUsers_(){return readUserState_().users;}
function writeUsers_(users,metadata){const p=props_(),raw=p.getProperty('userHeadV47'),head=raw?JSON.parse(raw):null,prior=readUserState_(),state={version:metadata?.version??prior.version,roles:metadata?.roles??prior.roles,users};const bank=head?.bank==='A'?'B':'A',sh=sheet_('MontX Users '+bank),meta={format:'montx-users-v47',version:state.version,roles:state.roles},rows=[[JSON.stringify(meta)],...users.map(u=>[JSON.stringify(u)])],digest=hash_(JSON.stringify(state));writeGrid_(sh,rows);if(hash_(JSON.stringify(readUserBank_(sh)))!==digest)fail_('Account staging verification failed. Previous settings are unchanged.','INTEGRITY');p.setProperty('userHeadV47',JSON.stringify({bank,digest}));if(userRequest_)userStateCache_=state;}
function accessVersion_(){return readUserState_().version;}
function writeGrid_(sh,rows){const n=Math.max(rows.length,sh.getLastRow(),1),w=rows[0].length;if(n>sh.getMaxRows())sh.insertRowsAfter(sh.getMaxRows(),n-sh.getMaxRows());while(rows.length<n)rows.push(Array(w).fill(''));sh.getRange(1,1,n,w).setValues(rows);SpreadsheetApp.flush();}
// Two alternating, checksum-verified record banks. The property is the commit marker.
// Until the first successful write, read the original V4.6 sheet without changing it.
function recordHead_(){const raw=props_().getProperty('recordHeadV47');if(!raw)return null;const h=JSON.parse(raw);if(!['A','B'].includes(h.bank)||!Number.isSafeInteger(h.revision)||h.revision<0||!/^[a-f0-9]{64}$/.test(h.digest))fail_('Invalid record commit marker. Contact the spreadsheet owner.','INTEGRITY');return h;}
function readRecords_(sh,strict){const last=sh.getLastRow(),data={};MODULES.forEach(k=>data[k]=[]);if(!last){if(strict)fail_('Committed record bank is empty.','INTEGRITY');return {revision:0,op:'',data};}const rows=sh.getRange(1,1,last,3).getValues(),revision=Number(rows[0][1])||0,op=String(rows[0][2]||'');if(strict&&(rows[0][0]!=='Revision'||rows[1]?.[0]!=='Module'||!Number.isSafeInteger(revision)))fail_('Invalid committed record header.','INTEGRITY');for(let i=2;i<rows.length;i++){const [k,id,j]=rows[i];if(!k&&!id&&!j)continue;if(!MODULES.includes(k)||!j){if(strict)fail_('Invalid row in committed record bank.','INTEGRITY');continue;}const v=JSON.parse(j);if(strict&&id!=='ID '+String(v.id))fail_('Record identity mismatch.','INTEGRITY');data[k].push(v);}return {revision,op,data};}
function recordDigest_(s){return hash_(JSON.stringify([s.revision,s.op,MODULES.map(k=>s.data[k])]));}
function data_(){const h=recordHead_();if(!h)return readRecords_(sheet_('MontX Records'),false);const s=readRecords_(sheet_('MontX Records '+h.bank),true);if(s.revision!==h.revision||recordDigest_(s)!==h.digest)fail_('Committed data failed integrity verification. Do not overwrite; consult the spreadsheet owner.','INTEGRITY');return s;}


/* V3.15: company-local role defaults and per-user access overrides. */
const ACCESS_PAGES={
 'index.html':{read:[0,1,2,3,4,5,6,7,8,10,11,12,13,14],global:true,finance:['labour','machinery','material','bills']},
 'sites.html':{read:[0],write:[0]},
 'vendors.html':{read:[0,1],write:[1],finance:['labour']},
 'attendance.html':{read:[0,1,2],write:[2],finance:['labour']},
 'salary.html':{read:[0,1,2,3],global:true,finance:['labour','bills']},
 'payments.html':{read:[0,1,2,3,7,8,10,11,12,13,14],global:true,finance:['labour','machinery','material','bills']},
 'inventory.html':{read:[0,4,5],write:[4,5],global:true},
 'material-inward.html':{read:[0,11,12,14],write:[12],finance:['material']},
 'expenses.html':{read:[0,6],write:[6],finance:['bills']},
 'machinery.html':{read:[0,1,7,8],write:[8],finance:['machinery']},
 'contacts.html':{read:[0,9],write:[9]},
 'data.html':{read:[],admin:true},'permissions.html':{read:[],admin:true}
};
const ACCESS_MANAGER=['attendance.html','inventory.html','material-inward.html','machinery.html','contacts.html'];
const ACCESS_ACTIONS=['view','add','edit','delete'];
function accessDefault_(role){const pages={};for(const k of Object.keys(ACCESS_PAGES)){const def=ACCESS_PAGES[k],view=role===ADMIN||!def.admin&&(role===VIEWER||ACCESS_MANAGER.includes(k)),write=role===ADMIN||role===MANAGER&&view&&!!def.write;pages[k]={view,add:write,edit:write,delete:write};}return {pages,siteIds:null,finance:{labour:true,machinery:true,material:true,bills:true},reports:{pdf:true,whatsapp:true,csv:true}};}
function accessRole_(role){return readUserState_().roles[role]||accessDefault_(role);}
function accessPolicy_(u){return u.role===ADMIN?accessDefault_(ADMIN):u.accessOverride||accessRole_(u.role);}
function accessEffective_(u){const a=JSON.parse(JSON.stringify(accessPolicy_(u)));if(u.role===ADMIN)return a;for(const [k,p] of Object.entries(a.pages)){const def=ACCESS_PAGES[k];if(!def||def.admin||def.global&&a.siteIds!==null||(def.finance||[]).some(x=>!a.finance[x]))p.view=false;for(const x of ['add','edit','delete'])if(!p.view||u.role===VIEWER||!def.write||a.siteIds!==null&&['sites.html','vendors.html'].includes(k))p[x]=false;}return a;}
function accessNormalize_(raw,role,sites){if(!raw||typeof raw!=='object'||Array.isArray(raw)||!raw.pages||!raw.finance||!raw.reports)fail_('Invalid access policy.');const a=accessDefault_(role);for(const k of Object.keys(ACCESS_PAGES)){const v=raw.pages[k];if(!v||ACCESS_ACTIONS.some(x=>typeof v[x]!=='boolean'))fail_('Invalid page permission: '+k);const def=ACCESS_PAGES[k],view=!def.admin&&v.view;a.pages[k]={view,add:!!(view&&role===MANAGER&&def.write&&v.add),edit:!!(view&&role===MANAGER&&def.write&&v.edit),delete:!!(view&&role===MANAGER&&def.write&&v.delete)};}for(const k of Object.keys(a.finance)){if(typeof raw.finance[k]!=='boolean')fail_('Invalid financial permission.');a.finance[k]=raw.finance[k];}for(const k of Object.keys(a.reports)){if(typeof raw.reports[k]!=='boolean')fail_('Invalid report permission.');a.reports[k]=raw.reports[k];}if(raw.siteIds!==null){if(!Array.isArray(raw.siteIds)||raw.siteIds.length>150||raw.siteIds.some(x=>typeof x!=='string'||!sites.has(x))||new Set(raw.siteIds).size!==raw.siteIds.length)fail_('Invalid site assignments.');a.siteIds=raw.siteIds.slice().sort();}return a;}
function accessReadSet_(a){const out=new Set();for(const [k,v] of Object.entries(a.pages))if(v.view)for(const i of ACCESS_PAGES[k].read)out.add(i);return out;}
function accessOwnPage_(i){return Object.keys(ACCESS_PAGES).find(k=>ACCESS_PAGES[k].write?.includes(i));}
function accessRowIds_(i,r){if(i===0)return [String(r.id)];if([1,7,9,14].includes(i))return (r.siteIds||(r.siteId?[r.siteId]:[])).map(String);if(i===5)return [r.fromId,r.toId].filter(x=>x&&x!=='godown').map(String);if([2,3,6,8,10,12].includes(i))return r.siteId?[String(r.siteId)]:[];return [];}
function accessRowVisible_(a,i,r){if(a.siteIds===null||[4,11].includes(i))return true;const ids=accessRowIds_(i,r);if(i===14&&!ids.length)return true;return ids.some(x=>a.siteIds.includes(x));}
function accessFullRow_(a,i,r){if(a.siteIds===null)return true;const ids=accessRowIds_(i,r);return ids.length>0&&ids.every(x=>a.siteIds.includes(x));}
function accessProject_(a,i,r){const c=JSON.parse(JSON.stringify(r));if(a.siteIds!==null){if(Array.isArray(c.siteIds)){c.siteIds=c.siteIds.filter(x=>a.siteIds.includes(String(x)));if(c.siteId&&!a.siteIds.includes(String(c.siteId)))c.siteId=c.siteIds[0]||'';}if(i===14&&Array.isArray(c.rates))c.rates=c.rates.filter(x=>!x.siteId||a.siteIds.includes(String(x.siteId)));}
 // Vendor and machinery references must not expose unrelated rate fields.
 if(i===1){if(!a.pages['vendors.html'].view){const fields=['id','name','siteIds','status','hasKarigar','hasMajur'];if(a.pages['attendance.html'].view||a.pages['salary.html'].view||a.pages['index.html'].view||a.pages['payments.html'].view)fields.push('karigarRate','majurRate');if(a.pages['machinery.html'].view||a.pages['payments.html'].view)fields.push('jcbRate','tractorRate');if(a.pages['salary.html'].view||a.pages['machinery.html'].view||a.pages['payments.html'].view)fields.push('phone','mobile');for(const k of Object.keys(c))if(!fields.includes(k))delete c[k];}if(!a.finance.labour){delete c.karigarRate;delete c.majurRate;}if(!a.finance.machinery){delete c.jcbRate;delete c.tractorRate;}}
 if(i===0&&!a.pages['sites.html'].view){for(const k of Object.keys(c))if(!['id','name','status'].includes(k))delete c[k];}return c;}
function accessData_(u,d){if(u.role===ADMIN)return d;const a=accessEffective_(u),out={};for(const i of accessReadSet_(a))out[MODULES[i]]=d[MODULES[i]].filter(r=>accessRowVisible_(a,i,r)).map(r=>accessProject_(a,i,r));return out;}
function accessEq_(a,b){const norm=v=>Array.isArray(v)?v.map(norm):v&&typeof v==='object'?Object.keys(v).sort().reduce((o,k)=>(o[k]=norm(v[k]),o),{}):v;return JSON.stringify(norm(a))===JSON.stringify(norm(b));}
function accessMerge_(u,k,rows,old){if(k===MODULES[5]){const before=coreMap_(old);for(const r of rows){const prior=before.get(String(r.id));if(prior&&r.stockSeq===undefined&&prior.stockSeq!==undefined)r.stockSeq=prior.stockSeq;}}if(u.role===ADMIN)return rows;if(u.role!==MANAGER)fail_('Read-only account.','FORBIDDEN');const i=MODULES.indexOf(k),a=accessEffective_(u),page=accessOwnPage_(i),p=page&&a.pages[page];if(!p||!p.view||!['add','edit','delete'].some(x=>p[x]))fail_('Module permission denied.','FORBIDDEN');const visible=new Map(old.filter(r=>accessRowVisible_(a,i,r)).map(r=>[String(r.id),r])),all=new Map(old.map(r=>[String(r.id),r])),incoming=new Map(rows.map(r=>[String(r.id),r])),result=[];
 for(const r of old){const id=String(r.id),next=incoming.get(id);if(!visible.has(id)){if(next)fail_('Record outside assigned sites.','FORBIDDEN');result.push(r);continue;}if(!next){if(!p.delete||!accessFullRow_(a,i,r))fail_('Delete permission or site access denied.','FORBIDDEN');continue;}if(accessEq_(next,accessProject_(a,i,r))){result.push(r);continue;}if(!p.edit||!accessFullRow_(a,i,r)||!accessFullRow_(a,i,next))fail_('Edit permission or site access denied.','FORBIDDEN');if(i===1&&!a.finance.machinery){if(next.jcbRate!==undefined||next.tractorRate!==undefined)fail_('Machinery rate access denied.','FORBIDDEN');if(r.jcbRate!==undefined)next.jcbRate=r.jcbRate;if(r.tractorRate!==undefined)next.tractorRate=r.tractorRate;}result.push(next);}
 for(const r of rows)if(!all.has(String(r.id))){if(!p.add||!accessFullRow_(a,i,r))fail_('Add permission or site access denied.','FORBIDDEN');if(i===1&&!a.finance.machinery&&(r.jcbRate!==undefined||r.tractorRate!==undefined))fail_('Machinery rate access denied.','FORBIDDEN');result.push(r);}return result;}
function accessReadAdmin_(users){return {ok:true,roles:{site_manager:accessRole_(MANAGER),viewer:accessRole_(VIEWER)},users:users.filter(u=>u.role!==ADMIN).map(u=>({id:u.id,name:u.name,username:u.username,role:u.role,override:u.accessOverride||null,effective:accessEffective_(u)})),sites:data_().data[MODULES[0]].map(s=>({id:String(s.id),name:s.name})),version:accessVersion_()};}
function accessSaveAdmin_(a,users){if(String(a.version)!==accessVersion_())fail_('Permissions changed. Reload settings.','CONFLICT');const sites=new Set(data_().data[MODULES[0]].map(s=>String(s.id))),roles={...readUserState_().roles};if(a.target==='role'){if(![MANAGER,VIEWER].includes(a.role))fail_('Invalid role.');const policy=accessNormalize_(a.policy,a.role,sites);const encoded=JSON.stringify(policy);if(encoded.length>8000)fail_('Too many site assignments for a role. Use individual access or all sites.');roles[a.role]=policy;for(const u of users)if(u.role===a.role&&!u.accessOverride)u.version++;}else if(a.target==='user'){const u=users.find(x=>x.id===a.id);if(!u||u.role===ADMIN)fail_('Cannot change Super Admin permissions.','FORBIDDEN');if(a.inherit===true)delete u.accessOverride;else u.accessOverride=accessNormalize_(a.policy,u.role,sites);u.version++;}else fail_('Invalid permission target.');writeUsers_(users,{roles,version:Utilities.getUuid()});return accessReadAdmin_(users);}

function visibleData_(u){const s=data_();return {revision:s.revision,data:accessData_(u,s.data)};}
function currentRevision_(){const h=recordHead_();if(h)return h.revision;const sh=sheet_('MontX Records');return sh.getLastRow()?Number(sh.getRange(1,2,1,1).getValues()[0][0])||0:0;}
function writeData_(snapshot,op){const head=recordHead_(),bank=head?.bank==='A'?'B':'A',sh=sheet_('MontX Records '+bank),candidate={revision:snapshot.revision,op,data:snapshot.data},rows=[['Revision',candidate.revision,op],['Module','Record ID','Record JSON']];for(const k of MODULES)for(const v of candidate.data[k])rows.push([k,'ID '+String(v.id),JSON.stringify(v)]);const digest=recordDigest_(candidate);writeGrid_(sh,rows);const staged=readRecords_(sh,true);if(recordDigest_(staged)!==digest)fail_('Staging verification failed. Previous committed records are unchanged.','INTEGRITY');props_().setProperty('recordHeadV47',JSON.stringify({bank,revision:candidate.revision,digest,previous:head?{bank:head.bank,revision:head.revision,digest:head.digest}:null}));}
function hash_(value){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(value),Utilities.Charset.UTF_8).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');}
function password_(pw,salt){return hash_(props_().getProperty('pepper')+':'+salt+':'+pw);}
/* PBKDF2-HMAC-SHA256, with a peppered SHA256 prehash as the HMAC key.
 * Legacy hashes remain valid once and are migrated on successful login.
 * The compression function is exercised against Node's independent crypto implementation. */
const MX_SHA_K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const MX_SHA_IV=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
const MX_KDF_ROUNDS=600000;
function mxShaBlock_(state,w,out){for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+((x>>>7|x<<25)^(x>>>18|x<<14)^(x>>>3))+w[i-7]+((y>>>17|y<<15)^(y>>>19|y<<13)^(y>>>10)))|0;}let [a,b,c,d,e,f,g,h]=state;for(let i=0;i<64;i++){const t1=(h+((e>>>6|e<<26)^(e>>>11|e<<21)^(e>>>25|e<<7))+((e&f)^(~e&g))+MX_SHA_K[i]+w[i])|0,t2=(((a>>>2|a<<30)^(a>>>13|a<<19)^(a>>>22|a<<10))+((a&b)^(a&c)^(b&c)))|0;h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;}out[0]=(state[0]+a)|0;out[1]=(state[1]+b)|0;out[2]=(state[2]+c)|0;out[3]=(state[3]+d)|0;out[4]=(state[4]+e)|0;out[5]=(state[5]+f)|0;out[6]=(state[6]+g)|0;out[7]=(state[7]+h)|0;}
function mxPbkdf2_(keyHex,saltHex,rounds){if(!/^[a-f0-9]{64}$/.test(keyHex)||!/^[a-f0-9]{64}$/.test(saltHex)||!Number.isSafeInteger(rounds)||rounds<1||rounds>MX_KDF_ROUNDS)throw Error('Invalid password derivation parameters');const w=new Int32Array(64),inner=new Int32Array(8),outer=new Int32Array(8),temp=new Int32Array(8),u=new Int32Array(8),result=new Int32Array(8);for(let i=0;i<16;i++)w[i]=(i<8?parseInt(keyHex.slice(i*8,i*8+8),16):0)^0x36363636;mxShaBlock_(MX_SHA_IV,w,inner);for(let i=0;i<16;i++)w[i]=(i<8?parseInt(keyHex.slice(i*8,i*8+8),16):0)^0x5c5c5c5c;mxShaBlock_(MX_SHA_IV,w,outer);const digest32=(state,input,out)=>{for(let i=0;i<8;i++)w[i]=input[i];w[8]=0x80000000;for(let i=9;i<15;i++)w[i]=0;w[15]=768;mxShaBlock_(state,w,out);};for(let i=0;i<8;i++)w[i]=parseInt(saltHex.slice(i*8,i*8+8),16);w[8]=1;w[9]=0x80000000;for(let i=10;i<15;i++)w[i]=0;w[15]=800;mxShaBlock_(inner,w,temp);digest32(outer,temp,u);result.set(u);for(let j=1;j<rounds;j++){digest32(inner,u,temp);digest32(outer,temp,u);for(let i=0;i<8;i++)result[i]^=u[i];}return Array.from(result,x=>(x>>>0).toString(16).padStart(8,'0')).join('');}
function passwordNew_(pw,salt){return 'pbkdf2-v1$'+MX_KDF_ROUNDS+'$'+mxPbkdf2_(hash_(props_().getProperty('pepper')+':'+pw),salt,MX_KDF_ROUNDS);}
function constantEq_(a,b){a=String(a);b=String(b);let x=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)x|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return x===0;}
function passwordValid_(pw,u){if(typeof pw!=='string'||pw.length>128)return false;const h=String(u.hash||'');if(h.startsWith('pbkdf2-v1$')){const parts=h.split('$'),rounds=Number(parts[1]);if(parts.length!==3||rounds!==MX_KDF_ROUNDS||!/^([a-f0-9]{64})$/.test(parts[2]))return false;return constantEq_(parts[2],mxPbkdf2_(hash_(props_().getProperty('pepper')+':'+pw),u.salt,rounds));}return constantEq_(h,password_(pw,u.salt));}

function safeUser_(u){return {id:u.id,name:u.name,username:u.username,role:u.role,access:accessEffective_(u),accessEpoch:u.version};}
function passwordPolicy_(pw){if(pw.length<8||pw.length>128||!/[A-Z]/.test(pw)||!/[a-z]/.test(pw)||!/[0-9]/.test(pw)||!/[!-/:-@\x5b-`{-~]/.test(pw))fail_('Use 8–128 characters with uppercase, lowercase, a digit and a special character.');}
function credentials_(a){const username=String(a.username||'').trim().toLowerCase(),name=String(a.name||'').trim(),password=String(a.password||'');if(!/^[a-z0-9_.-]{3,64}$/.test(username)||!name||name.length>120)fail_('Name and valid username (3–64 characters) required.');passwordPolicy_(password);return {username,name,password};}
function newUser_(a,role){const c=credentials_(a),salt=random_();return {id:Utilities.getUuid(),username:c.username,name:c.name,role,salt,hash:passwordNew_(c.password,salt),version:1};}
function auth_(a,users){const token=String(a.token||'');if(!/^[a-f0-9]{64}$/.test(token))fail_('Sign in again.','AUTH');const cache=CacheService.getScriptCache(),s=cache.get('session:'+hash_(token));if(!s)fail_('Session expired. Sign in again.','AUTH');const v=JSON.parse(s),u=users.find(x=>x.id===v.id&&x.version===v.version);if(!u)fail_('Account changed. Sign in again.','AUTH');if(v.mx7)mx7SessionCheck_(hash_(token),u);return u;}
function admin_(u){if(u.role!==ADMIN)fail_('Super Admin permission required.','FORBIDDEN');}
function validRole_(r){if(![ADMIN,MANAGER,VIEWER].includes(r))fail_('Invalid role.');return r;}
function validateRows_(k,rows){if(!Array.isArray(rows)||rows.length>20000)fail_('Invalid or oversized module.');const seen=new Set();for(const r of rows){if(!r||typeof r!=='object'||Array.isArray(r)||!r.id||!['string','number'].includes(typeof r.id)||String(r.id).length>120||seen.has(String(r.id))||JSON.stringify(r).length>45000)fail_('Invalid, duplicate or oversized record in '+k);seen.add(String(r.id));}}
function refs_(d){const ids=k=>new Set(d[k].map(r=>String(r.id)));const sites=ids(MODULES[0]),vendors=ids(MODULES[1]),items=ids(MODULES[4]);for(const v of d[MODULES[1]])for(const id of v.siteIds||[])if(!sites.has(String(id)))fail_('A vendor still references the site. Remove its assignment first.');for(const k of [MODULES[2],MODULES[3],MODULES[6]])for(const r of d[k]){if(r.siteId&&!sites.has(String(r.siteId)))fail_('A historical record references a missing site.');if(r.vendorId&&!vendors.has(String(r.vendorId)))fail_('A historical record references a missing vendor.');}for(const r of d[MODULES[5]]){if(!items.has(String(r.itemId)))fail_('Stock history references a missing material.');for(const id of [r.fromId,r.toId])if(id&&id!=='godown'&&!sites.has(String(id)))fail_('Stock history references a missing site.');}}
function doPost(e){const lock=LockService.getScriptLock();let coreService=false;userRequest_=true;userStateCache_=null;try{if(!e||!e.postData||e.postData.contents.length>15000000)fail_('Invalid request.');let a;try{a=JSON.parse(e.postData.contents);}catch{fail_('Invalid JSON request.');}if(!a||typeof a!=='object'||Array.isArray(a)||typeof a.action!=='string')fail_('Invalid request.');if(!lock.tryLock(8000))fail_('Server busy; retry.','BUSY');const p=props_(),companyId=p.getProperty('companyId');
if(a.action==='ping'){if(typeof a.nonce!=='string'||!/^[a-zA-Z0-9_-]{8,80}$/.test(a.nonce))fail_('Invalid diagnostic challenge.');return output_({ok:true,service:'MontX',version:'6.2',nonce:a.nonce,activated:!!companyId});}
if(!companyId)fail_('Open the company sheet and choose MontX → Initialize MontX.','NOT_INITIALIZED');
mx62Binding_();const pending=p.getProperty('mx62State')==='pending',name=pending?'':p.getProperty('companyName');
if(a.action==='info')return output_({ok:true,companyId,companyName:name||'',initialized:!!name,version:'6.2',capabilities:{permissionBackup:true,passwordPolicy:1,secureSetup:1,companyBranding:1,mixedAttendance:1,v7Foundation:1,universalRequirements:2},setupPending:pending});
if(a.action==='verifySetup'){if(a.companyId!==companyId)fail_('Wrong company connection.','FORBIDDEN');mx62Verify_(a);return output_({ok:true,companyId,expiresAt:Number(p.getProperty('mx62Expires'))});}
if(a.action==='setup'){if(a.companyId!==companyId)fail_('Wrong company connection.','FORBIDDEN');return output_(mx62Setup_(a));}
if(!name||a.companyId!==companyId)fail_('Wrong company connection.','FORBIDDEN');coreService=['login','load','save','mx7List'].includes(a.action);mx752AssertService_();const users=readUsers_(),cache=CacheService.getScriptCache();if(a.action==='login'){const username=String(a.username||'').trim().toLowerCase(),pw=String(a.password||'');const throttle='login:'+hash_(username),global='login:global';if(Number(cache.get(throttle)||0)>=5||Number(cache.get(global)||0)>=100)fail_('Too many failed attempts; retry later.','AUTH');const u=users.find(x=>x.username===username);if(!u||!passwordValid_(pw,u)){cache.put(throttle,String(Number(cache.get(throttle)||0)+1),900);cache.put(global,String(Number(cache.get(global)||0)+1),900);fail_('Invalid username or password.','AUTH');}cache.remove(throttle);if(!String(u.hash).startsWith('pbkdf2-v1$')){u.salt=random_();u.hash=passwordNew_(pw,u.salt);writeUsers_(users);}mx761DeviceGate_(a,u,users);const token=random_(),replacedPrevious=mx7SessionStart_(token,u,a.device,a.deviceId,a.previousToken);cache.put('session:'+hash_(token),JSON.stringify({id:u.id,version:u.version,mx7:true}),21600);return output_({ok:true,token,replacedPrevious,user:safeUser_(u),...visibleData_(u)});}
const u=auth_(a,users);switch(a.action){case 'mx7List':return output_(mx7List_(u,users));
case 'mx753PurchaseSettings':admin_(u);return output_(mx753PurchaseSettings_(users));
case 'mx753SavePurchaseSettings':admin_(u);return output_(mx753SavePurchaseSettings_(a,users));
case 'mx7Event':return output_(mx7CreateEvent_(a,u,users));
case 'mx7Folders':return output_(mx7Folders_(u));
case 'mx7Upload':return output_(mx7File_(a,u));
case 'mx7Download':return output_(mx7Download_(a,u));
case 'mx7Health':return output_(mx7Health_(u));
case 'mx7Recovery':return output_(mx7Recovery_(u));
case 'mx7Sessions':return output_(mx7SessionList_(a,u,users));
case 'mx761DeviceDecision':admin_(u);return output_(mx761DeviceDecision_(a,u,users));
case 'mx761EndSession':return output_(mx761EndSession_(a,u));
case 'mx76RenameDevice':return output_(mx76RenameDevice_(a,u));
case 'mx76EndOtherSessions':return output_(mx76EndOtherSessions_(a,u));
case 'mx7Revoke':return output_(mx7SessionRevoke_(a,u));
case 'logout':mx7SessionEnd_(hash_(a.token));cache.remove('session:'+hash_(a.token));return output_({ok:true});case 'load':{if(Number.isInteger(a.knownRevision)&&a.knownRole===u.role&&[4,5,6].includes(a.schema)&&currentRevision_()===a.knownRevision)return output_({ok:true,unchanged:true,revision:a.knownRevision,user:safeUser_(u)});return output_({ok:true,...visibleData_(u),user:safeUser_(u)});}case 'billingAction':return output_(billingAction_(a,u));case 'billingList':{if(!accessEffective_(u).pages['payments.html'].view)fail_('Financial permission required.','FORBIDDEN');return output_({ok:true,bills:billingRows_(data_().data)});}case 'save':{if(a.restore===true){admin_(u);if(mx7Rows_().length)fail_('Production restore is disabled while V7 events exist; a coordinated restore is required.','CONFLICT');}const changes=a.changes;if(!changes||typeof changes!=='object'||Array.isArray(changes)||!Object.keys(changes).length||typeof a.op!=='string'||!a.op.trim()||a.op.length>100)fail_('Invalid save.');for(const k of Object.keys(changes)){if(!MODULES.includes(k)||!(u.role===ADMIN||u.role===MANAGER&&accessOwnPage_(MODULES.indexOf(k))&&accessEffective_(u).pages[accessOwnPage_(MODULES.indexOf(k))].view))fail_('Module permission denied.','FORBIDDEN');if(k===MODULES[13]&&!(a.restore===true&&u.role===ADMIN))fail_('Use Payment Queue for billing changes.','FORBIDDEN');validateRows_(k,changes[k]);}const s=data_(),opKey='save:'+hash_(JSON.stringify([u.id,a.op,a.base,a.restore===true,changes]));if(s.op===opKey)return output_({ok:true,revision:s.revision,committed:Object.fromEntries(Object.entries(accessData_(u,s.data)).filter(([k])=>Object.prototype.hasOwnProperty.call(changes,k)))});if(s.revision!==a.base)fail_('Another user has changed the workspace. Export your edits and refresh.','CONFLICT');const previous=s.data;const merged={};for(const k of Object.keys(changes))merged[k]=accessMerge_(u,k,changes[k],previous[k]);s.data={...previous,...merged};validateCore_(s.data,previous,a.restore===true&&u.role===ADMIN,u);validateLabourTypes_(s.data,previous,a.restore===true&&u.role===ADMIN);validateNewModules_(s.data,previous,a.restore===true&&u.role===ADMIN);validateInward_(s.data);validateSuppliers_(s.data,previous,a.restore===true&&u.role===ADMIN);validateBillingRates_(s.data,previous,u,a.restore===true&&u.role===ADMIN);validateBillingEvents_(s.data);validateBillingIntegrity_(s.data,previous,a.restore===true);refs_(s.data);mx7GuardLegacy_(previous,s.data);s.revision++;writeData_(s,opKey);return output_({ok:true,revision:s.revision,committed:Object.fromEntries(Object.entries(accessData_(u,s.data)).filter(([k])=>Object.prototype.hasOwnProperty.call(changes,k)))});}
case 'companyBranding':if(u.role!==ADMIN&&!accessEffective_(u).reports.pdf)fail_('PDF access required.','FORBIDDEN');return output_({ok:true,branding:mx64ReadBranding_()});
case 'saveCompanyBranding':admin_(u);return output_({ok:true,branding:mx64WriteBranding_(a)});
case 'systemHealth':admin_(u);return output_(systemHealth_(a));
case 'backupStatus':admin_(u);return output_({ok:true,backup:backupStatus_()});
case 'exportBusinessBackup':admin_(u);return output_(mx752BusinessExport_());
case 'backupEnable':admin_(u);enableBackups_();if(!p.getProperty('backupLastSuccess'))backupNow_();return output_({ok:true,backup:backupStatus_()});
case 'backupDisable':admin_(u);disableBackups_();return output_({ok:true,backup:backupStatus_()});
case 'backupNow':admin_(u);backupNow_();return output_({ok:true,backup:backupStatus_()});
case 'exportAccess':admin_(u);return output_({ok:true,backup:accessBackup_(users)});
case 'restoreAccess':admin_(u);return output_(accessRestore_(a,users));
case 'accessSettings':admin_(u);return output_(accessReadAdmin_(users));
case 'saveAccess':admin_(u);return output_(accessSaveAdmin_(a,users));
case 'users':admin_(u);return output_({ok:true,users:users.map(safeUser_)});
case 'createUser':{admin_(u);const n=newUser_(a,validRole_(a.role));if(users.some(x=>x.username===n.username))fail_('Username already exists.');users.push(n);writeUsers_(users);return output_({ok:true});}
case 'changeRole':case 'deleteUser':{admin_(u);const target=users.find(x=>x.id===a.id);if(!target||target.id===u.id)fail_('Cannot remove or change your own role.');if(a.action==='deleteUser')users.splice(users.indexOf(target),1);else{target.role=validRole_(a.role);delete target.accessOverride;target.version++;}writeUsers_(users);return output_({ok:true});}
case 'profile':{const n=String(a.name||'').trim(),username=String(a.username||'').trim().toLowerCase();if(!n||n.length>120||! /^[a-z0-9_.-]{3,64}$/.test(username)||users.some(x=>x.id!==u.id&&x.username===username))fail_('Invalid name or username already taken.');u.name=n;u.username=username;writeUsers_(users);return output_({ok:true,user:safeUser_(u)});}
case 'password':{if(!passwordValid_(String(a.current||''),u))fail_('Incorrect current password.');const pw=String(a.password||'');passwordPolicy_(pw);u.salt=random_();u.hash=passwordNew_(pw,u.salt);u.version++;writeUsers_(users);cache.remove('session:'+hash_(a.token));return output_({ok:true});}
default:fail_('Unknown action.','UNKNOWN_ACTION');}}catch(err){const service=err.code?null:mx752ServiceError_(err);if(coreService&&service)try{mx752PauseService_(service)}catch{}if(!err.code)console.log('MontX server failure: '+(service?.code||String(err.name||'Error')));return output_({ok:false,error:err.code?err.message:service?.message||'Server error. Check Apps Script execution logs.',code:err.code||service?.code||'SERVER'});}finally{userRequest_=false;userStateCache_=null;if(lock.hasLock())lock.releaseLock();}}

/* Company-specific Google Drive backups. Run the installer as the web app owner. */
const BACKUP_HANDLER='dailyMontXDriveBackup';
const BACKUP_ZONE='Asia/Kolkata';
function backupFolder_(){const p=props_(),id=p.getProperty('backupFolderId');if(id){const folder=DriveApp.getFolderById(id);if(folder.isTrashed())throw Error('Backup folder is in Trash. Restore it in Drive.');return folder;}const folder=DriveApp.createFolder('MontX Backups - '+p.getProperty('companyName')+' - '+p.getProperty('companyId'));p.setProperty('backupFolderId',folder.getId());return folder;}
function backupTriggers_(){return ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()===BACKUP_HANDLER);}
function backupStatus_(){const p=props_(),folderId=p.getProperty('backupFolderId');return {enabled:backupTriggers_().length>0,timezone:BACKUP_ZONE,folderUrl:folderId?'https://drive.google.com/drive/folders/'+folderId:'',lastSuccess:p.getProperty('backupLastSuccess')||'',lastFile:p.getProperty('backupLastFile')||'',lastRevision:p.getProperty('backupLastRevision')||'',lastError:p.getProperty('backupLastError')||'',lastAttempt:p.getProperty('backupLastAttempt')||''};}
// Preserve the same Drive file ID across manual and scheduled backups.
function backupTarget_(folder,p,companyId){
  const id=p.getProperty('backupFileId');
  if(id){
    const file=DriveApp.getFileById(id),parents=file.getParents();
    let inFolder=false;
    while(parents.hasNext())if(parents.next().getId()===folder.getId())inFolder=true;
    if(file.isTrashed()||!inFolder||file.getMimeType()!=='application/json')throw Error('Backup file was moved, trashed or changed. Restore the original JSON to the company backup folder.');
    return file;
  }
  // Migrate V3.1 by adopting its last successful file, without creating another copy.
  const previous=p.getProperty('backupLastFile');
  const filename=previous||('MontX_Backup_'+companyId+'.json');
  const matches=folder.getFilesByName(filename);
  let file=null;
  while(matches.hasNext()){
    const candidate=matches.next();
    if(candidate.isTrashed())continue;
    if(file)throw Error('Multiple backup files have the same name. Keep only the intended file with that name.');
    file=candidate;
  }
  if(file){
    if(file.getMimeType()!=='application/json')throw Error('Existing backup is not a JSON file.');
    return file;
  }
  if(previous)throw Error('Previous backup file is missing. Restore it to the company backup folder.');
  return null;
}
// Explicit admin-only independent download. No credentials, sessions or photo binary data.
function mx752BusinessExport_(){const p=props_(),s=data_(),backup={format:'montx-business-recovery-v1',version:1,companyId:p.getProperty('companyId'),companyName:p.getProperty('companyName'),exportedAt:new Date().toISOString(),revision:s.revision,data:s.data,accessPolicies:accessBackup_(readUsers_()),companyBranding:mx64ReadBranding_(),purchaseSettings:mx753PurchaseConfig_(),v7Events:mx7Rows_()};if(JSON.stringify(backup).length>8000000)fail_('Backup exceeds browser export limit. Download the private Drive backup file using your authorized owner account.','BACKUP_TOO_LARGE');return {ok:true,backup};}
function backupNow_(){
  const p=props_(),companyId=p.getProperty('companyId'),companyName=p.getProperty('companyName');
  if(!companyId||!companyName)fail_('Create your MontX company before enabling backups.');
  const now=new Date().toISOString();p.setProperty('backupLastAttempt',now);
  try{
    const s=data_(),folder=backupFolder_(),snapshot={app:'MontX Construction Management',format:'montx-backup',version:1,companyId,companyName,exportedAt:now,revision:s.revision,data:s.data,accessPolicies:accessBackup_(readUsers_()),companyBranding:mx64ReadBranding_(),purchaseSettings:mx753PurchaseConfig_(),v7Events:mx7Rows_()};
    const body=JSON.stringify(snapshot,null,2);
    let file=backupTarget_(folder,p,companyId);
    if(file)file.setContent(body);
    else file=folder.createFile('MontX_Backup_'+companyId+'.json',body,'application/json');
    const filename=file.getName();
    p.setProperties({backupFileId:file.getId(),backupLastSuccess:now,backupLastFile:filename,backupLastRevision:String(s.revision)});
    p.deleteProperty('backupLastError');return filename;
  }catch(err){
    p.setProperty('backupLastError','Drive backup failed. Check Apps Script Executions, authorization, file location, and Drive storage.');console.log(String(err));
    fail_('Drive backup failed. Check Apps Script Executions, authorization, file location, and Drive storage.','BACKUP');
  }
}
function enableBackups_(){const p=props_();if(!p.getProperty('companyName'))fail_('Create your MontX company first.');backupFolder_();const existing=backupTriggers_();if(!existing.length)ScriptApp.newTrigger(BACKUP_HANDLER).timeBased().atHour(2).everyDays(1).inTimezone(BACKUP_ZONE).create();else existing.slice(1).forEach(t=>ScriptApp.deleteTrigger(t));}
function disableBackups_(){backupTriggers_().forEach(t=>ScriptApp.deleteTrigger(t));}
function withBackupLock_(fn){const lock=LockService.getScriptLock();if(!lock.tryLock(25000))throw Error('Workspace busy. Retry backup.');try{return fn();}finally{lock.releaseLock();}}
function installMontXDriveBackup(){return withBackupLock_(()=>{enableBackups_();const file=backupNow_();console.log('Drive backup saved: '+file);return file;});}
function dailyMontXDriveBackup(){return withBackupLock_(()=>{if(mx752Pause_())return;return backupNow_();});}
function uninstallMontXDriveBackup(){return withBackupLock_(()=>disableBackups_());}

// V3.4 — equipment and daily contacts. Existing companies gain empty modules automatically.
function mxDate_(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;}
function mxMinutes_(s){if(typeof s!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(s))fail_('Invalid equipment time.');return Number(s.slice(0,2))*60+Number(s.slice(3));}
function mxCost_(type,rate,start,end,start2='',end2='',quantity=1){if(typeof rate!=='number'||!Number.isFinite(rate)||rate<0||rate>100000000)fail_('Invalid equipment rate.');if(type==='Tractor'){if(start||end||start2||end2)fail_('Tractor attendance is fixed daily, without hourly times.');if(!Number.isInteger(quantity)||quantity<1||quantity>10000)fail_('Invalid tractor count.');return {minutes:0,amount:Math.round(rate*quantity*100)/100};}if(quantity!==1)fail_('JCB quantity must be one.');if(type!=='JCB')fail_('Invalid equipment type.');const session=(a,b)=>{a=mxMinutes_(a);b=mxMinutes_(b);if(b<=a)fail_('End time must be after start time.');return [a,b]};const sessions=[session(start,end)];if(start2||end2){if(!start2||!end2)fail_('Enter both times for session 2.');const second=session(start2,end2);if(second[0]<sessions[0][1])fail_('Session 2 overlaps or precedes session 1.');sessions.push(second);}const minutes=sessions.reduce((n,[a,b])=>n+b-a-Math.max(0,Math.min(b,840)-Math.max(a,780)),0);if(minutes<=0)fail_('No billable work time.');return {minutes,amount:Math.round(minutes*rate/60*100)/100};}
function mxText_(v,n,optional){return typeof v==='string'&&v.length<=n&&(optional||v.trim().length>0);}
function mx74Mobile_(row,previous,key,restore){const before=(previous||[]).find(r=>String(r.id)===String(row.id));if(restore||!row[key]||before?.[key]===row[key])return;const n=String(row[key]).replace(/[\s()-]/g,'').replace(/^\+91/,'').replace(/^0091/,'');if(!/^[6-9]\d{9}$/.test(n))fail_('Invalid Indian mobile number. Use +91 and 10 digits starting 6–9.','INVALID');}
function validateNewModules_(d,old,restoring){
 const sites=new Set(d[MODULES[0]].map(x=>String(x.id))),parties=new Map(),unique=new Set();
 for(const p of d[MODULES[7]]){mx74Mobile_(p,old[MODULES[7]],'phone',restoring);const ids=p.siteIds===undefined?[p.siteId]:p.siteIds;const rates=[p.jcbRate,p.tractorRate];if(!Array.isArray(ids)||!ids.length||new Set(ids.map(String)).size!==ids.length||!ids.every(id=>sites.has(String(id)))||(p.siteIds!==undefined&&!ids.some(id=>String(id)===String(p.siteId)))||!mxText_(p.name,120,false)||!mxText_(p.phone,40,true)||!rates.some(x=>x!=null)||!rates.every(x=>x==null||(typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=100000000))||(p.status!==undefined&&!['Active','Inactive'].includes(p.status)))fail_('Invalid machinery vendor or site.');parties.set(String(p.id),p);}
 const vendors=new Map(d[MODULES[1]].map(x=>[String(x.id),x]));
 for(const v of vendors.values())for(const rate of [v.jcbRate,v.tractorRate])if(rate!=null&&(typeof rate!=='number'||!Number.isFinite(rate)||rate<0||rate>100000000))fail_('Invalid vendor equipment rate.');
 const prior=new Map(old[MODULES[8]].map(x=>[String(x.id),x])),groups=new Map();
 for(const a of d[MODULES[8]]){const was=prior.get(String(a.id)),vendor=!!a.vendorId,p=vendor?vendors.get(String(a.vendorId)):parties.get(String(a.partyId));const sameOwner=was&&String(was.vendorId||'')===String(a.vendorId||'')&&String(was.partyId||'')===String(a.partyId||'');const sameSite=sameOwner&&String(was.siteId)===String(a.siteId);
 if(!p||(vendor&&a.partyId)||!sites.has(String(a.siteId))||(!sameSite&&!restoring&&(!(p.siteIds||(vendor?[]:[p.siteId])).some(id=>String(id)===String(a.siteId))||p.status==='Inactive'))||!mxDate_(a.date)||!mxText_(a.notes,500,true)||!mxText_(a.machine,80,true))fail_('Invalid machinery attendance or vendor/site reference.');
 if(a.groupId!==undefined){if(!mxText_(a.groupId,100,false))fail_('Invalid equipment attendance group.');const g=groups.get(a.groupId)||{date:a.date,siteId:String(a.siteId),types:new Set()};if(g.date!==a.date||g.siteId!==String(a.siteId)||g.types.has(a.type))fail_('Combined attendance must share date and site and contain at most one entry of each equipment type.');g.types.add(a.type);groups.set(a.groupId,g);}
 const key=JSON.stringify([a.date,String(a.siteId),vendor?'vendor':'party',String(vendor?a.vendorId:a.partyId),a.type,a.machine.trim().toLowerCase()]);if(unique.has(key))fail_('Duplicate machinery attendance for the day. Use a different machine reference for another vehicle.');unique.add(key);
 const rate=sameOwner&&was.type===a.type?was.rate:(a.type==='JCB'?p.jcbRate:p.tractorRate);if(a.rate!==rate&&!restoring)fail_('Rate changed or is not configured. Refresh the vendor rate or preserve the original rate.');
 const c=mxCost_(a.type,a.rate,a.start,a.end,a.start2,a.end2,a.quantity===undefined?1:a.quantity);if(a.minutes!==c.minutes||Math.abs(a.amount-c.amount)>0.00001||typeof a.amount!=='number'||!Number.isFinite(a.amount))fail_('Incorrect machinery calculation.');}
 // Contacts support multiple sites while retaining the old single-site field for compatibility.
 for(const c of d[MODULES[9]]){
  mx74Mobile_(c,old[MODULES[9]],'phone',restoring);
  const ids=c.siteIds===undefined?(c.siteId?[c.siteId]:[]):c.siteIds;
  if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string'&&typeof id!=='number')||new Set(ids.map(String)).size!==ids.length||!ids.every(id=>sites.has(String(id)))||(c.siteId&&!ids.some(id=>String(id)===String(c.siteId)))||!mxDate_(c.date)||!mxText_(c.category,100,false)||!mxText_(c.name,120,false)||!mxText_(c.phone,40,true)||!mxText_(c.notes,500,true))fail_('Invalid daily contact or site.');
 }
 // Payment queue is a separate tracking register, not an accounting transaction.
 for(const q of d[MODULES[10]]){
  if(!mxText_(q.payee,120,false)||!mxText_(q.description,500,true)||!mxDate_(q.date)||!mxText_(q.siteId,120,true)||(q.siteId&&!sites.has(q.siteId))||!['unpaid','in_process','paid'].includes(q.status)||typeof q.amount!=='number'||!Number.isFinite(q.amount)||q.amount<=0||q.amount>1000000000||Math.abs(q.amount*100-Math.round(q.amount*100))>0.0001)fail_('Invalid payment queue entry or site.');
 }
}

// V3.12: Material Inward register. Default material types need no seed writes.
function validateInward_(d){
 const base=[{name:'Sand',unit:'Ton',variants:['River Sand','M-Sand','Other']},{name:'Kapachi',unit:'Ton',variants:['10 mm','20 mm','40 mm']},{name:'Steel',unit:'Ton',variants:['8 mm','10 mm','12 mm','16 mm','20 mm','25 mm','32 mm']},{name:'Cement',unit:'Bags',variants:['OPC','PPC','PSC']},{name:'Bricks',unit:'Nos.',variants:[]}];
 const norm=x=>String(x).trim().replace(/\s+/g,' ').toLowerCase(), types=new Map(base.map(t=>[norm(t.name),t])),sites=new Set(d[MODULES[0]].map(x=>String(x.id))),seen=new Set();
 for(const t of d[MODULES[11]]){if(!mxText_(t.name,80,false)||types.has(norm(t.name))||!['Ton','Kg','Bags','Nos.','m³'].includes(t.unit)||!Array.isArray(t.variants)||t.variants.length>50||!t.variants.every(v=>mxText_(v,100,false))||new Set(t.variants.map(norm)).size!==t.variants.length)fail_('Invalid or duplicate material type.');types.set(norm(t.name),t);}
 const qty=(v,u)=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=100000000&&(['Bags','Nos.'].includes(u)?Number.isInteger(v):Math.abs(v*1000-Math.round(v*1000))<0.0001);
 for(const r of d[MODULES[12]]){const t=types.get(norm(r.material));if(!t||r.material!==t.name||r.unit!==t.unit||!sites.has(String(r.siteId))||!mxDate_(r.date)||!mxText_(r.supplier,120,false)||!mxText_(r.vehicle,40,false)||!mxText_(r.challan,80,false)||!mxText_(r.remarks,500,true)||!mxText_(r.brand,100,true)||!qty(r.qty,r.unit))fail_('Invalid material delivery or site.');
  const key=JSON.stringify([r.material,norm(r.supplier),norm(r.challan),String(r.siteId)]);if(seen.has(key))fail_('Duplicate material challan.');seen.add(key);
  if(r.material==='Steel'){if(!Array.isArray(r.lines)||!r.lines.length||r.lines.length>t.variants.length||!r.lines.every(l=>l&&t.variants.includes(l.size)&&qty(l.qty,r.unit))||new Set(r.lines.map(l=>l.size)).size!==r.lines.length||Math.abs(r.lines.reduce((a,l)=>a+l.qty,0)-r.qty)>0.00001)fail_('Invalid steel sizes or weight.');}else if(r.lines!==undefined||!mxText_(r.variant,100,true)||(t.name==='Sand'?!mxText_(r.variant,100,false):t.variants.length?!t.variants.includes(r.variant):!!r.variant))fail_('Invalid material subtype.');
  if(r.gross!==undefined||r.tare!==undefined){if(r.unit!=='Ton'||r.material==='Steel'||typeof r.gross!=='number'||typeof r.tare!=='number'||!Number.isFinite(r.gross)||!Number.isFinite(r.tare)||r.tare<0||r.gross<=r.tare||Math.abs(Math.round((r.gross-r.tare)*1000)/1000-r.qty)>0.00001)fail_('Invalid vehicle weight.');}
 }
}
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
 for(const r of read('inward-deliveries'))if(validDate(r)&&norm(r.supplier)){const b=bill('supplier',norm(r.supplier),r.supplier,r.date.slice(0,7));for(const l of r.lines?.length?r.lines:[{size:r.variant,qty:r.qty,rate:r.rate}]){const rate=l.rate;add(b,r,[r.material==='Kapachi'&&l.size==='10 mm'?'Grit':r.material,r.material==='Kapachi'&&l.size==='10 mm'?'':l.size,r.brand,'Challan '+r.challan].filter(Boolean).join(' · '),validMoney(rate)&&validMoney(l.qty)?cents(l.qty*rate):null,`${l.qty} ${r.unit}`,rate??null);}}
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
const BILLING_KEY='montx-billing-events-v1';
function billingToday_(){return new Date(Date.now()+19800000).toISOString().slice(0,10);}
function billingRows_(d){return mxBilling(d,billingToday_());}
function validateBillingRates_(d,old,u,restore){
 const rate=r=>r===undefined||r===null||(typeof r==='number'&&Number.isFinite(r)&&r>=0&&r<=1000000000&&Math.abs(r*100-Math.round(r*100))<0.0001);
 const prev=new Map(old[MODULES[12]].map(r=>[String(r.id),r]));
 for(const r of d[MODULES[12]]){if(!rate(r.rate)||(r.lines||[]).some(l=>!rate(l.rate)))fail_('Invalid purchase rate.');if(r.lines&&r.rate!=null)fail_('Steel requires a separate rate per size.');if((r.lines||[{qty:r.qty,rate:r.rate}]).reduce((n,l)=>n+(l.rate==null?0:Math.round(l.qty*l.rate*100)),0)>100000000000)fail_('Purchase value exceeds ₹100 crore per delivery.');if(u.role===MANAGER){const p=prev.get(String(r.id)),oldRates=new Map((p?.lines||[]).map(l=>[l.size,l.rate??null]));const supplier=(d[SUPPLIER_KEY]||[]).find(s=>mxSupplierKey(s.name)===mxSupplierKey(r.supplier)),catalogRate=size=>mxSupplierRate(supplier,r.material,size,r.siteId,r.date);const validRate=(value,previous,expected)=>previous!=null?(value??null)===previous:(value??null)===null||(expected!==null&&value===expected);if(!validRate(r.rate,p?.rate,catalogRate(r.variant||''))||(r.lines||[]).some(l=>!validRate(l.rate,oldRates.get(l.size),catalogRate(l.size)))||p&&((p.rate!=null||(p.lines||[]).some(l=>l.rate!=null))&&(p.supplier!==r.supplier||p.material!==r.material||p.variant!==r.variant||p.brand!==r.brand||p.siteId!==r.siteId||p.date!==r.date)))fail_('Only Super Admin can change purchase rates or the identity of a priced delivery.','FORBIDDEN');}}
 if(restore)return;
 // Queue-linked salary transactions are immutable through the ordinary salary editor.
 const linked=old[MODULES[3]].filter(r=>r.billingOperation), next=new Map(d[MODULES[3]].map(r=>[String(r.id),r]));for(const r of linked)if(JSON.stringify(next.get(String(r.id)))!==JSON.stringify(r))fail_('Payment Queue salary transactions are locked.');
 const ids=new Set(linked.map(r=>String(r.id)));if(d[MODULES[3]].some(r=>r.billingOperation&&!ids.has(String(r.id))))fail_('Use Payment Queue to record linked salary payments.');
 // A settled closed bill cannot be silently changed/deleted. Also prevent reducing a partially paid non-labour bill below recorded payments.
 const after=new Map(billingRows_(d).map(b=>[b.id,b]));for(const b of billingRows_(old)){if(!b.paid)continue;const n=after.get(b.id);if(b.closed&&b.status==='paid'&&(!n||n.gross!==b.gross||n.missing||n.due>0||JSON.stringify(n.sites.map(s=>[s.id,s.gross]).sort())!==JSON.stringify(b.sites.map(s=>[s.id,s.gross]).sort())))fail_('A settled monthly bill is locked. Reconcile the payment before changing its source records.');if(b.kind!=='labour'&&(!n||n.sites.some(s=>s.paid>s.gross)||b.sites.some(s=>s.paid&&!n.sites.some(x=>x.id===s.id))))fail_('Cannot reduce or remove a bill below its recorded payments.');}
}
function validateBillingEvents_(d){
 const list=d[BILLING_KEY],byId=new Map(list.map(e=>[e.id,e])),reversed=new Set(),linked=d[MODULES[3]].filter(r=>r.billingOperation);const txByOp=new Map();for(const r of linked){const a=txByOp.get(r.billingOperation)||[];a.push(r);txByOp.set(r.billingOperation,a);}
 for(const e of list){if(!mxText_(e.id,100,false)||!mxText_(e.billId,500,false)||!mxDate_(e.date)||!['payment','approval','reversal'].includes(e.kind)||!mxText_(e.reference,200,true))fail_('Invalid billing event.');let key;try{key=JSON.parse(e.billId);}catch{fail_('Invalid bill identity.');}if(!Array.isArray(key)||key.length!==3||!['labour','supplier','machinery'].includes(key[0]))fail_('Invalid bill identity.');if(e.kind==='approval'){if(typeof e.approved!=='boolean')fail_('Invalid approval.');continue;}
 if(!['Cash','UPI','Bank Transfer','Cheque','Other'].includes(e.mode)||!Number.isSafeInteger(e.cents)||e.cents<=0||!Array.isArray(e.allocations)||!e.allocations.length||e.allocations.some(a=>!mxText_(a.siteId,120,true)||!Number.isSafeInteger(a.cents)||a.cents<=0)||new Set(e.allocations.map(a=>a.siteId)).size!==e.allocations.length||e.allocations.reduce((n,a)=>n+a.cents,0)!==e.cents)fail_('Invalid billing payment.');
 if(e.kind==='reversal'){const p=byId.get(e.reverses);if(!p||p.kind!=='payment'||p.billId!==e.billId||p.cents!==e.cents||p.mode!==e.mode||JSON.stringify(p.allocations)!==JSON.stringify(e.allocations)||reversed.has(p.id)||!e.reference.trim())fail_('Invalid or duplicate payment reversal.');reversed.add(p.id);}
 if(key[0]==='labour'){const tx=txByOp.get(e.id)||[],sign=e.kind==='reversal'?-1:1;if(tx.length!==e.allocations.length||e.allocations.some(a=>!tx.some(r=>String(r.vendorId)===String(key[1])&&String(r.siteId||'')===a.siteId&&r.billId===e.billId&&Math.round(r.amount*100)===sign*a.cents&&r.type==='payment'&&r.date===e.date&&!!r.billingReversal===(sign===-1))))fail_('Billing and salary records do not match. Restore both together.');}else if(txByOp.has(e.id))fail_('Unexpected salary link.');
 }for(const r of linked)if(!byId.has(r.billingOperation)||byId.get(r.billingOperation).kind==='approval')fail_('Missing linked payment event.');
}
// Net linked payments must have an existing source bill and not exceed its original site charge.
function billingIntegrity_(d){const bills=new Map(billingRows_(d).map(b=>[b.id,b])),net=new Map(),issues=[];for(const e of d[BILLING_KEY])if(e.kind==='payment'||e.kind==='reversal'){for(const a of e.allocations||[]){const k=JSON.stringify([e.billId,a.siteId]);net.set(k,(net.get(k)||0)+(e.kind==='payment'?1:-1)*a.cents);}}for(const [k,cents] of net){if(!cents)continue;const [id,site]=JSON.parse(k),b=bills.get(id),row=b?.sites.find(x=>x.id===site);if(cents<0||!row||cents>row.gross)issues.push({id,site,cents,message:'Linked net payments exceed or have lost their source bill/site. Review payment history before editing.'});}for(const b of bills.values()){for(const x of b.sites)if(x.paid<0||x.paid>x.gross)issues.push({id:b.id,site:x.id,cents:x.paid,message:'Bill allocation outside valid paid balance.'});if(!Number.isSafeInteger(b.gross)||!Number.isSafeInteger(b.paid)||!Number.isSafeInteger(b.due))issues.push({id:b.id,site:'',cents:0,message:'Bill amount exceeds exact integer precision.'});}return issues;}
function validateBillingIntegrity_(d,old,restore){const earlier=new Set(restore?[]:billingIntegrity_(old).map(x=>JSON.stringify(x)));for(const x of billingIntegrity_(d))if(!earlier.has(JSON.stringify(x)))fail_(x.message);}
function billingAction_(a,u){admin_(u);const s=data_();if(!mxText_(a.op,100,false))fail_('Invalid payment request ID.');const prior=s.data[BILLING_KEY].find(e=>e.id===a.op);if(prior){if(prior.billId!==a.billId||prior.kind!==a.kind||(a.kind==='payment'&&(prior.cents!==a.cents||prior.mode!==a.mode||prior.reference!==String(a.reference||'').trim()))||(a.kind==='approval'&&prior.approved!==a.approved)||(a.kind==='reversal'&&(prior.reverses!==a.reverses||prior.reference!==String(a.reference||'').trim())))fail_('Request ID already used.');return {ok:true,revision:s.revision,alreadyRecorded:true};}if(a.base!==s.revision)fail_('Workspace changed. Refresh before recording payment.','CONFLICT');const all=billingRows_(s.data),b=all.find(x=>x.id===a.billId);if(!b)fail_('Bill no longer exists. Refresh.');if(a.kind!=='reversal'&&(b.status==='paid'||b.missing||!b.due))fail_('This bill is settled or has missing rates.');const date=billingToday_(),reference=String(a.reference||'').trim();if(reference.length>200)fail_('Reference is too long.');const event={id:a.op,billId:b.id,kind:a.kind,date,reference,actor:u.id};if(a.kind==='reversal'){const original=s.data[BILLING_KEY].find(e=>e.id===a.reverses&&e.kind==='payment'&&e.billId===b.id);if(!original||s.data[BILLING_KEY].some(e=>e.kind==='reversal'&&e.reverses===original.id)||!reference)fail_('Select an unreversed payment and enter a correction reason.');Object.assign(event,{reverses:original.id,cents:original.cents,mode:original.mode,allocations:original.allocations});if(b.kind==='labour'){const vendor=s.data[MODULES[1]].find(v=>String(v.id)===b.party);if(!vendor)fail_('Vendor no longer exists.');for(const x of event.allocations){s.data[MODULES[3]].push({id:Utilities.getUuid(),date,type:'payment',vendorId:vendor.id,vendorName:b.name,siteId:x.siteId,siteName:s.data[MODULES[0]].find(v=>String(v.id)===x.siteId)?.name||'General / Office',amount:-x.cents/100,mode:event.mode,notes:'Reversal · '+reference,billingOperation:a.op,billId:b.id,billingReversal:true});}}}else if(a.kind==='approval'){if(typeof a.approved!=='boolean')fail_('Invalid approval.');event.approved=a.approved;}else if(a.kind==='payment'){if(!Number.isSafeInteger(a.cents)||a.cents<=0||a.cents>b.due)fail_('Enter a payment no larger than the balance.');if(all.some(x=>x.kind===b.kind&&x.party===b.party&&x.month<b.month&&(x.due||x.missing)))fail_('Settle older outstanding bills for this party first.');if(!['Cash','UPI','Bank Transfer','Cheque','Other'].includes(a.mode))fail_('Select a payment mode.');event.cents=a.cents;event.mode=a.mode;event.allocations=[];let left=a.cents;for(const x of b.sites.slice().sort((a,b)=>a.id.localeCompare(b.id))){const n=Math.min(left,x.due);if(!n)continue;event.allocations.push({siteId:x.id,cents:n});left-=n;if(b.kind==='labour'){const vendor=s.data[MODULES[1]].find(v=>String(v.id)===b.party);if(!vendor)fail_('Vendor no longer exists.');s.data[MODULES[3]].push({id:Utilities.getUuid(),date,type:'payment',vendorId:vendor.id,vendorName:b.name,siteId:x.id,siteName:x.name,amount:n/100,mode:a.mode,notes:'Payment Queue '+b.month+(reference?' · '+reference:''),billingOperation:a.op,billId:b.id});}}if(left)fail_('Could not allocate payment.');}else fail_('Invalid billing action.');s.data[BILLING_KEY].push(event);if(a.kind==='payment'){const updated=billingRows_(s.data).find(x=>x.id===b.id);if(!updated||updated.due!==b.due-a.cents)fail_('Payment allocation changed. Refresh and reconcile earlier balances.');}validateBillingEvents_(s.data);validateRows_(BILLING_KEY,s.data[BILLING_KEY]);refs_(s.data);s.revision++;writeData_(s,a.op);return {ok:true,revision:s.revision};}
/* Optional daily closed-month index; canonical bills are always calculated from source rows.
   The index has no accounting side effects and is overwritten, never appended. */
function rebuildMonthlyBilling_(){if(!props_().getProperty('companyName'))throw Error('Company is not initialized.');const bills=billingRows_(data_().data).filter(b=>b.closed);const rows=[['Bill ID','Month','Category','Party','Gross INR','Paid INR','Due INR','Status','Missing rates'],...bills.map(b=>['ID '+b.id,b.month,b.kind,'Party: '+b.name,b.gross/100,b.paid/100,b.due/100,b.status,b.missing])];writeGrid_(sheet_('MontX Monthly Bills'),rows);props_().setProperties({billingLastSuccess:new Date().toISOString(),billingLastRevision:String(currentRevision_())});return bills.length;}
function dailyMontXMonthlyBilling(){return withBackupLock_(()=>{if(mx752Pause_())return;return rebuildMonthlyBilling_();});}
function installMontXMonthlyBilling(){const count=dailyMontXMonthlyBilling();const ts=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='dailyMontXMonthlyBilling');if(!ts.length)ScriptApp.newTrigger('dailyMontXMonthlyBilling').timeBased().atHour(1).everyDays(1).inTimezone('Asia/Kolkata').create();else ts.slice(1).forEach(t=>ScriptApp.deleteTrigger(t));console.log('Monthly bill index enabled. '+count+' closed-month bills.');}

function mxSupplierKey(name){return String(name??'').trim().replace(/\s+/g,' ').toLowerCase();}
function mxSupplierRate(s,material,variant,siteId,date){if(!s||!s.active||s.siteIds.length&&!s.siteIds.includes(String(siteId)))return null;const eligible=s.rates.filter(r=>r.material===material&&r.variant===variant&&r.date<=date&&(!r.siteId||r.siteId===String(siteId)));eligible.sort((a,b)=>Number(!!b.siteId)-Number(!!a.siteId)||b.date.localeCompare(a.date));return eligible.length?eligible[0].rate:null;}
const SUPPLIER_KEY='montx-inward-suppliers-v1';
function validateSuppliers_(d,old,restore){
 const suppliers=d[SUPPLIER_KEY]||[], previous=old[SUPPLIER_KEY]||[], names=new Set(), sites=new Set(d[MODULES[0]].map(s=>String(s.id)));
 const types=new Map([{name:'Sand',variants:['River Sand','M-Sand','Other']},{name:'Kapachi',variants:['10 mm','20 mm','40 mm']},{name:'Steel',variants:['8 mm','10 mm','12 mm','16 mm','20 mm','25 mm','32 mm']},{name:'Cement',variants:['OPC','PPC','PSC']},{name:'Bricks',variants:[]},...d[MODULES[11]]].map(t=>[t.name,t]));
 for(const s of suppliers){mx74Mobile_(s,previous,'phone',restore);if(!mxText_(s.name,120,false)||names.has(mxSupplierKey(s.name))||!mxText_(s.phone,40,true)||!mxText_(s.location,150,true)||typeof s.active!=='boolean'||!Array.isArray(s.siteIds)||new Set(s.siteIds).size!==s.siteIds.length||s.siteIds.some(id=>typeof id!=='string'||!sites.has(id))||!Array.isArray(s.rates)||!s.rates.length||s.rates.length>250)fail_('Invalid or duplicate supplier.');names.add(mxSupplierKey(s.name));const seen=new Set();for(const r of s.rates){const t=types.get(r.material),key=JSON.stringify([r.material,r.variant,r.siteId,r.date]);if(!t||!(t.name==='Sand'?mxText_(r.variant,100,false):t.variants.length?t.variants.includes(r.variant):r.variant==='')||!mxDate_(r.date)||typeof r.siteId!=='string'||r.siteId&&!sites.has(r.siteId)||typeof r.rate!=='number'||!Number.isFinite(r.rate)||r.rate<0||r.rate>1e9||Math.abs(r.rate*100-Math.round(r.rate*100))>0.0001||seen.has(key))fail_('Invalid or duplicate supplier rate.');seen.add(key);}}
 if(!restore)for(const oldSupplier of previous){const next=suppliers.find(s=>s.id===oldSupplier.id);if(!next||next.name!==oldSupplier.name)fail_('Supplier names cannot be changed or deleted; deactivate instead to preserve payment history.');}
 const oldEntries=new Map((old[MODULES[12]]||[]).map(r=>[String(r.id),r]));
 if(!restore)for(const r of d[MODULES[12]]){const before=oldEntries.get(String(r.id)),s=suppliers.find(s=>mxSupplierKey(s.name)===mxSupplierKey(r.supplier));if(!s)continue;const same=before&&before.supplier===r.supplier&&before.material===r.material&&before.variant===r.variant&&before.siteId===r.siteId&&before.date===r.date;for(const line of r.lines||[{size:r.variant||'',rate:r.rate}]){if(same&&(!r.lines||before.lines?.some(l=>l.size===line.size)))continue;if(line.rate==null&&r.mx75Request&&r.mx75Signature&&s.active&&(!s.siteIds.length||s.siteIds.includes(String(r.siteId))))continue;if(line.rate==null||mxSupplierRate(s,r.material,line.size,r.siteId,r.date)===null)fail_('No active supplier rate for this material, site and delivery date.');}}
}

/* V4.0 optional labour capabilities, backward compatible with unflagged vendors. */
function validateLabourTypes_(d,old,restore){for(const v of d[MODULES[1]])mx74Mobile_(v,old[MODULES[1]],'mobile',restore);
 const vendors=new Map(d[MODULES[1]].map(v=>[String(v.id),v])), prior=new Map(old[MODULES[2]].map(r=>[String(r.id),r]));
 for(const v of vendors.values()){if(v.hasKarigar===undefined&&v.hasMajur===undefined)continue;if(typeof v.hasKarigar!=='boolean'||typeof v.hasMajur!=='boolean'||!(v.hasKarigar||v.hasMajur))fail_('Select at least one labour type.');for(const [flag,key] of [['hasKarigar','karigarRate'],['hasMajur','majurRate']])if(typeof v[key]!=='number'||!Number.isFinite(v[key])||v[key]<0||v[key]>1000000||(!v[flag]&&v[key]!==0))fail_('Invalid labour type rate.');}
 if(restore)return;
 for(const r of d[MODULES[2]]){const v=vendors.get(String(r.vendorId));if(!v)continue;const before=prior.get(String(r.id));for(const [type,flag] of [['karigar','hasKarigar'],['majur','hasMajur']])if(v[flag]===false&&(Number(r[type+'Count'])>0||Number(r[type+'Hours'])>0)){if(!(before&&String(before.vendorId)===String(r.vendorId)&&(Number(before[type+'Count'])>0||Number(before[type+'Hours'])>0)))fail_('Vendor does not offer '+type+' labour.');}}
}

/* V4.6: validate core business records before committing a revision.
 * Unchanged legacy records remain readable; System Health reports them.
 */
function coreNum_(v,min,max){return typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;}
function coreMoney_(v){return coreNum_(v,0,1e9)&&Math.abs(v*100-Math.round(v*100))<0.0001;}
function coreName_(v){return String(v??'').trim().replace(/\s+/g,' ').toLowerCase();}
function coreMap_(rows){return new Map(rows.map(r=>[String(r.id),r]));}
function coreIndices_(d){return [0,1,4].map(i=>coreMap_(d[MODULES[i]]));}
function coreRow_(i,r,old,d,restore,health,indices=coreIndices_(d),onIssue=null){
 const [sites,vendors,items]=indices,site=sites.get(String(r.siteId)),vendor=vendors.get(String(r.vendorId));
 const historical=old&&String(old.vendorId)===String(r.vendorId),sameSite=historical&&String(old.siteId)===String(r.siteId);
 const need=(ok,msg)=>{if(!ok){const m=msg+' (record '+String(r.id)+')';if(health&&onIssue)onIssue(m);else fail_(m);}return !!ok;};
 const active=s=>s&&(!s.status||s.status==='Active');
 if(i===0){need(mxText_(r.name,150,false),'Invalid site name');need(r.mapUrl===undefined||r.mapUrl===''||mx65Map_(r.mapUrl),'Invalid Google Maps link');need(r.status===undefined||['Active','Paused','Inactive','Completed','On Hold'].includes(r.status),'Invalid site status');}
 if(i===1){need(mxText_(r.name,150,false),'Invalid vendor name');need(Array.isArray(r.siteIds)&&new Set(r.siteIds.map(String)).size===r.siteIds.length&&r.siteIds.every(x=>sites.has(String(x))),'Invalid vendor sites');need(r.status===undefined||['Active','Inactive'].includes(r.status),'Invalid vendor status');for(const t of ['karigar','majur'])need(coreMoney_(r[t+'Rate']??0)&&Number(r[t+'Rate']??0)<=1e6,'Invalid labour rate');}
 if(i===2){need(mxDate_(r.date)&&site&&vendor,'Invalid attendance date, site or vendor');if(!restore&&!health&&!sameSite)need(active(site)&&vendor.status!=='Inactive'&&(vendor.siteIds||[]).some(x=>String(x)===String(r.siteId)),'Select an active vendor assigned to an active site');let total=0,worked=0;
  if(old?.shiftBreakdown&&!restore&&!health)need(r.calculationVersion===3&&r.shiftBreakdown,'Use V6.5 to edit mixed attendance');
  if(r.shiftBreakdown!==undefined||r.calculationVersion===3){need(r.calculationVersion===3&&r.shiftBreakdown&&typeof r.shiftBreakdown==='object'&&Object.keys(r.shiftBreakdown).length===2,'Invalid mixed attendance');for(const t of ['karigar','majur']){const g=r.shiftBreakdown?.[t];if(!need(g&&Array.isArray(g.counts)&&g.counts.length===4&&g.counts.every(n=>coreNum_(n,0,10000)&&Number.isInteger(n*2))&&typeof g.hourlyEnabled==='boolean'&&coreNum_(g.hourlyWorkers,0,10000)&&Number.isInteger(g.hourlyWorkers)&&coreNum_(g.hoursPerWorker,0,24)&&Number.isInteger(g.hoursPerWorker*2)&&coreNum_(g.legacyCount,0,10000)&&Number.isInteger(g.legacyCount*2)&&coreNum_(g.legacyShift,.25,4)&&coreNum_(g.legacyHours,0,100000)&&Number.isInteger(g.legacyHours*4),'Invalid mixed shift breakdown'))continue;need(g.hourlyEnabled?(g.hourlyWorkers>0&&g.hoursPerWorker>0):(!g.hourlyWorkers&&!g.hoursPerWorker),'Invalid hourly work');if(!restore&&!health&&(g.legacyCount||g.legacyHours)){const prior=old?.shiftBreakdown?.[t];need(historical&&g.legacyCount<=(prior?.legacyCount??old?.[t+'Count']??0)&&g.legacyHours<=(prior?.legacyHours??old?.[t+'Hours']??0)&&(!g.legacyCount||g.legacyShift===(prior?.legacyShift??old?.[t+'Shift']??1)),'Legacy attendance values cannot be increased');}const count=g.counts.reduce((a,b)=>a+b,0)+g.legacyCount,days=g.counts.reduce((a,b,i)=>a+b*[1,.5,1.5,2][i],0)+g.legacyCount*g.legacyShift,hours=g.legacyHours+(g.hourlyEnabled?g.hourlyWorkers*g.hoursPerWorker:0);need(r[t+'Count']===count&&Math.abs((r[t+'Shift']??1)-(count?days/count:1))<1e-9&&r[t+'Hours']===hours,'Mixed shift aggregates do not match');}}
  for(const t of ['karigar','majur']){const count=r[t+'Count'],hours=r[t+'Hours']??0,shift=r[t+'Shift']??1,rate=r[t+'Rate'];need(coreNum_(count,0,10000)&&Math.abs(count*2-Math.round(count*2))<1e-7,'Invalid '+t+' count');need(coreNum_(hours,0,100000)&&Math.abs(hours*4-Math.round(hours*4))<1e-7,'Invalid '+t+' overtime');need(coreNum_(shift,0.25,4),'Invalid '+t+' shift');need(coreMoney_(rate)&&rate<=1e6,'Missing or invalid '+t+' rate snapshot');if(!restore&&!health){const expected=historical&&old[t+'Rate']!=null?old[t+'Rate']:Number(vendor[t+'Rate']??0);need(rate===expected,'Attendance rate snapshot cannot be changed');}const amount=count*shift*rate+hours*rate/9;need(r[t+'Amount']===undefined||coreNum_(r[t+'Amount'],0,1e10)&&Math.round(r[t+'Amount']*100)===Math.round(amount*100),'Incorrect '+t+' amount');total+=amount;worked+=count+hours;}
  need(worked>0,'Enter at least one worker or overtime');need(coreNum_(r.amount,0,1e10)&&Math.round(r.amount*100)===Math.round(total*100),'Incorrect attendance amount');
 }
 if(i===3){need(mxDate_(r.date)&&vendor&&(!r.siteId||site)&&['withdrawal','payment'].includes(r.type),'Invalid salary transaction');if(r.billingReversal===true&&r.billingOperation){need(coreMoney_(-r.amount)&&r.amount<0,'Invalid linked salary reversal');}else{need(coreMoney_(r.amount)&&r.amount>0&&!r.billingReversal,'Salary payment must be positive');}}
 if(i===4){need(mxText_(r.name,150,false)&&mxText_(r.unit,40,false)&&coreNum_(r.min??0,0,1e9),'Invalid stock material');if(!restore&&!health&&old&&old.unit!==r.unit&&d[MODULES[5]].some(x=>String(x.itemId)===String(r.id)))fail_('Material unit is locked after stock movements. Create a new material for another unit.');}
 if(i===5){need(mxDate_(r.date)&&items.has(String(r.itemId))&&coreNum_(r.qty,0.0001,1e7)&&Math.abs(r.qty*10000-Math.round(r.qty*10000))<0.001,'Invalid stock movement date, material or quantity');const f=r.fromId||'',t=r.toId||'',loc=x=>x==='godown'||sites.has(String(x));need((r.type==='receipt'&&!f&&loc(t))||(r.type==='issue'&&loc(f)&&!t)||(r.type==='transfer'&&loc(f)&&loc(t)&&f!==t)||(r.type==='adjustment'&&((!f&&loc(t))||(loc(f)&&!t))&&mxText_(r.notes,1000,false)),'Invalid stock movement locations or type');}
 if(i===6){need(mxDate_(r.date)&&['income','expense'].includes(r.type)&&(!r.siteId||site)&&coreMoney_(r.amount)&&r.amount>0,'Invalid income or expense amount/date/site');need(mxText_(r.category,150,false)&&mxText_(r.description,1000,false),'Enter expense category and description');if(r.category==='Office Transfer')need(r.type==='income'&&!!site,'Office transfer requires a receiving site.');}
}
function coreDuplicateKeys_(i,r){if([0,1,4,7].includes(i))return coreName_(r.name);if(i===2)return JSON.stringify([r.date,String(r.siteId),String(r.vendorId)]);return '';}
function coreDuplicates_(d){const result=[];for(const i of [0,1,2,4,7]){const groups=new Map();for(const r of d[MODULES[i]]){const k=coreDuplicateKeys_(i,r);if(!k)continue;const ids=groups.get(k)||[];ids.push(String(r.id));groups.set(k,ids);}for(const [k,ids] of groups)if(ids.length>1)result.push({i,key:k,ids});}return result;}
// Daily closing balances (within a day, receipt and issue order is not inferred).
function coreStock_(d){const days=new Map();for(const r of d[MODULES[5]]){if(!mxDate_(r.date)||!coreNum_(r.qty,0.0001,1e7))continue;for(const [loc,sign] of [[r.fromId,-1],[r.toId,1]]){if(!loc)continue;const k=JSON.stringify([String(r.itemId),String(loc)]),m=days.get(k)||new Map();const point=r.date+'|'+(Number.isSafeInteger(r.stockSeq)&&r.stockSeq>0?String(r.stockSeq).padStart(16,'0'):'0000000000000000');m.set(point,(m.get(point)||0)+sign*Math.round(r.qty*10000));days.set(k,m);}}return days;}
function coreStockIssues_(d,old){const next=coreStock_(d),prev=old?coreStock_(old):new Map(),issues=[];for(const k of new Set([...next.keys(),...prev.keys()])){const a=next.get(k)||new Map(),b=prev.get(k)||new Map();let current=0,before=0;for(const day of [...new Set([...a.keys(),...b.keys()])].sort()){current+=a.get(day)||0;before+=b.get(day)||0;if(current<Math.min(0,before)){const [item,location]=JSON.parse(k);issues.push({item,location,day:day.split('|')[0],sequence:Number(day.split('|')[1]),qty:current/10000});}}}return issues;}
function validateCore_(d,old,restore,u){
 if(u&&u.role!==ADMIN){const prior=coreMap_(old[MODULES[1]]);for(const v of d[MODULES[1]]){const was=prior.get(String(v.id));for(const k of ['jcbRate','tractorRate'])if((v[k]??null)!==(was?.[k]??null))fail_('Only Super Admin can change machinery rates.','FORBIDDEN');}}
 // Accept a V4.6-shaped unchanged row while preserving the server-owned order.
 if(!restore){const priorStock=coreMap_(old[MODULES[5]]);for(const r of d[MODULES[5]]){const prev=priorStock.get(String(r.id));if(prev&&r.stockSeq===undefined&&prev.stockSeq!==undefined)r.stockSeq=prev.stockSeq;}}
 const indices=coreIndices_(d);for(let i=0;i<=6;i++){const prior=coreMap_(old[MODULES[i]]);for(const r of d[MODULES[i]]){const was=prior.get(String(r.id));if(!restore&&was&&accessEq_(was,r))continue;coreRow_(i,r,was,d,restore,false,indices);}}
 const priorDup=coreDuplicates_(old);for(const g of coreDuplicates_(d)){const was=priorDup.find(x=>x.i===g.i&&x.key===g.key);if(restore||!was||g.ids.some(id=>!was.ids.includes(id)))fail_(g.i===2?'Duplicate labour attendance for this date, vendor and site. Edit the existing entry.':'Duplicate name in '+MODULES[g.i]);}
 if(!restore){const oldItems=coreMap_(old[MODULES[4]]);for(const r of d[MODULES[4]]){const was=oldItems.get(String(r.id));if(was&&was.unit!==r.unit&&old[MODULES[5]].some(x=>String(x.itemId)===String(r.id)))fail_('Material unit is locked after stock movements.');}const next=coreMap_(d[MODULES[5]]);for(const r of old[MODULES[5]])if(!next.has(String(r.id))||!accessEq_(r,next.get(String(r.id))))fail_('Stock movement history is immutable. Use stock adjustment to correct it.');}
 // Server-owned sequence numbers for new stock movements. Legacy rows lack a sequence;
 // their daily closing balance is the baseline because their actual intraday order is unknown.
 const moves=d[MODULES[5]],oldMoves=coreMap_(old[MODULES[5]]);let seq=old[MODULES[5]].reduce((n,r)=>Math.max(n,Number.isSafeInteger(r.stockSeq)?r.stockSeq:0),0);const used=new Set();
 if(!restore){for(const r of moves)if(!oldMoves.has(String(r.id))){if(r.stockSeq!==undefined)fail_('Stock order is assigned by the server.');if(seq>=Number.MAX_SAFE_INTEGER-1)fail_('Stock sequence exhausted.');r.stockSeq=++seq;}}
 for(const r of moves)if(r.stockSeq!==undefined){if(!Number.isSafeInteger(r.stockSeq)||r.stockSeq<=0||used.has(r.stockSeq))fail_('Invalid or duplicate stock sequence.');used.add(r.stockSeq);}
 const deficits=coreStockIssues_(d,restore?null:old);if(deficits.length){const x=deficits[0];fail_('Insufficient stock on '+x.day+' at '+x.location+' for material '+x.item+'.');}
}
function systemHealth_(args={}){const s=data_(),d=s.data,issues=[],counts={},indices=coreIndices_(d);if(args.revision!==undefined&&args.revision!==s.revision)fail_('Database changed. Run the system check again.','CONFLICT');const offset=Number.isSafeInteger(args.offset)&&args.offset>=0?args.offset:0,limit=Number.isSafeInteger(args.limit)?Math.max(1,Math.min(args.limit,500)):250;let total=0;const add=(module,id,message)=>{const index=total++;if(index>=offset&&issues.length<limit)issues.push({module,id:String(id||''),message:String(message)});};for(let i=0;i<MODULES.length;i++){const k=MODULES[i];counts[k]=d[k].length;try{validateRows_(k,d[k]);}catch(e){add(k,'',e.message);}if(i<=6)for(const r of d[k])try{coreRow_(i,r,null,d,true,true,indices,message=>add(k,r.id,message));}catch(e){add(k,r.id,e.message);}}
 // Isolate individual records only if a bulk validator fails (avoids quadratic work on healthy data).
 let equipmentBad=false,inwardBad=false;try{validateNewModules_(d,d,true);}catch(e){equipmentBad=true;}try{validateInward_(d);validateBillingRates_(d,d,{role:ADMIN},true);}catch(e){inwardBad=true;}
 for(const i of [8,9,10,12])if(i===12?inwardBad:equipmentBad)for(const r of d[MODULES[i]]){const one={...d,[MODULES[8]]:[],[MODULES[9]]:[],[MODULES[10]]:[],[MODULES[12]]:[],[MODULES[i]]:[r]};try{if(i===12){validateInward_(one);validateBillingRates_(one,one,{role:ADMIN},true);}else validateNewModules_(one,one,true);}catch(e){add(MODULES[i],r.id,e.message);}}
 for(const g of coreDuplicates_(d))add(MODULES[g.i],g.ids.join(', '),'Duplicate name or attendance identity.');for(const x of coreStockIssues_(d,null))add(MODULES[5],x.item,'Negative closing stock at '+x.location+' on '+x.day+' ('+x.qty+').');
 for(const [name,fn] of [['References',()=>refs_(d)],['Machinery / contacts / manual queue',()=>validateNewModules_(d,d,true)],['Labour types',()=>validateLabourTypes_(d,d,true)],['Material inward',()=>validateInward_(d)],['Suppliers',()=>validateSuppliers_(d,d,true)],['Billing rates',()=>validateBillingRates_(d,d,{role:ADMIN},true)],['Payment ledger',()=>validateBillingEvents_(d)]])try{fn();}catch(e){add(name,'',e.message);}
 try{for(const x of billingIntegrity_(d))add('Payment ledger',x.id,x.message+' Site: '+x.site);}catch(e){add('Payment ledger','','Reconciliation could not finish: '+e.message);}
 let missing=null;try{missing=billingRows_(d).reduce((n,b)=>n+b.missing,0);}catch(e){add('Billing','','Could not calculate bills: '+e.message);}let backup=null,trigger=null;try{backup=backupStatus_();trigger=ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='dailyMontXMonthlyBilling');}catch(e){add('Automation','','Could not read trigger status: '+e.message);}return {ok:true,revision:s.revision,checkedAt:new Date().toISOString(),counts,issueCount:total,issues,offset,nextOffset:offset+issues.length<total?offset+issues.length:null,storage:recordHead_()?'Verified committed bank':'Legacy storage (upgrades on next save)',missingRates:missing,backup,billingTrigger:trigger,billingLastSuccess:props_().getProperty('billingLastSuccess')||'',billingLastRevision:props_().getProperty('billingLastRevision')||''};}

/* Separate, explicit permission recovery. Never creates accounts or changes account roles/passwords. */
function accessBackup_(users){return {format:'montx-access-backup',version:1,companyId:props_().getProperty('companyId'),exportedAt:new Date().toISOString(),roles:{site_manager:accessRole_(MANAGER),viewer:accessRole_(VIEWER)},overrides:users.filter(u=>u.role!==ADMIN).map(u=>({id:u.id,role:u.role,policy:u.accessOverride||null}))};}
function accessRestore_(a,users){const p=props_(),b=a.backup;if(String(a.version)!==accessVersion_())fail_('Permissions changed. Reload settings.','CONFLICT');if(!b||b.format!=='montx-access-backup'||b.version!==1||b.companyId!==p.getProperty('companyId')||!b.roles||!Array.isArray(b.overrides))fail_('Invalid or different-company permission backup.');const sites=new Set(data_().data[MODULES[0]].map(x=>String(x.id))),roles={};for(const role of [MANAGER,VIEWER]){roles[role]=accessNormalize_(b.roles[role],role,sites);if(JSON.stringify(roles[role]).length>8000)fail_('Too many role site assignments.');}const ids=new Set(),patch=new Map();let skipped=0;for(const o of b.overrides){if(!o||!mxText_(o.id,120,false)||ids.has(o.id)||![MANAGER,VIEWER].includes(o.role))fail_('Invalid permission backup account record.');ids.add(o.id);const u=users.find(x=>x.id===o.id&&x.role===o.role);if(!u){skipped++;continue;}patch.set(o.id,o.policy===null?null:accessNormalize_(o.policy,u.role,sites));}for(const u of users){if(u.role===ADMIN)continue;if(patch.has(u.id)){const q=patch.get(u.id);if(q===null)delete u.accessOverride;else u.accessOverride=q;}u.version++;}writeUsers_(users,{roles,version:Utilities.getUuid()});return {ok:true,restored:patch.size,skipped,settings:accessReadAdmin_(users)};}

/** Owner-only manual inspection. Reports bank metadata, never credentials or business records. */
function inspectMontXRecordBanks(){return withBackupLock_(()=>{const h=recordHead_(),result={active:h?.bank||'legacy',revision:h?.revision??currentRevision_(),banks:{}};const ss=SpreadsheetApp.openById(props_().getProperty('spreadsheetId'));for(const bank of ['A','B']){const sh=ss.getSheetByName('MontX Records '+bank);if(!sh)continue;try{const snap=readRecords_(sh,true),digest=recordDigest_(snap);result.banks[bank]={revision:snap.revision,digest,verifiedAgainstActiveCommit:!!h&&h.bank===bank&&h.digest===digest&&h.revision===snap.revision,verifiedPrevious:!!h?.previous&&h.previous.bank===bank&&h.previous.digest===digest&&h.previous.revision===snap.revision};}catch(e){result.banks[bank]={error:'Unreadable bank'};}}console.log(JSON.stringify(result));return result;});}

/* V6.2 private owner menu. All setup secrets stay in company script properties. */
function onOpen(){SpreadsheetApp.getUi().createMenu('MontX')
 .addItem('Initialize MontX','initializeMontX').addItem('Get Secure Code','montxGetSecureCode').addItem('Get Web App URL','montxGetWebAppUrl')
 .addSeparator().addItem('Regenerate Secure Code','montxRegenerateCode').addSeparator()
 .addItem('Create backup now','montxMenuBackup').addItem('Enable daily backup','montxMenuEnableBackup').addItem('Install / refresh monthly billing','montxMenuBilling')
 .addItem('Approve recovery device (owner)','mx761OwnerApproveDevice').addItem('System Health','montxMenuHealth').addSeparator().addItem('Installation guide','montxMenuGuide').addToUi();}
function mx62Owner_(){const ss=SpreadsheetApp.getActiveSpreadsheet();if(!ss)throw Error('Open the company spreadsheet.');const owner=ss.getOwner(),email=String(Session.getEffectiveUser().getEmail()||'').toLowerCase();if(!owner||!email||email!==String(owner.getEmail()||'').toLowerCase())throw Error('Only the owner of a personal Google Drive spreadsheet may use this menu.');return ss;}
function mx62Binding_(){const p=props_(),sid=p.getProperty('spreadsheetId');if(!sid||sid===MONTX_TEMPLATE_SOURCE_ID)fail_('Use a private company copy.','FORBIDDEN');const bound=p.getProperty('mx62ScriptId');if(bound&&bound!==ScriptApp.getScriptId())fail_('This script belongs to a different company.','FORBIDDEN');if(p.getProperty('mx62State')==='pending'&&!bound)fail_('Incomplete binding. Initialize from the sheet menu.','INTEGRITY');}
function mx62OwnerBound_(){const ss=mx62Owner_();mx62Binding_();if(props_().getProperty('spreadsheetId')!==ss.getId())throw Error('Wrong company sheet.');return ss;}
function mx62Issue_(){const p=props_(),code=random_();p.setProperties({setupSecret:code,mx62Expires:String(Date.now()+MX62_TTL),mx62Attempts:'0',mx62BlockedUntil:'0'});return code;}
function mx62Initialize_(){const ss=mx62Owner_(),p=props_(),id=ss.getId();if(id===MONTX_TEMPLATE_SOURCE_ID)throw Error('This is the original blank template. Make a private copy.');if(MONTX_TEMPLATE_SOURCE_ID&&!/^[A-Za-z0-9_-]{15,150}$/.test(MONTX_TEMPLATE_SOURCE_ID))throw Error('Invalid publisher template ID.');
 if(p.getProperty('companyId')){mx62OwnerBound_();if(p.getProperty('companyName')&&p.getProperty('mx62State')!=='pending')throw Error('Company already registered. Use MontX sign in; do not initialize again.');if(!p.getProperty('pepper'))throw Error('Existing configuration incomplete. Contact support.');if(p.getProperty('mx62State')==='pending')return mx62CurrentCode_();p.setProperties({mx62ScriptId:ScriptApp.getScriptId(),mx62State:'pending'});return mx62Issue_();}
 if(p.getProperty('spreadsheetId')||p.getProperty('companyName')||p.getProperty('userHeadV47')||p.getProperty('recordHeadV47')||ss.getSheets().some(sh=>/^MontX (Users|Records|Monthly Bills)/.test(sh.getName())))throw Error('Existing data detected. Do not initialize over it.');
 p.setProperties({companyId:Utilities.getUuid(),spreadsheetId:id,pepper:random_(),mx62ScriptId:ScriptApp.getScriptId(),mx62State:'pending'});return mx62Issue_();}
function mx62CurrentCode_(){const p=props_();if(p.getProperty('mx62State')!=='pending')throw Error('No pending setup. Already registered companies use sign in.');const code=p.getProperty('setupSecret');if(!code||Number(p.getProperty('mx62Expires'))<=Date.now())throw Error('Setup code expired or missing. Choose MontX → Regenerate Secure Code.');return code;}
function mx62Verify_(a){const p=props_();if(p.getProperty('mx62State')!=='pending')fail_('No pending setup. Initialize from the sheet menu, or sign in if registered.','SETUP_STATE');if(Number(p.getProperty('mx62BlockedUntil')||0)>Date.now())fail_('Too many incorrect codes. Wait 15 minutes or regenerate from the owner menu.','RATE_LIMIT');const code=p.getProperty('setupSecret');if(!code||Number(p.getProperty('mx62Expires'))<=Date.now())fail_('Setup code expired. Regenerate from the owner menu.','SETUP_EXPIRED');const supplied=typeof a.setupCode==='string'?a.setupCode:'';if(!/^[a-f0-9]{64}$/.test(supplied)||!constantEq_(supplied,code)){const n=Number(p.getProperty('mx62Attempts')||0)+1;p.setProperty('mx62Attempts',String(n));if(n>=5)p.setProperties({mx62BlockedUntil:String(Date.now()+15*60000),mx62Attempts:'0'});fail_('Invalid secure setup code.','FORBIDDEN');}p.setProperty('mx62Attempts','0');}
function mx62Setup_(a){const p=props_();mx62Verify_(a);const c=credentials_(a),name=String(a.companyName||'').trim(),prior=p.getProperty('mx62PendingName')||p.getProperty('companyName');if(!name||name.length>120)fail_('Enter a company name.');if(prior&&prior!==name)fail_('Retry with the original company name.','FORBIDDEN');const owner=SpreadsheetApp.openById(p.getProperty('spreadsheetId')).getOwner(),email=String(Session.getEffectiveUser().getEmail()||'').toLowerCase();if(!owner||!email||email!==String(owner.getEmail()||'').toLowerCase())fail_('Deploy as the company spreadsheet owner (Execute as Me).','FORBIDDEN');
 const users=readUsers_();if(users.length){if(users.length!==1||users[0].role!==ADMIN||users[0].username!==c.username||users[0].name!==c.name||!passwordValid_(c.password,users[0]))fail_('Setup was interrupted. Retry with the original administrator details.','FORBIDDEN');}else{if(p.getProperty('companyName'))fail_('Existing administrator is missing.','INTEGRITY');p.setProperty('mx62PendingName',name);writeUsers_([newUser_(a,ADMIN)]);}
 p.setProperty('companyName',name);if(!recordHead_())writeData_(data_(),'secure-setup-v62');
 enableBackups_();backupNow_();rebuildMonthlyBilling_();const ts=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='dailyMontXMonthlyBilling');if(!ts.length)ScriptApp.newTrigger('dailyMontXMonthlyBilling').timeBased().atHour(1).everyDays(1).inTimezone(BACKUP_ZONE).create();else ts.slice(1).forEach(t=>ScriptApp.deleteTrigger(t));
 const h=systemHealth_({limit:1});if(h.issueCount||!h.backup?.enabled||!h.backup?.lastSuccess||!h.billingTrigger||!h.billingLastSuccess)fail_('Setup checks incomplete. Retry with the same details.','INTEGRITY');
 p.setProperty('mx62State','complete');for(const k of ['setupSecret','mx62Expires','mx62PendingName','mx62Attempts','mx62BlockedUntil'])p.deleteProperty(k);return {ok:true,companyId:p.getProperty('companyId'),companyName:name,complete:true};}
function mx62CopyDialog_(title,value,description){const esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');const html=HtmlService.createHtmlOutput('<div style="font:14px Arial;padding:16px;color:#25282d"><h2>'+esc(title)+'</h2><p>'+esc(description)+'</p><input id="mxvalue" readonly style="box-sizing:border-box;width:100%;padding:12px;font:14px monospace" value="'+esc(value)+'"><p><button style="padding:10px" onclick="var e=document.getElementById(&quot;mxvalue&quot;);e.focus();e.select();try{document.execCommand(&quot;copy&quot;)}catch(x){}">Select / copy</button></p><p>If copying is blocked, select the value and press Ctrl+C.</p></div>').setWidth(520).setHeight(245);SpreadsheetApp.getUi().showModalDialog(html,'MontX V6.2');}
function mx62CodeDialog_(code){mx62CopyDialog_('Secure setup code',code,'Keep private. Expires after 24 hours; becomes invalid after successful registration.');}
function montxGetSecureCode(){const code=withBackupLock_(()=>{mx62OwnerBound_();return mx62CurrentCode_();});mx62CodeDialog_(code);}
function montxRegenerateCode(){const code=withBackupLock_(()=>{mx62OwnerBound_();if(props_().getProperty('mx62State')!=='pending')throw Error('Registered companies cannot generate new setup codes.');return mx62Issue_();});mx62CodeDialog_(code);}
function montxGetWebAppUrl(){mx62OwnerBound_();const url=ScriptApp.getService().getUrl()||'';if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url))return SpreadsheetApp.getUi().alert('Deploy first. Copy the /exec URL from Deploy → Manage deployments.');mx62CopyDialog_('Web app URL',url,'Use this URL and your separate secure code on the MontX signup page. If multiple deployments exist, copy the intended URL from Manage deployments.');}
function mx62RegisteredOwner_(){mx62OwnerBound_();if(!props_().getProperty('companyName')||props_().getProperty('mx62State')==='pending')throw Error('Finish company signup first.');}
function montxMenuBackup(){mx62RegisteredOwner_();const f=withBackupLock_(backupNow_);SpreadsheetApp.getUi().alert('Backup saved: '+f);}
function montxMenuEnableBackup(){mx62RegisteredOwner_();withBackupLock_(()=>{enableBackups_();backupNow_();});SpreadsheetApp.getUi().alert('Daily backup enabled.');}
function montxMenuBilling(){mx62RegisteredOwner_();installMontXMonthlyBilling();SpreadsheetApp.getUi().alert('Monthly billing index refreshed and daily trigger installed.');}
function montxMenuHealth(){mx62RegisteredOwner_();const h=withBackupLock_(()=>{const paused=mx752Pause_();if(paused?.code==='QUOTA')mx752AssertService_();const result=systemHealth_({limit:10});if(paused?.code==='POLICY_RESTRICTED'){readUsers_();mx7Rows_();props_().deleteProperty('mx752ServicePause');}return result;});SpreadsheetApp.getUi().alert('System Health\nRevision: '+h.revision+'\nIssues: '+h.issueCount+'\nBackup: '+(h.backup?.enabled?'Enabled':'Not enabled')+'\nBilling: '+(h.billingTrigger?'Enabled':'Not enabled')+'\nOpen MontX Data for full report.');}
function montxMenuGuide(){SpreadsheetApp.getUi().alert('V6.2 setup: Make a private copy (or install in a new sheet). MontX → Initialize MontX. Copy secure code. Extensions → Apps Script → Deploy → New deployment → Web app. Execute as Me, access Anyone if permitted. Copy /exec URL. Open external MontX signup, enter URL and code, verify, then create administrator. Keep the sheet private.');}

/* V6.4 optional company profile. Separate verified commit; no financial schema change. */
function mx64ReadBranding_(){
 const p=props_(),raw=p.getProperty('mx64BrandingHead');if(!raw)return {version:'0',legalName:p.getProperty('companyName')||'',address:'',phone:'',email:'',gstin:'',registration:'unregistered',state:'',bank:'',terms:'',logo:''};
 const h=JSON.parse(raw);if(!['A','B'].includes(h.bank)||!/^\w[\w-]{0,100}$/.test(h.version)||!/^[a-f0-9]{64}$/.test(h.digest))fail_('Company branding commit is invalid.','INTEGRITY');
 const sh=SpreadsheetApp.openById(p.getProperty('spreadsheetId')).getSheetByName('MontX Branding '+h.bank);if(!sh)fail_('Company branding record missing.','INTEGRITY');const text=String(sh.getRange(1,1,1,1).getValues()[0][0]);if(hash_(text)!==h.digest)fail_('Company branding checksum mismatch.','INTEGRITY');const b=JSON.parse(text);if(b.version!==h.version)fail_('Company branding version mismatch.','INTEGRITY');return b;
}
function mx64NormalizeBranding_(input){
 if(!input||typeof input!=='object'||Array.isArray(input))fail_('Invalid company branding.');
 const limits={legalName:120,address:500,phone:40,email:120,gstin:15,state:80,bank:500,terms:500,logo:36000},b={};
 Object.keys(limits).forEach(k=>{const value=input[k]??'';if(typeof value!=='string'||value.length>limits[k])fail_('Invalid or oversized '+k+'.');b[k]=value.trim();});
 if(!b.legalName)fail_('Legal company name required.');b.registration=String(input.registration||'unregistered');if(!['unregistered','regular','composition'].includes(b.registration))fail_('Invalid registration type.');b.gstin=b.gstin.toUpperCase();
 if(b.registration==='unregistered'&&b.gstin)fail_('Remove GSTIN for an unregistered company.');if(b.registration!=='unregistered'&&!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(b.gstin))fail_('Enter a structurally valid 15-character GSTIN.');if(b.gstin&&!b.state)fail_('GST state required.');
 if(b.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email))fail_('Invalid email address.');
 if(b.logo&&!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(b.logo))fail_('Logo must be a compressed JPEG image.');return b;
}
function mx64WriteBranding_(a){const current=mx64ReadBranding_();if(a.version!==current.version)fail_('Company branding changed. Reload before saving.','CONFLICT');const b=mx64NormalizeBranding_(a.branding);b.version=Utilities.getUuid();const text=JSON.stringify(b);if(text.length>44000)fail_('Company branding is too large.');const p=props_(),prior=JSON.parse(p.getProperty('mx64BrandingHead')||'null'),bank=prior?.bank==='A'?'B':'A',sh=sheet_('MontX Branding '+bank);writeGrid_(sh,[[text]]);if(String(sh.getRange(1,1,1,1).getValues()[0][0])!==text)fail_('Branding verification failed; previous settings preserved.','INTEGRITY');p.setProperty('mx64BrandingHead',JSON.stringify({bank,version:b.version,digest:hash_(text)}));return b;}

function mx65Map_(v){return typeof v==='string'&&v.length<=1500&&/^https:\/\/(?:(?:www\.)?google\.com\/maps(?:[/?#]|$)|maps\.google\.com(?:[/?#]|$)|maps\.app\.goo\.gl\/|goo\.gl\/maps\/)[^\s\\<>]*$/i.test(v);}


/* V7 foundation: additive, company-local event register. Legacy committed banks unchanged. */
const MX7_EVENT_SHEET='MontX V7 Events';
function mx7Rows_(){
 const ss=SpreadsheetApp.openById(props_().getProperty('spreadsheetId')),sh=ss.getSheetByName(MX7_EVENT_SHEET);
 if(!sh||!sh.getLastRow())return [];
 const rows=sh.getRange(1,1,sh.getLastRow(),2).getValues(),out=[],seen=new Set();
 for(const [digest,json] of rows){if(!digest&&!json)continue;if(typeof json!=='string'||hash_(json)!==digest)fail_('V7 event integrity check failed.','INTEGRITY');const r=JSON.parse(json);if(!r||typeof r.id!=='string'||seen.has(r.id))fail_('V7 event identity mismatch.','INTEGRITY');seen.add(r.id);out.push(r);}return out;
}
function mx7Append_(r){
 const sh=sheet_(MX7_EVENT_SHEET),json=JSON.stringify(r),n=sh.getLastRow()+1;
 if(json.length>40000)fail_('Record too large.');
 if(n>sh.getMaxRows())sh.insertRowsAfter(sh.getMaxRows(),100);
 sh.getRange(n,1,1,2).setValues([[hash_(json),json]]);
 return r;
}
function mx7Text_(x,n,required=true){if(typeof x!=='string'||x.trim().length>n||(required&&!x.trim()))fail_('Invalid text field.');return x.trim();}
function mx7Quantity_(x){if(typeof x!=='number'||!Number.isFinite(x)||x<=0||x>1e8||Math.abs(x*1000-Math.round(x*1000))>0.0001)fail_('Invalid quantity.');return x;}
function mx7Site_(u,d,id,page,action='view'){id=String(id||'');const site=d[MODULES[0]].find(s=>String(s.id)===id);if(!site)fail_('Site not found.');const a=accessEffective_(u);if(u.role!==ADMIN&&(!a.pages[page]?.[action]||(a.siteIds!==null&&!a.siteIds.includes(id))))fail_('Site or module access denied.','FORBIDDEN');return site;}
function mx7Can_(u,d,id,page,action='view'){try{mx7Site_(u,d,id,page,action);return true;}catch{return false;}}
function mx7Material_(d,name,variant){const base=[{name:'Sand',unit:'Ton',variants:['River Sand','M-Sand','Other']},{name:'Kapachi',unit:'Ton',variants:['10 mm','20 mm','40 mm']},{name:'Steel',unit:'Ton',variants:['8 mm','10 mm','12 mm','16 mm','20 mm','25 mm','32 mm']},{name:'Cement',unit:'Bags',variants:['OPC','PPC','PSC']},{name:'Bricks',unit:'Nos.',variants:[]}];const t=[...base,...d[MODULES[11]]].find(t=>t.name===name);if(!t||(t.name==='Sand'?!mxText_(variant,100,false):((t.variants||[]).length?!t.variants.includes(variant):!!variant)))fail_('Select a valid material and grade / size.');return t;}
function mx7InwardQty_(r,variant){return r.lines?r.lines.filter(l=>l.size===variant).reduce((n,l)=>n+l.qty,0):r.variant===variant||(!r.variant&&!variant)?r.qty:0;}
function mx7Stock_(d,events,siteId,material,variant){
 const received=d[MODULES[12]].filter(r=>String(r.siteId)===siteId&&r.material===material&&r.date<=billingToday_()).reduce((n,r)=>n+mx7InwardQty_(r,variant),0);
 const used=events.filter(e=>e.kind==='consume'&&e.siteId===siteId&&e.material===material&&e.variant===variant).reduce((n,e)=>n+e.quantity,0);
 const opening=events.filter(e=>e.kind==='opening'&&e.siteId===siteId&&e.material===material&&e.variant===variant).reduce((n,e)=>n+e.quantity,0);
 return Math.round((received+opening-used)*1000)/1000;
}
function mxLoadMaterial_(name){return ['sand','kapachi','grit','metal','rubble','bricks'].includes(String(name).trim().toLowerCase());}
function mx7Requests_(events){const m=new Map();for(const e of events.flatMap(e=>e.kind==='requestBatch'?e.items.map((item,i)=>({...e,...item,id:e.id+'-'+(i+1),groupId:e.id,kind:'request',items:undefined})): [e])){if(e.kind==='request')m.set(e.id,{...e,status:'requested',received:0,history:[]});else if(e.kind==='requestEvent'){const r=m.get(e.requestId);if(!r)fail_('Material request history is incomplete.','INTEGRITY');r.history.push({status:e.status,at:e.at,actor:e.actor,quantity:e.quantity,receiptId:e.receiptId,receiptReference:e.receiptReference,notes:e.notes,supplier:e.supplier,eta:e.eta,assigned:e.assigned});if(e.status==='received'){if(r.loadBased){r.actualReceived=Math.round(((r.actualReceived||0)+e.quantity)*1000)/1000;r.received+=1;}else r.received=Math.round((r.received+e.quantity)*1000)/1000;r.status=r.received>=r.quantity?'done':'partial';}else if(e.status==='reassigned')r.assigned=e.assigned;else r.status=e.status;r.lastEventAt=e.at;}}return [...m.values()];}
function mx7VisibleRequests_(u,d,events){return mx7Requests_(events).filter(r=>mx7Can_(u,d,r.siteId,'material-inward.html')&&(u.role===ADMIN||r.actor===u.id||r.assigned===u.id));}
// Company-bound configuration; never trust a browser-selected automatic assignee.
function mx753PurchaseConfig_(){const raw=props_().getProperty('mx753PurchaseConfig');if(!raw)return {manager:'',backup:'',closing:'18:00'};const c=JSON.parse(raw);return {manager:String(c.manager||''),backup:String(c.backup||''),closing:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(c.closing)?c.closing:'18:00'};}
function mx753PurchaseEligible_(u,d,site){return !!u&&u.role===MANAGER&&mx7Can_(u,d,site,'material-inward.html','view');}
function mx753PurchaseTarget_(users,d,site){const c=mx753PurchaseConfig_();for(const id of [c.manager,c.backup]){const u=users.find(x=>x.id===id);if(mx753PurchaseEligible_(u,d,site))return u;}return null;}
function mx753PurchaseSettings_(users){return {ok:true,config:mx753PurchaseConfig_(),version:accessVersion_(),candidates:users.filter(x=>x.role===MANAGER).map(x=>({id:x.id,name:x.name,sites:accessEffective_(x).siteIds,material:accessEffective_(x).pages['material-inward.html'].view}))};}
function mx753SavePurchaseSettings_(a,users){const old=mx753PurchaseConfig_(),c=a.config||{};if(JSON.stringify(old)!==JSON.stringify(a.previous))fail_('Purchase settings changed. Reload before saving.','CONFLICT');if(typeof c.manager!=='string'||typeof c.backup!=='string'||!(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(c.closing))||c.manager&&c.manager===c.backup)fail_('Choose valid purchase settings.');for(const id of [c.manager,c.backup].filter(Boolean))if(!users.some(u=>u.id===id&&u.role===MANAGER))fail_('Choose an active Supervisor account.');if(a.applyPreset===true){const u=users.find(x=>x.id===c.manager);if(!u)fail_('Choose a Purchase Manager first.');const current=accessEffective_(u),policy=accessDefault_(MANAGER);for(const k of Object.keys(policy.pages))policy.pages[k]={view:k==='material-inward.html',add:false,edit:false,delete:false};policy.siteIds=current.siteIds;policy.finance={labour:false,machinery:false,material:true,bills:false};policy.reports={pdf:false,whatsapp:false,csv:false};accessSaveAdmin_({version:a.version,target:'user',id:u.id,policy},users);}
 const config={manager:c.manager,backup:c.backup,closing:c.closing};props_().setProperty('mx753PurchaseConfig',JSON.stringify(config));return {ok:true,config};}
function mx753DateDeadline_(date,closing){if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))fail_('Select a required delivery date.');const n=Date.parse(date+'T'+closing+':00+05:30');if(!Number.isFinite(n)||new Date(n+19800000).toISOString().slice(0,10)!==date||n<=Date.now()||n>Date.now()+366*86400000)fail_('Choose a future delivery day (company closing time).');return n;}
function mx7CreateEvent_(a,u,users){
 const state=data_(),d=state.data,events=mx7Rows_(),p=a.record;
 if(!p||typeof p!=='object'||Array.isArray(p)||typeof a.op!=='string'||!/^[a-zA-Z0-9_-]{8,100}$/.test(a.op))fail_('Invalid operation.');
 const id=hash_(u.id+':'+a.op),signature=hash_(JSON.stringify(p)),prior=events.find(e=>e.id===id);
 if(prior){if(prior.signature!==signature)fail_('Operation ID already used.','CONFLICT');return mx75EventResponse_(u,state,prior,true);}
 const e={id,signature,kind:p.kind,actor:u.id,at:new Date().toISOString(),siteId:String(p.siteId||'')};
 switch(p.kind){
 case 'request':{
  mx7Site_(u,d,e.siteId,'material-inward.html','add');const t=mx7Material_(d,p.material,p.variant);
  const automatic=u.role!==ADMIN;const target=automatic?mx753PurchaseTarget_(users,d,e.siteId):users.find(x=>x.id===p.assigned);if(!automatic&&(!target||target.role===VIEWER||!mx7Can_(target,d,e.siteId,'material-inward.html','edit')))fail_('Choose an authorized purchasing user.');if(automatic)e.purchaseAuto=true;
  const deadline=Date.parse(p.deadline);if(!Number.isFinite(deadline)||deadline<=Date.now()||deadline>Date.now()+366*86400000)fail_('Choose a future delivery deadline.');
  Object.assign(e,{material:t.name,variant:p.variant,unit:t.unit,quantity:mx7Quantity_(p.quantity),assigned:target?.id||'',deadline:new Date(deadline).toISOString(),notes:mx7Text_(p.notes||'',500,false),stockAtRequest:mx7Stock_(d,events,e.siteId,t.name,p.variant)});
  if(['Bags','Nos.'].includes(t.unit)&&!Number.isInteger(e.quantity))fail_('Whole quantity required.');
  e.priority=p.priority||'normal';if(!['normal','urgent','critical'].includes(e.priority))fail_('Invalid priority.');
  break;
 }
 case 'requestBatch':{
  mx7Site_(u,d,e.siteId,'material-inward.html','add');
  const dayBased=p.purchaseAuto===true,automatic=dayBased||u.role!==ADMIN;const target=automatic?mx753PurchaseTarget_(users,d,e.siteId):users.find(x=>x.id===p.assigned);if(!automatic&&(!target||target.role===VIEWER||!mx7Can_(target,d,e.siteId,'material-inward.html','edit')))fail_('Choose an authorized purchasing user.');
  if(!Array.isArray(p.items)||p.items.length<1||p.items.length>20)fail_('Add between 1 and 20 products.');
  e.assigned=target?.id||'';if(automatic)e.purchaseAuto=true;e.notes=mx7Text_(p.notes||'',500,false);e.priority=p.priority||'normal';if(!['normal','urgent','critical'].includes(e.priority))fail_('Invalid priority.');
  e.items=p.items.map(item=>{
   if(!item||typeof item!=='object'||Array.isArray(item))fail_('Invalid product.');
   const material=mx7Text_(item.material,120),variant=mx7Text_(item.variant||'',120,false),quantity=mx7Quantity_(item.quantity),deadline=dayBased?mx753DateDeadline_(item.requiredDate,mx753PurchaseConfig_().closing):Date.parse(item.deadline),classification=item.classification;
   if(!['material','consumable','equipment','direct','nonstock'].includes(classification))fail_('Select a product classification.');
   if(!Number.isFinite(deadline)||deadline<=Date.now()||deadline>Date.now()+366*86400000)fail_('Choose a future delivery deadline.');
   const loadBased=item.loadBased===true;if(loadBased&&(!dayBased||classification!=='material'||!mxLoadMaterial_(material)||!Number.isSafeInteger(quantity)))fail_('Invalid load count.');let unit=mx7Text_(item.unit,24),stockAtRequest=null;
   if(classification==='material'){const t=mx7Material_(d,material,variant);if(unit!==t.unit)fail_('Use the registered material unit.');unit=t.unit;stockAtRequest=mx7Stock_(d,events,e.siteId,t.name,variant);}
   if(['Bags','Nos.','Set','Pair','Box','Packet','Roll'].includes(unit)&&!Number.isInteger(quantity))fail_('Whole quantity required for '+unit+'.');
   return {material,variant,unit,quantity,deadline:new Date(deadline).toISOString(),classification,stockAtRequest,...(loadBased?{loadBased:true}:{})};
  });
  break;
 }
 case 'requestEvent':{
  const r=mx7Requests_(events).find(x=>x.id===p.requestId);if(!r||r.siteId!==e.siteId)fail_('Request not found.');
  const purchaseOnly=r.purchaseAuto===true&&r.assigned===u.id&&['acknowledged','ordered','dispatched'].includes(p.status)&&mx753PurchaseEligible_(u,d,e.siteId);if(!purchaseOnly)mx7Site_(u,d,e.siteId,'material-inward.html','edit');
  if(['done','cancelled'].includes(r.status))fail_('Request already closed.','CONFLICT');
  if(p.status==='reassigned'||p.status==='cancelled'){
   if(d[MODULES[12]].some(x=>x.mx75Request===r.id&&!events.some(v=>v.receiptId===String(x.id))))fail_('Confirm the saved delivery before changing this request.','CONFLICT');
   if(p.expectedLastEventAt!==undefined&&String(p.expectedLastEventAt)!==String(r.lastEventAt||r.at))fail_('Request changed. Refresh before continuing.','CONFLICT');
   if(p.status==='reassigned'){admin_(u);const target=users.find(x=>x.id===p.assigned);if(!target||target.role===VIEWER||!(mx7Can_(target,d,e.siteId,'material-inward.html','edit')||r.purchaseAuto&&mx753PurchaseEligible_(target,d,e.siteId)))fail_('Choose an authorized purchaser.');e.assigned=target.id;}else if(u.role!==ADMIN&&(u.id!==r.actor||!['requested','acknowledged'].includes(r.status)))fail_('Only admin may cancel an ordered request.','FORBIDDEN');
   Object.assign(e,{requestId:r.id,status:p.status,notes:mx7Text_(p.notes,500)});break;
  }
  if(!['acknowledged','ordered','dispatched','received'].includes(p.status))fail_('Invalid request status.');
  if(p.status!=='received'&&u.role!==ADMIN&&u.id!==r.assigned)fail_('Assigned purchaser only.','FORBIDDEN');
  if(p.status==='received'&&u.role!==ADMIN&&u.id!==r.actor)fail_('Requesting site engineer only.','FORBIDDEN');
  const allowed={requested:['acknowledged','ordered'],acknowledged:['ordered'],ordered:['dispatched','received'],dispatched:['received'],partial:['received']};
  if(!allowed[r.status]?.includes(p.status))fail_('Invalid status transition.','CONFLICT');
  Object.assign(e,{requestId:r.id,status:p.status,notes:mx7Text_(p.notes||'',500,false)});
  if(p.status==='ordered'&&(p.supplier||p.eta)){const eta=Date.parse(p.eta);if(!Number.isFinite(eta)||eta<=Date.now()||eta>Date.now()+366*86400000)fail_('Choose a future expected delivery time.');e.supplier=mx7Text_(p.supplier,160);e.eta=new Date(eta).toISOString();if(!r.classification||r.classification==='material'){const m=(d[SUPPLIER_KEY]||[]).find(s=>mxSupplierKey(s.name)===mxSupplierKey(e.supplier));if(mxSupplierRate(m,r.material,r.variant,e.siteId,Utilities.formatDate(new Date(eta),'Asia/Kolkata','yyyy-MM-dd'))===null)fail_('Select an eligible supplier for this material and delivery date.');}}
  if(p.status==='received'&&r.classification&&r.classification!=='material'){
   const q=mx7Quantity_(p.quantity);if(q>r.quantity-r.received+0.000001)fail_('Receipt exceeds remaining quantity.');if(['Bags','Nos.','Set','Pair','Box','Packet','Roll'].includes(r.unit)&&!Number.isInteger(q))fail_('Whole quantity required.');
   const reference=mx7Text_(p.receiptReference,160);if(r.history.some(h=>h.status==='received'&&String(h.receiptReference||'').toLowerCase()===reference.toLowerCase()))fail_('This delivery reference is already recorded for this product.','CONFLICT');Object.assign(e,{quantity:q,variant:r.variant,notes:mx7Text_(p.notes,500),receiptReference:reference});
  }else if(p.status==='received'){
   let receipt;
   if(p.delivery){
    mx7Site_(u,d,e.siteId,'material-inward.html','add');
    const key='mx75-'+id,delivery=p.delivery;
    if(!delivery||typeof delivery!=='object'||Array.isArray(delivery)||p.receiptId)fail_('Invalid receipt details.');
    const q=mx7Quantity_(delivery.quantity);if(!r.loadBased&&q>r.quantity-r.received+0.000001)fail_('Receipt exceeds remaining quantity.');
    if(!mxDate_(delivery.date)||delivery.date>billingToday_())fail_('Choose a valid receipt date.');
    const supplier=mx7Text_(delivery.supplier,120),vehicle=mx7Text_(delivery.vehicle,40),challan=mx7Text_(delivery.challan,80),brand=r.material==='Cement'?mx7Text_(delivery.brand||'',100,false):'';
    const master=(d[SUPPLIER_KEY]||[]).find(s=>mxSupplierKey(s.name)===mxSupplierKey(supplier));const expected=mxSupplierRate(master,r.material,r.variant,e.siteId,delivery.date);
    const rate=u.role===ADMIN?(delivery.rate===null||delivery.rate===undefined?expected:delivery.rate):expected;
    // Missing catalog rate remains null: physical receipt is recorded, billing remains unpriced.
    const row={id:key,date:delivery.date,siteId:e.siteId,material:r.material,variant:r.material==='Steel'?'':r.variant,brand,supplier,vehicle:vehicle.toUpperCase(),challan,qty:q,unit:r.unit,remarks:e.notes,...(r.material==='Steel'?{lines:[{size:r.variant,qty:q,rate}]}:{rate}),mx75Request:r.id,mx75Signature:signature};
    receipt=d[MODULES[12]].find(x=>String(x.id)===key);
    if(receipt){if(!accessEq_(receipt,row))fail_('Earlier receipt differs. Link the saved receipt instead of creating another.','CONFLICT');if(state.op==='mx75-receipt:'+id){e.previousRevision=state.revision-1;e.commitRevision=state.revision;}}
    else{
     if(d[MODULES[12]].some(x=>x.mx75Request===r.id&&!events.some(v=>v.receiptId===String(x.id))))fail_('A receipt was saved earlier but is not confirmed. Link that existing receipt first.','CONFLICT');
     const next={...d,[MODULES[12]]:[row,...d[MODULES[12]]]};
     validateRows_(MODULES[12],next[MODULES[12]]);validateInward_(next);validateSuppliers_(next,d,false);validateBillingRates_(next,d,u,false);validateBillingEvents_(next);validateBillingIntegrity_(next,d,false);refs_(next);
     e.previousRevision=state.revision;state.revision++;state.data=next;writeData_(state,'mx75-receipt:'+id);e.commitRevision=state.revision;receipt=row;
    }
   }else receipt=d[MODULES[12]].find(x=>String(x.id)===String(p.receiptId)&&String(x.siteId)===e.siteId&&x.material===r.material&&x.date<=billingToday_());
   if(!receipt||receipt.mx75Request&&receipt.mx75Request!==r.id||events.some(x=>x.kind==='requestEvent'&&x.receiptId===String(receipt.id)&&x.variant===r.variant))fail_('Choose a matching unlinked Material Inward receipt.');
   const q=mx7InwardQty_(receipt,r.variant);if(!Number.isFinite(q)||q<=0||(!r.loadBased&&q>r.quantity-r.received+0.000001))fail_('Receipt quantity must fit the remaining request quantity.');
   Object.assign(e,{receiptId:String(receipt.id),variant:r.variant,quantity:q});
  }break;
 }
 case 'consume':case 'opening':{
  if(p.kind==='consume'&&!['Cement','Steel'].includes(p.material))fail_('New consumption entries are limited to Cement and Steel.');
  mx7Site_(u,d,e.siteId,'material-inward.html','add');if(p.kind==='opening')admin_(u);
  const t=mx7Material_(d,p.material,p.variant);Object.assign(e,{material:t.name,variant:p.variant,unit:t.unit,quantity:mx7Quantity_(p.quantity),notes:mx7Text_(p.notes||'',500,p.kind==='opening'),category:p.category});
  if(['Bags','Nos.'].includes(t.unit)&&!Number.isInteger(e.quantity))fail_('Whole quantity required.');
  if(p.kind==='opening'){if(events.some(x=>x.kind==='opening'&&x.siteId===e.siteId&&x.material===e.material&&x.variant===e.variant))fail_('Opening quantity already recorded.');}
  else{if(!['consumption','wastage'].includes(e.category)||e.quantity>mx7Stock_(d,events,e.siteId,e.material,e.variant))fail_('Insufficient recorded material stock or invalid category.');}
  break;
 }
 case 'dailyCheck':{
  const pages={attendance:'attendance.html',machinery:'machinery.html',cement:'material-inward.html',steel:'material-inward.html',cash:'expenses.html',dpr:'attendance.html'},page=pages[p.category];if(!page)fail_('Invalid daily task.');const site=mx7Site_(u,d,e.siteId,page,'add');if(site.status!=='Active'||p.date!==billingToday_())fail_('Confirm only today’s active site tasks.');if(p.category==='dpr')mx7Site_(u,d,e.siteId,'sites.html');if(events.some(x=>x.kind==='dailyCheck'&&x.siteId===e.siteId&&x.category===p.category&&x.date===p.date))fail_('Daily task already confirmed.','CONFLICT');Object.assign(e,{category:p.category,date:p.date,notes:mx7Text_(p.notes||'',500,false)});break;
 }
 case 'dpr':{
  mx7Site_(u,d,e.siteId,'attendance.html','add');if(!mxDate_(p.date)||p.date>billingToday_())fail_('Invalid report date.');
  if(events.some(x=>x.kind==='dpr'&&x.siteId===e.siteId&&x.date===p.date))fail_('DPR already exists for this site and date.','CONFLICT');
  Object.assign(e,{date:p.date,work:mx7Text_(p.work,2000),tomorrow:mx7Text_(p.tomorrow||'',2000,false),issues:mx7Text_(p.issues||'',2000,false)});
  break;
 }
 case 'cash':{
  admin_(u);mx7Site_(u,d,e.siteId,'expenses.html');const holder=users.find(x=>x.id===p.holder);if(!holder)fail_('Unknown cash holder.');
  if(!['allocate','return','expense'].includes(p.category))fail_('Invalid cash movement.');
  const existing=events.filter(x=>x.kind==='cash'&&x.siteId===e.siteId&&x.holder===holder.id),balance=existing.reduce((n,x)=>n+(x.category==='allocate'?x.cents:-x.cents),0);
  let cents; if(p.category==='expense'){const expense=d[MODULES[6]].find(x=>String(x.id)===String(p.expenseId)&&String(x.siteId)===e.siteId&&x.type==='expense'&&x.mode==='Cash');if(!expense||events.some(x=>x.kind==='cash'&&x.expenseId===String(expense.id)))fail_('Select an unlinked cash expense.');e.expenseId=String(expense.id);cents=Math.round(expense.amount*100);}
  else{if(typeof p.amount!=='number'||!Number.isFinite(p.amount)||Math.abs(p.amount*100-Math.round(p.amount*100))>0.0001)fail_('Invalid cash amount.');cents=Math.round(p.amount*100);}
  if(!Number.isSafeInteger(cents)||cents<=0||cents>1e11||(p.category!=='allocate'&&cents>balance))fail_('Invalid amount or insufficient petty cash.');
  Object.assign(e,{holder:holder.id,category:p.category,cents,notes:mx7Text_(p.notes||'',500,false)});break;
 }
 default:fail_('Unknown V7 event.');
 }
 return mx75EventResponse_(u,state,mx7Append_(e),false);
}
function mx75EventResponse_(u,state,e,replayed){const result={ok:true,record:e,...(replayed?{replayed:true}:{})};if(e.commitRevision){result.receiptRevision=e.commitRevision;if(state.revision===e.commitRevision){result.receiptCommit={base:e.previousRevision,revision:state.revision,rows:accessData_(u,state.data)[MODULES[12]]||[]};}}else if(e.receiptId&&String(e.receiptId).startsWith('mx75-'))result.receiptRevision=state.revision;return result;}
function mx7GuardLegacy_(before,after){
 const events=mx7Rows_();
 const protectedRows=new Map(before[MODULES[12]].filter(r=>r.mx75Request||String(r.id).startsWith('mx75-')).map(r=>[String(r.id),r]));for(const r of after[MODULES[12]])if(r.mx75Request||String(r.id).startsWith('mx75-')){if(!protectedRows.has(String(r.id))||!accessEq_(protectedRows.get(String(r.id)),r))fail_('Request-linked receipts must be managed through the request workflow.','CONFLICT');}for(const [id,row] of protectedRows)if(!after[MODULES[12]].some(r=>String(r.id)===id&&accessEq_(r,row)))fail_('Request-linked receipts are protected.','CONFLICT');
 // Linked records must not silently change quantities, amounts, or disappear.
 for(const [kind,key,idField] of [['requestEvent',MODULES[12],'receiptId'],['cash',MODULES[6],'expenseId']]){
  if(accessEq_(before[key],after[key]))continue;
  for(const e of events.filter(x=>x.kind===kind&&x[idField])){
   const a=before[key].find(x=>String(x.id)===e[idField]),b=after[key].find(x=>String(x.id)===e[idField]);
   if(!a||!b||!accessEq_(a,b))fail_('This record is linked to a V7 material receipt or petty cash entry.','CONFLICT');
  }
 }
 if(!accessEq_(before[MODULES[12]],after[MODULES[12]])){
  for(const e of events.filter(x=>x.kind==='consume'))if(mx7Stock_(after,events,e.siteId,e.material,e.variant)<0)fail_('Material delivery change would make recorded stock negative.','CONFLICT');
 }
 if(!accessEq_(before[MODULES[0]],after[MODULES[0]])){
  const sites=new Set(after[MODULES[0]].map(s=>String(s.id)));
  if(events.some(e=>e.siteId&&!sites.has(e.siteId)))fail_('Site has V7 history and cannot be deleted.','CONFLICT');
 }
}

/* V8 Smart Purchase: read-only supplier learning from verified order and inward history.
   No separate mapping bank, no automatic financial write, no history mutation. */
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
  const prior=known.get(key);if(!prior||at>prior.at)known.set(key,{siteId,material,variant,name,at,source});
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

function mx7List_(u,users){
 const d=data_().data,events=mx7Rows_(),sites=d[MODULES[0]].filter(s=>['material-inward.html','attendance.html','expenses.html','sites.html'].some(p=>mx7Can_(u,d,String(s.id),p)));
 const eligible=users.filter(x=>x.role!==VIEWER).map(x=>({id:x.id,name:x.name,sites:sites.filter(s=>mx7Can_(u,d,String(s.id),'material-inward.html','add')&&(mx7Can_(x,d,String(s.id),'material-inward.html','edit')||u.role===ADMIN&&mx753PurchaseEligible_(x,d,String(s.id)))).map(s=>String(s.id))})).filter(x=>u.role===ADMIN||x.sites.length);
 const requests=mx7VisibleRequests_(u,d,events);
 const stockEvents=events.filter(e=>['consume','opening'].includes(e.kind)&&mx7Can_(u,d,e.siteId,'material-inward.html'));
 const dprs=events.filter(e=>e.kind==='dpr'&&mx7Can_(u,d,e.siteId,'attendance.html'));
 const files=events.filter(e=>e.kind==='file'&&mx7Can_(u,d,e.siteId,'sites.html'));
 const checkPages={attendance:'attendance.html',machinery:'machinery.html',cement:'material-inward.html',steel:'material-inward.html',cash:'expenses.html',dpr:'attendance.html'};const dailyChecks=events.filter(e=>e.kind==='dailyCheck'&&checkPages[e.category]&&mx7Can_(u,d,e.siteId,checkPages[e.category]));
 const cash=events.filter(e=>e.kind==='cash'&&(u.role===ADMIN||e.holder===u.id&&mx7Can_(u,d,e.siteId,'expenses.html')));
 const safe=e=>{const {signature,fileId,digest,...r}=e;return r;};const purchase=mx753PurchaseConfig_(),assignments=Object.fromEntries(sites.filter(s=>mx7Can_(u,d,String(s.id),'material-inward.html','add')).map(s=>{const manager=mx753PurchaseTarget_(users,d,String(s.id));return [String(s.id),manager?{id:manager.id,name:manager.name}:null];}));return {ok:true,deviceApprovalCount:u.role===ADMIN?mx761Requests_(users).length:0,requirementsVersion:2,receiptVersion:1,loadVersion:1,dailyCheckVersion:1,purchaseVersion:1,supplierEligibilityVersion:1,supplierEligibility:requests.filter(r=>!r.classification||r.classification==='material').map(r=>({id:r.id,suppliers:(d[SUPPLIER_KEY]||[]).filter(s=>s.active&&(!s.siteIds.length||s.siteIds.includes(String(r.siteId)))).map(s=>({name:s.name,dates:s.rates.filter(x=>x.material===r.material&&x.variant===r.variant&&(!x.siteId||x.siteId===String(r.siteId))).map(x=>x.date)})).filter(s=>s.dates.length)})),supplierSuggestions:mx8SupplierSuggestions_(u,d,events),purchase:{closing:purchase.closing,assignments},sites:sites.map(s=>({id:String(s.id),name:s.name,status:s.status})),people:u.role===VIEWER?[]:eligible,requests:requests.map(r=>({...safe(r),assignedName:users.find(x=>x.id===r.assigned)?.name||''})),stockEvents:stockEvents.map(safe),dprs:dprs.map(safe),dailyChecks:dailyChecks.map(safe),files:files.map(safe),cash:cash.map(safe),checkedAt:new Date().toISOString()};
}
function mx7FolderChild_(parent,name){const matches=parent.getFoldersByName(name);if(matches.hasNext()){const f=matches.next();if(matches.hasNext())fail_('Duplicate folder name. Resolve in Drive.','CONFLICT');return f;}return parent.createFolder(name);}
function mx7SiteFolder_(d,id){
 const site=d[MODULES[0]].find(x=>String(x.id)===id);if(!site)fail_('Site not found.');
 const props=props_(),key='mx7Folder:'+hash_(id),known=props.getProperty(key);
 if(known){const f=DriveApp.getFolderById(known);if(f.isTrashed())fail_('Restore the site folder from Trash.');return f;}
 let rootId=props.getProperty('mx7Root');let root;
 if(rootId)root=DriveApp.getFolderById(rootId);else{const name='MontX Sites - '+props.getProperty('companyId'),matches=DriveApp.getFoldersByName(name);root=matches.hasNext()?matches.next():DriveApp.createFolder(name);props.setProperty('mx7Root',root.getId());}
 const f=mx7FolderChild_(root,site.name+' — '+hash_(id).slice(0,12));props.setProperty(key,f.getId());return f;
}
function mx7Folders_(u){admin_(u);const d=data_().data;return {ok:true,folders:d[MODULES[0]].slice(0,100).map(s=>{const f=mx7SiteFolder_(d,String(s.id));return {siteId:String(s.id),name:s.name,id:f.getId()};})};}
function mx7File_(a,u){
 const d=data_().data,id=String(a.siteId||'');mx7Site_(u,d,id,'sites.html','add');
 if(typeof a.op!=='string'||!/^[a-zA-Z0-9_-]{8,100}$/.test(a.op))fail_('Invalid operation ID.');
 const eventId=hash_(u.id+':'+a.op),events=mx7Rows_(),prior=events.find(e=>e.id===eventId);
 const category=a.category;if(!['Site Photos','Drawings & Documents','Petty Cash & Receipts','Daily Progress Reports','Equipment Inventory'].includes(category))fail_('Invalid file category.');
 const mime=a.mime,ext={'image/jpeg':'jpg','image/png':'png','application/pdf':'pdf'}[mime];
 if(!ext||typeof a.base64!=='string'||a.base64.length>7000000)fail_('Choose a JPEG, PNG or PDF under 5 MB.');
 const bytes=Utilities.base64Decode(a.base64);if(!bytes.length||bytes.length>5*1024*1024)fail_('File too large.');
 const sig=bytes.slice(0,8).map(b=>b&255);
 if(mime==='image/jpeg'&&!(sig[0]===255&&sig[1]===216&&sig[2]===255)||mime==='image/png'&&sig.join(',')!=='137,80,78,71,13,10,26,10'||mime==='application/pdf'&&String.fromCharCode(...sig.slice(0,5))!=='%PDF-')fail_('File signature does not match its type.');
 const digest=hash_(a.base64),signature=hash_(JSON.stringify([id,category,digest]));
 if(prior){if(prior.signature!==signature)fail_('Operation ID already used.','CONFLICT');return {ok:true,record:prior};}
 const dup=events.find(e=>e.kind==='file'&&e.siteId===id&&e.category===category&&e.digest===digest);if(dup)return {ok:true,record:dup,duplicate:true};
 const date=billingToday_(),folder=mx7FolderChild_(mx7FolderChild_(mx7FolderChild_(mx7SiteFolder_(d,id),category),date.slice(0,4)),date.slice(0,7));
 const name='MX_'+eventId+'_'+digest.slice(0,12)+'.'+ext,existing=folder.getFilesByName(name),file=existing.hasNext()?existing.next():folder.createFile(Utilities.newBlob(bytes,mime,name));
 const record={id:eventId,signature,kind:'file',siteId:id,actor:u.id,at:new Date().toISOString(),category,digest,name:mx7Text_(a.name||name,200),mime,size:bytes.length,fileId:file.getId()};
 return {ok:true,record:mx7Append_(record)};
}
function mx7Download_(a,u){
 const e=mx7Rows_().find(x=>x.kind==='file'&&x.id===a.id);if(!e)fail_('File not found.');
 mx7Site_(u,data_().data,e.siteId,'sites.html');
 const f=DriveApp.getFileById(e.fileId);if(f.isTrashed())fail_('File is in Trash.');
 return {ok:true,name:e.name,mime:e.mime,base64:Utilities.base64Encode(f.getBlob().getBytes())};
}
function mx7Health_(u){admin_(u);const data=systemHealth_(),events=mx7Rows_(),p=props_(),ss=SpreadsheetApp.openById(p.getProperty('spreadsheetId'));let storage=null,cells=null;
 try{storage={used:DriveApp.getStorageUsed(),limit:DriveApp.getStorageLimit()};}catch{}
 try{cells=ss.getSheets().reduce((n,s)=>n+s.getMaxRows()*s.getMaxColumns(),0);}catch{}
 return {ok:true,legacy:data,eventCount:events.length,storage,cells,recovery:JSON.parse(p.getProperty('mx7Recovery')||'null'),push:'Not configured',reminders:'In-app deadlines only'};
}
function mx7Recovery_(u){
 admin_(u);const p=props_(),id=p.getProperty('backupFileId');if(!id)fail_('Create a Drive backup first.');
 const file=DriveApp.getFileById(id),b=JSON.parse(file.getBlob().getDataAsString());
 if(b.companyId!==p.getProperty('companyId')||b.format!=='montx-backup'||!b.data)fail_('Backup identity mismatch.','INTEGRITY');
 for(const k of MODULES)validateRows_(k,b.data[k]);refs_(b.data);validateInward_(b.data);validateBillingEvents_(b.data);
 const extra=b.v7Events||[];if(!Array.isArray(extra)||new Set(extra.map(e=>e.id)).size!==extra.length||extra.some(e=>!e.id||typeof e.kind!=='string'))fail_('Invalid V7 backup events.','INTEGRITY');
 const result={checkedAt:new Date().toISOString(),revision:b.revision,records:MODULES.reduce((n,k)=>n+b.data[k].length,0),events:extra.length,digest:hash_(JSON.stringify([b.data,extra])),scope:'Backup JSON validation only; isolated restore not performed'};
 p.setProperty('mx7Recovery',JSON.stringify(result));return {ok:true,result};
}

/* V7 durable device registry. Only token hashes, not bearer tokens, are stored. */
function mx7SessionRows_(){
 const ss=SpreadsheetApp.openById(props_().getProperty('spreadsheetId')),sh=ss.getSheetByName('MontX V7 Sessions');
 if(!sh||!sh.getLastRow())return [];
 return sh.getRange(1,1,sh.getLastRow(),1).getValues().flat().map((v,i)=>v?{...JSON.parse(v),row:i+1}:null).filter(Boolean);
}
function mx7SessionWrite_(r){const sh=sheet_('MontX V7 Sessions'),{row,...v}=r;const n=row||sh.getLastRow()+1;if(n>sh.getMaxRows())sh.insertRowsAfter(sh.getMaxRows(),100);sh.getRange(n,1,1,1).setValues([[JSON.stringify(v)]]);}
// All login writes run under doPost's script lock. IDs are scoped to user + company.
function mx7SessionStart_(token,u,device,deviceId,previousToken){
 const now=Date.now(),rows=mx7SessionRows_(),cache=CacheService.getScriptCache();
 const key=/^[a-f0-9]{64}$/.test(String(deviceId||''))?hash_(String(deviceId)):'';
 const priorHash=/^[a-f0-9]{64}$/.test(String(previousToken||''))?hash_(String(previousToken)):'';
 const prior=priorHash?rows.find(r=>r.hash===priorHash&&r.uid===u.id&&!r.revoked&&r.version===u.version&&r.expires>now):null;
 const matches=key?rows.filter(r=>r.uid===u.id&&r.deviceKey===key):[];
 const existing=matches.find(r=>!r.revoked&&r.expires>now)||matches.sort((a,b)=>b.last-a.last)[0]||(prior&&!prior.deviceKey?prior:null);
 const excluded=new Set([...matches,existing,prior].filter(Boolean).map(r=>r.row));
 const active=rows.filter(r=>!excluded.has(r.row)&&!r.revoked&&r.expires>now);
 if(active.length>=200)fail_('Too many active company sessions. Revoke unused sessions.','AUTH');
 if(active.filter(r=>r.uid===u.id).length>=12)fail_('Too many active sessions. Ask your administrator to revoke unused devices.','AUTH');
 const spare=existing||rows.find(r=>!r.deviceKey&&!excluded.has(r.row)&&(r.revoked||r.expires<=now));
 const label=typeof device==='string'?device.slice(0,150):'Browser (unspecified)';
 const history=Array.isArray(existing?.history)?existing.history.slice(-99):existing?[existing.created]:[];
 history.push(now);
 const record={row:spare?.row,hash:hash_(token),sid:random_().slice(0,32),uid:u.id,version:u.version,label,created:now,last:now,expires:now+21600000,revoked:false};
 if(key){record.deviceKey=key;record.deviceRecordId=existing?.deviceRecordId||random_().slice(0,32);record.first=existing?.first||existing?.created||now;record.loginCount=(existing?.loginCount||(existing?1:0))+1;record.history=history;record.deviceName=existing?.deviceName||'';}
 mx7SessionWrite_(record);
 // Replaced bearer tokens are invalid even if cache eviction fails: the durable hash no longer matches.
 if(existing)cache.remove('session:'+existing.hash);
 for(const old of [...matches,prior].filter(Boolean)){if(old.row===spare?.row)continue;if(!old.revoked){old.revoked=true;mx7SessionWrite_(old);cache.remove('session:'+old.hash);}}
 return !!prior;
}
function mx7SessionCheck_(hash,u){const r=mx7SessionRows_().find(x=>x.hash===hash),now=Date.now();if(!r||r.revoked||r.uid!==u.id||r.version!==u.version||r.expires<=now)fail_('Session revoked or expired. Sign in again.','AUTH');if(now-r.last>=900000){r.last=now;mx7SessionWrite_(r);}}
function mx7SessionEnd_(hash){const r=mx7SessionRows_().find(x=>x.hash===hash);if(r){r.revoked=true;mx7SessionWrite_(r);}}
function mx7SessionList_(a,u,users){
 const hash=hash_(a.token),now=Date.now(),visible=mx7SessionRows_().filter(r=>(u.role===ADMIN||r.uid===u.id)&&users.some(x=>x.id===r.uid&&x.version===r.version));
 const approvals=mx761ApprovalRows_(),active=r=>!r.revoked&&r.expires>now;
 const trust=r=>{const x=approvals.find(x=>x.uid===r.uid&&x.key===r.deviceKey);return !r.deviceKey?'legacy':r.deviceBlockedAt&&(!x?.decided||x.decided<=r.deviceBlockedAt)?'denied':x?.state||'approved';};
 const view=r=>({id:r.sid,deviceRecordId:r.deviceRecordId||r.sid,user:users.find(x=>x.id===r.uid)?.name,label:r.label,name:r.deviceName||'',created:r.created,last:r.last,expires:r.expires,current:r.hash===hash&&active(r),active:active(r),trust:trust(r),legacy:!r.deviceKey,first:r.first||r.created,loginCount:r.loginCount||1});
 const sessions=visible.filter(active).map(view),devices=[],seen=new Set(),history=[];
 for(const r of visible.slice().sort((a,b)=>Number(active(b))-Number(active(a))||b.last-a.last)){if(!r.deviceKey&&!active(r))continue;const key=r.deviceKey?r.uid+':'+r.deviceKey:r.sid;if(seen.has(key))continue;seen.add(key);const d=view(r);devices.push(d);for(const time of (r.history||[r.created]))if(Number.isFinite(time))history.push({device:d.label,name:d.name,user:d.user,time,legacy:d.legacy});}
 return {ok:true,sessions,devices,history:history.sort((a,b)=>b.time-a.time).slice(0,100),deviceRegistry:1,approvalRegistry:1,requests:u.role===ADMIN?mx761Requests_(users):[]};
}
function mx76RenameDevice_(a,u){const name=String(a.name||'').trim();if(!name||name.length>60)fail_('Enter a device name (1–60 characters).');const r=mx7SessionRows_().find(x=>x.deviceRecordId===a.id&&x.deviceKey&&(u.role===ADMIN||x.uid===u.id));if(!r)fail_('Device unavailable.','FORBIDDEN');r.deviceName=name;mx7SessionWrite_(r);return {ok:true};}
function mx76EndOtherSessions_(a,u){if(!passwordValid_(String(a.password||''),u))fail_('Current password is incorrect.','AUTH');const hash=hash_(a.token),cache=CacheService.getScriptCache();let count=0;for(const r of mx7SessionRows_()){if(r.uid!==u.id||r.hash===hash||r.revoked||r.expires<=Date.now())continue;r.revoked=true;mx7SessionWrite_(r);cache.remove('session:'+r.hash);count++;}return {ok:true,count};}
function mx7SessionRevoke_(a,u){if(!passwordValid_(String(a.password||''),u))fail_('Current password is incorrect.','AUTH');const r=mx7SessionRows_().find(x=>x.sid===a.id);if(!r||u.role!==ADMIN&&r.uid!==u.id||r.hash===hash_(a.token))fail_('Session cannot be revoked here.','FORBIDDEN');if(r.deviceKey)mx761BlockDevice_(r);else{r.revoked=true;mx7SessionWrite_(r);CacheService.getScriptCache().remove('session:'+r.hash);}return {ok:true};}

/* V7.6.1 device approval: durable, per-user, per-company, under script lock. */
function mx761ApprovalRows_(){const sh=SpreadsheetApp.openById(props_().getProperty('spreadsheetId')).getSheetByName('MontX Device Approvals');if(!sh||!sh.getLastRow())return [];return sh.getRange(1,1,sh.getLastRow(),1).getValues().flat().map((v,i)=>v?{...JSON.parse(v),row:i+1}:null).filter(Boolean);}
function mx761ApprovalWrite_(r){const sh=sheet_('MontX Device Approvals'),{row,...v}=r,n=row||sh.getLastRow()+1;if(n>sh.getMaxRows())sh.insertRowsAfter(sh.getMaxRows(),100);sh.getRange(n,1,1,1).setValues([[JSON.stringify(v)]]);}
function mx761DeviceGate_(a,u,users){const id=String(a.deviceId||'');if(!/^[a-f0-9]{64}$/.test(id))fail_('Use an updated MontX website with browser storage enabled.','DEVICE_STORAGE');const key=hash_(id),rows=mx761ApprovalRows_(),sessions=mx7SessionRows_(),now=Date.now();let r=rows.find(x=>x.uid===u.id&&x.key===key);const blockedAt=Math.max(0,...sessions.filter(x=>x.uid===u.id&&x.deviceKey===key).map(x=>Number(x.deviceBlockedAt)||0));if(r?.state==='approved'&&(!blockedAt||r.decided>blockedAt))return;if(r?.state==='pending')fail_('Device approval pending. Ask your Super Admin to approve request '+r.id+' in Secure Devices, then sign in again.','DEVICE_PENDING');const known=sessions.some(x=>x.uid===u.id&&x.deviceKey===key);const prior=/^[a-f0-9]{64}$/.test(String(a.previousToken||''))&&sessions.some(x=>x.uid===u.id&&!x.deviceKey&&!x.revoked&&x.version===u.version&&x.expires>now&&x.hash===hash_(a.previousToken));const admins=new Set(users.filter(x=>x.role===ADMIN).map(x=>x.id));const bootstrap=u.role===ADMIN&&!rows.some(x=>admins.has(x.uid)&&x.state==='approved')&&!sessions.some(x=>admins.has(x.uid)&&x.deviceKey)&&!props_().getProperty('mx761AdminBootstrapped');if(!r&&!blockedAt&&(known||prior||bootstrap)){mx761ApprovalWrite_({id:random_().slice(0,16),uid:u.id,key,state:'approved',label:String(a.device||'Browser').slice(0,150),requested:now,decided:now});if(u.role===ADMIN)props_().setProperty('mx761AdminBootstrapped','1');return;}if(!r&&rows.length>=5000)fail_('Device registry needs owner maintenance.','DEVICE_LIMIT');r={...r,id:r?.id||random_().slice(0,16),uid:u.id,key,state:'pending',label:String(a.device||'Browser').slice(0,150),requested:now};mx761ApprovalWrite_(r);fail_('Device approval pending. Ask your Super Admin to approve request '+r.id+' in Secure Devices, then sign in again.','DEVICE_PENDING');}
function mx761Requests_(users){return mx761ApprovalRows_().filter(r=>r.state==='pending'&&users.some(u=>u.id===r.uid)).map(r=>({id:r.id,user:users.find(u=>u.id===r.uid)?.name,label:r.label,requested:r.requested}));}
function mx761DeviceDecision_(a,u,users){admin_(u);if(!['approve','deny'].includes(a.decision))fail_('Invalid decision.');const r=mx761ApprovalRows_().find(x=>x.id===a.id&&users.some(y=>y.id===x.uid));if(!r||r.state!=='pending')fail_('Request already reviewed. Refresh devices.','CONFLICT');r.state=a.decision==='approve'?'approved':'denied';r.decided=Math.max(Date.now(),1+Math.max(0,...mx7SessionRows_().filter(x=>x.uid===r.uid&&x.deviceKey===r.key).map(x=>Number(x.deviceBlockedAt)||0)));r.decidedBy=u.id;mx761ApprovalWrite_(r);return {ok:true};}
function mx761BlockDevice_(s){const now=Date.now(),cache=CacheService.getScriptCache();for(const row of mx7SessionRows_().filter(x=>x.uid===s.uid&&x.deviceKey===s.deviceKey)){row.revoked=true;row.deviceBlockedAt=now;mx7SessionWrite_(row);cache.remove('session:'+row.hash);}let r=mx761ApprovalRows_().find(x=>x.uid===s.uid&&x.key===s.deviceKey);r={...r,id:r?.id||random_().slice(0,16),uid:s.uid,key:s.deviceKey,label:s.label,state:'denied',decided:now};mx761ApprovalWrite_(r);}
function mx761EndSession_(a,u){if(!passwordValid_(String(a.password||''),u))fail_('Current password is incorrect.','AUTH');const r=mx7SessionRows_().find(x=>x.sid===a.id);if(!r||u.role!==ADMIN&&r.uid!==u.id||r.hash===hash_(a.token))fail_('Session cannot be ended here.','FORBIDDEN');r.revoked=true;mx7SessionWrite_(r);CacheService.getScriptCache().remove('session:'+r.hash);return {ok:true};}
function mx761OwnerApproveDevice(){mx62Owner_();mx62Binding_();const ui=SpreadsheetApp.getUi(),response=ui.prompt('Approve recovery device','Enter the exact request ID displayed after signing in with your administrator password. Approve only a browser you control.',ui.ButtonSet.OK_CANCEL);if(response.getSelectedButton()!==ui.Button.OK)return;const lock=LockService.getScriptLock();lock.waitLock(8000);try{const users=readUsers_(),r=mx761ApprovalRows_().find(x=>x.id===response.getResponseText().trim()&&x.state==='pending'&&users.some(u=>u.id===x.uid&&u.role===ADMIN));if(!r)throw Error('No pending administrator request with that ID.');r.state='approved';r.decided=Math.max(Date.now(),1+Math.max(0,...mx7SessionRows_().filter(x=>x.uid===r.uid&&x.deviceKey===r.key).map(x=>Number(x.deviceBlockedAt)||0)));r.decidedBy='sheet-owner';mx761ApprovalWrite_(r);props_().setProperty('mx761AdminBootstrapped','1');}finally{lock.releaseLock();}ui.alert('Approved. Sign in again on that browser.');}
