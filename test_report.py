"""Run in the unzipped ItemFrame folder with python -m unittest -v."""
import io
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from xml.etree import ElementTree
from PIL import Image
from report import build, read_output

SAMPLE = Path(__file__).parent / 'examples' / 'ItemFrame-output.zip'


class Reports(unittest.TestCase):
    def test_browser_export(self):
        rows, photos = read_output(SAMPLE)
        self.assertEqual(len(rows), 9)
        self.assertEqual(set(photos), {f'ST-{i:03}.jpg' for i in [1, 4, 5, 7]})
        self.assertEqual(rows[1]['同一画像'], 'ST-006.jpg')
        self.assertEqual(rows[7]['理由'], '画像なし')
        self.assertEqual(rows[8]['理由'], '台帳外')
        with ZipFile(SAMPLE) as z:
            self.assertIsNone(z.testzip())
            for name in photos:
                with Image.open(io.BytesIO(z.read('images/'+name))) as im:
                    self.assertEqual(im.size, (1000, 1000))
                    self.assertTrue(min(im.getpixel((1, 1))) >= 250)

    def test_xlsx(self):
        with TemporaryDirectory() as d:
            output = Path(d) / 'book.xlsx'
            self.assertEqual(build(SAMPLE,output), (5,4))
            with ZipFile(output) as z:
                self.assertIsNone(z.testzip())
                self.assertEqual(len([s for s in z.namelist() if s.startswith('xl/media/')]),4)
                for k in range(1,4):
                    root=ElementTree.fromstring(z.read(f'xl/worksheets/sheet{k}.xml'))
                    self.assertEqual(len(root.findall('.//{*}f')), 0)
                    if k==2:
                        self.assertEqual(root.find('.//{*}dataValidation').get('sqref'),'H5:H9')
            with self.assertRaises(ValueError):
                build(SAMPLE,output)

    def test_missing_image_rejected(self):
        with TemporaryDirectory() as d:
            bad = Path(d) / 'bad.zip'
            with ZipFile(SAMPLE) as z, ZipFile(bad,'w') as w:
                w.writestr('checks.csv',z.read('checks.csv'))
            with self.assertRaises(ValueError):
                read_output(bad)


if __name__ == '__main__':
    unittest.main()
