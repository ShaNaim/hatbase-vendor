import sanitizeHtml from 'sanitize-html'

const LINK_SCHEMES = ['http', 'https', 'mailto', 'tel']

/**
 * The API says its HTML is already clean; this is a second, strict pass on the
 * server. Only plain text structure survives: no scripts, styles, event
 * handlers, images, iframes or forms. Links keep http(s), mailto and tel only,
 * and open nowhere new but get `rel`.
 */
export function sanitizeStoreHtml(html: string | null | undefined): string {
  if (!html) return ''
  return sanitizeHtml(html, {
    allowedTags: [
      'h2',
      'h3',
      'h4',
      'p',
      'br',
      'hr',
      'ul',
      'ol',
      'li',
      'strong',
      'b',
      'em',
      'i',
      'u',
      'blockquote',
      'a',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
    ],
    allowedAttributes: { a: ['href', 'rel', 'title'], th: ['scope'] },
    allowedSchemes: LINK_SCHEMES,
    allowedSchemesAppliedToAttributes: ['href'],
    allowProtocolRelative: false,
    // The page already has an h1.
    transformTags: {
      h1: 'h2',
      a: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, rel: 'noopener noreferrer' },
      }),
    },
    disallowedTagsMode: 'discard',
  })
}

/** Plain text as paragraphs, for translations that are text rather than HTML. */
export function textToParagraphsHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${sanitizeHtml(p, { allowedTags: [], allowedAttributes: {} })}</p>`)
    .join('')
}

/** Translated text may be plain or HTML; either way the result is safe markup. */
export function sanitizeLocalisedBody(text: string): string {
  return /<[a-z][\s\S]*>/i.test(text) ? sanitizeStoreHtml(text) : textToParagraphsHtml(text)
}

/** Plain text from HTML, collapsed to single spaces, for meta descriptions and JSON-LD. */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return ''
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

/** Cuts text to `max` characters on a word boundary, adding an ellipsis. */
export function truncate(text: string, max = 160): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`
}
