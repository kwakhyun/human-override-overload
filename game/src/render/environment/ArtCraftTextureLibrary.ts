import * as THREE from 'three';

type ImageRecord = { image: HTMLImageElement; textures: Set<THREE.Texture>; loaded: boolean; failed: boolean };

// One decoded image per active environment/material, shared by all surface UV variants.
// Fallback canvases remain valid while loading or after an asset failure. Uploads happen
// only once on load; Three owns re-upload after context restoration.
export class ArtCraftTextureLibrary {
  private readonly images = new Map<string, ImageRecord>();
  private disposed = false;

  bind(texture: THREE.Texture, url: string) {
    if (this.disposed) return;
    const existing = this.images.get(url);
    if (existing) {
      existing.textures.add(texture);
      if (existing.loaded) { texture.dispose(); texture.image = existing.image; texture.needsUpdate = true; }
      return;
    }
    const image = new Image();
    image.decoding = 'async';
    const record: ImageRecord = { image, textures: new Set([texture]), loaded: false, failed: false };
    this.images.set(url, record);
    image.onload = () => {
      if (this.disposed) return;
      record.loaded = true;
      // Immutable GPU storage must be released when dimensions change from fallback.
      // Dispose only the old allocation; the material keeps the same texture object.
      for (const target of record.textures) target.dispose();
      for (const target of record.textures) { target.image = image; target.needsUpdate = true; }
      image.onload = image.onerror = null;
    };
    image.onerror = () => { record.failed = true; image.onload = image.onerror = null; };
    image.src = url;
  }

  snapshot() {
    let loaded = 0, failed = 0;
    for (const record of this.images.values()) { if (record.loaded) loaded++; if (record.failed) failed++; }
    return { requested: this.images.size, loaded, failed };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const record of this.images.values()) {
      record.image.onload = record.image.onerror = null;
      if (!record.loaded && !record.failed) record.image.src = '';
      record.textures.clear();
    }
    this.images.clear();
  }
}
