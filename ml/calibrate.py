"""Pick decision thresholds for app/ai.js: reject (other/underwear/hat) and 'unsure'.
Mirrors decide() in app/ai.js. usage: calibrate.py weights.h5"""
from paths import DATA, HERE
import csv, sys, zlib, numpy as np, tensorflow as tf, keras
from taxonomy import CLASSES, IDX
from eval_hand import hand, CAT
import export as ex
ROOT = DATA + '/ds'
model, _ = ex.build(); model.load_weights(sys.argv[1])
def load(p): return tf.image.resize(tf.cast(tf.io.decode_jpeg(tf.io.read_file(p), 3), tf.float32), (224, 224))
def probs(paths):
    ds = tf.data.Dataset.from_tensor_slices(paths).map(load, num_parallel_calls=4).batch(64)
    a = model.predict(ds, verbose=0); b = model.predict(ds.map(lambda x: x[:, :, ::-1]), verbose=0)
    return (keras.activations.softmax(a).numpy() + keras.activations.softmax(b).numpy()) / 2
REJ = ('other', 'underwear', 'hat')
def decide(p, t_rej, t_under=None):
    top = CLASSES[int(p.argmax())]
    t = t_under if (top == 'underwear' and t_under is not None) else t_rej
    if top in REJ and p[IDX[top]] >= t: return top, None
    agg = {}
    for k, c in enumerate(CLASSES):
        if CAT[c] not in REJ: agg[CAT[c]] = agg.get(CAT[c], 0) + p[k]
    cat = max(agg, key=agg.get)
    return cat, agg[cat]

rows, labels = hand()
Ph = probs([f"{ROOT}/{r['path']}" for r in rows])
# held-out rejects: Open Images 'other' / 'underwear' in val split, Fashionpedia val hats
rej = []
for f in ['oi.csv', 'fp.csv']:
    for r in csv.DictReader(open(f'{ROOT}/{f}')):
        if r['label'] in REJ and (r['fixed_split'] == 'test' or zlib.crc32(r['group'].encode()) % 100 < 4): rej.append(r)
Pr = probs([f"{ROOT}/{r['path']}" for r in rej]); yr = [r['label'] for r in rej]
print(f'hand test n={len(rows)}, held-out reject items n={len(rej)}')
GRID = [(r, u, None) for r in (0.4, 0.5, 0.6) for u in (0.5, 0.6, 0.7)] + [(0.5, 0.6, 0.65)]  # last = app/ai.js
for t_rej, t_un, t_under in GRID:
    if True:
        ok = n_sure = ok_sure = falserej = 0
        for p, want in zip(Ph, labels):
            cat, conf = decide(p, t_rej, t_under); wantc = {CAT[o] for o in want}
            ok += cat in wantc
            if conf is None and not (wantc & set(REJ)): falserej += 1
            if conf is not None and conf >= t_un: n_sure += 1; ok_sure += cat in wantc
        tr = sum(decide(p, t_rej, t_under)[0] == y for p, y in zip(Pr, yr)) / len(yr)
        print(f'reject>={t_rej}' + (f' underwear>={t_under}' if t_under else '') + f' unsure<{t_un}: category acc {ok / len(rows):.3f} | confident {n_sure / len(rows):.0%} of photos, acc {ok_sure / max(n_sure, 1):.3f} | garments wrongly rejected {falserej} | rejects caught {tr:.3f}')
