/* RD-Fortbildung – Fortbildungsnachweis Rettungsdienst
   Alle Daten bleiben lokal auf dem Gerät (IndexedDB). */
'use strict';
{
const APP_VERSION='1.3.0';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>ymd(new Date());
const fmtD=s=>{if(!s)return '';const [y,m,d]=s.split('-');return d+'.'+m+'.'+y};
const parseD=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const num=(n,d=2)=>(+n||0).toLocaleString('de-DE',{maximumFractionDigits:d});
const pn=(v,d)=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)&&n>=0?n:d};
const ls={get(k,d){try{const v=localStorage.getItem('rdfb.'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('rdfb.'+k,JSON.stringify(v))}catch(e){}}};
const DEF_KAT=['Reanimation','Notfallmedizin','Traumaversorgung','Kindernotfälle','Medikamente / Pharmakologie','Hygiene','Recht / Dokumentation','Kommunikation / Psychologie','Praxisanleitung','Technik / Medizinprodukte','MANV / Großschadenslage'];
const KCOL=['#d42a1a','#1d5fbf','#1f7a3a','#d97a00','#6b3fa0','#0f8a8a','#a8326e','#7a6a00','#3a3a3a','#b0471b','#2f6f9f'];
const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;

const S={fb:[],profil:{},files:new Map(),editId:null,year:String(new Date().getFullYear()),fz:[],oz:[],formOpen:false};

/* ---------- Lokaler Speicher (IndexedDB) ---------- */
const DB={
 db:null,
 open(){return new Promise((ok,no)=>{const r=indexedDB.open('rd-fortbildung',1);
  r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('fb',{keyPath:'id'});d.createObjectStore('files',{keyPath:'id'});d.createObjectStore('kv')};
  r.onsuccess=()=>{this.db=r.result;ok()};r.onerror=()=>no(r.error)})},
 tx(store,mode,fn){return new Promise((ok,no)=>{const t=this.db.transaction(store,mode);const s=t.objectStore(store);let res;const q=fn(s);if(q)q.onsuccess=()=>{res=q.result};t.oncomplete=()=>ok(res);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error)})},
 all(store){return this.tx(store,'readonly',s=>s.getAll())},
 put(store,v,k){return this.tx(store,'readwrite',s=>k===undefined?s.put(v):s.put(v,k))},
 del(store,k){return this.tx(store,'readwrite',s=>s.delete(k))},
 get(store,k){return this.tx(store,'readonly',s=>s.get(k))}
};
async function persist(){try{if(navigator.storage?.persist&&!(await navigator.storage.persisted()))await navigator.storage.persist()}catch(e){}}
async function load(){
 try{await DB.open();
  const [fb,files,profil]=await Promise.all([DB.all('fb'),DB.all('files'),DB.get('kv','profil')]);
  S.fb=fb;S.profil=profil||{};S.files=new Map(files.map(f=>[f.id,f]));
 }catch(e){console.error(e);setStatus('Der lokale Speicher ist nicht verfügbar (z. B. im privaten Modus). Einträge gehen beim Schließen verloren.')}
 renderAll();
}
const store={
 async put(x){const i=S.fb.findIndex(e=>e.id===x.id);i<0?S.fb.push(x):S.fb[i]=x;renderAll();
  try{await DB.put('fb',x);persist()}catch(e){toast('Speichern fehlgeschlagen. Ist der Gerätespeicher voll?')}},
 async del(id){S.fb=S.fb.filter(e=>e.id!==id);renderAll();try{await DB.del('fb',id)}catch(e){}},
 async profil(p){S.profil=p;renderAll();try{await DB.put('kv',p,'profil')}catch(e){toast('Speichern fehlgeschlagen.')}}
};
function setStatus(t){const n=$('status');n.textContent=t;n.hidden=!t}

/* ---------- Rechnen ---------- */
const ueMin=()=>+S.profil.ue||45;
const soll=()=>pn(S.profil.soll,30)||30;
const hrs=x=>x.einheit==='UE'?(+x.umfang||0)*ueMin()/60:(+x.umfang||0);
const FS='Fern synchron',FA='Fern asynchron';
const fernArt=x=>x.form===FS?'s':x.form===FA?'a':'';
const FORM_L={[FS]:'Fernunterricht synchron',[FA]:'Fernunterricht asynchron'};
const formL=x=>FORM_L[x.form]||x.form||'';
const fernMax=()=>pn(S.profil.fernMax,10);
const minSync=()=>Math.min(pn(S.profil.minSync,2.5),fernMax()||Infinity);
function bil1(e){let p=0,s=0,a=0;e.forEach(x=>{const h=hrs(x),f=fernArt(x);if(f==='s')s+=h;else if(f==='a')a+=h;else p+=h});
 const fm=fernMax(),ms=minSync();let ac=a,fc=s+a;
 if(fm){ac=Math.min(a,Math.max(0,fm-ms));fc=Math.min(fm,s+ac)}
 return {raw:p+s+a,p,s,a,fern:s+a,fc,cnt:p+fc,cut:s+a-fc,asyncCut:a-ac}}
function bilanz(e){const by=new Map();e.forEach(x=>{const y=(x.datum||'').slice(0,4);if(!by.has(y))by.set(y,[]);by.get(y).push(x)});
 const t={raw:0,p:0,s:0,a:0,fern:0,fc:0,cnt:0,cut:0,asyncCut:0};by.forEach(l=>{const b=bil1(l);for(const k in t)t[k]+=b[k]});return t}
function fernText(b,html=true){if(!b.fern)return '';const fm=fernMax(),ms=minSync(),B=html?s=>'<b>'+s+'</b>':s=>s;
 let t=`${B('Fernunterricht:')} ${num(b.fern)} Std erfasst (${num(b.s)} synchron, ${num(b.a)} asynchron), ${B(num(b.fc)+' Std angerechnet')}`;
 if(fm)t+=` · max. ${num(fm)} Std/Jahr, davon mind. ${num(ms)} Std synchron`;
 if(b.asyncCut>0&&b.s<ms)t+=`. Mit ${num(Math.min(ms-b.s,b.asyncCut))} Std mehr synchronem Fernunterricht würde mehr angerechnet.`;
 else if(b.cut>0)t+=`. ${num(b.cut)} Std werden nicht angerechnet.`;
 return t}
