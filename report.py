"""ItemFrame の出力 ZIP から Excel 検品表を作る。Python 3.10+"""
import argparse
import csv
import io
from pathlib import Path
from zipfile import ZipFile, BadZipFile
from collections import Counter

import xlsxwriter
from PIL import Image, UnidentifiedImageError


def read_output(path: Path):
    """ZIP は展開せず、CSV で参照した JPEG のみメモリで扱う。"""
    photos = {}
    with ZipFile(path) as z:
        if len(z.infolist()) > 101 or len(z.namelist()) != len(set(z.namelist())):
            raise ValueError("ZIP内の件数またはファイル名の重複を確認してください。")
        if "checks.csv" not in z.namelist() or z.getinfo("checks.csv").file_size > 12_000_000:
            raise ValueError("ItemFrameから保存したZIPを指定してください。")
        with z.open("checks.csv") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig", newline=""))
            columns = set("台帳行 SKU 商品名 画像ファイル 幅px 高さpx 判定 理由 同一画像 出力名 短辺下限 出力辺 余白% 確認メモ".split())
            if not reader.fieldnames or columns != set(reader.fieldnames) or len(reader.fieldnames) != 14:
                raise ValueError("検品表の列が不正です。")
            rows = []
            for row in reader:
                if len(rows) >= 600 or None in row or None in row.values() or row["判定"] not in ("出力可", "要確認"):
                    raise ValueError("検品表の行を確認してください。")
                rows.append(row)
        if not rows:
            raise ValueError("空の検品表です。")
        for r in rows:
            if r["判定"] != "出力可":
                continue
            name = r["出力名"]
            # CSV 保存時、式として解釈され得る先頭文字に付けた引用符を復元。
            key = "images/" + name
            if key not in z.namelist() and name.startswith("'"):
                key = "images/" + name[1:]
            if not name or key not in z.namelist() or z.getinfo(key).file_size > 12_000_000 or name in photos:
                raise ValueError("出力画像の不足・重複またはサイズ超過です。")
            with Image.open(io.BytesIO(z.read(key))) as im:
                if im.format != "JPEG" or im.width != im.height or im.width not in (800, 1000, 1200, 1600) or str(im.width) != r["出力辺"]:
                    raise ValueError("JPEGと検品表の出力サイズが一致しません。")
                im.thumbnail((144, 144))
                stream = io.BytesIO()
                im.convert("RGB").save(stream, "JPEG", quality=88)
                stream.seek(0)
                photos[name] = stream
    return rows, photos


