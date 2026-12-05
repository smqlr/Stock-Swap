from paths import DATA, HERE
import glob, numpy as np, random
from PIL import Image, ImageFilter, ImageEnhance
random.seed(0)
files = sorted(glob.glob(DATA + '/cd_img/*.jpg')); random.shuffle(files); files = files[:600]
def q(im):
    g = np.asarray(im.convert('RGB').resize((224, 224), Image.BILINEAR), np.float32)
    g = 0.299 * g[..., 0] + 0.587 * g[..., 1] + 0.114 * g[..., 2]
    g = g.reshape(112, 2, 112, 2).mean((1, 3))
    lap = g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] + g[1:-1, 2:] - 4 * g[1:-1, 1:-1]
    return g.mean(), g.std(), lap.var()
from PIL import ImageOps
R = {'orig': [], 'blur3': [], 'blur6': [], 'dark': []}
for f in files:
    im = ImageOps.exif_transpose(Image.open(f)).convert('RGB'); im.thumbnail((900, 1200))
    R['orig'].append(q(im)); R['blur3'].append(q(im.filter(ImageFilter.GaussianBlur(4))))
    R['blur6'].append(q(im.filter(ImageFilter.GaussianBlur(8)))); R['dark'].append(q(ImageEnhance.Brightness(im).enhance(0.25)))
for k, v in R.items():
    v = np.array(v); print(k, 'mean p1/p50/p99', np.percentile(v[:, 0], [1, 50, 99]).round(1), 'std p1', np.percentile(v[:, 1], 1).round(1), 'sharp p1/p5/p50', np.percentile(v[:, 2], [1, 5, 50]).round(1))