const hasZ=x=>Array.isArray(x.zert)&&x.zert.length>0;
const endD=x=>x.bis&&x.bis>x.datum?x.bis:x.datum;
const isPlan=x=>(endD(x)||'')>today();
const done=e=>e.filter(x=>!isPlan(x));
const planHrs=e=>Math.max(0,bil1(e).cnt-bil1(done(e)).cnt);
const sorted=()=>[...S.fb].sort((a,b)=>(b.datum||'').localeCompare(a.datum||''));
const inYear=y=>sorted().filter(x=>!y||(x.datum||'').startsWith(y));
const kats=()=>S.profil.kats?.length?S.profil.kats:DEF_KAT;
const katCol=k=>{const i=kats().indexOf(k);return i>=0?KCOL[i%KCOL.length]:'#666'};
const years=()=>{const s=new Set(S.fb.map(x=>(x.datum||'').slice(0,4)).filter(Boolean));s.add(String(new Date().getFullYear()));return [...s].sort().reverse()};

/* ---------- Kopfkarte ---------- */
function renderHead(){
 const ys=years();if(!ys.includes(S.year))S.year=ys[0];
 $('hJahr').innerHTML=ys.map(y=>`<option${y===S.year?' selected':''}>${esc(y)}</option>`).join('');
 $('pName').textContent=S.profil.name||'Name noch nicht eingetragen';
 $('pMeta').textContent=[S.profil.quali,S.profil.wache].filter(Boolean).join(' · ')||'Qualifikation und Wache in den Einstellungen eintragen';
 const all=inYear(S.year),e=done(all),pl=all.filter(isPlan),B=bil1(e),h=B.cnt,ph=planHrs(all),so=soll(),pct=Math.min(100,h/so*100),ppct=Math.min(100-pct,ph/so*100);
 const ft=fernText(B);$('pFern').hidden=!ft;$('pFern').innerHTML=ft;
 $('pStd').textContent=num(h);$('pSoll').textContent='von '+num(so)+' Stunden '+S.year+(B.cut>0?' angerechnet ('+num(B.raw)+' erfasst)':'');
 $('pFill').style.width=pct+'%';$('pFill').className=h>=so?'done':'';
 $('pPlan').style.left=pct+'%';$('pPlan').style.width=ppct+'%';
 $('pLeg').innerHTML=`<span><i class="ld"></i>${num(h)} Std abgeleistet</span>`+(pl.length?`<span><i class="lp"></i>${num(ph)} Std geplant (${pl.length} ${pl.length===1?'Termin':'Termine'})</span>`:'');
 $('pBar').setAttribute('aria-valuemax',so);$('pBar').setAttribute('aria-valuenow',h.toFixed(2));
 $('pScaleEnd').textContent=num(so)+' Std Soll';
 $('sCount').textContent=e.length+(pl.length?' + '+pl.length:'');$('sCountL').textContent=pl.length?'abgeleistet + geplant':'Fortbildungen';$('sOpen').textContent=num(Math.max(0,so-h));
 const zc=e.filter(hasZ).length;$('sZert').textContent=zc+'/'+e.length;
 const cy=String(new Date().getFullYear());
 $('sTage').textContent=S.year===cy?Math.round((new Date(+cy,11,31)-parseD(today()))/864e5):S.year<cy?'vorbei':'–';
 const miss=e.length-zc,ch=[];
 if(h>=so)ch.push(`<span class="chip ok">Pflichtstunden ${esc(S.year)} erfüllt</span>`);
 else{const late=S.year<cy||(S.year===cy&&new Date().getMonth()>=9);ch.push(`<span class="chip ${late?'bad':'warn'}">Noch ${num(so-h)} Std offen</span>`);
  if(ph>0)ch.push(h+ph>=so?'<span class="chip ok">Mit geplanten Terminen erfüllt</span>':`<span class="chip warn">Auch mit geplanten fehlen noch ${num(so-h-ph)} Std</span>`)}
 if(B.cut>0)ch.push(`<span class="chip warn">${num(B.cut)} Std Fernunterricht nicht angerechnet</span>`);
 if(B.a>0&&B.s<minSync())ch.push(`<span class="chip warn">Synchroner Fernunterricht: ${num(B.s)} von ${num(minSync())} Std</span>`);
 if(pl.length)ch.push(`<button type="button" class="chip none" data-showplan="1">${pl.length} geplant, nächster Termin ${fmtD([...pl].sort((a,b)=>a.datum.localeCompare(b.datum))[0].datum)}</button>`);
 if(!e.length)ch.push('<span class="chip none">Noch keine abgeleistete Fortbildung in '+esc(S.year)+'</span>');
 else if(miss)ch.push(`<button type="button" class="chip bad" data-showmiss="1">${miss} ${miss===1?'Fortbildung':'Fortbildungen'} ohne Zertifikat</button>`);
 else ch.push('<span class="chip ok">Alle Zertifikate hinterlegt</span>');
 const lb=S.profil.lastBackup,old=!lb||(Date.now()-lb)>60*864e5;
 if(S.fb.length&&old)ch.push(`<button type="button" class="chip warn" data-go="export">${lb?'Letzte Sicherung '+fmtD(ymd(new Date(lb))):'Noch keine Datensicherung'}</button>`);
 $('checks').innerHTML=ch.join('');
}

/* ---------- Dateien (Zertifikate) ---------- */
const urls=new Map();
const fUrl=id=>{if(urls.has(id))return urls.get(id);const f=S.files.get(id);if(!f)return '';const u=URL.createObjectURL(f.blob);urls.set(id,u);return u};
const isImg=t=>/^image\//.test(t||'');
function zChip(z,rm){const u=fUrl(z.id),missing=!u;
 return `<span class="zwrap"><button type="button" class="zf" data-view="${esc(z.id)}" ${missing?'disabled title="Datei fehlt auf diesem Gerät"':''}>${isImg(z.type)&&u?`<img src="${u}" alt="">`:`<b class="pdf">${isImg(z.type)?'BILD':'PDF'}</b>`}<span>${esc(z.name||'Zertifikat')}${missing?' (fehlt)':''}</span></button>${rm!=null?`<button type="button" class="link" data-zrm="${rm}" aria-label="Datei entfernen">✕</button>`:''}</span>`}
async function shrink(file){
 if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size<1.5e6)return file;
 try{const bmp=await createImageBitmap(file);const k=Math.min(1,2200/Math.max(bmp.width,bmp.height));const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));return b&&b.size<file.size?new File([b],file.name.replace(/\.\w+$/,'')+'.jpg',{type:'image/jpeg'}):file}catch(e){return file}}
