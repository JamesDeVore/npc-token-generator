/**
 * The image re-encoded as WebP at the same dimensions, transparency included, because PNGs are slow to upload.
 * @param {Blob} blob
 * @returns {Promise<Blob>} The original blob if it is an SVG or the browser cannot encode WebP.
 */
export async function toWebp(blob) {
  // Only the testing provider returns SVG, and it is tiny already.
  if (blob.type === 'image/svg+xml') return blob;
  const bitmap = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  const webp = await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 });
  // Browsers that cannot encode WebP hand back a PNG instead.
  return webp.type === 'image/webp' ? webp : blob;
}
