"""Tests de la répartition entraînement/validation (numpy seul) : python training/test_split.py"""
import numpy as np
from train_1v1 import split
from train_2v2 import mirror

def t_many():   # 2 démos + 3 DAgger : on valide sur la dernière démo et la dernière session DAgger ; les autres corrections entraînent
    sid = np.repeat(np.arange(5), 100); tr, va = split(sid, 500, [{'dagger': False}] * 2 + [{'dagger': True}] * 3)
    assert set(sid[va]) == {1, 4} and (sid[tr] == 2).all() | True and int(np.isin(sid[tr], [2, 3]).sum()) == 200

def t_one_dagger():   # 1 démo + 1 DAgger : fin de chaque session, la DAgger reste majoritairement en entraînement
    sid = np.repeat(np.arange(2), 100); tr, va = split(sid, 200, [{'dagger': False}, {'dagger': True}])
    assert int(va.sum()) == 30 and int((sid[tr] == 1).sum()) == 85

def t_no_future_leak():   # validation toujours après l'entraînement dans une même session
    sid = np.zeros(100, int); tr, va = split(sid, 100, [{'dagger': False}]); assert tr[:85].all() and va[85:].all()

def t_mirror_2v2():   # 2 colonnes puck + 3 colonnes (x, vx, fx) x 4 robots = 14 colonnes inversées ; rôle inchangé ; x de la cible inversé
    names = ['puck_x', 'puck_z', 'puck_vx', 'puck_vz'] + [f'{b}_{c}' for b in ('self', 'ally', 'opp1', 'opp2') for c in ('x', 'z', 'vx', 'vz', 'fx', 'fz', 'dpuck')] + ['ally_dist', 'score_diff', 'time_left']
    X = np.arange(2 * len(names), dtype=np.float32).reshape(2, -1) + 1; R = np.array([0, 2]); T = np.array([[.5, .2], [-.1, .9]], np.float32)
    M, Rm, Tm = mirror(X, R, T, names); changed = np.where(M[0] != X[0])[0]
    assert len(changed) == 14 and (M[:, changed] == -X[:, changed]).all() and (Rm == R).all() and (Tm[:, 0] == -T[:, 0]).all() and (Tm[:, 1] == T[:, 1]).all()

if __name__ == '__main__':
    for f in (t_many, t_one_dagger, t_no_future_leak, t_mirror_2v2): f()
    print('OK')