async function sniff(f){
 const n=(f.name||'').toLowerCase();let h=new Uint8Array(0);
 try{h=new Uint8Array(await f.slice(0,12).arrayBuffer())}catch(e){}
 const at=(i,...b)=>b.every((v,k)=>h[i+k]===v);
 if(at(0,0x25,0x50,0x44,0x46))return 'application/pdf';
 if(at(0,0xFF,0xD8,0xFF))return 'image/jpeg';
 if(at(0,0x89,0x50,0x4E,0x47))return 'image/png';
 if(at(0,0x52,0x49,0x46,0x46)&&at(8,0x57,0x45,0x42,0x50))return 'image/webp';
 if(at(0,0x47,0x49,0x46))return 'image/gif';
 if(at(4,0x66,0x74,0x79,0x70))return /\.hei[cf]$/.test(n)||/^image\/hei/.test(f.type)?'image/heic':'';
 if(f.type==='application/pdf'||/\.pdf$/.test(n))return 'application/pdf';
 if(/^image\//.test(f.type))return f.type;
 return ''}
async function addFiles(list){
 const out=[];
 for(let f of list){
  const type=await sniff(f);
  if(!type){toast('„'+(f.name||'Datei')+'“ ist weder PDF noch Bild.');continue}
  if(type!==f.type)f=new File([f],f.name||(type==='application/pdf'?'Zertifikat.pdf':'Zertifikat'),{type});
  if(type==='application/pdf'&&!/\.pdf$/i.test(f.name))f=new File([f],f.name+'.pdf',{type});
  f=await shrink(f);
  const rec={id:uid(),blob:f,name:f.name||'Zertifikat',type:f.type,size:f.size};
  try{await DB.put('files',rec);S.files.set(rec.id,rec);out.push({id:rec.id,name:rec.name,type:rec.type,size:rec.size})}
  catch(e){toast('„'+f.name+'“ konnte nicht gespeichert werden. Ist der Speicher voll?')}
 }
 if(out.length)persist();
 return out;
}
function dropFile(id){S.files.delete(id);if(urls.has(id)){URL.revokeObjectURL(urls.get(id));urls.delete(id)}DB.del('files',id).catch(()=>{})}
let viewId=null;
let pdfjsP=null,viewTok=0;
function loadPdfjs(){if(!pdfjsP)pdfjsP=import('./vendor/pdfjs/pdf.min.js').then(m=>{m.GlobalWorkerOptions.workerSrc=new URL('vendor/pdfjs/pdf.worker.min.js',location.href).href;return m}).catch(e=>{pdfjsP=null;throw e});return pdfjsP}
async function renderPdf(f,tok){
 const body=$('vBody');body.innerHTML='<p class="vmsg">PDF wird geladen …</p>';
 try{const pdfjs=await loadPdfjs();const task=pdfjs.getDocument({data:new Uint8Array(await f.blob.arrayBuffer()),isEvalSupported:false}),doc=await task.promise;
  if(tok!==viewTok)return;body.innerHTML='';
  const n=Math.min(doc.numPages,30),w=Math.max(280,body.clientWidth-16),dpr=Math.min(2,devicePixelRatio||1);
  for(let i=1;i<=n;i++){const pg=await doc.getPage(i);if(tok!==viewTok)return;
   const v1=pg.getViewport({scale:1}),sc=w/v1.width,vp=pg.getViewport({scale:sc*dpr});
   const c=document.createElement('canvas');c.width=Math.floor(vp.width);c.height=Math.floor(vp.height);c.style.width=Math.floor(vp.width/dpr)+'px';c.className='vpage';c.setAttribute('aria-label','Seite '+i);
   body.appendChild(c);await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise}
  if(doc.numPages>n)body.insertAdjacentHTML('beforeend',`<p class="vmsg">Es werden die ersten ${n} von ${doc.numPages} Seiten gezeigt. Das ganze PDF öffnest du über „Teilen / Speichern“.</p>`);
  task.destroy()}
 catch(e){console.error(e);if(tok!==viewTok)return;
  body.innerHTML=`<iframe src="${fUrl(viewId)}" title="${esc(f.name)}"></iframe><p class="vmsg">Falls hier nichts zu sehen ist: über „Teilen / Speichern“ in einer PDF-App öffnen.</p>`}}
function openViewer(id){const f=S.files.get(id);if(!f)return;viewId=id;const tok=++viewTok;$('vName').textContent=f.name;
 $('viewer').showModal();
 if(isImg(f.type))$('vBody').innerHTML=`<img src="${fUrl(id)}" alt="${esc(f.name)}">`;else renderPdf(f,tok)}
$('vClose').addEventListener('click',()=>{viewTok++;$('viewer').close();$('vBody').innerHTML=''});
$('viewer').addEventListener('close',()=>{viewTok++;$('vBody').innerHTML=''});
$('vShare').addEventListener('click',()=>{const f=S.files.get(viewId);if(f)saveBlob(f.blob,f.name)});

/* ---------- Liste ---------- */
function renderList(){
 const q=$('fSearch').value.trim().toLowerCase(),fk=$('fKat').value,fz=$('fZert').value;
 const all=inYear(S.year);
 const rows=all.filter(x=>(!fk||x.kat===fk)&&(!fz||(fz==='plan'?isPlan(x):!isPlan(x)&&(fz==='mit')===hasZ(x)))&&(!q||[x.titel,x.kat,x.anb,x.ort,x.notiz,formL(x)].join(' ').toLowerCase().includes(q)));
 $('listHint').textContent=all.length?`Zeigt ${rows.length} von ${all.length} Fortbildungen aus ${S.year}. Jahr oben in der Kopfkarte wechseln.`:'';
 if(!S.fb.length){$('list').innerHTML='<div class="empty"><p>Noch keine Fortbildung erfasst.</p><button class="pri" data-go="neu">Erste Fortbildung eintragen</button></div>';return}
 if(!all.length){$('list').innerHTML=`<div class="empty"><p>Für ${esc(S.year)} ist noch nichts eingetragen.</p><button class="pri" data-go="neu">Fortbildung eintragen</button></div>`;return}
 if(!rows.length){$('list').innerHTML='<div class="empty">Keine Einträge für diese Auswahl.</div>';return}
 $('list').innerHTML=rows.map(x=>{const z=hasZ(x),pl=isPlan(x);
  return `<article class="item ${pl?'plan':z?'has':'miss'}">
   <div>${pl?'<span class="tag ptag">Geplant</span>':''}<span class="tag" style="background:${esc(katCol(x.kat))}">${esc(x.kat||'Ohne Kategorie')}</span><span class="kw">${esc(x.titel)}</span>
   <div class="meta">${fmtD(x.datum)}${x.bis&&x.bis!==x.datum?' – '+fmtD(x.bis):''} · ${esc(formL(x))}</div>
   ${x.anb||x.ort?`<div class="meta">${esc([x.anb,x.ort].filter(Boolean).join(' · '))}</div>`:''}
   ${x.notiz?`<div class="meta">${esc(x.notiz)}</div>`:''}</div>
   <div class="nums">${num(hrs(x))} Std<small>${pl?'geplant ':''}${x.einheit==='UE'?num(x.umfang)+' UE':''}</small></div>
   <div class="zs">${pl?`<span class="meta">Noch nicht abgeleistet. Zertifikat ab ${fmtD(endD(x))} hochladen.</span>${z?x.zert.map(f=>zChip(f)).join(''):''}`:z?x.zert.map(f=>zChip(f)).join(''):`<span class="zmiss">Kein Zertifikat hinterlegt</span><button class="link" data-qup="${esc(x.id)}" data-kind="pdf">Datei wählen</button><button class="link" data-qup="${esc(x.id)}" data-kind="img">Foto aufnehmen</button>`}</div>
   <div class="act">${z&&!pl?`<button class="link" data-qup="${esc(x.id)}" data-kind="pdf">+ Datei</button><button class="link" data-qup="${esc(x.id)}" data-kind="img">+ Foto</button>`:''}<button class="link" data-edit="${esc(x.id)}">Bearbeiten</button><button class="link" data-copy="${esc(x.id)}">Als Vorlage</button><button class="link" data-del="${esc(x.id)}">Löschen</button></div>
  </article>`}).join('');
}
function renderFilters(){
 const sel=$('fKat'),v=sel.value,used=[...new Set(S.fb.map(x=>x.kat).filter(Boolean))];
 const all=[...new Set([...kats(),...used])];
 sel.innerHTML='<option value="">Alle Kategorien</option>'+all.map(k=>`<option value="${esc(k)}">${esc(k)}</option>`).join('');
 if(all.includes(v))sel.value=v;
}
function renderDatalists(){
 const uniq=k=>[...new Set(sorted().map(x=>x[k]).filter(Boolean))].slice(0,40);
 const opts=a=>a.map(v=>`<option value="${esc(v)}">`).join('');
 $('dlTitel').innerHTML=opts(uniq('titel'));$('dlAnb').innerHTML=opts(uniq('anb'));$('dlOrt').innerHTML=opts(uniq('ort'));
 $('dlKat').innerHTML=opts([...new Set([...kats(),...uniq('kat')])]);
}

/* ---------- Auswertung ---------- */
function bars(el,ent,max,mark){
 el.innerHTML=ent.length?ent.map(([k,v,c,pv])=>`<div class="sum"><span>${esc(k)}</span><div class="t"><div class="b${mark&&v>=mark?' done':''}" style="width:${Math.min(100,v/max*100)}%${c?';background:'+esc(c):''}"></div>${pv?`<div class="bp" style="left:${Math.min(100,v/max*100)}%;width:${Math.min(100,pv/max*100)}%"></div>`:''}${mark?`<i class="s" style="left:calc(${mark/max*100}% - 1px)"></i>`:''}</div><b>${num(v,1)} Std${pv?' <small>+ '+num(pv,1)+' geplant</small>':''}</b></div>`).join(''):'<p class="help">Keine Einträge.</p>';
}
function renderAuswertung(){
 const so=soll(),ye=years().map(y=>{const a=inYear(y);return [y,bil1(done(a)).cnt,null,planHrs(a)]});
 bars($('aJahr'),ye,Math.max(so*1.15,...ye.map(e=>e[1]+e[3])),so);
 const e=done(inYear(S.year)),B=bil1(e),pk=new Map(),pm=new Map();
 const fe=[['Präsenz u. a.',B.p],['Fern synchron',B.s],['Fern asynchron',B.a],['Fern angerechnet',B.fc]].filter(x=>x[1]>0);
 $('aFernH').textContent='Präsenz und Fernunterricht '+S.year;bars($('aFern'),fe,Math.max(1,...fe.map(x=>x[1])));$('aFernT').innerHTML=fernText(B);
 e.forEach(x=>{const k=x.kat||'Ohne Kategorie';pk.set(k,(pk.get(k)||0)+hrs(x));const m=+(x.datum||'').slice(5,7);pm.set(m,(pm.get(m)||0)+hrs(x))});
 $('aKatH').textContent='Stunden pro Kategorie '+S.year+' (erfasst)';$('aMonH').textContent='Stunden pro Monat '+S.year+' (erfasst)';
 const ke=[...pk].sort((a,b)=>b[1]-a[1]).map(([k,v])=>[k,v,katCol(k)]);
 bars($('aKat'),ke,Math.max(1,...ke.map(e=>e[1])));
 const MON=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
 const me=[...pm].sort((a,b)=>a[0]-b[0]).map(([m,v])=>[MON[m-1],v]);
 bars($('aMon'),me,Math.max(1,...me.map(e=>e[1])));
}

/* ---------- Einstellungen ---------- */
let installEvt=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;renderInstall()});
addEventListener('appinstalled',()=>{installEvt=null;renderInstall();toast('App installiert')});
function renderInstall(){
 const el=$('install');
 if(standalone){el.innerHTML='<p class="help">Die App ist installiert und läuft auch ohne Internet.</p>';return}
 if(installEvt){el.innerHTML='<p class="help">Installiere die App auf deinem Startbildschirm. Sie läuft dann wie eine normale App, auch ohne Internet.</p><div class="row"><button class="pri" id="btnInstall">App installieren</button></div>';return}
 el.innerHTML=isIOS
  ?'<p class="help">So kommt die App auf deinen iPhone- oder iPad-Startbildschirm:</p><ol class="steps"><li>Diese Seite in <b>Safari</b> öffnen.</li><li>Unten auf <b>Teilen</b> tippen (Quadrat mit Pfeil nach oben).</li><li><b>Zum Home-Bildschirm</b> wählen und „Hinzufügen“ tippen.</li></ol><p class="help">Wichtig: Nutze die App danach immer über das Symbol auf dem Startbildschirm. Nur dort bleiben die Daten dauerhaft gespeichert.</p>'
  :'<p class="help">So kommt die App auf deinen Startbildschirm:</p><ol class="steps"><li>Diese Seite in <b>Chrome</b> öffnen.</li><li>Oben rechts auf das <b>Drei-Punkte-Menü</b> tippen.</li><li><b>App installieren</b> bzw. <b>Zum Startbildschirm hinzufügen</b> wählen.</li></ol>';
}
async function renderStoreInfo(){
 let t=`${S.fb.length} Fortbildungen, ${S.files.size} Dateien. App-Version ${APP_VERSION}.`;
 try{if(navigator.storage?.estimate){const e=await navigator.storage.estimate();t=`${num((e.usage||0)/1048576,1)} MB belegt · `+t}
  if(navigator.storage?.persisted)t+=(await navigator.storage.persisted())?' Speicher ist vor automatischem Löschen geschützt.':' Der Browser darf den Speicher bei Platzmangel leeren, deshalb regelmäßig sichern.'}catch(e){}
 $('storeInfo').textContent=t}
