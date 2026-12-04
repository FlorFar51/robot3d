#!/usr/bin/env python3
"""Modèle tactique 2v2 : tactics.json (node training/export_tactics.mjs ...) -> models/tactic2v2_<date>.onnx + .json (+ .pt).
Sorties : 'role' (3 logits : attaque / défense / soutien) et 'target' (x, z dans [-1, 1], repère d'équipe). Ne remplace jamais un modèle existant.
--dry-run : prépare et décrit les données sans PyTorch."""
import argparse, hashlib, json, re, sys, time
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from train_1v1 import split


def load(path):
    raw = Path(path).read_bytes(); d = json.loads(raw)
    return d, np.asarray(d['X'], np.float32), np.asarray(d['role'], np.int64), np.asarray(d['target'], np.float32), np.asarray(d['sid']), hashlib.sha256(raw).hexdigest()


def mirror(X, R, T, names):
    """Symétrie gauche/droite : toutes les grandeurs en x (positions, vitesses, caps) changent de signe ; le rôle ne change pas."""
    neg = [i for i, n in enumerate(names) if re.search(r'(^|_)(x|vx|fx)$', n)]
    M, Tm = X.copy(), T.copy(); M[:, neg] *= -1; Tm[:, 0] *= -1
    return M, R.copy(), Tm


def prepare(a):
    d, X, R, T, sid, sha = load(a.dataset)
    tr, va = split(sid, len(X), d['sessions'])
    Xt, Rt, Tt = X[tr], R[tr], T[tr]
    if not a.no_mirror:
        Xm, Rm, Tm = mirror(Xt, Rt, Tt, d['feature_names']); Xt, Rt, Tt = np.concatenate([Xt, Xm]), np.concatenate([Rt, Rm]), np.concatenate([Tt, Tm])
    return d, Xt, Rt, Tt, X[va], R[va], T[va], sha


def metrics(pr, pt, R, T, Xv, names):
    acc = float((pr == R).mean()); rec = [float((pr[R == c] == c).mean()) if (R == c).any() else None for c in range(3)]
    maj = float(max((R == c).mean() for c in range(3)))
    ix, iz = names.index('self_x'), names.index('self_z'); stay = np.stack([Xv[:, ix], Xv[:, iz]], 1)   # référence : « le robot ne bouge pas »
    return {'role_acc': acc, 'role_majority_acc': maj, 'role_balanced_acc': float(np.mean([r for r in rec if r is not None])), 'role_recall': rec,
            'target_mae': float(np.abs(pt - T).mean()), 'target_mae_stay_baseline': float(np.abs(stay - T).mean())}


