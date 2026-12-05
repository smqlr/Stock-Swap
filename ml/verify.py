from paths import DATA, HERE
import sys, numpy as np, keras, glob, json
from PIL import Image
import export as ex
W = sys.argv[1]; OUT = sys.argv[2]
model, base = ex.build()
if W == 'imagenet':
    b2 = keras.applications.MobileNetV3Large(input_shape=(224, 224, 3), include_top=False, weights='imagenet', include_preprocessing=True)
    base.set_weights(b2.get_weights())
else:
    model.load_weights(W)
files = sorted(glob.glob(DATA + '/ds/_cd/*.jpg'))[:4]
X = np.stack([np.asarray(Image.open(f).convert('RGB').resize((224, 224), Image.BILINEAR), np.float32) for f in files])
L = model.predict(X, verbose=0)
X.astype('<f4').tofile(f'{OUT}/x.bin'); L.astype('<f4').tofile(f'{OUT}/logits.bin')
print('keras argmax', L.argmax(1))