function renderSettings(){
 const f=document.activeElement;
 [['sName','name'],['sQuali','quali'],['sWache','wache']].forEach(([i,k])=>{if(f!==$(i))$(i).value=S.profil[k]||''});
 if(f!==$('sSoll'))$('sSoll').value=num(soll());
 if(f!==$('sUE'))$('sUE').value=String(ueMin());
 if(f!==$('sFern'))$('sFern').value=num(fernMax());
 if(f!==$('sSync'))$('sSync').value=num(pn(S.profil.minSync,2.5));
 const k=kats();
 $('kList').innerHTML=k.map((v,i)=>`<div class="kat"><span class="dot" style="background:${KCOL[i%KCOL.length]}"></span><span>${esc(v)}</span><div class="row" style="gap:0"><button class="link" data-kup="${i}" aria-label="Nach oben" ${i?'':'disabled'}>↑</button><button class="link" data-kdel="${i}">Löschen</button></div></div>`).join('');
 renderInstall();renderStoreInfo();
}
const saveProfil=async(patch,msg)=>{await store.profil({...S.profil,...patch});if(msg)toast(msg)};
$('btnProfil').addEventListener('click',()=>saveProfil({name:$('sName').value.trim(),quali:$('sQuali').value.trim(),wache:$('sWache').value.trim(),soll:pn($('sSoll').value,30)||30,ue:+$('sUE').value,fernMax:pn($('sFern').value,10),minSync:pn($('sSync').value,2.5)},'Daten gespeichert'));
$('kForm').addEventListener('submit',ev=>{ev.preventDefault();const v=$('kNew').value.trim();if(!v)return;if(kats().includes(v)){toast('Gibt es schon');return}$('kNew').value='';saveProfil({kats:[...kats(),v]},'Kategorie hinzugefügt')});
$('kList').addEventListener('click',ev=>{const t=ev.target.closest('button');if(!t)return;const k=[...kats()];
 if(t.dataset.kup){const i=+t.dataset.kup;[k[i-1],k[i]]=[k[i],k[i-1]];saveProfil({kats:k})}
 if(t.dataset.kdel){const i=+t.dataset.kdel,old=[...k];k.splice(i,1);saveProfil({kats:k}).then(()=>toast('„'+old[i]+'“ gelöscht. Bestehende Einträge behalten sie.',{label:'Rückgängig',fn:()=>saveProfil({kats:old})}))}});

