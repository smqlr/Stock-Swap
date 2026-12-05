"""Pick Open Images boxes / negative images and write a download list."""
from paths import DATA, HERE
import csv, random, collections, os
random.seed(0)
ROOT = DATA
names = {r[0]: r[1] for r in csv.reader(open(f'{ROOT}/oi-classes.csv'))}
MAP_TRAIN = {'Handbag': ('bag', 2200), 'Luggage and bags': ('bag', 600), 'Backpack': ('backpack', 2200),
             'Brassiere': ('underwear', 1300), 'Swimwear': ('underwear', 1600), 'Sock': ('underwear', 500), 'Jeans': ('jeans', 1200)}
MAP_VT = {'Footwear': ('shoes', 1200), 'Boot': ('shoes', 500), 'High heels': ('shoes', 300), 'Sandal': ('shoes', 300),
          'Handbag': ('bag', 300), 'Backpack': ('backpack', 150)}
HUMAN = ('Person', 'Man', 'Woman', 'Boy', 'Girl', 'Human', 'Clothing', 'Footwear', 'Fashion accessory', 'Jeans', 'Trousers',
         'Shorts', 'Skirt', 'Miniskirt', 'Dress', 'Coat', 'Jacket', 'Suit', 'Shirt', 'Boot', 'High heels', 'Sandal', 'hat', 'Hat',
         'Fedora', 'Sombrero', 'Handbag', 'Backpack', 'Luggage', 'Briefcase', 'Suitcase', 'Brassiere', 'Swimwear', 'Sock', 'Glove',
         'Scarf', 'Belt', 'Tie', 'Glasses', 'Sunglasses', 'Goggles', 'Necklace', 'Earrings', 'Watch', 'Helmet', 'Roller skates',
         'Wetsuit', 'Swim cap', 'Bow and arrow', 'Mannequin', 'Doll', 'Plastic bag', 'Umbrella', 'Tiara', 'Crown', 'Mask')

def boxes(path):
    for r in csv.DictReader(open(path)):
        yield r

rows = []  # (split, image_id, label, xmin,xmax,ymin,ymax)
def take(path, split, mapping, area_min):
    cand = collections.defaultdict(list)
    for r in boxes(path):
        n = names.get(r['LabelName'])
        if n not in mapping or r['IsGroupOf'] == '1' or r['IsDepiction'] == '1': continue
        x0, x1, y0, y1 = float(r['XMin']), float(r['XMax']), float(r['YMin']), float(r['YMax'])
        if (x1 - x0) * (y1 - y0) < area_min: continue
        cand[n].append((split, r['ImageID'], mapping[n][0], x0, x1, y0, y1))
    for n, lst in cand.items():
        random.shuffle(lst)
        rows.extend(lst[:mapping[n][1]])
        print(split, n, len(lst), '->', min(len(lst), mapping[n][1]))

take(f'{ROOT}/oi/train-sel-bbox.csv', 'train', MAP_TRAIN, 0.03)
take(f'{ROOT}/oi/validation-annotations-bbox.csv', 'validation', MAP_VT, 0.04)
take(f'{ROOT}/oi/test-annotations-bbox.csv', 'test', MAP_VT, 0.04)

# negatives: whole images with no people / clothing / accessories
neg = []
for path, split in [(f'{ROOT}/oi/validation-annotations-bbox.csv', 'validation'), (f'{ROOT}/oi/test-annotations-bbox.csv', 'test')]:
    labs = collections.defaultdict(set)
    for r in boxes(path):
        labs[r['ImageID']].add(names.get(r['LabelName'], '?'))
    for iid, ls in labs.items():
        if any(any(h in l for h in HUMAN) for l in ls): continue
        neg.append((split, iid, 'other', 0, 1, 0, 1, '|'.join(sorted(ls))))
random.shuffle(neg)
# prefer fabric-like and indoor objects as hard negatives
HARD = ('Pillow', 'Towel', 'Curtain', 'Bed', 'Couch', 'Teddy bear', 'Toy', 'Chair', 'Table', 'Cat', 'Dog', 'Mobile phone', 'Laptop', 'Book', 'Cushion', 'Furniture', 'Shelf', 'Box', 'Bottle', 'Food')
hard = [n for n in neg if any(h in n[7] for h in HARD)]
rest = [n for n in neg if n not in set(hard)]
sel = hard[:2500] + rest[:2500]
print('negatives', len(neg), 'hard', len(hard), 'selected', len(sel))
rows.extend(n[:7] for n in sel)

with open(f'{ROOT}/oi/selected.csv', 'w', newline='') as fh:
    w = csv.writer(fh); w.writerow(['split', 'image', 'label', 'x0', 'x1', 'y0', 'y1']); w.writerows(rows)
ids = sorted({(r[0], r[1]) for r in rows})
os.makedirs(f'{ROOT}/oi/img', exist_ok=True)
with open(f'{ROOT}/oi/dl.cfg', 'w') as fh:
    for s, i in ids:
        fh.write(f'url = "https://open-images-dataset.s3.amazonaws.com/{s}/{i}.jpg"\noutput = "{ROOT}/oi/img/{i}.jpg"\n')
print('images to download', len(ids), collections.Counter(r[2] for r in rows))
