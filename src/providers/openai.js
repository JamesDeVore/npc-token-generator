import { MODULE_ID, OPENAI_KEY_SETTING } from '../constants.js';

const URL_GENERATIONS = 'https://api.openai.com/v1/images/generations';
const URL_EDITS = 'https://api.openai.com/v1/images/edits';
const MODEL = 'gpt-image-2.6-flare';

export const capabilities = { transparent: true, maxRefs: 16 };

export const keySetting = { key: OPENAI_KEY_SETTING, label: 'NPCTOKEN.Settings.OpenAIKey' };

/** Fetch options: JSON for the generations endpoint, or multipart for the edits endpoint when there are refs. */
export function buildRequest({ apiKey, prompt, refs, n, size, transparent }) {
  const headers = { 'Authorization': `Bearer ${apiKey}` };
  const fields = {
    model: MODEL,
    prompt,
    n,
    size: `${size}x${size}`,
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

const toPng = (base64) => new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], { type: 'image/png' });

/** Turns the API's JSON body into PNG blobs, or throws with OpenAI's own message and the HTTP status. */
export function parseResponse(status, body) {
  if (body?.data) return body.data.map((image) => toPng(image.b64_json));
  const message = body?.error?.message ?? game.i18n.format('NPCTOKEN.Error.BadResponse', { provider: 'OpenAI' });
  throw new Error(`${message} (HTTP ${status})`);
}

/** `n` PNG images from OpenAI, `size` pixels square, using the key stored in this browser. */
export async function generate({ prompt, refs, n, size, transparent }) {
  const apiKey = game.settings.get(MODULE_ID, OPENAI_KEY_SETTING);
  if (!apiKey) throw new Error(game.i18n.format('NPCTOKEN.Error.MissingKey', { provider: 'OpenAI' }));

  const url = refs.length ? URL_EDITS : URL_GENERATIONS;
  const request = buildRequest({ apiKey, prompt, refs, n, size, transparent });
  let response;
  try {
    response = await fetch(url, request);
  } catch {
    // The browser's own message can quote a malformed Authorization header, key included, so drop it.
    throw new Error(game.i18n.format('NPCTOKEN.Error.Network', { provider: 'OpenAI' }));
  }
  return parseResponse(response.status, await response.json().catch(() => null));
}