function renderAll(){renderHead();renderFilters();renderList();renderDatalists();renderAuswertung();renderSettings();renderExport()}

/* ---------- Navigation ---------- */
const VIEWS=['fortbildungen','neu','auswertung','einstellungen','export'];
function show(){
 let v=location.hash.slice(1);if(!VIEWS.includes(v))v='fortbildungen';
 if(v==='neu'&&!S.formOpen){S.formOpen=true;if(!S.editId)resetForm()}
 if(v!=='neu'&&S.formOpen)abandonForm();
 VIEWS.forEach(x=>$('v-'+x).hidden=x!==v);
 $('btnNew').hidden=v!=='fortbildungen';
 const tab=v==='neu'?'fortbildungen':v;
 document.querySelectorAll('nav a').forEach(a=>a.dataset.v===tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 ls.set('view',v);
}
function go(v){if(location.hash==='#'+v)show();else location.hash=v}
addEventListener('hashchange',()=>{show();scrollTo(0,0)});
$('hJahr').addEventListener('change',e=>{S.year=e.target.value;renderAll()});

/* ---------- Formular ---------- */
function renderFZ(){$('fZlist').innerHTML=S.fz.length?S.fz.map((z,i)=>zChip(z,i)).join(''):'<span class="zmiss">Noch kein Zertifikat</span>'}
$('zPick').addEventListener('click',()=>{if(!$('zPick').disabled)$('zImg').click()});
$('zPickPdf').addEventListener('click',()=>{if(!$('zPickPdf').disabled)$('zPdf').click()});
const onForm=async ev=>{const f=[...ev.target.files];ev.target.value='';const r=await addFiles(f);if(r.length){S.fz.push(...r);renderFZ();toast(r.length===1?'Datei hinzugefügt':r.length+' Dateien hinzugefügt')}};
['zImg','zPdf'].forEach(i=>$(i).addEventListener('change',onForm));
const dz=$('drop');
dz.addEventListener('dragover',e=>{e.preventDefault();dz.classList.add('over')});
dz.addEventListener('dragleave',()=>dz.classList.remove('over'));
dz.addEventListener('drop',async e=>{e.preventDefault();dz.classList.remove('over');if($('zPick').disabled){toast('Zertifikate erst nach der Fortbildung hochladen.');return}const r=await addFiles([...e.dataTransfer.files]);if(r.length){S.fz.push(...r);renderFZ()}});
$('fZlist').addEventListener('click',e=>{const t=e.target.closest('[data-zrm]');if(!t)return;S.fz.splice(+t.dataset.zrm,1);renderFZ()});
let quickId=null;
const onQuick=async ev=>{const f=[...ev.target.files];ev.target.value='';const x=S.fb.find(e=>e.id===quickId);if(!x||isPlan(x))return;
 const r=await addFiles(f);if(!r.length)return;await store.put({...x,zert:[...(x.zert||[]),...r],updated:Date.now()});toast('Zertifikat gespeichert')};
['qImg','qPdf'].forEach(i=>$(i).addEventListener('change',onQuick));

function umfHelp(){const v=pn($('iUmfang').value,0);$('umfHelp').textContent=$('iEinheit').value==='UE'?(v?'= '+num(v*ueMin()/60)+' Stunden ':'')+'(1 UE = '+ueMin()+' Min.)':''}
function fernHelp(){const f=$('iForm').value;if(f!==FS&&f!==FA){$('fernHelp').textContent='';return}
 const y=($('iDatum').value||today()).slice(0,4),B=bil1(inYear(y).filter(x=>x.id!==S.editId)),fm=fernMax(),ms=minSync();
 $('fernHelp').textContent=fm?`Fernunterricht: max. ${num(fm)} Std/Jahr anrechenbar, davon mind. ${num(ms)} Std synchron. Bisher ${y}: ${num(B.s)} Std synchron, ${num(B.a)} Std asynchron, ${num(B.fc)} Std angerechnet.`:'Fernunterricht ist in den Einstellungen nicht begrenzt.'}
['iUmfang','iEinheit'].forEach(i=>$(i).addEventListener('input',umfHelp));
['iForm','iDatum','iUmfang','iEinheit'].forEach(i=>$(i).addEventListener('input',fernHelp));
function zState(){const b=$('iBis').value,d=$('iDatum').value,end=b&&b>d?b:d,pl=!!end&&end>today();
 $('zPick').disabled=$('zPickPdf').disabled=pl;$('zHelp').textContent=pl?`Geplanter Termin: Das Zertifikat kannst du ab dem ${fmtD(end)} hochladen.`:'PDF oder Bild aus deinen Dateien, Downloads oder deiner Cloud wählen – oder das Zertifikat direkt abfotografieren. Mehrere Dateien möglich.';
 $('btnSave').textContent=S.editId?'Änderungen speichern':pl?'Als geplant speichern':'Speichern'}
['iDatum','iBis'].forEach(i=>$(i).addEventListener('input',zState));
function resetForm(tpl){
 S.editId=null;$('formTitle').textContent='Neue Fortbildung';$('btnSave').textContent='Speichern';
 $('iTitel').value=tpl?.titel||'';$('iDatum').value=today();$('iBis').value='';
 $('iUmfang').value=tpl?num(tpl.umfang):'';$('iEinheit').value=tpl?.einheit||ls.get('einheit','Std');
 $('iKat').value=tpl?.kat||'';$('iForm').value=tpl?.form||'Präsenz';$('iAnb').value=tpl?.anb||'';$('iOrt').value=tpl?.ort||'';$('iNotiz').value='';
 S.fz=[];S.oz=[];renderFZ();$('formErr').textContent='';umfHelp();fernHelp();zState();
}
function fillForm(x){
 S.editId=x.id;$('formTitle').textContent='Fortbildung bearbeiten';$('btnSave').textContent='Änderungen speichern';
 $('iTitel').value=x.titel||'';$('iDatum').value=x.datum||'';$('iBis').value=x.bis||'';$('iUmfang').value=num(x.umfang);$('iEinheit').value=x.einheit||'Std';
 $('iKat').value=x.kat||'';$('iForm').value=x.form||'Präsenz';$('iAnb').value=x.anb||'';$('iOrt').value=x.ort||'';$('iNotiz').value=x.notiz||'';
 S.fz=[...(x.zert||[])];S.oz=[...(x.zert||[])];renderFZ();$('formErr').textContent='';umfHelp();fernHelp();zState();
}
function abandonForm(){const keep=new Set(S.oz.map(z=>z.id));S.fz.filter(z=>!keep.has(z.id)).forEach(z=>dropFile(z.id));S.fz=[];S.oz=[];S.editId=null;S.formOpen=false}
$('form').addEventListener('submit',async ev=>{
 ev.preventDefault();
 const umf=pn($('iUmfang').value,0);
 const x={id:S.editId||uid(),titel:$('iTitel').value.trim(),datum:$('iDatum').value,bis:$('iBis').value,umfang:umf,einheit:$('iEinheit').value,kat:$('iKat').value.trim(),form:$('iForm').value,anb:$('iAnb').value.trim(),ort:$('iOrt').value.trim(),notiz:$('iNotiz').value.trim(),zert:[...S.fz]};
 const miss=[];if(!x.titel)miss.push('Thema');if(!x.datum)miss.push('Datum');if(!(umf>0))miss.push('Umfang');if(!x.kat)miss.push('Kategorie');
 if(miss.length){$('formErr').textContent='Bitte ausfüllen: '+miss.join(', ');return}
 if(x.bis&&x.bis<x.datum){$('formErr').textContent='„Bis“ liegt vor dem Datum.';return}
 const old=S.fb.find(e=>e.id===x.id);x.created=old?.created||Date.now();x.updated=Date.now();
 ls.set('einheit',x.einheit);
 const keep=new Set(x.zert.map(z=>z.id));S.oz.filter(z=>!keep.has(z.id)).forEach(z=>dropFile(z.id));
 const wasEdit=!!S.editId;S.oz=[];S.fz=[];S.editId=null;S.formOpen=false;
 S.year=x.datum.slice(0,4);
 await store.put(x);
 toast(isPlan(x)?'Als geplant gespeichert':wasEdit?'Änderungen gespeichert':x.zert.length?'Fortbildung gespeichert':'Gespeichert – Zertifikat fehlt noch');go('fortbildungen');
});
$('btnCancel').addEventListener('click',()=>go('fortbildungen'));
const openNew=tpl=>{if(S.formOpen)abandonForm();S.formOpen=true;resetForm(tpl);go('neu')};
$('btnNew').addEventListener('click',()=>openNew());

/* ---------- Aktionen ---------- */
let pendingDel=null;
function finishDel(){if(pendingDel){(pendingDel.zert||[]).forEach(z=>dropFile(z.id));pendingDel=null}}
document.addEventListener('click',async ev=>{
 const t=ev.target.closest('button');if(!t)return;
 if(t.dataset.go){if(t.dataset.go==='neu')openNew();else go(t.dataset.go)}
 if(t.dataset.view)openViewer(t.dataset.view);
 if(t.dataset.showplan){$('fZert').value='plan';go('fortbildungen');renderList();$('list').scrollIntoView()}
 if(t.dataset.showmiss){$('fZert').value='ohne';go('fortbildungen');renderList();$('list').scrollIntoView()}
 if(t.dataset.qup){const qx=S.fb.find(e=>e.id===t.dataset.qup);if(qx&&isPlan(qx)){toast('Zertifikate erst nach der Fortbildung hochladen.');return}quickId=t.dataset.qup;$(t.dataset.kind==='pdf'?'qPdf':'qImg').click()}
 if(t.dataset.edit){const x=S.fb.find(e=>e.id===t.dataset.edit);if(x){if(S.formOpen)abandonForm();S.formOpen=true;fillForm(x);go('neu')}}
 if(t.dataset.copy){const x=S.fb.find(e=>e.id===t.dataset.copy);if(x)openNew(x)}
 if(t.dataset.del){const x=S.fb.find(e=>e.id===t.dataset.del);if(!x)return;
  if(hasZ(x)&&!await ask('„'+x.titel+'“ mit '+x.zert.length+(x.zert.length===1?' Zertifikat':' Zertifikaten')+' löschen?'))return;
  finishDel();await store.del(x.id);pendingDel=x;
  toast('„'+x.titel+'“ gelöscht',{label:'Rückgängig',fn:()=>{pendingDel=null;store.put(x)},done:finishDel})}
});
['fSearch','fKat','fZert'].forEach(i=>$(i).addEventListener('input',renderList));

/* ---------- Dateien speichern / teilen ---------- */
async function saveBlob(blob,name){
 const file=new File([blob],name,{type:blob.type||'application/octet-stream'});
 if(isIOS&&navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:name});return}catch(e){if(e.name==='AbortError')return}}
 const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;document.body.appendChild(a);a.click();
 setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);
}