def build(src: Path, dst: Path):
    if dst.suffix.lower() != ".xlsx" or dst.exists():
        raise ValueError("保存先には未使用の .xlsx ファイル名を指定してください。")
    rows, photos = read_output(src)
    review = [r for r in rows if r["判定"] == "要確認"]
    ready = [r for r in rows if r["判定"] == "出力可"]
    reasons = Counter(i for r in review for i in r["理由"].split("・") if i)
    with xlsxwriter.Workbook(str(dst), {"strings_to_formulas": False, "strings_to_urls": False}) as book:
        def fmt(bg, fg, sz=11, bold=False, align="left"):
            return book.add_format(dict(font_name="Yu Gothic", font_size=sz, font_color=fg,
                bold=bold, bg_color=bg, align=align, valign="vcenter", text_wrap=True, indent=1 if align=="left" else 0))
        navy, blue, ink = "#192540", "#384FDD", "#202B45"
        white = "#FFFFFF"
        title, header = fmt(navy,white,16,True), fmt(blue,white,10,True)
        note = fmt("#E9EEFF","#264286",10)
        normal = [fmt(bg,ink,10) for bg in (white, "#F2F5FB")]
        gold = fmt("#FFF1D6","#924E08",10,True)
        mint = fmt("#E2F8EE","#126245",10,True)
        def sheet(name, widths, caption, sub, columns, color):
            ws = book.add_worksheet(name)
            ws.hide_gridlines(2)
            ws.set_tab_color(color)
            ws.set_landscape()
            ws.fit_to_pages(1,0)
            ws.repeat_rows(0,3)
            ws.set_margins(.2,.2,.4,.4)
            ws.set_footer("&LItemFrame&R&P / &N")
            for j,width in enumerate(widths):
                ws.set_column(j,j,width)
            ws.merge_range(0,0,0,len(widths)-1,caption,title)
            ws.merge_range(1,0,1,len(widths)-1,sub,note)
            for i,h in enumerate((38,34,7,26)):
                ws.set_row(i,h)
            ws.write_row(3,0,columns,header)
            ws.freeze_panes(4,2)
            return ws
        n_products = sum(bool(r["台帳行"]) for r in rows)
        ws = sheet("検品概要",[26,17,22,55],"ItemFrame   /   商品画像の検品結果",
            f"台帳 {n_products} 件　｜　台帳外 {len(rows)-n_products} 件　｜　出力可 {len(ready)} 枚　｜　要確認 {len(review)} 件",
            ["判定理由","該当件数","先頭の該当SKU","確認のポイント"],blue)
        for i,(label,n) in enumerate(reasons.items(),4):
            row=next(r for r in review if label in r["理由"].split("・"))
            index=row["理由"].split("・").index(label)
            notes=row["確認メモ"].split(" ")
            ws.set_row(i,44)
            ws.write_row(i,0,[label,n,row["SKU"] or "台帳外",notes[index] if index<len(notes) else row["確認メモ"]],normal[i%2])
            ws.write(i,0,label,gold)
        first=rows[0]
        for j,txt in enumerate([
            "「要確認」シートで該当行を確認してください。同一画像はバイト単位の完全一致です。複数の理由がある行は重複集計されます。",
            f"出力設定　元画像の短辺 {first['短辺下限']} px 以上　／　正方形 {first['出力辺']} px　／　各辺の最小余白 {first['余白%']} %"]):
            line=5+len(reasons)+j
            ws.merge_range(line,0,line,3,txt,note)
            ws.set_row(line,35)
        for ok,group in ((False,review),(True,ready)):
            name = "出力可" if ok else "要確認"
            headers = (["画像","SKU","商品名","台帳行","元ファイル","元サイズ","保存名"] if ok
                       else ["台帳行","SKU","商品名","元ファイル・指定名","理由","同一画像","確認メモ","対応状況"])
            ws = sheet(name,[16,19,23,11,26,19,26] if ok else [10,17,22,22,17,21,39,14],
                f"ItemFrame   /   {name}　{len(group)} 件",
                "画像は縮小見本です。納品用の原寸JPEGはZIP内の images にあります。" if ok else
                "画像は出力対象外です。右端の列に対応状況を記入し、元データを直した後にもう一度照合してください。",
                headers,"#15956C" if ok else "#E4931D")
            for i,r in enumerate(group,4):
                base = [r["SKU"],r["商品名"]]
                if ok:
                    vals=[""]+base+[r["台帳行"],r["画像ファイル"],r["幅px"]+" × "+r["高さpx"],r["出力名"]]
                    ws.set_row(i,68)
                    ws.write_row(i,0,vals,normal[i%2])
                    ws.write(i,6,vals[6],mint)
                    ws.insert_image(i,0,"preview.jpg",dict(image_data=photos[r["出力名"]],
                        x_scale=.52,y_scale=.52,x_offset=14,y_offset=7,object_position=1,description=r["商品名"]))
                else:
                    vals=[r["台帳行"]]+base+[r["画像ファイル"],r["理由"],r["同一画像"],r["確認メモ"],"未対応"]
                    ws.set_row(i,min(300,max(56,25*len(r["理由"].split("・"))+28)))
                    ws.write_row(i,0,vals,normal[i%2])
                    ws.write(i,4,vals[4],gold)
            if group:
                ws.autofilter(3,0,3+len(group),len(headers)-1)
                if not ok:
                    ws.data_validation(4,7,3+len(group),7,{"validate":"list","source":["未対応","確認中","対応済","対象外"]})
            else:
                ws.merge_range(4,0,4,len(headers)-1,"該当なし",mint)
    return len(review),len(ready)


if __name__ == "__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("zip",type=Path)
    cli.add_argument("-o","--output",type=Path)
    args=cli.parse_args()
    dest=args.output or args.zip.with_suffix(".xlsx")
    try:
        a,b=build(args.zip,dest)
    except (ValueError,OSError,BadZipFile,UnidentifiedImageError,csv.Error,RuntimeError) as err:
        cli.error(str(err))
    print(f"要確認 {a} 件、出力可 {b} 枚 → {dest}")
