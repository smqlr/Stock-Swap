"""Keep clothing-dataset photos whose crowd label agrees with the stage-1 model; assign fine labels."""
from paths import DATA, HERE
import csv, sys, numpy as np, tensorflow as tf, keras, collections
from taxonomy import CLASSES, IDX
import export as ex
ROOT = DATA + '/ds'
W = sys.argv[1]
RULES = {  # crowd label -> (allowed fine classes, fixed label or None = argmax over allowed)
    'T-Shirt': (['tshirt'], 'tshirt'), 'Polo': (['polo', 'tshirt'], 'polo'),
    'Longsleeve': (['longsleeve', 'tshirt', 'polo', 'top', 'hoodie', 'sweater'], 'longsleeve'),
    'Top': (['top', 'tshirt'], 'top'), 'Undershirt': (['top', 'tshirt'], 'top'),
    'Hoodie': (['hoodie', 'sweater', 'jacket'], 'hoodie'),
    'Shirt': (['shirt'], 'shirt'), 'Blouse': (['shirt', 'top'], 'shirt'),
    'Outwear': (['jacket', 'coat', 'blazer'], None), 'Blazer': (['blazer', 'jacket', 'coat'], 'blazer'),
    'Pants': (['jeans', 'trousers'], None), 'Shorts': (['shorts'], 'shorts'), 'Skirt': (['skirt'], 'skirt'),
    'Dress': (['dress', 'jumpsuit'], 'dress'), 'Shoes': (['shoes'], 'shoes'), 'Hat': (['hat'], 'hat'),
}
rows = [r for r in csv.DictReader(open(f'{ROOT}/cd_raw.csv')) if r['label'] in RULES]
# Hats: the crowd label is ~50% wrong and the model barely knows flat-lay hats, so they were checked by hand.
HATS = set(open(f'{HERE}/hat_verified.txt').read().split())
model, _ = ex.build(); model.load_weights(W)
def load(p): return tf.image.resize(tf.cast(tf.io.decode_jpeg(tf.io.read_file(p), channels=3), tf.float32), (224, 224))
ds = tf.data.Dataset.from_tensor_slices([f"{ROOT}/{r['path']}" for r in rows]).map(load, num_parallel_calls=4).batch(128)
P = keras.activations.softmax(model.predict(ds, verbose=0)).numpy()
np.save(f'{ROOT}/../cd_stage1_probs.npy', P)
out, stats = [], collections.Counter()
for r, p in zip(rows, P):
    allowed, fixed = RULES[r['label']]
    idx = [IDX[a] for a in allowed]; pa = p[idx].sum(); top = CLASSES[p.argmax()]
    keep = pa >= 0.35 or top in allowed
    if r['label'] == 'Hat': keep = r['path'] in HATS or (keep and p[IDX['hat']] >= 0.5)
    lab = fixed
    if keep and fixed is None:
        j = int(np.argmax(p[idx])); lab = allowed[j]
        if p[idx][j] / pa < 0.7: keep = False  # e.g. jeans vs trousers unclear
    stats[(r['label'], keep)] += 1
    if keep: out.append({**r, 'label': lab, 'crowd': r['label'], 'p_agree': round(float(pa), 3)})
with open(f'{ROOT}/cd_clean.csv', 'w', newline='') as fh:
    w = csv.DictWriter(fh, fieldnames=['path', 'label', 'source', 'group', 'fixed_split', 'crowd', 'p_agree']); w.writeheader(); w.writerows(out)
for k in RULES: print(f'{k:11s} kept {stats[(k, True)]:4d} dropped {stats[(k, False)]:4d}')
print('kept', len(out), collections.Counter(o['label'] for o in out))
