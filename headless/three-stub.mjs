// three.js réel (scène, maths) avec un moteur de rendu factice : aucun rendu n'est nécessaire pour simuler.
export * from 'three';
export class WebGLRenderer {
  constructor() { this.domElement = globalThis.document.createElement('canvas'); this.shadowMap = {}; this.info = { render: {} }; }
  setSize() {} setPixelRatio() {} render() {} setClearColor() {} dispose() {} getContext() { return null; }
}
