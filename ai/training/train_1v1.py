#!/usr/bin/env python3
"""Behavioral Cloning 1v1 : dataset.json (node training/export_dataset.mjs ...) -> models/ctrl1v1_<date>.onnx + .json.
Ne remplace jamais un modèle existant. --dry-run : prépare et décrit les données sans PyTorch."""
import argparse, hashlib, json, sys, time
from pathlib import Path
import numpy as np

NEG = ['puck_l', 'puck_sin', 'puck_vl', 'self_vl', 'self_w', 'opp_l', 'opp_vl', 'goalAtk_l', 'goalOwn_l', 'prev_t']  # signe inversé par symétrie gauche/droite
SWAP = ('wall_xp', 'wall_xm')


def load(path):
    raw = Path(path).read_bytes()
    d = json.loads(raw)
    w = np.asarray(d.get('w', [1.0] * len(d['X'])), np.float32)   # anciens datasets sans poids : tout à 1
    return d, np.asarray(d['X'], np.float32), np.asarray(d['Y'], np.float32), np.asarray(d['sid']), hashlib.sha256(raw).hexdigest(), w


def split(sid, n, sessions, frac=0.15):
    """Validation sans fuite temporelle. >=2 sessions de démonstration : les dernières (≈15 %) servent à valider ; les sessions DAgger restent
    en entraînement (sauf la plus récente quand il y en a >=3). Sinon : la fin (15 %) de chaque session."""
    ids = np.unique(sid)
    dag = [int(i) for i in ids if sessions[int(i)].get('dagger')]
    hum = [int(i) for i in ids if int(i) not in dag]
    val = set()
    if len(hum) >= 2: val |= set(hum[-max(1, int(round(len(hum) * frac))):])
    if len(dag) >= 3: val.add(dag[-1])
    if val: va = np.isin(sid, list(val))
    else:
        va = np.zeros(n, bool)
        for i in ids:
            idx = np.where(sid == i)[0]; va[idx[int(len(idx) * (1 - frac)):]] = True
    return ~va, va


def mirror(X, Y, names):
    ix = {n: i for i, n in enumerate(names)}
    M, Ym = X.copy(), Y.copy()
    for n in NEG: M[:, ix[n]] *= -1
    a, b = ix[SWAP[0]], ix[SWAP[1]]
    M[:, [a, b]] = M[:, [b, a]]
    Ym[:, 1] *= -1
    return M, Ym


def prepare(args):
    d, X, Y, sid, sha, W = load(args.dataset)
    tr, va = split(sid, len(X), d['sessions'])
    isref = np.isin(np.asarray(d.get('src', ['h'] * len(X))), ['r', 'e', 'm'])   # états de référence (IA de base) et exercices pilotés : toujours en entraînement, jamais dans la validation
    tr, va = tr | isref, va & ~isref
    Xt, Yt, Wt = X[tr], Y[tr], W[tr]
    if not args.no_mirror:
        Xm, Ym = mirror(Xt, Yt, d['feature_names'])
        Xt, Yt, Wt = np.concatenate([Xt, Xm]), np.concatenate([Yt, Ym]), np.concatenate([Wt, Wt])
    return d, Xt, Yt, Wt, X[va], Y[va], sha


