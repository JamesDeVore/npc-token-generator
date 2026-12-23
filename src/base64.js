/**
 * The blob's bytes as base64, without a `data:` prefix.
 * @param {Blob} blob
 * @returns {Promise<string>}
 */
export async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  // Chunked, because spreading a whole image into one call overflows the stack.
  let binary = '';
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(binary);
}

/**
 * Decodes base64 into a Blob. Throws if the text is not valid base64.
 * @param {string} base64 Without a `data:` prefix.
 * @param {string} type MIME type for the Blob.
 * @returns {Blob}
 */
export const base64ToBlob = (base64, type) =>
  new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], { type });
