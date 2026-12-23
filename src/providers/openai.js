import { base64ToBlob } from '../base64.js';
import { MODULE_ID, OPENAI_KEY_SETTING, OPENAI_QUALITY_SETTING } from '../constants.js';

const URL_GENERATIONS = 'https://api.openai.com/v1/images/generations';
const URL_EDITS = 'https://api.openai.com/v1/images/edits';
const MODEL = 'gpt-image-2.6-flare';
// No 'auto': OpenAI could then pick 'max', at almost five times the price of 'medium'.
export const QUALITIES = ['low', 'medium', 'high', 'xhigh', 'max'];
export const DEFAULT_QUALITY = 'medium';

export const capabilities = { transparent: true, maxRefs: 16 };

export const keySetting = { key: OPENAI_KEY_SETTING, label: 'NPCTOKEN.Settings.OpenAIKey' };

/**
 * Fetch options: JSON for the generations endpoint, or multipart for the edits endpoint when there are refs.
 * @param {import('./index.js').GenerateRequest & { apiKey: string, quality: string }} options
 * @returns {RequestInit}
 */
export function buildRequest({ apiKey, prompt, refs, n, size, quality, transparent }) {
  const headers = { 'Authorization': `Bearer ${apiKey}` };
  const fields = {
    model: MODEL,
    prompt,
    n,
    size: `${size}x${size}`,
    quality,
    background: transparent ? 'transparent' : 'opaque',
    output_format: 'png',
  };
  if (!refs.length) {
    return { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(fields) };
  }

  // No Content-Type: fetch adds it along with the multipart boundary.
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  refs.forEach((ref, index) => body.append('image[]', ref, `ref-${index + 1}.${ref.type.split('/')[1]}`));
  return { method: 'POST', headers, body };
}

/**
 * Turns the API's JSON body into PNG blobs, or throws with OpenAI's own message and the HTTP status.
 * @param {number} status
 * @param {any} body Parsed JSON, or null if it was not JSON.
 * @returns {Blob[]}
 */
export function parseResponse(status, body) {
  if (body?.data) return body.data.map((image) => base64ToBlob(image.b64_json, 'image/png'));
  const message = body?.error?.message ?? game.i18n.format('NPCTOKEN.Error.BadResponse', { provider: 'OpenAI' });
  throw new Error(`${message} (HTTP ${status})`);
}

/**
 * PNG images from OpenAI, using the key stored in this browser.
 * @param {import('./index.js').GenerateRequest} request
 * @returns {Promise<Blob[]>}
 */
export async function generate({ prompt, refs, n, size, transparent }) {
  const apiKey = game.settings.get(MODULE_ID, OPENAI_KEY_SETTING);
  if (!apiKey) throw new Error(game.i18n.format('NPCTOKEN.Error.MissingKey', { provider: 'OpenAI' }));

  const url = refs.length ? URL_EDITS : URL_GENERATIONS;
  const quality = game.settings.get(MODULE_ID, OPENAI_QUALITY_SETTING);
  const request = buildRequest({ apiKey, prompt, refs, n, size, quality, transparent });
  let response;
  try {
    response = await fetch(url, request);
  } catch {
    // The browser's own message can quote a malformed Authorization header, key included, so drop it.
    throw new Error(game.i18n.format('NPCTOKEN.Error.Network', { provider: 'OpenAI' }));
  }
  return parseResponse(response.status, await response.json().catch(() => null));
}
