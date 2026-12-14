const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {parse,inspect,report,zip}=require('./core');
const f=(name,hash=name,w=1000,h=800)=>({name,hash,w,h});
const check=(csv,pics=[],min=800)=>inspect(parse(csv),pics,min);
test('BOM / CRLF / commas / escaped quotes / leading zero',()=>{
 const rows=parse('\uFEFF商品コード,商品名,画像名\r\n001,"白, ""マグ""",a.png\r\n');
 assert.deepEqual(rows,[{sku:'001',title:'白, "マグ"',pic:'a.png',line:2}]);
});
test('invalid input',()=>{
 for(const bad of ['SKU','品名\nABC','SKU,sku\na,b','SKU\n"abc','SKU\na,b','sku\n'+('a\n').repeat(501)])assert.throws(()=>parse(bad));
});
test('case and fullwidth normalization, fallback stem',()=>{
 const row=check('sku\nＡＢ１２',[f('ab12.PNG')])[0];assert.equal(row.pass,true);assert.equal(row.output,'ＡＢ１２.jpg')
});
test('explicit name takes precedence',()=>{
 const rows=check('sku,image\nx,missing.jpg',[f('x.jpg')]);assert.deepEqual(rows.map(x=>x.issues),[['画像なし'],['台帳外']]);
});
test('duplicate codes and shared file',()=>{
 let a=check('sku\nＡ\na',[f('a.jpg')]);assert.ok(a.every(r=>!r.pass&&r.issues.includes('SKU重複')&&r.issues.includes('画像の共用')))
});
test('ambiguous extensions',()=>assert.deepEqual(check('sku\nx',[f('x.jpg'),f('X.png')])[0].issues,['候補が複数']));
test('identical file bytes and a different name',()=>{
 const rows=check('sku\na\nb',[f('a.png','1'),f('b.jpg','1')]);assert.deepEqual(rows[1].peers,['a.png']);assert.ok(rows.every(x=>!x.pass))
});
test('bad files and illegal names cannot be exported',()=>{
 for(const sku of ['COM1','nul','./a','a:b','a?','a|b','..','ＬＰＴ２',''])assert.ok(check('sku,画像名\n'+sku+',a.png',[f('a.png')])[0].issues.includes('SKU不正'));
 assert.ok(check('sku\nx',[{name:'x.png',error:true}])[0].issues.includes('読込エラー'))
});
test('lower bound and CSV formulas',()=>{
 const rows=check('sku,商品名\nx,=123\ny,@test',[f('x.jpg'),f('y.jpg','y',799,1200)]);
 assert.ok(rows[0].pass);assert.equal(rows[1].issues[0],'解像度不足');let s=report(rows,{size:800,min:800,pad:5});
 assert.ok(s.startsWith('\ufeff'));assert.ok(s.includes("'=123"));assert.ok(s.includes("'@test"))
});
test('sample regression',()=>{
 const pics=fs.readdirSync('samples').filter(x=>x.endsWith('.jpg')).map(n=>f(n,require('crypto').createHash('sha256').update(fs.readFileSync('samples/'+n)).digest('hex'),n==='ST-003.jpg'?460:900));
 const rows=check(fs.readFileSync('samples/products.csv','utf8'),pics);
 assert.equal(rows.length,9);assert.deepEqual(rows.filter(r=>r.pass).map(r=>r.output),['ST-001.jpg','ST-004.jpg','ST-005.jpg','ST-007.jpg']);
});
test('zip signature and number of entries',async()=>{
 const data=await zip([['checks.csv','検品'],['images/商品.jpg',new Uint8Array([0,2])]]).arrayBuffer(),v=new DataView(data);
 assert.equal(v.getUint32(0,true),0x04034b50);assert.equal(v.getUint16(data.byteLength-12,true),2)
});
