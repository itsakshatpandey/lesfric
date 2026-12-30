/** Every whole `{…}` directly inside the text, so that an answer cut short still counts. */
function wholeObjects(text: string): unknown[] {
  const out: unknown[] = [];
  let depth = 0;
  let start = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = depth > 0;
    else if (c === '{') {
      if (depth++ === 0) start = i;
    } else if (c === '}' && depth > 0 && --depth === 0) {
      const value = parse(text.slice(start, i + 1));
      if (value !== undefined) out.push(value);
    }
  }
  return out;
}

function parse(text: string): unknown {
  // Chats sometimes leave a comma before a closing bracket.
  for (const t of [text, text.replace(/,\s*([}\]])/g, '$1')]) {
    try {
      return JSON.parse(t) as unknown;
    } catch {
      // Tried again without the comma, then given up.
    }
  }
  return undefined;
}

/** The one object a chat was asked for, whatever it wrote around it. */
export const oneObject = (reply: string): unknown => wholeObjects(reply)[0];

/** The entries of a list called `name`, also when the list was never closed. */
export function entriesOf(reply: string, name: string): unknown[] {
  const at = reply.search(new RegExp(`"${name}"\\s*:\\s*\\[`));
  return wholeObjects(at < 0 ? reply : reply.slice(reply.indexOf('[', at)));
}

/** A whole prompt for a chat, which has no separate place for rules or a shape. */
export const chatPrompt = (system: string, prompt: string, schema: object): string =>
  `${system}

${prompt}

Answer with one JSON object in a code block, and nothing before or after it. Use straight quotes. Copy every id exactly. It must match this JSON schema:
${JSON.stringify(schema)}`;
