from paths import DATA, HERE
import csv, os, random, collections
from multiprocessing import Pool
from PIL import Image
from build_fp import square_box
ROOT = DATA
OUT = ROOT + '/ds'
random.seed(1)

def job(r):
    i, (split, iid, label, x0, x1, y0, y1) = r
    try:
        im = Image.open(f'{ROOT}/oi/img/{iid}.jpg').convert('RGB')
    except Exception:
        return None
    W, H = im.size
    if label == 'other':
        # random crop with 3:4..4:3 aspect covering 60-100% of the short side
        s = random.uniform(0.6, 1.0) * min(W, H)
        w = s * random.choice([0.75, 1.0, 1.0, 1.0]); h = s
        x = random.uniform(0, W - w); y = random.uniform(0, H - h)
        box = (int(x), int(y), int(x + w), int(y + h))
    else:
        x0, x1, y0, y1 = map(float, (x0, x1, y0, y1))
        box = square_box(x0 * W, y0 * H, (x1 - x0) * W, (y1 - y0) * H, W, H)
        if min(box[2] - box[0], box[3] - box[1]) < 72: return None
    name = f'oi_{iid}_{i}'
    os.makedirs(f'{OUT}/{label}', exist_ok=True)
    im.crop(box).resize((256, 256), Image.BICUBIC).save(f'{OUT}/{label}/{name}.jpg', quality=90)
    return (f'{label}/{name}.jpg', label, 'oi', 'oi' + iid, '')

rows = list(csv.reader(open(f'{ROOT}/oi/selected.csv')))[1:]
with Pool(4) as p:
    res = [r for r in p.map(job, list(enumerate(rows)), chunksize=32) if r]
with open(f'{OUT}/oi.csv', 'w', newline='') as fh:
    w = csv.writer(fh); w.writerow(['path', 'label', 'source', 'group', 'fixed_split']); w.writerows(res)
print(len(rows), len(res), collections.Counter(r[1] for r in res))
