export async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  // Chunked, because spreading a whole image into one call overflows the stack.
  let binary = '';
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(binary);
}

export const base64ToBlob = (base64, type) =>
  new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], { type });
