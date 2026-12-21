// Shared rich-block helpers for core screens (session S2). No render* exports
// — the catalog inventory ignores this file's names.

export function paragraph(text) {
  return { type: 'paragraph', text };
}

/**
 * Catalog fixtures call `render(fixture)`; the pipeline calls
 * `render(user, data)`. Normalize both shapes.
 */
export function screenInput(first, second = {}) {
  if (
    first &&
    typeof first === 'object' &&
    typeof first.name === 'string' &&
    typeof first.lang === 'string' &&
    first.user
  ) {
    return { user: first.user, data: { ...(first.data ?? {}), ...(second ?? {}) } };
  }
  return { user: first, data: second ?? {} };
}

export function quote(text) {
  return { type: 'blockquote', text };
}

export function screenSpec(id, lang, blocks, replyMarkup, extra = {}) {
  return {
    blocks,
    replyMarkup,
    meta: { screen: id, lang, ...extra },
  };
}
