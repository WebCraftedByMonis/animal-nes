export function toSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/&amp;/g, 'and')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

// Categories excluded from having their own page
const EXCLUDED_CATEGORIES = new Set([
  'veterinary supplies online', // 51K catch-all, not a real category
  'null',
  'shop',
  'food',
  'care',
  'supplements',
])

export function isValidCategory(category: string, count: number): boolean {
  if (count < 5) return false
  const lower = category.toLowerCase().trim()
  if (EXCLUDED_CATEGORIES.has(lower)) return false
  // Skip ingredient-list categories (contain numbers + units like mg, gm, ml, iu)
  if (/\d+\s*(mg|gm|ml|iu|miu|kg|gm\/|ltr)/i.test(category)) return false
  // Skip very long strings (ingredient lists)
  if (category.length > 80) return false
  return true
}

// Internal seller accounts that shouldn't get brand pages
const EXCLUDED_BRANDS = new Set([
  'monis raza3',
  'smbgb2b',
])

export function isValidBrand(name: string, count: number): boolean {
  if (count < 50) return false
  if (EXCLUDED_BRANDS.has(name.toLowerCase())) return false
  return true
}

// ─── Product URL helpers ──────────────────────────────────────────────────────

export function toCategorySlugForUrl(category: string | null | undefined): string {
  if (!category || !category.trim()) return 'general'
  return toSlug(category) || 'general'
}

export function toProductSlug(productName: string, id: number, slug?: string | null): string {
  const base = slug || toSlug(productName) || 'product'
  return `${base}-${id}`
}

export function toProductUrl(product: {
  id: number
  productName: string
  category?: string | null
  slug?: string | null
}): string {
  return `/products/${toCategorySlugForUrl(product.category)}/${toProductSlug(product.productName, product.id, product.slug)}`
}

// Extracts the numeric ID appended at the end of a product slug (e.g. "tylosin-500-12345" → 12345)
export function extractIdFromProductSlug(slug: string): number | null {
  const match = slug.match(/-(\d+)$/)
  return match ? parseInt(match[1], 10) : null
}
