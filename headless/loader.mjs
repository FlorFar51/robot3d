// Redirige les imports « navigateur » de main.js (esm.sh, jsDelivr) vers les paquets npm locaux. Usage : node --import ./register.mjs ...
export async function resolve(specifier, context, next) {
  const here = new URL('./', import.meta.url);
  if (specifier.startsWith('https://esm.sh/three@')) return { url: new URL('./three-stub.mjs', here).href, shortCircuit: true };
  if (specifier.startsWith('https://esm.sh/@dimforge/rapier3d-compat')) return next('@dimforge/rapier3d-compat', { ...context, parentURL: here.href });
  if (specifier.startsWith('https://cdn.jsdelivr.net/npm/onnxruntime-web@')) return { url: new URL('./ort-web.mjs', here).href, shortCircuit: true };
  return next(specifier, context);
}
