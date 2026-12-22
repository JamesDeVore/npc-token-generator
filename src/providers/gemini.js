import { GEMINI_KEY_SETTING, MODULE_ID } from '../constants.js';

const URL_INTERACTIONS = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const MODEL = 'gemini-nano-banana-3';

export const capabilities = { transparent: true, maxRefs: 14 };

export const keySetting = { key: GEMINI_KEY_SETTING, label: 'NPCTOKEN.Settings.GeminiKey' };

const toImageSize = (size) => {
  if (size > 2048) return '4K';
  return size > 1024 ? '2K' : '1K';
};

/** A Blob as an inline image part of an Interactions `input` array. */
async function toImagePart(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  // Chunked, because spreading a whole image into one call overflows the stack.
  let binary = '';
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return { type: 'image', mime_type: blob.type, data: btoa(binary) };
}

/** Fetch options for one image: the Interactions API has no image count. `images` are parts from the refs. */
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

const toBlob = ({ data, mime_type: type }) =>
  new Blob([Uint8Array.from(atob(data), (char) => char.charCodeAt(0))], { type });

/** The image in an interaction as a Blob, or throws with Google's (or the model's) message and the HTTP status. */
export function parseResponse(status, body) {
  const content = body?.steps?.filter((step) => step.type === 'model_output').flatMap((step) => step.content ?? []) ?? [];
  const image = content.findLast((part) => part.type === 'image' && part.data);
  if (image) return toBlob(image);

  // Errors from this endpoint arrive wrapped in an array.
  const error = [body].flat()[0]?.error;
  const message = error?.message
    ?? content.find((part) => part.type === 'text')?.text
    ?? game.i18n.format('NPCTOKEN.Error.BadResponse', { provider: 'Gemini' });
  throw new Error(`${message} (HTTP ${status})`);
}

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

/** `n` images from Gemini, one request each, using the key stored in this browser. */
// shortcut: refs go inline and Google caps the request at 20 MB, resize them or use the File API if users hit that.
// shortcut: one failed request discards the other paid images, keep the successes if that happens often.
export async function generate({ prompt, refs, n, size, transparent }) {
  const apiKey = game.settings.get(MODULE_ID, GEMINI_KEY_SETTING);
  if (!apiKey) throw new Error(game.i18n.format('NPCTOKEN.Error.MissingKey', { provider: 'Gemini' }));

  const images = await Promise.all(refs.map(toImagePart));
  const request = buildRequest({ apiKey, prompt, images, size, transparent });
  return Promise.all(Array.from({ length: n }, () => requestImage(request)));
}
