import numpy as np, tensorflow as tf, json
from eval_hand import hand, D
rows, labels = hand()
X = np.stack([np.asarray(tf.image.resize(tf.cast(tf.io.decode_jpeg(tf.io.read_file(f"{D}/ds/{r['path']}"), 3), tf.float32), (224, 224))) for r in rows])
X.astype('<f4').tofile(f'{D}/hand_x.bin'); json.dump(labels, open(f'{D}/hand_y.json', 'w'))