def train(a):
    import torch, torch.nn as nn
    torch.manual_seed(a.seed); np.random.seed(a.seed)
    d, Xt, Rt, Tt, Xv, Rv, Tv, sha = prepare(a)
    if len(Xv) < 50: sys.exit('Validation trop petite : enregistre plus de matchs 2v2.')
    mean, std = Xt.mean(0), np.maximum(Xt.std(0), 1e-3)

    class Net(nn.Module):   # normalisation dans le graphe ONNX
        def __init__(s):
            super().__init__()
            s.register_buffer('mean', torch.tensor(mean)); s.register_buffer('std', torch.tensor(std))
            dims = [Xt.shape[1]] + [a.hidden] * a.layers; seq = []
            for i, o in zip(dims, dims[1:]): seq += [nn.Linear(i, o), nn.Tanh()]
            s.trunk = nn.Sequential(*seq); s.role = nn.Linear(dims[-1], 3); s.target = nn.Sequential(nn.Linear(dims[-1], 2), nn.Tanh())
        def forward(s, x): h = s.trunk((x - s.mean) / s.std); return s.role(h), s.target(h)

    m = Net(); opt = torch.optim.AdamW(m.parameters(), lr=a.lr, weight_decay=1e-4); sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, a.epochs)
    cnt = np.bincount(Rt, minlength=3).astype(np.float32) + 1; cw = torch.tensor((cnt.sum() / cnt) ** 0.5); cw = cw / cw.mean()   # rôles rares pondérés (racine) : évite de tout prédire « soutien »
    ce = nn.CrossEntropyLoss(weight=cw); xt, rt, tt, xv = map(torch.tensor, (Xt, Rt, Tt, Xv))
    best, bad, state = -1, 0, None
    for ep in range(a.epochs):
        m.train(); p = torch.randperm(len(xt))
        for i in range(0, len(p), a.batch):
            b = p[i:i + a.batch]; opt.zero_grad(); lr_, lt_ = m(xt[b]); (ce(lr_, rt[b]) + a.target_weight * nn.functional.mse_loss(lt_, tt[b])).backward(); opt.step()
        sched.step(); m.eval()
        with torch.no_grad(): lg, pt = m(xv)
        mt = metrics(lg.argmax(1).numpy(), pt.numpy(), Rv, Tv, Xv, d['feature_names']); score = mt['role_balanced_acc'] - mt['target_mae']
        if score > best + 1e-6: best, bad, state = score, 0, {k: v.clone() for k, v in m.state_dict().items()}
        else: bad += 1
        if ep % 5 == 0 or bad == 0: print(f"epoch {ep:3d}  acc {mt['role_acc']:.3f}  bal {mt['role_balanced_acc']:.3f}  mae {mt['target_mae']:.3f}")
        if bad >= a.patience: print('arrêt anticipé'); break
    m.load_state_dict(state); m.eval()
    with torch.no_grad(): lg, pt = m(xv)
    mt = metrics(lg.argmax(1).numpy(), pt.numpy(), Rv, Tv, Xv, d['feature_names']); print(json.dumps(mt, indent=1))
    name = time.strftime('tactic2v2_%Y%m%d-%H%M%S'); out = Path(a.out); out.mkdir(exist_ok=True)
    op, jp, pp = out / f'{name}.onnx', out / f'{name}.json', out / f'{name}.pt'
    if op.exists() or jp.exists() or pp.exists(): sys.exit('Fichier existant : refus d’écraser un modèle.')
    torch.save({'state': m.state_dict(), 'mean': torch.tensor(mean), 'std': torch.tensor(std), 'hidden': a.hidden, 'layers': a.layers}, pp)
    dummy = torch.zeros(1, Xt.shape[1]); kw = dict(input_names=['features'], output_names=['role', 'target'], dynamic_axes={'features': {0: 'batch'}, 'role': {0: 'batch'}, 'target': {0: 'batch'}}, opset_version=17)
    try: torch.onnx.export(m, dummy, str(op), dynamo=False, **kw)
    except TypeError: torch.onnx.export(m, dummy, str(op), **kw)
    try:
        import onnxruntime as ort
        s = ort.InferenceSession(str(op)); x = Xv[:256]; o = s.run(None, {'features': x}); tl, tp = m(torch.tensor(x))
        diff = max(float(np.abs(o[0] - tl.detach().numpy()).max()), float(np.abs(o[1] - tp.detach().numpy()).max())); assert diff < 1e-4, f'écart ONNX/PyTorch {diff}'; print(f'ONNX vérifié (écart max {diff:.2e})')
    except ImportError: print('onnxruntime absent : vérification ONNX sautée')
    jp.write_text(json.dumps({'schema': 1, 'kind': 'tactic2v2', 'name': name, 'created': time.strftime('%Y-%m-%dT%H:%M:%S'), 'label': a.label, 'feature_names': d['feature_names'], 'feature_dim': len(d['feature_names']),
        'outputs': {'role': d['roles'], 'target': ['x', 'z']}, 'hz': d['hz'], 'arena': d['arena'], 'labeling': d['label'], 'hyper': {k: getattr(a, k) for k in ('hidden', 'layers', 'epochs', 'lr', 'batch', 'target_weight', 'seed', 'no_mirror')},
        'dataset': {'sha256': sha, 'n_train': int(len(Xt)), 'n_val': int(len(Xv)), 'sessions': d['sessions'], 'role_counts': d['roleCounts']}, 'metrics': mt}, indent=1))
    print(f'-> {op}\n-> {jp}\n-> {pp}')


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('dataset'); p.add_argument('--out', default='models')
    p.add_argument('--hidden', type=int, default=128); p.add_argument('--layers', type=int, default=2); p.add_argument('--epochs', type=int, default=100)
    p.add_argument('--lr', type=float, default=2e-3); p.add_argument('--batch', type=int, default=256); p.add_argument('--patience', type=int, default=20)
    p.add_argument('--target-weight', dest='target_weight', type=float, default=2.0); p.add_argument('--seed', type=int, default=0); p.add_argument('--label', default='')
    p.add_argument('--no-mirror', action='store_true'); p.add_argument('--dry-run', action='store_true'); a = p.parse_args()
    if a.dry_run:
        d, Xt, Rt, Tt, Xv, Rv, Tv, _ = prepare(a)
        print(f'train {Xt.shape} val {Xv.shape} | rôles train {np.bincount(Rt, minlength=3).tolist()} val {np.bincount(Rv, minlength=3).tolist()} | MAE « ne bouge pas » {metrics(Rv, Tv, Rv, Tv, Xv, d["feature_names"])["target_mae_stay_baseline"]:.3f}')
    else: train(a)
