export const capabilities = { transparent: true, maxRefs: 4 };

const COLORS = ['#8b2e2e', '#2e5a8b', '#3d7a3d', '#6b3d7a', '#8b6b2e', '#2e7a75'];

/**
 * Makes text safe to put inside an SVG.
 * @param {string} text
 * @returns {string}
 */
const escapeXml = (text) => text.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);

/**
 * Offline stand-in for an image API: distinct SVG placeholders. Ignores `refs`.
 * @param {import('./index.js').GenerateRequest} request
 * @returns {Promise<Blob[]>}
 */
export async function generate({ prompt, n, size, transparent }) {
  const label = escapeXml(prompt.slice(0, 40));
  return Array.from({ length: n }, (_, index) => {
    const color = COLORS[index % COLORS.length];
    const background = transparent ? '' : '<rect width="100" height="100" fill="#222"/>';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">${background}`
      + `<circle cx="50" cy="50" r="46" fill="${color}"/>`
      + `<g fill="#fff" font-family="sans-serif" text-anchor="middle">`
      + `<text x="50" y="46" font-size="24">${index + 1}</text>`
      + `<text x="50" y="68" font-size="6">${label}</text></g></svg>`;
    return new Blob([svg], { type: 'image/svg+xml' });
  });
}
