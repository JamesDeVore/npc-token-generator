const MAX_REFS = 4;
const MAX_REF_BYTES = 20 * 1024 * 1024;
// The raster formats every real provider accepts, so SVG (common in Foundry) is out.
const REF_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** How many reference images may be attached, given the provider's declared maximum. */
export const refLimit = (maxRefs) => Math.min(MAX_REFS, maxRefs);

/** Splits incoming blobs into those to attach, a count of unusable ones and a count over the limit. */
export function sortRefs(blobs, attached, limit) {
  const usable = blobs.filter((blob) => REF_TYPES.includes(blob.type) && blob.size <= MAX_REF_BYTES);
  const accepted = usable.slice(0, Math.max(0, limit - attached));
  return { accepted, rejected: blobs.length - usable.length, extra: usable.length - accepted.length };
}
