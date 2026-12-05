"""Export trained MobileNetV3-Large classifier to app/model/{model.json, model.bin}.
BatchNorm folded into convs, conv/dense weights int8 per output channel (or fp32 with --fp32)."""
import sys, json, numpy as np, keras, os
from taxonomy import CLASSES
FP32 = '--fp32' in sys.argv
EPS = 1e-3

def build():
    base = keras.applications.MobileNetV3Large(input_shape=(224, 224, 3), include_top=False, weights=None, include_preprocessing=True)
    inp = keras.Input((224, 224, 3)); x = base(inp, training=False)
    x = keras.layers.GlobalAveragePooling2D()(x); x = keras.layers.Dropout(0.3)(x)
    out = keras.layers.Dense(len(CLASSES), name='head')(x)
    return keras.Model(inp, out), base

floats, halfs, ints = [], [], []
MIXED_MIN = 20000  # 1x1 convs with at least this many weights go int8, the rest fp16
def put_f(a):
    a = np.ascontiguousarray(a, dtype=np.float32).ravel(); off = sum(x.size for x in floats); floats.append(a); return [off, a.size]
def put_h(a):
    a = np.ascontiguousarray(a, dtype=np.float16).ravel(); off = sum(x.size for x in halfs); halfs.append(a); return [off, a.size]
def put_q(w, small=False):
    """w: (..., Cout) -> int8 per last-axis channel; small/sensitive layers -> fp16."""
    w = np.asarray(w, np.float32)
    if FP32: return {'f': put_f(w)}
    if small or w.size < MIXED_MIN: return {'h': put_h(w)}
    co = w.shape[-1]; m = w.reshape(-1, co)
    sc = np.maximum(np.abs(m).max(0), 1e-12) / 127.0
    q = np.clip(np.round(m / sc), -127, 127).astype(np.int8)
    off = sum(x.size for x in ints); ints.append(q.ravel())
    return {'q': [off, q.size], 's': put_f(sc)}

def conv_bn(base, conv_name, bn_name, act, pad=None, dw=False):
    L = base.get_layer(conv_name); c = L.get_config(); ws = L.get_weights()
    W = ws[0]; b = ws[1] if len(ws) > 1 else 0.0
    bn = base.get_layer(bn_name).get_weights()  # gamma, beta, mean, var
    g, be, mu, var = bn
    s = g / np.sqrt(var + EPS)
    if dw:
        W = W[:, :, :, 0] * s  # (k,k,C)
    else:
        W = W * s  # (k,k,Cin,Cout)
    bias = be + (b - mu) * s
    k = c['kernel_size'][0]; st = c['strides'][0]
    if pad is None:
        pad = [k // 2] * 4 if c['padding'] == 'same' and st == 1 else None
    d = {'k': k, 's': st, 'act': act, 'dw': dw, 'cout': int(W.shape[-1]), 'w': put_q(W, small=dw or k > 1), 'b': put_f(bias)}
    if pad is not None: d['pad'] = pad
    else: d['same'] = True  # TF 'same' padding, computed from input size
    return d

def plain_conv(base, name):
    W, b = base.get_layer(name).get_weights()
    return {'w': put_q(W[0, 0]), 'b': put_f(b), 'cout': int(W.shape[-1])}

def export(model, base):
    names = {l.name for l in base.layers}
    stem = conv_bn(base, 'conv', 'conv_bn', 'hswish')
    blocks = []
    for i in range(15):
        p = 'expanded_conv_' if i == 0 else f'expanded_conv_{i}_'
        act = 'relu' if i < 6 else 'hswish'
        blk = {'act': act}
        if p + 'expand' in names: blk['expand'] = conv_bn(base, p + 'expand', p + 'expand_bn', act)
        pad = None
        if p + 'depthwise_pad' in names:
            (t, bt), (l, r) = base.get_layer(p + 'depthwise_pad').get_config()['padding']
            pad = [t, bt, l, r]
        blk['dw'] = conv_bn(base, p + 'depthwise', p + 'depthwise_bn', act, pad=pad, dw=True)
        if p + 'squeeze_excite_conv' in names:
            blk['se'] = [plain_conv(base, p + 'squeeze_excite_conv'), plain_conv(base, p + 'squeeze_excite_conv_1')]
        blk['project'] = conv_bn(base, p + 'project', p + 'project_bn', None)
        blk['residual'] = (p + 'add') in names
        blocks.append(blk)
    last = conv_bn(base, 'conv_1', 'conv_1_bn', 'hswish')
    W, b = model.get_layer('head').get_weights()
    head = {'w': put_q(W, small=True), 'b': put_f(b), 'cout': int(W.shape[-1])}
    return {'input': [224, 224, 3], 'stem': stem, 'blocks': blocks, 'last': last, 'head': head}

if __name__ == '__main__':
    WEIGHTS, OUTDIR = sys.argv[1], sys.argv[2]
    model, base = build(); model.load_weights(WEIGHTS)
    spec = export(model, base)
    F = np.concatenate(floats); Q = np.concatenate(ints) if ints else np.zeros(0, np.int8)
    Hh = np.concatenate(halfs) if halfs else np.zeros(0, np.float16)
    spec['format'] = 'fp32' if FP32 else 'mixed'
    spec['floatCount'] = int(F.size); spec['halfCount'] = int(Hh.size); spec['intCount'] = int(Q.size)
    spec['classes'] = CLASSES
    os.makedirs(OUTDIR, exist_ok=True)
    with open(f'{OUTDIR}/model.bin', 'wb') as fh:
        fh.write(F.astype('<f4').tobytes()); fh.write(Hh.astype('<f2').tobytes()); fh.write(Q.tobytes())
    meta = json.loads(open(sys.argv[3]).read()) if len(sys.argv) > 3 and sys.argv[3].endswith('.json') else {}
    spec.update(meta)
    json.dump(spec, open(f'{OUTDIR}/model.json', 'w'), separators=(',', ':'))
    print('floats', F.size, 'fp16', Hh.size, 'int8', Q.size, 'bytes', F.size * 4 + Hh.size * 2 + Q.size)
