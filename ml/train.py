"""Fine-tune MobileNetV3-Large on clothing crops.
usage: train.py OUT EPOCHS LR manifest[:repeat] ... [--init weights.h5]"""
from paths import DATA, HERE
import csv, sys, zlib, math, numpy as np, tensorflow as tf, keras, collections, json, time
from taxonomy import CLASSES, IDX
ROOT = DATA + '/ds'
args = [a for a in sys.argv[1:] if not a.startswith('--')]
init = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--init=')), None)
OUT, EPOCHS, LR = args[0], int(args[1]), float(args[2])
tr, va, te = [], [], []
for spec in args[3:]:
    f, rep = (spec.split(':') + ['1'])[:2]
    for r in csv.DictReader(open(f'{ROOT}/{f}')):
        if r['label'] not in IDX: continue
        item = (f"{ROOT}/{r['path']}", IDX[r['label']], r['source'])
        if r['fixed_split'] == 'test': te.append(item); continue
        h = zlib.crc32(r['group'].encode()) % 100
        if h < 4: va.append(item)
        elif r['source'] == 'cd' and h < 12: te.append(item)
        else: tr.extend([item] * int(rep))
cnt = np.bincount([y for _, y, _ in tr], minlength=len(CLASSES))
cw = (cnt.sum() / (len(CLASSES) * np.maximum(cnt, 1))) ** 0.5
cw = cw / np.mean(cw[[y for _, y, _ in tr]])
print('train', len(tr), 'val', len(va), 'test', len(te)); print(dict(zip(CLASSES, cnt.tolist())))

def load(p):
    return tf.io.decode_jpeg(tf.io.read_file(p), channels=3)
def aug(p, y, w):
    x = load(p)
    area = tf.random.uniform([], 0.45, 1.0); ratio = tf.exp(tf.random.uniform([], math.log(3 / 4), math.log(4 / 3)))
    cw_ = tf.cast(tf.minimum(256.0, 256.0 * tf.sqrt(area * ratio)), tf.int32)
    ch_ = tf.cast(tf.minimum(256.0, 256.0 * tf.sqrt(area / ratio)), tf.int32)
    x = tf.image.random_crop(x, tf.stack([ch_, cw_, 3]))
    x = tf.image.resize(tf.cast(x, tf.float32), (224, 224)) / 255.0
    x = tf.image.random_flip_left_right(x)
    x = tf.image.random_brightness(x, 0.15); x = tf.image.random_contrast(x, 0.8, 1.2)
    x = tf.image.random_saturation(x, 0.75, 1.25); x = tf.image.random_hue(x, 0.03)
    g = tf.image.grayscale_to_rgb(tf.image.rgb_to_grayscale(x))
    x = tf.where(tf.random.uniform([]) < 0.05, g, x)
    return tf.clip_by_value(x, 0, 1) * 255.0, y, w
def plain(p, y):
    return tf.image.resize(tf.cast(load(p), tf.float32), (224, 224)), y

rng = np.random.default_rng(0); order = rng.permutation(len(tr)); tr = [tr[i] for i in order]
P = [p for p, _, _ in tr]; Y = np.array([y for _, y, _ in tr]); W = cw[Y].astype('float32')
BS = 64
ds_tr = (tf.data.Dataset.from_tensor_slices((P, Y, W)).shuffle(20000, reshuffle_each_iteration=True)
         .map(aug, num_parallel_calls=tf.data.AUTOTUNE).batch(BS, drop_remainder=True).prefetch(4))
def evalset(items):
    return tf.data.Dataset.from_tensor_slices(([p for p, _, _ in items], [y for _, y, _ in items])).map(plain, num_parallel_calls=4).batch(128).prefetch(2)

base = keras.applications.MobileNetV3Large(input_shape=(224, 224, 3), include_top=False, weights='imagenet', include_preprocessing=True)
inp = keras.Input((224, 224, 3)); x = base(inp, training=False)
x = keras.layers.GlobalAveragePooling2D()(x); x = keras.layers.Dropout(0.3)(x)
out = keras.layers.Dense(len(CLASSES), name='head')(x)
model = keras.Model(inp, out)
if init: model.load_weights(init); print('init from', init)
steps = len(tr) // BS
sched = keras.optimizers.schedules.CosineDecay(LR * 0.1, EPOCHS * steps, warmup_target=LR, warmup_steps=min(300, steps // 4))
model.compile(optimizer=keras.optimizers.AdamW(sched, weight_decay=0.01),
              loss=keras.losses.CategoricalCrossentropy(from_logits=True, label_smoothing=0.1) if False else keras.losses.SparseCategoricalCrossentropy(from_logits=True),
              metrics=['accuracy'])

class Log(keras.callbacks.Callback):
    def on_epoch_end(self, e, logs=None):
        print(time.strftime('%H:%M'), 'epoch', e + 1, {k: round(float(v), 4) for k, v in logs.items()}, flush=True)
        self.model.save_weights(f'{OUT}.e{e + 1}.weights.h5')
model.fit(ds_tr, epochs=EPOCHS, validation_data=evalset(va), verbose=2, callbacks=[Log()])
model.save_weights(f'{OUT}.weights.h5')

def report(items, name):
    if not items: return
    pr = model.predict(evalset(items), verbose=0).argmax(1); yt = np.array([y for _, y, _ in items]); s = np.array([s for _, _, s in items])
    print(f'== {name}: n={len(items)} acc={(pr == yt).mean():.3f}')
    for src in sorted(set(s)):
        k = s == src; print(f'   source {src}: n={k.sum()} acc={(pr[k] == yt[k]).mean():.3f}')
    for i, c in enumerate(CLASSES):
        k = yt == i
        if k.sum(): print(f'   {c:10s} n={k.sum():4d} acc={(pr[k] == i).mean():.2f} top-confusion={CLASSES[np.bincount(pr[k][pr[k] != i], minlength=len(CLASSES)).argmax()] if (pr[k] != i).any() else "-"}')
report(va, 'val'); report(te, 'test')