def train(args):
    import torch, torch.nn as nn
    torch.manual_seed(args.seed); np.random.seed(args.seed)
    d, Xt, Yt, Wt, Xv, Yv, sha = prepare(args)
    if len(Xv) < 50: sys.exit('Validation trop petite : enregistre plus de données.')
    mean, std = Xt.mean(0), np.maximum(Xt.std(0), 1e-3)
    ck = None
    if args.init:   # fine-tuning : on repart des poids ET de la normalisation du modèle parent (mêmes entrées, même architecture)
        ck = torch.load(args.init, map_location='cpu'); mean, std = ck['mean'].numpy(), ck['std'].numpy(); args.hidden, args.layers = ck['hidden'], ck['layers']

    class Net(nn.Module):   # la normalisation est DANS le graphe ONNX : le jeu envoie les features brutes
        def __init__(s):
            super().__init__()
            s.register_buffer('mean', torch.tensor(mean)); s.register_buffer('std', torch.tensor(std))
            dims = [Xt.shape[1]] + [args.hidden] * args.layers
            seq = []
            for a, b in zip(dims, dims[1:]): seq += [nn.Linear(a, b), nn.Tanh()]
            s.net = nn.Sequential(*seq, nn.Linear(dims[-1], 2), nn.Tanh())
        def forward(s, x): return s.net((x - s.mean) / s.std)

    m = Net()
    if ck: m.load_state_dict(ck['state'])
    opt = torch.optim.AdamW(m.parameters(), lr=args.lr, weight_decay=1e-5)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, args.epochs)
    xt, yt, wt, xv, yv = map(torch.tensor, (Xt, Yt, Wt, Xv, Yv))
    base = nn.MSELoss(reduction='none') if args.loss == 'mse' else nn.SmoothL1Loss(beta=0.1, reduction='none')
    lossf = lambda p, y, w: (base(p, y).mean(1) * w).sum() / w.sum()   # corrections DAgger pondérées
    best, bad, state = 1e9, 0, None
    for ep in range(args.epochs):
        m.train(); p = torch.randperm(len(xt))
        for i in range(0, len(p), args.batch):
            b = p[i:i + args.batch]; opt.zero_grad(); lossf(m(xt[b]), yt[b], wt[b]).backward(); opt.step()
        sched.step(); m.eval()
        with torch.no_grad(): v = nn.functional.mse_loss(m(xv), yv).item()
        if v < best - 1e-6: best, bad, state = v, 0, {k: t.clone() for k, t in m.state_dict().items()}
        else: bad += 1
        if ep % 5 == 0 or bad == 0: print(f'epoch {ep:3d}  val_mse {v:.4f}  best {best:.4f}')
        if bad >= args.patience: print('arrêt anticipé'); break
    m.load_state_dict(state); m.eval()
    with torch.no_grad(): pv = m(xv).numpy()
    mse = ((pv - Yv) ** 2).mean(0); var = Yv.var(0) + 1e-9
    base = ((Yv - Yt.mean(0)) ** 2).mean(0)
    metrics = {'val_mse_f': float(mse[0]), 'val_mse_t': float(mse[1]), 'baseline_mse_f': float(base[0]), 'baseline_mse_t': float(base[1]),
               'r2_f': float(1 - mse[0] / var[0]), 'r2_t': float(1 - mse[1] / var[1]), 'sign_agree_f': float((np.sign(pv[:, 0]) == np.sign(Yv[:, 0])).mean())}
    print(json.dumps(metrics, indent=1))

    name = time.strftime('ctrl1v1_%Y%m%d-%H%M%S') + args.suffix; out = Path(args.out); out.mkdir(exist_ok=True)
    onnx_p, json_p, pt_p = out / f'{name}.onnx', out / f'{name}.json', out / f'{name}.pt'
    if onnx_p.exists() or json_p.exists() or pt_p.exists(): sys.exit('Fichier existant : refus d’écraser un modèle.')
    torch.save({'state': m.state_dict(), 'mean': torch.tensor(mean), 'std': torch.tensor(std), 'hidden': args.hidden, 'layers': args.layers}, pt_p)   # pour le fine-tuning (--init)
    dummy = torch.zeros(1, Xt.shape[1])
    kw = dict(input_names=['features'], output_names=['cmd'], dynamic_axes={'features': {0: 'batch'}, 'cmd': {0: 'batch'}}, opset_version=17)
    try: torch.onnx.export(m, dummy, str(onnx_p), dynamo=False, **kw)
    except TypeError: torch.onnx.export(m, dummy, str(onnx_p), **kw)
    try:   # vérification : ONNX == PyTorch
        import onnxruntime as ort
        s = ort.InferenceSession(str(onnx_p)); x = Xv[:256]
        diff = float(np.abs(s.run(None, {'features': x})[0] - m(torch.tensor(x)).detach().numpy()).max())
        assert diff < 1e-4, f'écart ONNX/PyTorch {diff}'; print(f'ONNX vérifié (écart max {diff:.2e})')
    except ImportError: print('onnxruntime absent : vérification ONNX sautée')
    json_p.write_text(json.dumps({'schema': 1, 'kind': 'ctrl1v1', 'name': name, 'created': time.strftime('%Y-%m-%dT%H:%M:%S'),
        'feature_names': d['feature_names'], 'feature_dim': len(d['feature_names']), 'outputs': ['f', 't'], 'hz': d['hz'], 'arena': d['arena'],
        'label': args.label, 'parent': Path(args.init).stem if args.init else None,
        'hyper': {k: getattr(args, k) for k in ('hidden', 'layers', 'epochs', 'lr', 'batch', 'loss', 'seed', 'no_mirror')},
        'dataset': {'sha256': sha, 'n_train': int(len(Xt)), 'n_val': int(len(Xv)), 'sessions': d['sessions'], 'dagger_rows': int((Wt > 1).sum()), 'weighting': d.get('weighting'), 'ref': d.get('ref'), 'exercise': d.get('exercise'), 'awr': d.get('awr'), 'ref_rows': int((np.asarray(d.get('src', [])) == 'r').sum())}, 'metrics': metrics}, indent=1))
    print(f'-> {onnx_p}\n-> {json_p}\n-> {pt_p}')


if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('dataset'); a.add_argument('--out', default='models')
    a.add_argument('--hidden', type=int, default=64); a.add_argument('--layers', type=int, default=3)
    a.add_argument('--epochs', type=int, default=80); a.add_argument('--lr', type=float, default=2e-3)
    a.add_argument('--batch', type=int, default=512); a.add_argument('--patience', type=int, default=15)
    a.add_argument('--loss', choices=['mse', 'huber'], default='mse'); a.add_argument('--seed', type=int, default=0)
    a.add_argument('--no-mirror', action='store_true'); a.add_argument('--dry-run', action='store_true')
    a.add_argument('--seeds', type=int, default=1, help='entraîne N modèles (graines seed, seed+1, ...) : mesure la variabilité d’un entraînement à l’autre')
    a.add_argument('--init', help='modèle .pt parent à affiner (fine-tuning : utiliser un lr plus faible, ex. 5e-4)'); a.add_argument('--label', default='', help='nom lisible affiché dans le jeu')
    args = a.parse_args()
    if args.dry_run:
        d, Xt, Yt, Wt, Xv, Yv, _ = prepare(args)
        print(f'train {Xt.shape} val {Xv.shape} | |f| moyen {np.abs(Yt[:,0]).mean():.2f} |t| moyen {np.abs(Yt[:,1]).mean():.2f} | poids >1 : {int((Wt > 1).sum())} | poids moyen {Wt.mean():.2f} min {Wt.min():.2f} max {Wt.max():.2f}')
    elif args.seeds > 1:
        import copy
        for sd in range(args.seed, args.seed + args.seeds):
            b = copy.copy(args); b.seed = sd; b.suffix = f'-s{sd}'; b.label = f'{args.label} s{sd}'.strip(); print(f'===== graine {sd} ====='); train(b)
    else: args.suffix = ''; train(args)
