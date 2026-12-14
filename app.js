const DEMO=/*DATA*/null;
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const paths={
 lock:'M6 10h12v10H6z M8 10V7a4 4 0 0 1 8 0v3 M12 14v2',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14 M12 17v.1',
 add:'M3 6h7l2 3h9v11H3z M9 14h6m-3-3v6',
 down:'M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5',
 tune:'M3 7h3m5 0h10 M3 17h10m5 0h3 M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6',
 grid:'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
 list:'M4 5h1m4 0h11 M4 12h1m4 0h11 M4 19h1m4 0h11',
 ok:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M7 12l3 3 7-7',
 warn:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 7v6 M12 16v.2',
 missing:'M3 3h18v18H3z M3 17l6-6 4 4 3-3 5 5 M16 7h.5'
};
const icon=k=>`<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
let rows=[],images=[],all=[],cur,filter=0,mode=1,opts={min:800,size:1000,pad:5},busy=false,timer,epoch=0;
function tell(msg){
 const out=$('dialog[open] output');
 if(out){out.textContent=msg;return}
 const toast=$('#toast');toast.hidden=false;toast.textContent=msg;
 clearTimeout(timer);timer=setTimeout(()=>toast.hidden=true,4500)
}
async function run(fn){
 if(busy)return;
 busy=true;document.body.inert=true;
 try{await fn()}catch(err){console.error(err);tell(err.message||'処理中にエラーが発生しました。')}
 finally{busy=false;document.body.inert=false}
}
function save(blob,name){
 const link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(blob);
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
function canvas(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c
}
function draw(img,size,pad){
 const c=canvas(size,size),ctx=c.getContext('2d'),scale=Math.min(1,size*(1-2*pad/100)/Math.max(img.width,img.height));
 ctx.fillStyle='white';ctx.fillRect(0,0,size,size);
 const w=Math.max(1,Math.floor(img.width*scale)),h=Math.max(1,Math.floor(img.height*scale));
 ctx.imageSmoothingQuality='high';ctx.drawImage(img,Math.floor((size-w)/2),Math.floor((size-h)/2),w,h);return c
}
async function finished(r){
 if(!r.pass)throw Error('要確認の画像は出力できません。');
 const b=await createImageBitmap(r.f.file);
 try{return draw(b,opts.size,opts.pad)}finally{b.close()}
}
async function jpeg(r){
 const c=await finished(r);
 return new Promise((ok,no)=>c.toBlob(blob=>blob?ok(blob):no(Error('JPEGの作成に失敗しました。')),'image/jpeg',.93))
}
async function inspectFile(file){
 const f={file,name:file.name};
 try{
  const d=new Uint8Array(await file.arrayBuffer());
  const jpg=/\.jpe?g$/i.test(f.name)&&d[0]===255&&d[1]===216&&d[2]===255;
  const png=/\.png$/i.test(f.name)&&d.slice(0,8).join()==='137,80,78,71,13,10,26,10';
  if(!jpg&&!png)throw Error('format');
  f.hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',d)),x=>x.toString(16).padStart(2,'0')).join('');
  const b=await createImageBitmap(file);
  try{
   f.w=b.width;f.h=b.height;if(f.w*f.h>40000000)throw Error('size');
   const scale=Math.min(1,560/Math.max(f.w,f.h));
   const c=canvas(Math.max(1,Math.round(f.w*scale)),Math.max(1,Math.round(f.h*scale)));
   const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
   ctx.drawImage(b,0,0,c.width,c.height);f.thumb=c.toDataURL('image/jpeg',.9);
  }finally{b.close()}
 }catch{f.error=true}
 return f
}
async function loadData(text,files,demo){
 if(!window.crypto?.subtle||!window.createImageBitmap)throw Error('Chrome または Edge の最新版で開いてください。');
 if(files.length>100||files.reduce((t,f)=>t+f.size,0)>120000000)throw Error('画像を100枚・合計120 MB以内にしてください。');
 const next=Core.parse(text),pics=[];
 for(const file of files){if(!demo)tell(`画像を確認中　${pics.length+1} / ${files.length}`);pics.push(await inspectFile(file))}
 rows=next;images=pics;$('#sample').hidden=!demo;$('#query').value='';filter=0;cur=null;
 if(demo)opts={min:800,size:1000,pad:5};
 $('#upload').close();$('#csv').value='';$('#files').value='';refresh()
}
const demoFiles=()=>Object.entries(DEMO.files).map(([name,s])=>new File([Uint8Array.from(atob(s),x=>x.charCodeAt(0))],name,{type:'image/jpeg'}));
const sample=()=>loadData(DEMO.csv,demoFiles(),true);
function refresh(){
 all=Core.inspect(rows,images,opts.min);
 $('#stat').textContent=`商品 ${rows.length} 件　／　画像 ${images.length} 枚　・　短辺 ${opts.min?opts.min+'px 以上':'指定なし'}`;
 const pass=all.filter(r=>r.pass).length;
 $('#summary').textContent=`出力可 ${pass} 枚（${opts.size} × ${opts.size} px）と、要確認を含む全 ${all.length} 件の検品表を保存します。検索や絞り込みは保存内容に影響しません。`;
 $('#zip').disabled=!pass;
 $('#tabs').innerHTML=['すべて','要確認','出力可'].map((l,i)=>`<button>${l}<b class="count ${['','warn','ok'][i]}">${[all.length,all.length-pass,pass][i]}</b></button>`).join('');
 $$('#tabs button').forEach((el,i)=>el.onclick=()=>{filter=i;render()});
 render()
}
function badge(r){
 const type=r.pass?'ok':r.issues.includes('画像なし')?'bad':'warn';
 return `<span class="flag ${type}">${icon(r.pass?'ok':'warn')}${r.pass?'出力可':r.issues[0]+(r.issues.length>1?' +'+(r.issues.length-1):'')}</span>`
}
const dims=f=>f?.w?f.w+' × '+f.h:'—';
const label=r=>esc(r.title||r.sku||'商品名なし');
function photo(r,card){
 const t=r.f?.thumb;
 return `<span class="photo">${!t?icon('missing'):(card?`<img class="back" alt="" src="${t}">`:'')+`<img class="${card?'fore':''}" alt="" src="${t}">`}</span>`
}
function render(){
 const q=Core.norm($('#query').value);
 const visible=all.filter(r=>(!filter||r.pass===(filter===2))&&Core.norm([r.sku,r.title,r.pic,...r.files.map(f=>f.name)].join(' ')).includes(q));
 $$('#tabs button').forEach((el,i)=>el.setAttribute('aria-pressed',i===filter));
 if(!visible.includes(cur))cur=visible[0];
 $('#items').innerHTML=visible.map(r=>`<button class="card" aria-pressed="${r===cur}">${photo(r,true)}${badge(r)}<span class="caption"><strong>${label(r)}</strong><span>${esc(r.sku||'台帳外')}　·　${dims(r.f)}</span></span></button>`).join('')||'<p>該当する商品がありません。</p>';
 $$('.card').forEach((btn,i)=>btn.onclick=()=>{
  cur=visible[i];mode=1;$$('.card').forEach(x=>x.setAttribute('aria-pressed',x===btn));detail();
  if(innerWidth<=790)$('#panel').scrollIntoView({behavior:'smooth'})
 });
 detail()
}
async function detail(){
 const ticket=++epoch,r=cur,p=$('#panel');
 if(!r){p.innerHTML='<p>検索条件を変更してください。</p>';return}
 const attrs=[['SKU',r.sku||'—'],['元ファイル',r.files.map(f=>f.name).join(' / ')||r.pic||'—'],['元サイズ',r.files.length===1&&r.f.w?dims(r.f)+' px':'—']];
 if(r.pass)attrs.push(['出力サイズ',opts.size+' × '+opts.size+' px'],['余白',opts.pad+'% 以上'],['保存名',r.output]);
 else if(r.peers.length)attrs.push(['同一画像',r.peers.join(' / ')]);
 p.innerHTML=`<div class="preview"><h2>プレビュー</h2>${r.pass?`<div class="switch"><button aria-pressed="${!mode}">元画像</button><button aria-pressed="${!!mode}">仕上がり</button></div>`:''}</div>
 ${photo(r,false)}<div class="row"><h3>${label(r)}</h3>${badge(r)}</div>
 ${r.issues.map(i=>`<p class="tip"><b>${i}</b>${Core.reasons[i]}</p>`).join('')}
 <dl>${attrs.map(([a,b])=>`<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>
 ${r.pass?`<button id="one" class="wide" >${icon('down')}この画像を保存</button>`:''}
 <button id="back" class="wide" ${innerWidth>790?'hidden':''}>一覧に戻る</button>`;
 $('#back').onclick=()=>$('.bar').scrollIntoView({behavior:'smooth'});
 if(!r.pass)return;
 $$('#panel .switch button').forEach((b,i)=>b.onclick=()=>{mode=i;detail()});
 $('#one').onclick=()=>run(async()=>save(await jpeg(r),r.output));
 if(mode){
  try{const c=await finished(r);if(ticket===epoch)p.querySelector('.photo').replaceChildren(c)}
  catch{if(ticket===epoch)tell('仕上がりを読み込めません。')}
 }
}
$$('[data-i]').forEach(x=>x.insertAdjacentHTML('afterbegin',icon(x.dataset.i)));
$$('dialog').forEach(d=>{
 d.insertAdjacentHTML('beforeend','<button class="close sub" aria-label="閉じる">×</button><output></output>');
 d.querySelector('.close').onclick=()=>{if(!busy)d.close()};
 d.oncancel=e=>{if(busy)e.preventDefault()}
});
$$('[data-pop]').forEach(b=>b.onclick=()=>{
 if(busy||!all.length)return;
 const d=$('#'+b.dataset.pop);d.querySelector('output').textContent='';
 for(const k in opts)$('#'+k).value=opts[k];d.showModal()
});
$$('#view button').forEach((b,i)=>b.onclick=()=>{
 $('#items').classList.toggle('list',!!i);
 $$('#view button').forEach(x=>x.setAttribute('aria-pressed',x===b))
});
$('#query').oninput=render;
$('#apply').onclick=()=>{for(const k in opts)opts[k]=Number($('#'+k).value);$('#settings').close();filter=0;refresh()};
$('#reset').onclick=()=>run(sample);
$('#read').onclick=()=>run(async()=>{
 const csv=$('#csv').files[0];
 if(!csv||csv.size>1000000||!csv.name.toLowerCase().endsWith('.csv'))throw Error('1 MB以内のCSVを選択してください。');
 const data=await csv.arrayBuffer();let text;
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(data)}catch{text=new TextDecoder('shift_jis',{fatal:true}).decode(data)}
 await loadData(text,Array.from($('#files').files),false)
});
const csvBlob=s=>new Blob([s],{type:'text/csv;charset=utf-8'});
$('#template').onclick=()=>save(csvBlob(DEMO.csv),'products.csv');
$('#sampleZip').onclick=()=>run(async()=>{
 const entries=[['products.csv',DEMO.csv]];
 for(const f of demoFiles())entries.push([f.name,new Uint8Array(await f.arrayBuffer())]);
 save(Core.zip(entries),'ItemFrame-samples.zip')
});
$('#report').onclick=()=>{save(csvBlob(Core.report(all,opts)),'checks.csv');$('#download').close()};
$('#zip').onclick=()=>run(async()=>{
 const entries=[['checks.csv',Core.report(all,opts)]],ready=all.filter(r=>r.pass);
 for(const r of ready){
  tell(`画像を作成中　${entries.length} / ${ready.length}`);
  entries.push(['images/'+r.output,new Uint8Array(await (await jpeg(r)).arrayBuffer())])
 }
 save(Core.zip(entries),'ItemFrame-output.zip');$('#download').close();tell('ZIPを作成しました。')
});
run(sample);
