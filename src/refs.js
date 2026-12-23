const MAX_REFS = 4;
const MAX_REF_BYTES = 20 * 1024 * 1024;
// The raster formats every real provider accepts, so SVG (common in Foundry) is out.
const REF_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/**
 * How many reference images may be attached, given the provider's declared maximum.
 * @param {number} maxRefs
 * @returns {number}
 */
export const refLimit = (maxRefs) => Math.min(MAX_REFS, maxRefs);

/**
 * Splits incoming blobs into those to attach, a count of unusable ones and a count over the limit.
 * @param {Blob[]} blobs
 * @param {number} attached How many are attached already.
 * @param {number} limit
 * @returns {{ accepted: Blob[], rejected: number, extra: number }}
 */
export function sortRefs(blobs, attached, limit) {
  const usable = blobs.filter((blob) => REF_TYPES.includes(blob.type) && blob.size <= MAX_REF_BYTES);
  const accepted = usable.slice(0, Math.max(0, limit - attached));
  return { accepted, rejected: blobs.length - usable.length, extra: usable.length - accepted.length };
}
