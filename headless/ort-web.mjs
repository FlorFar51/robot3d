// onnxruntime-web (WASM, même moteur que le navigateur => mêmes sorties), un seul thread par processus.
import * as ort from 'onnxruntime-web';
ort.env.wasm.numThreads = 1;
export default { env: { wasm: {} }, InferenceSession: ort.InferenceSession, Tensor: ort.Tensor };   // main/model-panel écrivent dans env.wasm : on les ignore