/* ---------- Export ---------- */
function renderExport(){
 const sel=$('xJahr'),v=sel.value||S.year;
 sel.innerHTML=years().map(y=>`<option value="${esc(y)}">Jahr ${esc(y)}</option>`).join('')+'<option value="">Alle Jahre</option>';
 sel.value=[...sel.options].some(o=>o.value===v)?v:S.year;xSummary();
 const lb=S.profil.lastBackup;
 $('bSum').innerHTML=[[S.fb.length,'Fortbildungen'],[S.files.size,'Dateien'],[lb?fmtD(ymd(new Date(lb))):'nie','letzte Sicherung']].map(([n,l])=>`<div><b>${esc(n)}</b><span>${esc(l)}</span></div>`).join('');
}
const xAll=()=>inYear($('xJahr').value).reverse();
const xRows=()=>done(xAll());
function xSummary(){const r=xRows(),pl=xAll().filter(isPlan),h=bilanz(r).cnt,y=$('xJahr').value;
 $('xSum').innerHTML=[[r.length,'Fortbildungen'],[num(h),'Stunden angerechnet'+(y?' von '+num(soll())+' Soll':'')],[r.filter(hasZ).length+'/'+r.length,'mit Zertifikat'],...(pl.length?[[pl.length,'geplant (nicht im PDF)']]:[])].map(([n,l])=>`<div><b>${esc(n)}</b><span>${esc(l)}</span></div>`).join('');
 $('btnPdf').disabled=!r.length;$('btnCsv').disabled=!xAll().length}
