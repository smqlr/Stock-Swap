"""Crop Fashionpedia garments into 256x256 training images."""
from paths import DATA, HERE
import json, os, random, sys, csv
from multiprocessing import Pool
from PIL import Image, ImageOps
sys.path.insert(0, os.path.dirname(__file__))
from taxonomy import IDX

ROOT = DATA
OUT = ROOT + '/ds'
random.seed(0)

TOP_NICK = {'classic (t-shirt)': 'tshirt', 'ringer (t-shirt)': 'tshirt', 'raglan (t-shirt)': 'tshirt', 'henley (shirt)': 'tshirt',
            'polo (shirt)': 'polo', 'rugby (shirt)': 'polo', 'hoodie': 'hoodie',
            'tank (top)': 'top', 'camisole': 'top', 'crop (top)': 'top', 'halter (top)': 'top', 'tube (top)': 'top', 'undershirt': 'top'}

def fine(cat, nick):
    if cat == 0: return 'shirt'
    if cat == 1:
        for n in nick:
            if n in TOP_NICK: return TOP_NICK[n]
        return None
    if cat == 2: return 'sweater'
    if cat == 3: return 'cardigan'
    if cat == 4:
        if 'hoodie' in nick: return 'hoodie'
        return 'blazer' if ('blazer' in nick or 'tuxedo (jacket)' in nick) else 'jacket'
    if cat == 6:
        if 'jeans' in nick: return 'jeans'
        if 'leggings' in nick: return None
        return 'trousers'
    if cat == 7: return 'shorts'
    if cat == 8: return 'skirt'
    if cat == 9: return 'coat'
    if cat == 10: return 'dress'
    if cat == 11: return 'jumpsuit'
    if cat == 14: return 'hat'
    if cat in (13, 16, 17, 18, 19, 25, 26): return 'accessory'
    if cat == 22: return 'underwear'
    if cat == 23: return 'shoes'
    if cat == 24: return 'bag'
    return None

CAP = {'tshirt': 3000, 'top': 2500, 'shirt': 3000, 'jacket': 3000, 'blazer': 2000, 'coat': 3000, 'trousers': 2500,
       'jeans': 3000, 'skirt': 3000, 'dress': 3000, 'shorts': 2500, 'accessory': 2500, 'hat': 2000, 'bag': 3000}

def square_box(x, y, w, h, W, H, pad=1.15):
    cx, cy = x + w / 2, y + h / 2
    w, h = w * pad, h * pad
    # keep aspect within [3/4, 4/3]
    if w / h < 0.75: w = h * 0.75
    if h / w < 0.75: h = w * 0.75
    w, h = min(w, W), min(h, H)
    x0 = min(max(cx - w / 2, 0), W - w); y0 = min(max(cy - h / 2, 0), H - h)
    return int(x0), int(y0), int(x0 + w), int(y0 + h)

def job(t):
    path, box, out = t
    try:
        im = Image.open(path).convert('RGB')
        im.crop(box).resize((256, 256), Image.BICUBIC).save(out, quality=90)
        return True
    except Exception as e:
        return False

def main():
    rows, jobs = [], []
    for split, ann, imgdir in [('train', 'instances_attributes_train2020.json', 'train'), ('val', 'instances_attributes_val2020.json', 'test')]:
        d = json.load(open(f'{ROOT}/fp/{ann}'))
        attrs = {a['id']: a['name'] for a in d['attributes']}
        imgs = {i['id']: i for i in d['images']}
        cand = {}
        for a in d['annotations']:
            nick = [attrs[x] for x in a['attribute_ids']]
            f = fine(a['category_id'], nick)
            if not f: continue
            im = imgs[a['image_id']]; x, y, w, h = a['bbox']
            minside = 96 if f not in ('accessory', 'hat', 'underwear', 'shoes') else 72
            if min(w, h) < minside or w * h < 0.02 * im['width'] * im['height']: continue
            cand.setdefault(f, []).append((a, im))
        for f, lst in cand.items():
            random.shuffle(lst)
            cap = CAP.get(f, 10**9) if split == 'train' else 10**9
            for a, im in lst[:cap]:
                box = square_box(*a['bbox'], im['width'], im['height'])
                name = f"fp_{a['id']}"
                os.makedirs(f'{OUT}/{f}', exist_ok=True)
                out = f'{OUT}/{f}/{name}.jpg'
                jobs.append((f"{ROOT}/fp/{imgdir}/{im['file_name']}", box, out))
                rows.append((f'{f}/{name}.jpg', f, 'fp', f"fp{im['id']}", 'test' if split == 'val' else ''))
    print('jobs', len(jobs))
    with Pool(4) as p:
        ok = p.map(job, jobs, chunksize=64)
    with open(f'{OUT}/fp.csv', 'w', newline='') as fh:
        w = csv.writer(fh); w.writerow(['path', 'label', 'source', 'group', 'fixed_split'])
        for r, k in zip(rows, ok):
            if k: w.writerow(r)
    import collections
    print(collections.Counter(r[1] for r, k in zip(rows, ok) if k))

if __name__ == '__main__':
    main()
