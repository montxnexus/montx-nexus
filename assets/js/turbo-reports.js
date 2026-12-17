/* pdf-export.js */
/*
 * MontX PDF export: native browser print engine with automatic iframe fallback
 * (works even when popup blockers block window.open on desktop or mobile).
 */
(() => {
  'use strict';

  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  const safeName = value => String(value || 'MontX_Report')
    .replace(/\.pdf$/i, '')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim() || 'MontX_Report';

  function buildDocument({ filename, title, subtitle = '', content = '', footer = 'MontX Construction Management', showHeader = true, branding = null } = {}) {
    const docTitle = safeName(filename || title || 'MontX_Report');
    const profile = branding || {legalName:window.MontX?.current()?.company?.name || 'MontX'};
    const logo = /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(profile.logo||'') ? profile.logo : 'data:image/png;base64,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';
    const brandHeader = `<img src="${esc(logo)}" alt="Company logo" style="max-width:150px;max-height:76px;object-fit:contain;display:block;margin-bottom:8px"><div style="font-size:15px;font-weight:700">${esc(profile.legalName||'MontX')}</div><div style="font-size:10px;white-space:pre-line">${esc([profile.address,profile.gstin?'GSTIN: '+profile.gstin:'',profile.phone,profile.email].filter(Boolean).join(' · '))}</div>`;
    const header = showHeader ? `
      <header class="report-header">
        ${brandHeader}<div class="brand-kicker">MONTX · CONSTRUCTION MANAGEMENT</div>
        <h1>${esc(title || 'Report')}</h1>
        ${subtitle ? `<p class="report-subtitle">${esc(subtitle)}</p>` : ''}
      </header>` : brandHeader;

    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(docTitle)}</title>
<style>
  :root{color-scheme:light}
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;background:#fff;color:#1f2937;font-family:Arial,Helvetica,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font-size:11px;line-height:1.45}
  .screen-note{max-width:190mm;margin:14px auto;padding:10px 13px;border:1px solid #c7d2fe;border-radius:8px;background:#eef2ff;color:#3730a3;font-size:12px}
  .paper{width:100%;max-width:188mm;margin:0 auto;padding:0 1mm;background:#fff;min-width:0}
  .report-content{width:100%;max-width:100%;min-width:0;overflow-wrap:anywhere}
  .report-header{padding-bottom:14px;margin-bottom:18px;border-bottom:1px solid #e5e7eb;max-width:100%}
  .brand-kicker{font-size:9px;letter-spacing:1.8px;font-weight:700;color:#64748b;margin-bottom:6px}
  h1{font-size:23px;line-height:1.2;margin:0;color:#172033;font-weight:800}
  .report-subtitle{font-size:10px;color:#64748b;margin:7px 0 0}
  .report-content table{width:100%!important;max-width:100%!important;table-layout:fixed;border-collapse:collapse;page-break-inside:auto}
  .report-content th,.report-content td{max-width:100%;overflow-wrap:anywhere;word-break:normal;hyphens:auto;padding:6px 5px!important;font-size:9px!important;}
  .report-content th{vertical-align:bottom}
  .report-content td{vertical-align:top}
  .report-content .statement-head{display:flex!important;gap:10px!important;align-items:flex-start}.report-content .statement-meta{flex:1 1 0;min-width:0!important}.report-content .statement-net{flex:0 0 32%;max-width:32%}
  .report-content .statement-net{min-width:0!important;text-align:right;overflow-wrap:anywhere}
  .report-content .statement-net-amount{font-size:clamp(16px,2.6vw,24px)!important;white-space:normal!important;overflow-wrap:anywhere}
  .report-content .summary-cards{display:flex!important;gap:7px!important}
  .report-content .summary-card{flex:1 1 0!important;min-width:0!important;padding:10px 6px!important}
  .report-content .summary-card-amount{font-size:clamp(13px,2vw,18px)!important;white-space:normal!important;overflow-wrap:anywhere}
  .report-content .expense-register-table th:nth-child(1),.report-content .expense-register-table td:nth-child(1){width:9%}
  .report-content .expense-register-table th:nth-child(2),.report-content .expense-register-table td:nth-child(2){width:8%}
  .report-content .expense-register-table th:nth-child(3),.report-content .expense-register-table td:nth-child(3){width:12%}
  .report-content .expense-register-table th:nth-child(4),.report-content .expense-register-table td:nth-child(4){width:12%}
  .report-content .expense-register-table th:nth-child(5),.report-content .expense-register-table td:nth-child(5){width:21%}
  .report-content .expense-register-table th:nth-child(6),.report-content .expense-register-table td:nth-child(6){width:14%}
  .report-content .expense-register-table th:nth-child(7),.report-content .expense-register-table td:nth-child(7){width:10%}
  .report-content .expense-register-table th:nth-child(8),.report-content .expense-register-table td:nth-child(8){width:14%}
  .report-content .project-site-table th:nth-child(1),.report-content .project-site-table td:nth-child(1){width:30%}
  .report-content .project-site-table th:not(:first-child),.report-content .project-site-table td:not(:first-child){width:17.5%}
  .report-content .project-detail-table th:nth-child(1),.report-content .project-detail-table td:nth-child(1){width:10%}
  .report-content .project-detail-table th:nth-child(2),.report-content .project-detail-table td:nth-child(2){width:12%}
  .report-content .project-detail-table th:nth-child(3),.report-content .project-detail-table td:nth-child(3){width:14%}
  .report-content .project-detail-table th:nth-child(4),.report-content .project-detail-table td:nth-child(4){width:17%}
  .report-content .project-detail-table th:nth-child(5),.report-content .project-detail-table td:nth-child(5){width:29%}
  .report-content .project-detail-table th:nth-child(6),.report-content .project-detail-table td:nth-child(6){width:18%}
  thead{display:table-header-group}
  tfoot{display:table-footer-group}
  tr,th,td{break-inside:avoid;page-break-inside:avoid}
  h2,h3,h4{break-after:avoid-page;page-break-after:avoid}
  .report-footer{border-top:1px solid #e5e7eb;margin-top:22px;padding-top:9px;display:flex;justify-content:space-between;gap:12px;color:#94a3b8;font-size:9px;max-width:100%}
  .screen-note strong{font-weight:700}
  .print-now{margin-left:10px;padding:7px 12px;border:0;border-radius:6px;background:#4f46e5;color:#fff;font-weight:700;cursor:pointer}
  @page{size:A4 portrait;margin:6mm}
  @media print{
    html,body{width:100%!important;min-width:0!important;margin:0!important;padding:0!important;background:#fff!important}
    .screen-note{display:none!important}
    .paper{width:100%!important;max-width:188mm!important;margin:0 auto!important;padding:0 1mm!important;min-width:0!important}
    .report-content{width:100%!important;max-width:100%!important;min-width:0!important}
    a{color:inherit;text-decoration:none}
  }
  @media screen{
    body{background:#eef2f7;padding:18px}
    .paper{min-height:260mm;padding:16mm;background:#fff;box-shadow:0 4px 24px rgba(15,23,42,.12)}
  }
</style></head><body>
  <div class="screen-note"><strong>PDF ready.</strong> In the print dialog choose <strong>Save as PDF</strong> as the destination, then click Save. Paper size: A4. If the print dialog did not open, use this button or press Ctrl+P. <button class="print-now" id="printNow" type="button">Print / Save PDF</button></div>
  <main class="paper">${header}<section class="report-content">${content || '<p>No report details were supplied.</p>'}</section>
    <footer class="report-footer"><span>${esc(footer)}</span><span>Generated on ${esc(new Date().toLocaleDateString('en-IN'))}</span></footer>
  </main>
  <script>document.getElementById("printNow").addEventListener("click",()=>window.print());<\/script>
</body></html>`;
  }

  function printViaIframe(html) {
    const oldFrame = document.getElementById('montx-print-frame');
    if (oldFrame) oldFrame.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'montx-print-frame';
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(iframe);

    const win = iframe.contentWindow;
    const doc = win.document;
    doc.open();
    doc.write(html);
    doc.close();

    setTimeout(() => {
      try {
        win.focus();
        win.print();
      } catch (err) {
        console.error('MontX iframe print failed:', err);
        MontXDialog.notify('Could not open print dialog. Please press Ctrl+P to save as PDF.');
      }
      setTimeout(() => iframe.remove(), 60000);
    }, 250);

    return true;
  }

  async function download(options = {}) {
    try { if(window.MontXBranding && !options.branding) options={...options,branding:await MontXBranding.read()}; } catch(error) { MontXDialog.notify(error.message); return false; }
    const html = buildDocument(options);

    // Try opening a new print tab first
    const printWindow = window.open('about:blank', '_blank');

    // If popup blocker blocked window.open, print cleanly via hidden iframe instead
    if (!printWindow) {
      return printViaIframe(html);
    }

    try {
      printWindow.document.open();
      printWindow.document.write(html);
      printWindow.document.close();

      let started = false;
      const beginPrint = () => {
        if (started || printWindow.closed) return;
        started = true;
        printWindow.focus();
        printWindow.requestAnimationFrame(() => printWindow.requestAnimationFrame(() => {
          try {
            printWindow.print();
          } catch (error) {
            console.error('MontX native print failed:', error);
            MontXDialog.notify('The print dialog could not be opened. Use Ctrl+P in the new report tab.');
          }
        }));
      };

      if (printWindow.document.readyState === 'complete') setTimeout(beginPrint, 150);
      else printWindow.addEventListener('load', () => setTimeout(beginPrint, 150), { once: true });

      setTimeout(() => { if (!started && !printWindow.closed) beginPrint(); }, 700);
      return true;
    } catch (error) {
      console.error('MontX print export failed, falling back to iframe:', error);
      try { printWindow.close(); } catch {}
      return printViaIframe(html);
    }
  }

  window.MontXPdf = { download, escapeHtml: esc, buildDocument };
})();

;
/* statement-pdf.js */
/* Self-contained, downloadable A4 PDF statements. Raster pages support rupee and Unicode glyphs.
   Uses existing computed balances; never creates/updates invoices or payment records. */
(()=>{'use strict';
const enc=new TextEncoder(),W=1240,H=1754,S=64,END=H-92;
const text=x=>String(x??'');const money=c=>Number(c/100).toLocaleString('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:2});
function wrap(ctx,value,width){const lines=[];for(const paragraph of text(value).split(/\r?\n/)){let line='';for(const word of paragraph.split(/\s+/)){if(ctx.measureText(word).width>width){if(line){lines.push(line);line='';}let piece='';for(const ch of word){if(piece&&ctx.measureText(piece+ch).width>width){lines.push(piece);piece='';}piece+=ch;}line=piece;}else if(line&&ctx.measureText(line+' '+word).width>width){lines.push(line);line=word;}else line+=(line?' ':'')+word;}lines.push(line);}return lines;}
async function image(src){const i=new Image();i.src=src;try{await i.decode();return i;}catch{return null;}}
function bytesFromData(s){const raw=atob(s.split(',')[1]);return Uint8Array.from(raw,c=>c.charCodeAt(0));}
function pdf(jpegs){const out=[],offset=[0];let count=0;function put(v){const b=typeof v==='string'?enc.encode(v):v;out.push(b);count+=b.length;}function obj(id,parts){offset[id]=count;put(id+' 0 obj\n');for(const part of parts)put(part);put('\nendobj\n');}put('%PDF-1.4\n%MontX\n');obj(1,['<< /Type /Catalog /Pages 2 0 R >>']);const kids=jpegs.map((_,i)=>3+i*3);obj(2,[`<< /Type /Pages /Count ${kids.length} /Kids [${kids.map(n=>n+' 0 R').join(' ')}] >>`]);jpegs.forEach((jpg,i)=>{const page=kids[i],stream=page+1,img=page+2;obj(page,[`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${img} 0 R >> >> /Contents ${stream} 0 R >>`]);const content='q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';obj(stream,[`<< /Length ${enc.encode(content).length} >>\nstream\n`,content,'endstream']);obj(img,[`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`,jpg,'\nendstream']);});const xref=count;put(`xref\n0 ${offset.length}\n0000000000 65535 f \n`);for(let i=1;i<offset.length;i++)put(String(offset[i]).padStart(10,'0')+' 00000 n \n');put(`trailer\n<< /Size ${offset.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);return new Blob(out,{type:'application/pdf'});}
async function build(b,profile,events=[]){if(!b||!Array.isArray(b.lines)||!Array.isArray(b.sites))throw Error('Invalid bill.');const logo=await image(window.MontXBranding?.validLogo(profile.logo)?profile.logo:'assets/img/mx-light-horizontal.png');const pages=[];let c,ctx,y,page=0;const ink='#25282d',muted='#59616a',line='#d9dde1';
function font(size,bold=false){ctx.font=`${bold?'600':'400'} ${size}px Arial, sans-serif`;ctx.fillStyle=ink;ctx.textBaseline='top';}function put(t,x,yy,size=24,bold=false,color=ink){font(size,bold);ctx.fillStyle=color;ctx.fillText(text(t),x,yy);}function rule(yy){ctx.strokeStyle=line;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(S,yy);ctx.lineTo(W-S,yy);ctx.stroke();}
function finish(){if(!c)return;rule(H-70);put('Generated by MontX  •  Accounting statement, not a tax invoice',S,H-52,19,false,muted);put('Page '+page,W-165,H-52,19,false,muted);pages.push(bytesFromData(c.toDataURL('image/jpeg',.9)));}
function start(){finish();c=document.createElement('canvas');c.width=W;c.height=H;ctx=c.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);page++;y=S;if(logo){const scale=Math.min(164/logo.width,112/logo.height);ctx.drawImage(logo,S,y,logo.width*scale,logo.height*scale);}const x=logo?S+184:S;font(32,true);const lines=wrap(ctx,profile.legalName||'MontX',W-S-x);for(const l of lines){put(l,x,y,32,true);y+=40;}y=Math.max(y,S+118);for(const v of [profile.address,profile.gstin?'GSTIN: '+profile.gstin+'  •  '+(profile.state||''):'', [profile.phone,profile.email].filter(Boolean).join('  •  ')].filter(Boolean)){font(22);for(const l of wrap(ctx,v,W-2*S)){put(l,S,y,22,false,muted);y+=28;}}y+=12;ctx.fillStyle='#f28c28';ctx.fillRect(S,y,W-2*S,5);y+=24;put('MONTHLY HISAB / BILL STATEMENT',S,y,31,true);y+=44;font(25);for(const l of wrap(ctx,`${b.name}  •  ${b.month}  •  ${b.kind}`,W-2*S)){put(l,S,y,25);y+=32;}y+=10;}
function ensure(n){if(y+n>END)start();}function para(t,size=23,bold=false){font(size,bold);const lines=wrap(ctx,t,W-2*S);for(const l of lines){ensure(size+9);put(l,S,y,size,bold);y+=size+9;}y+=8;}
function table(title,heads,widths,rows){function head(){ensure(100);put(title,S,y,26,true);y+=38;ctx.fillStyle='#eef0f2';ctx.fillRect(S,y,W-2*S,48);let x=S;heads.forEach((h,i)=>{put(h,x+10,y+12,21,true);x+=widths[i];});y+=50;}head();for(const row of rows){font(21);let lists=row.map((v,i)=>wrap(ctx,v,widths[i]-20));let longest=Math.max(...lists.map(l=>l.length));let pos=0;while(pos<longest){let avail=Math.floor((END-y-16)/28);if(avail<1){start();head();avail=Math.max(1,Math.floor((END-y-16)/28));}const n=Math.min(avail,longest-pos),height=n*28+16;let x=S;lists.forEach((l,i)=>{for(let k=0;k<n;k++)if(l[pos+k]!==undefined)put(l[pos+k],x+10,y+8+k*28,21);x+=widths[i];});y+=height;rule(y);pos+=n;}}y+=26;}
start();para(`Known billed: ${money(b.gross)}    Paid: ${money(b.paid)}    Due: ${money(b.due)}`,26,true);if(b.missing)para(`${b.missing} unpriced entries. Totals are incomplete until rates are supplied.`,23,true);if(b.credit)para(`Unallocated credit: ${money(b.credit)}`);
table('Site breakdown',['Site','Billed','Paid','Due'],[380,244,244,244],b.sites.map(s=>[s.name,money(s.gross),money(s.paid),money(s.due)]));
table('Source entries',['Date','Site','Description','Qty','Rate','Amount'],[150,176,298,130,174,184],b.lines.map(l=>[l.date,l.site,l.label,l.quantity,l.rate===null?'—':money(Math.round(l.rate*100)),l.amount===null?'Rate required':money(l.amount)]));
if(events.length)table('Payment history',['Date','Mode','Amount','Reference'],[170,210,220,512],events.map(e=>[e.date,e.mode,money((e.kind==='reversal'?-1:1)*e.cents),(e.kind==='reversal'?'Reversal · ':'')+text(e.reference)]));if(profile.bank)para('Payment details: '+profile.bank);if(profile.terms)para('Notes: '+profile.terms);para('This statement summarizes recorded amounts; it does not calculate GST or constitute a tax invoice.',20);finish();if(!pages.length)throw Error('No PDF pages generated.');return pdf(pages);}
function filename(b){return `MontX_Hisab_${text(b.name)}_${text(b.month)}`.replace(/[^\p{L}\p{N}_.-]+/gu,'_').slice(0,140)+'.pdf';}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
window.MontXStatementPDF={build,filename,download};
})();

