export const DEFAULT_PRESETS = [
  'Top-down token: top-down view, circular token art, single centered subject, no background scenery',
  'Portrait: head and shoulders character portrait, facing the viewer, expressive face, soft lighting',
  'Painterly: painterly fantasy illustration, visible brush strokes, rich colour',
].join('\n');

/** Reads `Name: prompt text` lines, skipping any without both parts. */
export function parsePresets(text) {
  return text.split('\n').flatMap((line) => {
    const colon = line.indexOf(':');
    const name = line.slice(0, colon).trim();
    const prompt = line.slice(colon + 1).trim();
    return colon >= 0 && name && prompt ? [{ name, prompt }] : [];
  });
}

/** Appends the style text, if any, to the user's prompt. */
export function combinePrompt(prompt, style = '') {
  const [subject, extra] = [prompt.trim(), style.trim()];
  return extra ? `${subject}. Style: ${extra}` : subject;
}
