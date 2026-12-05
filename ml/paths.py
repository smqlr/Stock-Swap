"""Где лежат данные: ml/data или папка из переменной SS_DATA."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.environ.get('SS_DATA', os.path.join(HERE, 'data'))
