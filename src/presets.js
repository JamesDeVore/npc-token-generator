export const DEFAULT_PRESETS = [
  'Top-down token: top-down view, circular token art, single centered subject, no background scenery',
  'Portrait: head and shoulders character portrait, facing the viewer, expressive face, soft lighting',
  'Painterly: painterly fantasy illustration, visible brush strokes, rich colour',
].join('\n');

/**
 * Reads `Name: prompt text` lines, skipping any without both parts.
 * @param {string} text
 * @returns {{ name: string, prompt: string }[]}
 */
export function parsePresets(text) {
  return text.split('\n').flatMap((line) => {
    const colon = line.indexOf(':');
    const name = line.slice(0, colon).trim();
    const prompt = line.slice(colon + 1).trim();
    return colon >= 0 && name && prompt ? [{ name, prompt }] : [];
  });
}

/** What the user may type. Leaves room for the guidance, style and details within the relay's limit. */
export const MAX_USER_PROMPT = 1000;

const TOKEN_GUIDANCE =
  'Art for a tabletop RPG character token, used on a virtual tabletop (Foundry VTT). Show one character or creature, centered and fully inside the frame, readable at small size, with clear silhouette and no text, borders or watermarks. Subject:';

const REF_GUIDANCE =
  'Use the attached reference image(s) as the visual reference for the character\'s appearance and style.';

/**
 * Wraps the user's prompt in the tool's own guidance, then adds the style, how to use any refs, and the character details.
 * @param {string} prompt
 * @param {string} [style] Prompt text of the chosen preset.
 * @param {string} [details]
 * @param {boolean} [hasRefs]
 * @returns {string}
 */
export function combinePrompt(prompt, style = '', details = '', hasRefs = false) {
  const [subject, extra, sheet] = [prompt.trim(), style.trim(), details.trim()];
  const text = `${TOKEN_GUIDANCE} ${subject}`;
  const styled = extra ? `${text}. Style: ${extra}` : text;
  const withRefs = hasRefs ? `${styled}. ${REF_GUIDANCE}` : styled;
  return sheet ? `${withRefs}\n\nCharacter details:\n${sheet}` : withRefs;
}
