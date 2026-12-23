import { base64ToBlob, blobToBase64 } from '../base64.js';
import { GEMINI_KEY_SETTING, MODULE_ID } from '../constants.js';

const URL_INTERACTIONS = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const MODEL = 'gemini-nano-banana-3';

export const capabilities = { transparent: true, maxRefs: 14 };

export const keySetting = { key: GEMINI_KEY_SETTING, label: 'NPCTOKEN.Settings.GeminiKey' };

/**
 * The smallest of Gemini's image sizes that covers this many pixels.
 * @param {number} size
 * @returns {'1K'|'2K'|'4K'}
 */
const toImageSize = (size) => {
  if (size > 2048) return '4K';
  return size > 1024 ? '2K' : '1K';
};

/**
 * A Blob as an inline image part of an Interactions `input` array.
 * @param {Blob} blob
 */
const toImagePart = async (blob) => ({ type: 'image', mime_type: blob.type, data: await blobToBase64(blob) });

/**
 * Fetch options for one image: the Interactions API has no image count.
 * @param {object} options
 * @param {string} options.apiKey
 * @param {string} options.prompt
 * @param {object[]} [options.images] The refs, as made by `toImagePart`.
 * @param {number} options.size
 * @param {boolean} options.transparent
 * @returns {RequestInit}
 */
export function buildRequest({ apiKey, prompt, images = [], size, transparent }) {
  return {
    method: 'POST',
    // No Api-Revision header, although Google's samples send one: the CORS preflight rejects it.
    headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      input: images.length ? [{ type: 'text', text: prompt }, ...images] : prompt,
      // Google keeps interactions for weeks unless told not to.
      store: false,
      response_format: {
        type: 'image',
        mime_type: 'image/png',
        background: transparent ? 'transparent' : 'opaque',
        aspect_ratio: '1:1',
        image_size: toImageSize(size),
      },
    }),
  };
}

/**
 * The image in an interaction, or throws with Google's (or the model's) message and the HTTP status.
 * @param {number} status
 * @param {any} body Parsed JSON, or null if it was not JSON.
 * @returns {Blob}
 */
export function parseResponse(status, body) {
  const content = body?.steps?.filter((step) => step.type === 'model_output').flatMap((step) => step.content ?? []) ?? [];
  const image = content.findLast((part) => part.type === 'image' && part.data);
  if (image) return base64ToBlob(image.data, image.mime_type);

  // Errors from this endpoint arrive wrapped in an array.
  const error = [body].flat()[0]?.error;
  const message = error?.message
    ?? content.find((part) => part.type === 'text')?.text
    ?? game.i18n.format('NPCTOKEN.Error.BadResponse', { provider: 'Gemini' });
  throw new Error(`${message} (HTTP ${status})`);
}

/**
 * Sends one request and returns its image.
 * @param {RequestInit} request
 * @returns {Promise<Blob>}
 */
async function requestImage(request) {
  let response;
  try {
    response = await fetch(URL_INTERACTIONS, request);
  } catch {
    // The browser's own message can quote a malformed key header, so drop it.
    throw new Error(game.i18n.format('NPCTOKEN.Error.Network', { provider: 'Gemini' }));
  }
  return parseResponse(response.status, await response.json().catch(() => null));
}

// shortcut: refs go inline and Google caps the request at 20 MB, resize them or use the File API if users hit that.
// shortcut: one failed request discards the other paid images, keep the successes if that happens often.
/**
 * Images from Gemini, one request each, using the key stored in this browser.
 * @param {import('./index.js').GenerateRequest} request
 * @returns {Promise<Blob[]>}
 */
export async function generate({ prompt, refs, n, size, transparent }) {
  const apiKey = game.settings.get(MODULE_ID, GEMINI_KEY_SETTING);
  if (!apiKey) throw new Error(game.i18n.format('NPCTOKEN.Error.MissingKey', { provider: 'Gemini' }));

  const images = await Promise.all(refs.map(toImagePart));
  const request = buildRequest({ apiKey, prompt, images, size, transparent });
  return Promise.all(Array.from({ length: n }, () => requestImage(request)));
}
