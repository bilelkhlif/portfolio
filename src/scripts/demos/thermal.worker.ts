// Runs the wall-conduction solver off the main thread so sliders stay responsive.
import { simulate } from './thermal';
self.onmessage = (e: MessageEvent<{ id: number; layers: [string, number, number, number, number][] }>) => {
  const t0 = performance.now();
  const r = simulate(e.data.layers);
  (self as unknown as Worker).postMessage({ id: e.data.id, r, ms: performance.now() - t0 });
};