$('xJahr').addEventListener('change',xSummary);
const xName=ext=>'fortbildungsnachweis-'+($('xJahr').value||'alle')+'.'+ext;
function csv(rows){
 const h=['Status','Datum','Bis','Thema','Kategorie','Form','Veranstalter','Ort','Umfang','Einheit','Stunden erfasst','Fernunterricht','Zertifikat','Dateien','Bemerkung'];
 const q=v=>{v=String(v??'');if(/^[=+\-@]/.test(v))v="'"+v;return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
 return '﻿'+[h,...rows.map(x=>[isPlan(x)?'geplant':'abgeleistet',fmtD(x.datum),fmtD(x.bis),x.titel,x.kat,formL(x),x.anb,x.ort,num(x.umfang),x.einheit==='UE'?'UE':'Std',num(hrs(x)),{s:'synchron',a:'asynchron'}[fernArt(x)]||'',hasZ(x)?'ja':'nein',(x.zert||[]).map(z=>z.name).join(', '),x.notiz])].map(r=>r.map(q).join(';')).join('\r\n');
}
$('btnCsv').addEventListener('click',()=>saveBlob(new Blob([csv(xAll())],{type:'text/csv;charset=utf-8'}),xName('csv')));
$('btnPdf').addEventListener('click',async()=>{const b=$('btnPdf');b.disabled=true;b.textContent='PDF wird erstellt …';
 try{await saveBlob(await makePdf(xRows()),xName('pdf'))}catch(e){console.error(e);toast('PDF konnte nicht erstellt werden.')}
 b.textContent='PDF-Nachweis erstellen';b.disabled=false});
let libP=null;
function loadPdfLib(){if(libP)return libP;
 const load=src=>new Promise((ok,no)=>{const sc=document.createElement('script');sc.src=src;sc.onload=ok;sc.onerror=()=>no(new Error('lib'));document.head.appendChild(sc)});
 libP=load('vendor/jspdf.umd.min.js').then(()=>load('vendor/jspdf.plugin.autotable.min.js')).catch(e=>{libP=null;throw e});return libP}
const pdfT=v=>String(v??'').replace(/[^\n\x20-\x7E\xA0-\xFF€–—‘’‚“”„•…]/g,'?');
async function makePdf(rows){
 await loadPdfLib();
 const {jsPDF}=window.jspdf,doc=new jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
 const W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight(),M=14,y0=$('xJahr').value;
 doc.setFillColor(212,42,26);doc.rect(0,0,W,6,'F');
 doc.setTextColor(26,20,20);doc.setFont('helvetica','bold');doc.setFontSize(20);doc.text('Fortbildungsnachweis Rettungsdienst',M,20);
 doc.setFont('helvetica','normal');doc.setFontSize(11);doc.text(pdfT(S.profil.name||'Name nicht eingetragen'),M,27);
 doc.setTextColor(100);doc.text(pdfT([S.profil.quali,S.profil.wache].filter(Boolean).join(' · ')||'–'),M,32.5);
 doc.text(pdfT('Zeitraum: '+(y0?'Jahr '+y0:'alle Jahre')+'   ·   Erstellt am '+fmtD(today())),M,38);
 const B=bilanz(rows),h=B.cnt,zc=rows.filter(hasZ).length,plx=xAll().filter(isPlan);
 const st=[[num(h),'Std. angerechnet'],...(y0?[[num(soll()),'Pflichtstunden'],[h>=soll()?'erfüllt':'offen: '+num(soll()-h),'Status']]:[]),[rows.length,'Fortbildungen'],[zc+'/'+rows.length,'mit Zertifikat']];
 const cw=(W-2*M)/st.length;
 st.forEach(([v,l],i)=>{doc.setFont('helvetica','bold');doc.setFontSize(15);doc.setTextColor(212,42,26);doc.text(pdfT(v),M+i*cw,50);doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(100);doc.text(l,M+i*cw,55)});
 let sy=62;const notes=[fernText(B,false),plx.length?`Zusätzlich geplant (nicht enthalten): ${plx.length} ${plx.length===1?'Fortbildung':'Fortbildungen'} mit ${num(bilanz([...rows,...plx]).cnt-h)} Std.`:''].filter(Boolean);
 if(notes.length){doc.setFontSize(9);doc.setTextColor(80);const ln=notes.flatMap(t=>doc.splitTextToSize(pdfT(t),W-2*M));doc.text(ln,M,62);sy=64+ln.length*4}
 const head=[['Datum','Thema','Kategorie','Veranstalter / Ort','Form','Std.','Zertifikat']];
 const body=rows.map(x=>[fmtD(x.datum)+(x.bis&&x.bis!==x.datum?'\n– '+fmtD(x.bis):''),x.titel+(x.notiz?'\n'+x.notiz:''),x.kat,[x.anb,x.ort].filter(Boolean).join('\n'),formL(x),num(hrs(x))+(x.einheit==='UE'?'\n('+num(x.umfang)+' UE)':''),hasZ(x)?'ja ('+x.zert.length+')':'fehlt'].map(pdfT));
 doc.autoTable({head,body,startY:sy,margin:{left:M,right:M,bottom:16},theme:'grid',
  styles:{font:'helvetica',fontSize:8.5,cellPadding:1.8,valign:'top',lineColor:[220,214,212],lineWidth:.2,textColor:[26,20,20]},
  headStyles:{fillColor:[212,42,26],textColor:255,fontStyle:'bold'},alternateRowStyles:{fillColor:[247,244,243]},
  columnStyles:{0:{cellWidth:21},2:{cellWidth:28},4:{cellWidth:22},5:{cellWidth:15,halign:'right'},6:{cellWidth:20}},
  didParseCell:d=>{if(d.section==='body'&&d.column.index===6&&String(d.cell.raw).startsWith('fehlt')){d.cell.styles.textColor=[196,22,28];d.cell.styles.fontStyle='bold'}}});
 let fy=(doc.lastAutoTable?.finalY||sy)+20;if(fy>H-26){doc.addPage();fy=30}
 doc.setDrawColor(120);doc.setTextColor(100);doc.setFontSize(9);
 [[M,'Ort, Datum'],[M+95,'Unterschrift Wachenleitung / ÄLRD']].forEach(([x,l])=>{doc.line(x,fy,x+80,fy);doc.text(l,x,fy+4.5)});
 const n=doc.getNumberOfPages();
 for(let i=1;i<=n;i++){doc.setPage(i);doc.setFontSize(8);doc.setTextColor(130);doc.text(pdfT('Fortbildungsnachweis · '+(S.profil.name||'')+' · erstellt '+fmtD(today())),M,H-8);doc.text('Seite '+i+' von '+n,W-M,H-8,{align:'right'})}
 return doc.output('blob')}

/* ---------- Datensicherung ---------- */
const b64=blob=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]||'');r.onerror=()=>no(r.error);r.readAsDataURL(blob)});
$('btnBackup').addEventListener('click',async()=>{const b=$('btnBackup');b.disabled=true;b.textContent='Sicherung wird erstellt …';
 try{const used=new Set(S.fb.flatMap(x=>(x.zert||[]).map(z=>z.id)));
  const files=[];for(const f of S.files.values())if(used.has(f.id))files.push({id:f.id,name:f.name,type:f.type,data:await b64(f.blob)});
  const lb=Date.now();
  const data={app:'rd-fortbildung',format:1,version:APP_VERSION,exported:new Date(lb).toISOString(),profil:{...S.profil,lastBackup:lb},fb:S.fb,files};
  await saveBlob(new Blob([JSON.stringify(data)],{type:'application/json'}),'rd-fortbildung-sicherung-'+today()+'.json');
  await saveProfil({lastBackup:lb});toast('Sicherung erstellt')}
 catch(e){console.error(e);toast('Sicherung fehlgeschlagen.')}
 b.textContent='Sicherung erstellen';b.disabled=false});
