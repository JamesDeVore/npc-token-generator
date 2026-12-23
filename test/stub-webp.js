/** Stands in for the browser's image encoder, which Node lacks. `type` is what the encoder hands back. */
export function stubWebp(type = 'image/webp') {
  globalThis.createImageBitmap = async () => ({ width: 8, height: 4 });
  globalThis.OffscreenCanvas = class {
    getContext() {
      return { drawImage() {} };
    }

    async convertToBlob() {
      return new Blob(['encoded'], { type });
    }
  };
}
