import * as THREE from 'three';

/** Wait for an idle moment (no scroll for a short while) before heavy GPU uploads. */
export function idle(timeout = 2500) {
  return new Promise<void>((res) => {
    const ric = (window as any).requestIdleCallback as ((cb: () => void, o?: { timeout: number }) => number) | undefined;
    if (ric) ric(() => res(), { timeout }); else setTimeout(res, 200);
  });
}

/**
 * Texture loading with off-main-thread decoding (createImageBitmap) and no colour management,
 * so depth/mask data stay exact. Falls back to the classic image loader where unsupported.
 */
export async function loadTexture(url: string, renderer: THREE.WebGLRenderer, mips = true): Promise<THREE.Texture> {
  const finish = (t: THREE.Texture) => {
    t.colorSpace = THREE.NoColorSpace;
    t.generateMipmaps = mips;
    t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    t.needsUpdate = true;
    return t;
  };
  if ('createImageBitmap' in window) {
    try {
      const res = await fetch(url, { mode: 'cors', credentials: 'same-origin' });
      if (!res.ok) throw new Error(`${res.status}`);
      const bmp = await createImageBitmap(await res.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const t = new THREE.Texture(bmp as unknown as HTMLImageElement);
      t.flipY = false;
      return finish(t);
    } catch (e) {
      if (String(e).match(/^\d{3}$|Error: \d{3}/)) throw e; // a real HTTP failure: do not retry
    }
  }
  return new Promise((resolve, reject) => new THREE.TextureLoader().load(url, (t) => resolve(finish(t)), undefined, reject));
}
