from paths import DATA, HERE
import csv, os
from multiprocessing import Pool
from PIL import Image, ImageOps
ROOT = DATA
OUT = ROOT + '/ds/_cd'
os.makedirs(OUT, exist_ok=True)

def to34(im):
    W, H = im.size
    if W / H > 0.75:
        w = H * 0.75; return im.crop((int((W - w) / 2), 0, int((W + w) / 2), H))
    h = W / 0.75; return im.crop((0, int((H - h) / 2), W, int((H + h) / 2)))

def job(r):
    try:
        im = ImageOps.exif_transpose(Image.open(f"{ROOT}/cd_img/{r['image']}.jpg")).convert('RGB')
    except Exception:
        return None
    to34(im).resize((256, 256), Image.BICUBIC).save(f"{OUT}/{r['image']}.jpg", quality=90)
    return (f"_cd/{r['image']}.jpg", r['label'], 'cd', 'cd' + r['sender_id'], '')

rows = [r for r in csv.DictReader(open(f'{ROOT}/images.csv')) if r['label'] not in ('Not sure', 'Skip', 'Other', 'Body')]
with Pool(4) as p:
    res = [x for x in p.map(job, rows, chunksize=32) if x]
with open(f'{ROOT}/ds/cd_raw.csv', 'w', newline='') as fh:
    w = csv.writer(fh); w.writerow(['path', 'label', 'source', 'group', 'fixed_split']); w.writerows(res)
print(len(res))
