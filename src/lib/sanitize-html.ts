const ALLOWED_TAGS = new Set([
  'p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i',
  'br', 'a', 'div', 'span', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
])

const ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(['href']),
  div: new Set(['lang', 'dir', 'class']),
  span: new Set(['lang', 'dir', 'class']),
  td: new Set(['colspan', 'rowspan']),
  th: new Set(['colspan', 'rowspan']),
}

export function sanitizeHtml(html: string): string {
  return html
    .replace(/<script[\s>][\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s>][\s\S]*?<\/style>/gi, '')
    .replace(/on\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi, '')
    .replace(/<iframe[\s>][\s\S]*?(?:<\/iframe>|\/?>)/gi, '')
    .replace(/<object[\s>][\s\S]*?(?:<\/object>|\/?>)/gi, '')
    .replace(/<embed[\s>][\s\S]*?\/?>|<link[\s>][\s\S]*?\/?>|<meta[\s>][\s\S]*?\/?>/gi, '')
    .replace(/<\/?(\w+)(\s[^>]*)?\/?>/g, (match, tag: string, attrs: string | undefined) => {
      const lowerTag = tag.toLowerCase()
      if (!ALLOWED_TAGS.has(lowerTag)) return ''

      if (!attrs) return `<${match.startsWith('</') ? '/' : ''}${lowerTag}>`

      if (match.startsWith('</')) return `</${lowerTag}>`

      const allowedSet = ALLOWED_ATTRS[lowerTag]
      if (!allowedSet) return `<${lowerTag}>`

      const cleanAttrs = [...attrs.matchAll(/(\w+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
        .filter(m => allowedSet.has(m[1].toLowerCase()))
        .filter(m => {
          const val = (m[2] ?? m[3] ?? '').toLowerCase().trim()
          if (m[1].toLowerCase() === 'href') {
            return val.startsWith('http://') || val.startsWith('https://') || val.startsWith('/')
          }
          return true
        })
        .map(m => `${m[1].toLowerCase()}="${m[2] ?? m[3] ?? ''}"`)
        .join(' ')

      return cleanAttrs ? `<${lowerTag} ${cleanAttrs}>` : `<${lowerTag}>`
    })
}
