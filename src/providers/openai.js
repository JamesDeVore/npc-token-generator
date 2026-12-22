import { MODULE_ID, OPENAI_KEY_SETTING } from '../constants.js';

const URL_GENERATIONS = 'https://api.openai.com/v1/images/generations';
const MODEL = 'gpt-image-2.6-flare';

export const capabilities = { transparent: true, maxRefs: 16 };

export const keySetting = { key: OPENAI_KEY_SETTING, label: 'NPCTOKEN.Settings.OpenAIKey' };

/** Maps a generate() request to fetch options for the image generations endpoint. */
export function buildRequest({ apiKey, prompt, n, size, transparent }) {
  return {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      prompt,
      n,
      size: `${size}x${size}`,
      background: transparent ? 'transparent' : 'opaque',
      output_format: 'png',
    }),
  };
}

const toPng = (base64) => new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], { type: 'image/png' });

/** Turns the API's JSON body into PNG blobs, or throws with OpenAI's own message and the HTTP status. */
export function parseResponse(status, body) {
  if (body?.data) return body.data.map((image) => toPng(image.b64_json));
  const message = body?.error?.message ?? game.i18n.format('NPCTOKEN.Error.BadResponse', { provider: 'OpenAI' });
  throw new Error(`${message} (HTTP ${status})`);
}

/** `n` PNG images from OpenAI, `size` pixels square, using the key stored in this browser. */
// shortcut: `refs` are ignored, send them to the edits endpoint when reference images land (issue #5).
export async function generate({ prompt, n, size, transparent }) {
  const apiKey = game.settings.get(MODULE_ID, OPENAI_KEY_SETTING);
  if (!apiKey) throw new Error(game.i18n.format('NPCTOKEN.Error.MissingKey', { provider: 'OpenAI' }));

  let response;
  try {
    response = await fetch(URL_GENERATIONS, buildRequest({ apiKey, prompt, n, size, transparent }));
  } catch {
    // The browser's own message can quote a malformed Authorization header, key included, so drop it.
    throw new Error(game.i18n.format('NPCTOKEN.Error.Network', { provider: 'OpenAI' }));
  }
  return parseResponse(response.status, await response.json().catch(() => null));
}
