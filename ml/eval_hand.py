from paths import DATA, HERE
import csv, sys, numpy as np, tensorflow as tf, keras
from taxonomy import CLASSES, IDX
import export as ex
D = DATA
CAT = {'tshirt': 'tees', 'polo': 'tees', 'longsleeve': 'tees', 'top': 'tees', 'hoodie': 'knit', 'shirt': 'shirts', 'sweater': 'knit',
       'cardigan': 'knit', 'jacket': 'outer', 'blazer': 'outer', 'coat': 'outer', 'jeans': 'jeans', 'trousers': 'jeans', 'shorts': 'jeans',
       'skirt': 'dresses', 'dress': 'dresses', 'jumpsuit': 'dresses', 'shoes': 'shoes', 'bag': 'bags', 'backpack': 'bags',
       'hat': 'hat', 'underwear': 'underwear', 'other': 'other'}
def hand():
    lab = {int(l.split()[0]): l.split()[1:] for l in open(f'{HERE}/handtest_labels.txt')}
    rows = [r for r in csv.DictReader(open(f'{HERE}/handtest_list.csv')) if lab[int(r['n'])] != ['?']]
    return rows, [lab[int(r['n'])] for r in rows]
def score(P, labels, verbose=False, rows=None):
    t = c = 0
    for i, (p, ok) in enumerate(zip(P, labels)):
        pr = CLASSES[int(np.argmax(p))]
        # category decision like the app: sum probs per category
        agg = {}
        for k, cl in enumerate(CLASSES): agg[CAT[cl]] = agg.get(CAT[cl], 0) + p[k]
        pc = max(agg, key=agg.get)
        t += pr in ok; c += pc in {CAT[o] for o in ok}
        if verbose and pc not in {CAT[o] for o in ok}: print('  miss', rows[i]['n'], 'pred', pr, f'{p.max():.2f}', 'cat', pc, 'want', ok)
    return t / len(labels), c / len(labels)
if __name__ == '__main__':
    rows, labels = hand()
    model, _ = ex.build(); model.load_weights(sys.argv[1])
    X = np.stack([np.asarray(tf.image.resize(tf.cast(tf.io.decode_jpeg(tf.io.read_file(f"{D}/ds/{r['path']}"), 3), tf.float32), (224, 224))) for r in rows])
    P = keras.activations.softmax(model.predict(X, verbose=0)).numpy()
    Pf = keras.activations.softmax(model.predict(X[:, :, ::-1], verbose=0)).numpy()
    print('hand test n=%d  type acc %.3f  category acc %.3f' % ((len(rows),) + score(P, labels)))
    print('  with flip TTA: type acc %.3f  category acc %.3f' % score((P + Pf) / 2, labels, '-v' in sys.argv, rows))
