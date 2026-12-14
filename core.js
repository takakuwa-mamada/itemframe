const Core=(()=>{
const bytes=s=>new TextEncoder().encode(s), norm=v=>String(v||'').normalize('NFKC').trim().toLowerCase();
function parse(s){
 s=s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 let rows=[],cells=[],v='',state=0,line=1;
 for(let i=0;i<=s.length;i++){
  const c=s[i]??'\n';
  if(state===1){
   if(c==='"'&&s[i+1]==='"'){v+=c;i++}
   else if(c==='"')state=2;else v+=c
  }else if(c===','||c==='\n'){
   cells.push(v.trim());v='';state=0;
   if(c==='\n'){if(cells.some(Boolean))rows.push({cells,line});cells=[];line++}
  }else if(state===2){if(!/\s/.test(c))throw Error('閉じ引用符の後に文字があります。')}
  else if(c==='"'){if(v.trim())throw Error('引用符の位置を確認してください。');state=1;v=''}
  else v+=c;
  if(cells.length>80||v.length>4096)throw Error('80列、各セル4,096文字までです。');
 }
 if(state===1)throw Error('CSVに閉じていない引用符があります。');
 const head=rows.shift()?.cells.map(norm)??[],idx=(...names)=>head.findIndex(h=>names.includes(h));
 const key=idx('sku','商品コード','商品番号','商品id'),name=idx('商品名','name','title'),file=idx('画像名','画像ファイル名','ファイル名','image','filename');
 if(key<0)throw Error('先頭行に SKU または 商品コード の列が必要です。');
 if(new Set(head).size!==head.length||head.includes(''))throw Error('見出しの重複や空欄を修正してください。');
 if(!rows.length||rows.length>500)throw Error('商品データは1〜500行にしてください。');
 return rows.map(({cells,line})=>{
  const [sku,title,pic]=[key,name,file].map(i=>cells[i]||'');
  if(cells.length>head.length||[sku,title,pic].some(t=>t.length>180||/[\x00-\x1f]/.test(t)))throw Error(line+'レコード目の列数、改行または長さが不正です。');
  return {sku,title,pic,line}
 });
}
const reasons={'画像なし':'画像名と拡張子を確認し、対応する画像を追加してください。','台帳外':'対応する商品行がありません。画像名やCSVの記載を確認してください。','同一画像':'別名で内容が完全に一致する画像があります。商品の取り違えを確認してください。','解像度不足':'短辺が設定した下限未満です。高解像度の元画像を用意してください。','SKU重複':'重複した商品コードを見直してください。','画像の共用':'複数の商品が同じファイルを指定しています。','候補が複数':'画像名を拡張子まで指定し、同名ファイルを整理してください。','読込エラー':'容量や画像形式を確認してください。','SKU不正':'空欄・予約名・禁止文字や長すぎるコードはファイル名にできません。'};
function group(items,key){
 const m=new Map();for(const x of items){const k=key(x);if(k){if(!m.has(k))m.set(k,[]);m.get(k).push(x)}}return m
}
function inspect(rows,images,min){
 const skus=group(rows,r=>norm(r.sku)),names=group(images,f=>norm(f.name)),stems=group(images,f=>norm(f.name.replace(/\.[^.]+$/,''))),hashes=group(images,f=>f.hash);
 const used=new Map();
 const all=rows.map(row=>{
  const k=norm(row.sku),issues=[];
  if(!k||/[\\/:*?"<>|\x00-\x1f]/.test(k)||k.endsWith('.')||/^(com[1-9]|lpt[1-9]|con|prn|aux|nul)(\.|$)/.test(k)||bytes(row.sku).length>170)issues.push('SKU不正');
  if(skus.get(k)?.length>1)issues.push('SKU重複');
  const files=(row.pic?names.get(norm(row.pic)):stems.get(k))||[];
  if(!files.length)issues.push('画像なし');
  if(files.length>1)issues.push('候補が複数');
  for(const f of files)used.set(f,(used.get(f)||0)+1);
  return {...row,files,issues}
 });
 for(const f of images)if(!used.has(f))all.push({sku:'',title:f.name,line:null,pic:'',files:[f],issues:['台帳外']});
 for(const r of all){
  const peers=new Set();
  for(const f of r.files){
   if(used.get(f)>1)r.issues.push('画像の共用');
   if(f.error)r.issues.push('読込エラー');
   else if(Math.min(f.w,f.h)<min)r.issues.push('解像度不足');
   if(hashes.get(f.hash)?.length>1){
    r.issues.push('同一画像');for(const other of hashes.get(f.hash))if(f!==other)peers.add(other.name)
   }
  }
  r.issues=[...new Set(r.issues)];r.peers=[...peers];r.f=r.files[0];r.pass=!r.issues.length;r.output=r.pass?r.sku.normalize('NFC')+'.jpg':''
 }
 return all
}
function report(all,o){
 const field=v=>{let s=String(v??'');if(/^[\s\uFEFF]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const table=[['台帳行','SKU','商品名','画像ファイル','幅px','高さpx','判定','理由','同一画像','出力名','短辺下限','出力辺','余白%','確認メモ'],
 ...all.map(r=>[r.line,r.sku,r.title,r.files.map(f=>f.name).join(' / ')||r.pic,r.files.length===1?r.f.w:'',r.files.length===1?r.f.h:'',r.pass?'出力可':'要確認',r.issues.join('・'),r.peers.join(' / '),r.output,o.min,o.size,o.pad,r.issues.map(i=>reasons[i]).join(' ')])];
 return '\uFEFF'+table.map(row=>row.map(field).join(',')).join('\r\n')+'\r\n';
}
const T=Uint32Array.from({length:256},(_,x)=>{for(let j=0;j<8;j++)x=(x>>>1)^((x&1)?0xedb88320:0);return x>>>0});
function crc(d){let x=0xffffffff;for(let i=0;i<d.length;i++)x=T[(x^d[i])&255]^(x>>>8);return (x^0xffffffff)>>>0}
function zip(entries){
 const head=[],dir=[];let offset=0,ds=0;
 function header(n){const a=new Uint8Array(n),v=new DataView(a.buffer);return [a,(p,x)=>v.setUint16(p,x,true),(p,x)=>v.setUint32(p,x,true)]}
 for(const [path,value] of entries){
  const name=bytes(path),d=typeof value==='string'?bytes(value):value;
  const [h,h2,h4]=header(30);h4(0,0x04034b50);h2(4,20);h2(6,2048);h2(12,33);h4(14,crc(d));h4(18,d.length);h4(22,d.length);h2(26,name.length);
  const [c,c2,c4]=header(46);c4(0,0x02014b50);c2(4,20);c.set(h.subarray(4),6);c4(42,offset);
  head.push(h,name,d);dir.push(c,name);offset+=30+name.length+d.length;ds+=46+name.length;
 }
 const [e,e2,e4]=header(22);e4(0,0x06054b50);e2(8,entries.length);e2(10,entries.length);e4(12,ds);e4(16,offset);
 return new Blob([...head,...dir,e],{type:'application/zip'});
}
return {parse,inspect,norm,report,reasons,zip}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Core;