$('btnRestore').addEventListener('click',()=>$('rFile').click());
$('rFile').addEventListener('change',async ev=>{const f=ev.target.files[0];ev.target.value='';if(!f)return;
 let d;try{d=JSON.parse(await f.text())}catch(e){toast('Die Datei ist keine gültige Sicherung.');return}
 if(d?.app!=='rd-fortbildung'||!Array.isArray(d.fb)){toast('Die Datei ist keine Sicherung dieser App.');return}
 if(!await ask(`Sicherung vom ${d.exported?fmtD(ymd(new Date(d.exported))):'unbekannten Datum'} mit ${d.fb.length} Fortbildungen und ${(d.files||[]).length} Dateien einspielen? Gleiche Einträge werden ersetzt.`,'Einspielen'))return;
 try{
  for(const z of d.files||[]){if(!z?.id||typeof z.data!=='string')continue;
   const bin=atob(z.data),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
   const blob=new Blob([u],{type:String(z.type||'application/octet-stream')});
   const rec={id:String(z.id),blob,name:String(z.name||'Zertifikat'),type:blob.type,size:blob.size};await DB.put('files',rec);S.files.set(rec.id,rec)}
  for(const x of d.fb){if(!x?.id||!x.datum)continue;const i=S.fb.findIndex(e=>e.id===x.id);i<0?S.fb.push(x):S.fb[i]=x;await DB.put('fb',x)}
  if(d.profil&&typeof d.profil==='object'){const p={...d.profil,...S.profil,lastBackup:Math.max(+S.profil.lastBackup||0,+d.profil.lastBackup||0)||undefined};
   if(!S.profil.name)Object.assign(p,d.profil);await store.profil(p)}
  persist();renderAll();toast('Sicherung eingespielt')}
 catch(e){console.error(e);toast('Einspielen fehlgeschlagen. Ist der Speicher voll?')}
});

/* ---------- Toast & Dialog ---------- */
let tt,tAct=null;
function toast(msg,act){if(tAct?.done)tAct.done();tAct=act||null;$('toastMsg').textContent=msg;$('toastBtn').hidden=!act;if(act)$('toastBtn').textContent=act.label;$('toast').hidden=false;clearTimeout(tt);
 tt=setTimeout(()=>{$('toast').hidden=true;if(tAct?.done)tAct.done();tAct=null},act?(act.keep?60000:7000):2500)}
$('toastBtn').addEventListener('click',()=>{const a=tAct;tAct=null;$('toast').hidden=true;a?.fn()});
function ask(msg,yes='Löschen'){return new Promise(r=>{const d=$('dlg');$('dlgMsg').textContent=msg;$('dlgYes').textContent=yes;d.showModal();const done=v=>{d.close();$('dlgYes').onclick=$('dlgNo').onclick=null;r(v)};$('dlgYes').onclick=()=>done(true);$('dlgNo').onclick=()=>done(false)})}

/* ---------- Offline / Updates ---------- */
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 const offer=w=>{if(!w||!navigator.serviceWorker.controller)return;if(!S.formOpen){w.postMessage('skip');return}toast('Neue Version verfügbar',{label:'Jetzt aktualisieren',keep:true,fn:()=>w.postMessage('skip')})};
 navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{
  if(reg.waiting)offer(reg.waiting);
  reg.addEventListener('updatefound',()=>{const w=reg.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed')offer(w)})});
  const check=()=>reg.update().catch(()=>{});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')check()});
  setInterval(check,60*60*1000);
 }).catch(()=>{});
 let reloaded=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!reloaded){reloaded=true;ls.set('updated',APP_VERSION);location.reload()}});
}

/* ---------- Start ---------- */
if(!location.hash||location.hash==='#neu'){const v=ls.get('view','fortbildungen');history.replaceState(null,'','#'+(v==='neu'?'fortbildungen':v))}
renderAll();show();load();
if(ls.get('updated','')){ls.set('updated','');setTimeout(()=>toast('App aktualisiert auf Version '+APP_VERSION),600)}
if(isIOS&&!standalone&&!ls.get('iosHint',false)){setStatus('Tipp: Über Teilen → „Zum Home-Bildschirm“ installieren. Nur dann bleiben die Daten auf dem iPhone dauerhaft gespeichert.');ls.set('iosHint',true)}
}
