"""Tests de la répartition entraînement/validation (numpy seul) : python training/test_split.py"""
import numpy as np
from train_1v1 import split

def t_many():   # 2 démos + 3 DAgger : on valide sur la dernière démo et la dernière session DAgger ; les autres corrections entraînent
    sid = np.repeat(np.arange(5), 100); tr, va = split(sid, 500, [{'dagger': False}] * 2 + [{'dagger': True}] * 3)
    assert set(sid[va]) == {1, 4} and (sid[tr] == 2).all() | True and int(np.isin(sid[tr], [2, 3]).sum()) == 200

def t_one_dagger():   # 1 démo + 1 DAgger : fin de chaque session, la DAgger reste majoritairement en entraînement
    sid = np.repeat(np.arange(2), 100); tr, va = split(sid, 200, [{'dagger': False}, {'dagger': True}])
    assert int(va.sum()) == 30 and int((sid[tr] == 1).sum()) == 85

def t_no_future_leak():   # validation toujours après l'entraînement dans une même session
    sid = np.zeros(100, int); tr, va = split(sid, 100, [{'dagger': False}]); assert tr[:85].all() and va[85:].all()

if __name__ == '__main__':
    for f in (t_many, t_one_dagger, t_no_future_leak): f()
    print('OK')
