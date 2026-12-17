#!/usr/bin/env python3
"""Moyenne des poids de plusieurs modèles ONNX issus du MÊME parent (« model soup », Wortsman et al. 2022). Pas besoin de PyTorch ni de réentraînement.
Usage : python3 training/soup.py models/experimental/ctrl1v1_20261215-soup-xx  a.onnx b.onnx c.onnx [--label "soup ..."] [--weights 1,1,2]
Chaque modèle doit avoir son .json à côté (même nom). Écrit <out>.onnx et <out>.json (le .json du premier modèle, avec nom/label/soup mis à jour, sans les métriques).
Prérequis : pip install onnx numpy onnxruntime. Les modèles existants ne sont jamais modifiés."""
import argparse, json, time
from pathlib import Path
import numpy as np, onnx
from onnx import numpy_helper, TensorProto

def soup(paths, weights):
    ms = [onnx.load(p) for p in paths]; ref = ms[0]
    tabs = [{i.name: i for i in m.graph.initializer} for m in ms]
    for p, t in zip(paths[1:], tabs[1:]):
        if list(t) != list(tabs[0]): raise SystemExit(f'architecture différente : {p}')
    w = np.asarray(weights, dtype=np.float64); w = w / w.sum()
    for idx, init in enumerate(ref.graph.initializer):
        arrs = [numpy_helper.to_array(t[init.name]) for t in tabs]
        if any(a.shape != arrs[0].shape for a in arrs): raise SystemExit(f'forme différente pour {init.name}')
        if init.data_type == TensorProto.FLOAT:
            avg = sum(wk * a.astype(np.float64) for wk, a in zip(w, arrs)).astype(np.float32)
            ref.graph.initializer[idx].CopyFrom(numpy_helper.from_array(avg, init.name))
        elif not all(np.array_equal(arrs[0], a) for a in arrs): raise SystemExit(f'constante non flottante différente : {init.name}')
    return ref

def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('out'); a.add_argument('models', nargs='+'); a.add_argument('--label'); a.add_argument('--weights')
    args = a.parse_args(); paths = [Path(p) for p in args.models]
    if len(paths) < 2: raise SystemExit('il faut au moins 2 modèles')
    wts = [float(x) for x in args.weights.split(',')] if args.weights else [1.0] * len(paths)
    if len(wts) != len(paths): raise SystemExit('--weights : autant de poids que de modèles')
    metas = [json.loads(p.with_suffix('.json').read_text(encoding='utf-8')) for p in paths]
    for p, m in zip(paths, metas):
        if m.get('feature_names') != metas[0].get('feature_names') or m.get('outputs') != metas[0].get('outputs'): raise SystemExit(f'entrées/sorties différentes : {p}')
    out = Path(args.out); name = out.name
    if out.with_suffix('.onnx').exists() or out.with_suffix('.json').exists(): raise SystemExit('refus d’écraser un fichier existant : ' + str(out))
    model = soup([str(p) for p in paths], wts); out.parent.mkdir(parents=True, exist_ok=True)
    onnx.save(model, str(out.with_suffix('.onnx')))
    meta = {k: v for k, v in metas[0].items() if k != 'metrics'}
    meta.update({'name': name, 'created': time.strftime('%Y-%m-%dT%H:%M:%S'), 'label': args.label or f'soup de {len(paths)} modèles',
                 'soup': {'members': [m['name'] for m in metas], 'weights': wts}, 'parent': metas[0].get('parent')})
    out.with_suffix('.json').write_text(json.dumps(meta, indent=1, ensure_ascii=False), encoding='utf-8')
    # contrôle : sorties finies et proches des membres sur des entrées aléatoires
    import onnxruntime as ort
    x = np.random.default_rng(0).normal(0, 1, (4000, len(meta['feature_names']))).astype(np.float32)
    run = lambda f: (lambda s: s.run(None, {s.get_inputs()[0].name: x})[0])(ort.InferenceSession(str(f)))
    ys = run(out.with_suffix('.onnx')); assert np.isfinite(ys).all(), 'sorties non finies'
    for p in paths: print(f'  écart RMS soup - {p.stem[-12:]} : {np.sqrt(((ys - run(p)) ** 2).mean()):.4f}')
    print('écrit :', out.with_suffix('.onnx'), 'et', out.with_suffix('.json'))

if __name__ == '__main__': main()
