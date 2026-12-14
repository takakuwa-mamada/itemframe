from pathlib import Path
import base64,csv,json
R=Path(__file__).parent
sample=R/'samples'
with (sample/'products.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f);w.writerow(['SKU','商品名','画像名'])
    for i,name in enumerate(['ドームライト','マグカップ・緑','デスククロック','リブベース','オークスツール','マグカップ・白','ステンレスボトル','リネンクロス'],1):
        w.writerow([f'ST-{i:03d}',name,f'ST-{i:03d}.jpg'])
imgs={f.name:base64.b64encode(f.read_bytes()).decode() for f in sorted(sample.glob('*.jpg'))}
def read(p):return (R/p).read_text(encoding='utf-8')
def bundle():
    assert len(imgs)==8
    demo=json.dumps({'csv':read('samples/products.csv'),'files':imgs},ensure_ascii=False)
    return read('page.html').replace('/*STYLE*/',read('style.css')).replace('/*CORE*/',read('core.js')).replace('/*APP*/',read('app.js')).replace('/*DATA*/null',demo)
if __name__=='__main__':
    (R/'ItemFrame.html').write_text(bundle(),encoding='utf-8')
