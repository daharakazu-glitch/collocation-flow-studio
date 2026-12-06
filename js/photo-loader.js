// Packed Realistic Scene Photo Loader (images/photos.pack + images/manifest.json)
// Keeps total repository file count tiny (<30 files) for 1-drag GitHub Pages upload
// while delivering instant ObjectURL photos for all 120 collocations!

class CollocationPhotoLoader {
  constructor() {
    this.manifest = null;
    this.hasPhotos = false;
    this.packPromise = null;
    this.urlCache = new Map(); // id (number) -> objectURL string
    this._readyPromise = this._init();
  }

  async _init() {
    try {
      const res = await fetch('./images/manifest.json', { cache: 'no-cache' });
      if (!res.ok) return false;
      const data = await res.json();
      if (data && data.packed && data.photos) {
        this.manifest = data;
        this.hasPhotos = true;
        return true;
      }
    } catch {
      // Optional visual enhancement; graceful fallback if offline/missing
    }
    return false;
  }

  async waitReady() {
    await this._readyPromise;
    return this.hasPhotos;
  }

  hasPhotoSync(itemId) {
    if (!this.manifest?.photos) return false;
    const key = String(Number(itemId)).padStart(3, '0');
    return Boolean(this.manifest.photos[key]);
  }

  async _getPackBuffer() {
    if (!this.packPromise) {
      const ver = this.manifest?.count || Date.now();
      this.packPromise = fetch(`./images/photos.pack?c=${ver}`, { cache: 'no-cache' })
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null);
    }
    return this.packPromise;
  }

  async getPhotoUrl(itemId) {
    const numId = Number(itemId);
    if (this.urlCache.has(numId)) return this.urlCache.get(numId);

    await this._readyPromise;
    if (!this.hasPhotos) return null;

    const key = String(numId).padStart(3, '0');
    const entry = this.manifest?.photos?.[key];
    if (!entry) return null;

    const [offset, length] = entry;
    const buf = await this._getPackBuffer();
    if (!buf || offset + length > buf.byteLength) return null;

    const mime = this.manifest.mime || 'image/jpeg';
    const blob = new Blob([buf.slice(offset, offset + length)], { type: mime });
    const url = URL.createObjectURL(blob);
    this.urlCache.set(numId, url);
    return url;
  }

  hydrateImageElement(imgEl, itemId, wrapperEl = null) {
    if (!imgEl) return;
    const targetId = Number(itemId);
    imgEl.dataset.targetPhotoId = String(targetId);
    const cached = this.urlCache.get(targetId);
    if (cached) {
      imgEl.src = cached;
      imgEl.hidden = false;
      if (wrapperEl) wrapperEl.hidden = false;
      return;
    }
    this.getPhotoUrl(targetId).then((url) => {
      if (!imgEl || imgEl.dataset.targetPhotoId !== String(targetId)) return;
      if (url) {
        imgEl.src = url;
        imgEl.hidden = false;
        if (wrapperEl) wrapperEl.hidden = false;
      } else {
        imgEl.hidden = true;
        if (wrapperEl) wrapperEl.hidden = true;
      }
    });
  }
}

export const photoLoader = new CollocationPhotoLoader();
