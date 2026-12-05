"""Average the weights of several fine-tuned checkpoints ("model soup").

Usage: python3 soup.py OUT.weights.h5 A.weights.h5 B.weights.h5 [...]

Stage 2 and stage 3 make different mistakes (stage 3 saw the re-cleaned clothing dataset);
their plain average beats both on the hand test (type 83.0% vs 78.6% / 79.9%),
so app/model is exported from data/soup23.weights.h5.
"""
import sys
import numpy as np
import export as ex

if __name__ == '__main__':
    out, srcs = sys.argv[1], sys.argv[2:]
    model, _ = ex.build()
    ws = []
    for p in srcs:
        model.load_weights(p); ws.append(model.get_weights())
    model.set_weights([np.mean(np.stack(t), axis=0) for t in zip(*ws)])
    model.save_weights(out)
    print('saved', out, 'from', len(srcs), 'checkpoints')
