import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import Link from 'next/link'
import ProductClient from '@/components/products/ProductClient'
import ProductReviewSection from '@/components/ProductReviewSection'
import RelatedProductsClient from '@/components/products/RelatedProductsClient'
import { prisma } from '@/lib/prisma'
import { BLOCKED_CATEGORIES, toSlug as toCategorySlug, getDisplayLabel } from '@/lib/category-utils'
import { extractIdFromProductSlug, toCategorySlugForUrl, toProductSlug, toProductUrl, toSlug } from '@/lib/slug-utils'
import { getSiteUrl } from '@/lib/site-url'
import { sanitizeHtml } from '@/lib/sanitize-html'

export const revalidate = 1800
export const dynamicParams = true

const BASE_URL = getSiteUrl()

const JUNK_CATEGORIES = new Set([
  'veterinary supplies online', 'null', 'shop', 'food', 'care', 'supplements', '',
])
const EXCLUDED_PRODUCT_IDS = new Set([9676, 10733, 9507, 381, 10464, 46028, 42051])

const getProduct = cache(async (numId: number) => {
  const now = new Date()
  const product = await prisma.product.findUnique({
    where: { id: numId },
    omit: { draftDescription: true, previousDescription: true },
    include: {
      image: true,
      pdf: true,
      company: true,
      partner: true,
      variants: true,
      categories: true,
      faqs: { orderBy: { order: 'asc' } },
      discounts: {
        where: { isActive: true, startDate: { lte: now }, endDate: { gte: now } },
      },
    },
  })
  if (!product) return null
  if (!product.companyId) return product
  const companyDiscounts = await prisma.discount.findMany({
    where: {
      companyId: product.companyId,
      productId: null,
      variantId: null,
      isActive: true,
      startDate: { lte: now },
      endDate: { gte: now },
    },
  })
  return { ...product, discounts: [...product.discounts, ...companyDiscounts] }
})

const GENERIC_LABELS = new Set([
  'uncategorized', 'general', 'n/a', '', 'undefined', 'null', 'other',
])

function normalizeCategory(cat: string | null | undefined): string {
  if (!cat || GENERIC_LABELS.has(cat.toLowerCase().trim())) return 'Veterinary Products'
  return cat
}

interface ParsedSections {
  overview: string
  benefits: string | null
  nutritional: string | null
  suitableFor: string | null
  usage: string | null
}

function parseDescriptionSections(raw: string | null): ParsedSections {
  const empty: ParsedSections = { overview: '', benefits: null, nutritional: null, suitableFor: null, usage: null }
  if (!raw) return empty
  const markers = {
    benefits: /(?:^|\n)\s*(?:benefits?|key\s+benefits?|advantages?|key\s+features?|highlights?)[\s]*:/im,
    nutritional: /(?:^|\n)\s*(?:nutritional\s+(?:analysis|information|value|content)|nutrition(?:al)?)[\s]*:/im,
    suitableFor: /(?:^|\n)\s*(?:recommended\s+for|suitable\s+for|ideal\s+for|recommended\s+animals?|species)[\s]*:/im,
    usage: /(?:^|\n)\s*(?:ideal\s+usage|usage(?:\s+instructions?)?|feeding\s+(?:guidelines?|instructions?)|directions?|how\s+to\s+use|dosage\s+information)[\s]*:/im,
  }
  const positions: { key: keyof typeof markers; index: number }[] = []
  for (const [key, re] of Object.entries(markers) as [keyof typeof markers, RegExp][]) {
    const m = raw.match(re)
    if (m && m.index !== undefined) positions.push({ key, index: m.index })
  }
  positions.sort((a, b) => a.index - b.index)
  if (positions.length === 0) return { ...empty, overview: raw.trim() }
  const result: ParsedSections = { ...empty, overview: raw.slice(0, positions[0].index).trim() }
  for (let i = 0; i < positions.length; i++) {
    const { key, index } = positions[i]
    const nextIndex = positions[i + 1]?.index ?? raw.length
    const colonPos = raw.indexOf(':', index)
    result[key] = raw.slice(colonPos + 1, nextIndex).trim() || null
  }
  return result
}

const FAQ_ITEMS = [
  { q: 'How do I track my order?', a: 'After placing your order you will receive a confirmation email with tracking details. You can also check order status from your account dashboard.' },
  { q: 'Can I return a product?', a: 'We accept returns within 7 days of delivery for unopened products in their original packaging. Contact our support team to initiate a return.' },
  { q: 'Are your products authentic?', a: 'Yes, all products on Animal Wellness are sourced directly from manufacturers or authorized distributors to guarantee authenticity.' },
  { q: 'Do you offer cash on delivery?', a: 'Yes, cash on delivery (COD) is available for eligible orders across Pakistan.' },
  { q: 'How should I store this product?', a: 'Please refer to the product packaging for specific storage instructions. Generally, store in a cool, dry place away from direct sunlight.' },
]

const SHIPPING_INFO = [
  { label: 'Delivery', value: 'PKR 350 · FREE on orders over PKR 10,000' },
  { label: 'Handling Time', value: '0–1 business day' },
  { label: 'Transit Time', value: '3–5 business days' },
  { label: 'Cash on Delivery', value: 'Available nationwide' },
  { label: 'Coverage', value: 'Pakistan' },
]

export async function generateMetadata({
  params,
}: {
  params: Promise<{ categorySlug: string; productSlug: string }>
}) {
  try {
    const { productSlug } = await params
    const numId = extractIdFromProductSlug(productSlug)
    if (!numId) return { title: 'Product Not Found | Animal Wellness' }
    const data = await getProduct(numId)
    if (!data) return { title: 'Product Not Found | Animal Wellness' }

    const prices = data.variants
      ?.map((v: { customerPrice: number | null }) => v.customerPrice)
      .filter((p): p is number => p != null)
      .sort((a, b) => a - b)
    const price = prices?.[0] ?? null
    const size = data.variants?.[0]?.packingVolume ?? null
    const normalizedCat = normalizeCategory(data.category)

    const SKIP_COMPOSITION = new Set(['veterinary', 'miscellaneous', 'null', '', 'n/a', 'general'])
    const rawGeneric = (data.genericName ?? '').trim()
    const isSkipped = !rawGeneric || SKIP_COMPOSITION.has(rawGeneric.toLowerCase())
    const hasDigit = /\d/.test(rawGeneric)
    const compositionDisplay = isSkipped ? null : hasDigit ? rawGeneric : 'see pack label'
    const genericPart = compositionDisplay && compositionDisplay !== 'see pack label'
      ? ` (${compositionDisplay})`
      : ''
    const sizePart = size ? ` ${size}` : ''
    const priceStr = price ? ` — PKR ${price.toLocaleString()}` : ''
    const rawDesc: string | null = data.description

    const autoDescription = rawDesc
      ? rawDesc.replace(/\s+/g, ' ').trim().slice(0, 130) + (rawDesc.length > 130 ? '…' : '') + priceStr
      : `Buy ${data.productName}${genericPart}${sizePart} in Pakistan${priceStr}. ${normalizedCat}. Fast delivery across Pakistan.`
    // Manual overrides from the admin SEO fields win when set — see
    // AddProductForm's "SEO & Schema" section / veiwProducts edit dialog.
    const metaDescription = data.metaDescription?.trim() || autoDescription

    let canonicalUrl = `${BASE_URL}${toProductUrl(data)}`
    if (data.canonicalProductId) {
      const canonical = await prisma.product.findUnique({
        where: { id: data.canonicalProductId },
        select: { id: true, productName: true, category: true, slug: true },
      })
      if (canonical) canonicalUrl = `${BASE_URL}${toProductUrl(canonical)}`
    }
    const title = data.metaTitle?.trim()
      ? `${data.metaTitle.trim()} | Animal Wellness`
      : `${data.productName}${genericPart}${sizePart} — Price in Pakistan | Animal Wellness`

    const shouldNoindex = !data.canonicalProductId && (
      EXCLUDED_PRODUCT_IDS.has(data.id) ||
      JUNK_CATEGORIES.has((data.category ?? '').toLowerCase().trim()) ||
      !data.description || data.description.length < 200 ||
      !data.image ||
      !prices?.length
    )

    return {
      title,
      description: metaDescription,
      ...(shouldNoindex ? { robots: { index: false, follow: true } } : {}),
      keywords: [
        data.productName, compositionDisplay && compositionDisplay !== 'see pack label' ? compositionDisplay : null,
        normalizedCat, data.subCategory,
        data.company?.companyName, `buy ${data.productName}`,
        compositionDisplay && compositionDisplay !== 'see pack label' ? `${compositionDisplay} price` : null,
        'veterinary products', 'animal wellness', 'pet care products Pakistan',
      ].filter(Boolean),
      openGraph: {
        title: data.metaTitle?.trim() || `${data.productName} - Buy Online`,
        description: metaDescription,
        images: data.image ? [{ url: data.image.url, width: 800, height: 600, alt: data.image.alt ?? data.productName }] : [],
        type: 'website',
        siteName: 'Animal Wellness',
      },
      alternates: { canonical: canonicalUrl },
    }
  } catch {
    return { title: 'Product | Animal Wellness' }
  }
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ categorySlug: string; productSlug: string }>
}) {
  const { categorySlug, productSlug } = await params
  const numId = extractIdFromProductSlug(productSlug)
  if (!numId) {
    console.error(`[product-page-debug] could not extract an id from slug "${productSlug}"`)
    return notFound()
  }

  let data: Awaited<ReturnType<typeof getProduct>>
  let reviews: any[]
  try {
    ;[data, reviews] = await Promise.all([
      getProduct(numId),
      prisma.productReview.findMany({
        where: { productId: numId, isApproved: true },
        include: { user: { select: { name: true, image: true } } },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ])
  } catch (error) {
    console.error(`[product-page-debug] query threw for product id ${numId} (slug "${productSlug}"):`, error instanceof Error ? error.stack : error)
    return notFound()
  }

  if (!data) {
    console.error(`[product-page-debug] 404 for product id ${numId} (slug "${productSlug}"): no such product`)
    return notFound()
  }

  if (!data.isActive) {
    const hubSlug = toCategorySlugForUrl(data.category)
    permanentRedirect(`/products/category/${hubSlug}`)
  }

  // Canonical enforcement: a product is reachable at /products/{any-real-
  // category-slug}/{slug}-{id} — Next.js only looks at the id suffix, so
  // every wrong categorySlug used to render a full 200 OK page (with a
  // correct-but-ignored canonical tag) instead of redirecting. On a ~45-
  // category site that's up to ~45 crawlable duplicate URLs per product,
  // pure crawl-budget waste on a site with a documented history of crawl
  // saturation. Now it 301s (well, 308 - permanentRedirect - which Google
  // treats identically to 301 for ranking/link-equity purposes) straight to
  // the correct URL instead of rendering.
  const correctCatSlug = toCategorySlugForUrl(data.category)
  const correctProdSlug = toProductSlug(data.productName, data.id, data.slug)
  const canonicalUrl = toProductUrl(data)
  if (categorySlug !== correctCatSlug || productSlug !== correctProdSlug) {
    permanentRedirect(canonicalUrl)
  }

  // Related products: the old query was "4 newest in the same top-level
  // category", which rendered the *same* 4 items on every product page in a
  // category. Now: prefer the narrower sub-category, fall back to the
  // category, then rotate the 4-item window by this product's id so sibling
  // pages don't all show an identical row.
  const relatedProducts = data.category && !GENERIC_LABELS.has(data.category.toLowerCase().trim())
    ? await (async () => {
        const cat = data.category as string
        const relSelect = {
          id: true,
          productName: true,
          category: true,
          image: { select: { url: true, alt: true } },
          variants: { take: 1, select: { customerPrice: true } },
        }
        const sub =
          data.subCategory && !GENERIC_LABELS.has(data.subCategory.toLowerCase().trim())
            ? data.subCategory
            : null
        let pool = sub
          ? await prisma.product.findMany({
              where: { isActive: true, id: { not: numId }, category: cat, subCategory: sub },
              select: relSelect,
              take: 40,
              orderBy: { id: 'desc' },
            })
          : []
        if (pool.length < 8) {
          pool = await prisma.product.findMany({
            where: { isActive: true, id: { not: numId }, category: cat },
            select: relSelect,
            take: 40,
            orderBy: { id: 'desc' },
          })
        }
        if (pool.length <= 4) return pool
        const start = numId % pool.length
        return [...pool.slice(start), ...pool.slice(0, start)].slice(0, 4)
      })()
    : []

  const normalizedCategory = normalizeCategory(data.category)
  const isHtmlDescription = !!data.description && data.description.trimStart().startsWith('<')
  const sections = isHtmlDescription
    ? { overview: '', benefits: null, nutritional: null, suitableFor: null, usage: null } as ParsedSections
    : parseDescriptionSections(data.description)
  // Per-product FAQs (admin-managed, see ProductFaq) take over from the
  // generic site-wide list once at least one is set.
  const effectiveFaqs = data.faqs.length > 0
    ? data.faqs.map((f) => ({ q: f.question, a: f.answer }))
    : FAQ_ITEMS
  const avgRating = reviews.length > 0
    ? reviews.reduce((s: number, r: { rating: number }) => s + r.rating, 0) / reviews.length
    : null

  const validVariants = (data.variants ?? [])
    .filter((v: any) => typeof v.customerPrice === 'number' && v.customerPrice > 0)

  const serializedReviews = reviews.map((r: any) => ({
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    createdAt: (r.createdAt as Date).toISOString(),
    user: { name: r.user.name as string | null, image: r.user.image as string | null },
  }))

  function toCleanImageUrl(url: string): string {
    const filename = url.split('/').pop() ?? ''
    if (!filename.startsWith('wm-')) return url
    const m = filename.match(/^wm-(product-\d+-[a-f0-9]+)_(png|jpe?g|webp)-/)
    if (!m) return url
    const base = url.substring(0, url.lastIndexOf('/') + 1)
    return `${base}${m[1]}.${m[2]}`
  }

  const cleanImageUrl = data.image?.url ? toCleanImageUrl(data.image.url) : undefined
  const availability = data.outofstock ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock'

  const offersList = validVariants.map((v: any) => ({
    '@type': 'Offer',
    price: v.customerPrice,
    priceCurrency: 'PKR',
    availability,
    itemCondition: 'https://schema.org/NewCondition',
    url: `${BASE_URL}${canonicalUrl}`,
    sku: String(v.id),
    ...(v.packingVolume && { name: v.packingVolume }),
    seller: { '@type': 'Organization', name: 'Animal Wellness' },
  }))

  const productSchema = {
    '@context': 'https://schema.org/',
    '@type': 'Product',
    name: data.productName,
    description: data.description || `${data.productName} - Quality veterinary product`,
    ...(cleanImageUrl && { image: cleanImageUrl }),
    brand: { '@type': 'Brand', name: data.schemaBrand?.trim() || data.company?.companyName || 'Animal Wellness' },
    manufacturer: { '@type': 'Organization', name: data.company?.companyName || 'Animal Wellness' },
    category: normalizedCategory,
    ...(data.sku?.trim() && { sku: data.sku.trim() }),
    ...(data.gtin?.trim() && { gtin: data.gtin.trim() }),
    ...(data.mpn?.trim() && { mpn: data.mpn.trim() }),
    ...(reviews.length > 0 && {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: avgRating!.toFixed(1),
        reviewCount: reviews.length,
        bestRating: 5,
        worstRating: 1,
      },
      review: serializedReviews.slice(0, 5).map((r: any) => ({
        '@type': 'Review',
        author: { '@type': 'Person', name: r.user.name || 'Verified Customer' },
        reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
        reviewBody: r.comment,
        datePublished: r.createdAt.split('T')[0],
      })),
    }),
    ...(offersList.length > 0 && {
      offers: offersList.length === 1 ? offersList[0] : offersList,
    }),
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: ['PK', 'AE'],
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: 30,
      returnMethod: 'https://schema.org/ReturnByMail',
      returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
      itemCondition: 'https://schema.org/NewCondition',
      url: `${BASE_URL}/return-policy`,
    },
  }

  const faqPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: effectiveFaqs.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  }

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: BASE_URL },
      { '@type': 'ListItem', position: 2, name: 'Products', item: `${BASE_URL}/products` },
      ...(normalizedCategory !== 'Veterinary Products' && data.category && !BLOCKED_CATEGORIES.has(data.category)
        ? [{ '@type': 'ListItem', position: 3, name: normalizedCategory, item: `${BASE_URL}/products/category/${correctCatSlug}` }]
        : []),
      {
        '@type': 'ListItem',
        position: normalizedCategory !== 'Veterinary Products' ? 4 : 3,
        name: data.productName,
        item: `${BASE_URL}${canonicalUrl}`,
      },
    ],
  }

  return (
    <>
      {/* No manual <link rel="canonical"> here — generateMetadata() above
          already sets it unconditionally, and since the !isCanonical branch
          now redirects before we ever get here, this was always a same-href
          duplicate of that tag on top of it (multiple canonicals on one page
          is something Google documents it may respond to by ignoring all of
          them). */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqPageSchema) }} />

      <article className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <nav aria-label="Breadcrumb" className="mb-6">
          <ol className="flex flex-wrap items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400">
            <li><Link href="/products" className="hover:text-green-600 dark:hover:text-green-400 transition-colors">Products</Link></li>
            {normalizedCategory !== 'Veterinary Products' && data.category && (
              <>
                <li aria-hidden="true">/</li>
                <li>
                  {BLOCKED_CATEGORIES.has(data.category) ? (
                    <span className="text-gray-500 dark:text-gray-400">{normalizedCategory}</span>
                  ) : (
                    <Link href={`/products/category/${correctCatSlug}`} className="hover:text-green-600 dark:hover:text-green-400 transition-colors">
                      {normalizedCategory}
                    </Link>
                  )}
                </li>
              </>
            )}
            <li aria-hidden="true">/</li>
            <li className="text-gray-900 dark:text-gray-100 font-medium truncate max-w-[240px]" aria-current="page">
              {data.productName}
            </li>
          </ol>
        </nav>

        <div className="mb-4 flex flex-wrap items-start gap-3">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex-1 leading-tight">{data.productName}</h1>
          {!data.outofstock && data.isActive ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 shrink-0">
              <span className="w-2 h-2 rounded-full bg-green-500 shrink-0" />In Stock
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 shrink-0">
              Out of Stock
            </span>
          )}
        </div>

        <ProductClient
          product={data}
          overview={sections.overview ? (sections.overview.length > 320 ? sections.overview.slice(0, 320) + '…' : sections.overview) : null}
        />

        <div className="mt-12 space-y-10">
          {(data.dosage || sections.usage) && (
            <section aria-labelledby="usage-heading">
              <h2 id="usage-heading" className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">Feeding &amp; Usage Instructions</h2>
              <div className="text-gray-700 dark:text-gray-300 whitespace-pre-line leading-relaxed">{data.dosage || sections.usage}</div>
            </section>
          )}

          {data.description && (
            <section aria-labelledby="overview-heading">
              <h2 id="overview-heading" className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">Product Overview</h2>
              {isHtmlDescription ? (
                <div dir="auto" className="prose dark:prose-invert max-w-none text-gray-700 dark:text-gray-300 leading-relaxed" dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.description) }} />
              ) : (
                <div dir="auto" className="prose dark:prose-invert max-w-none text-gray-700 dark:text-gray-300 whitespace-pre-line leading-relaxed">{data.description}</div>
              )}
            </section>
          )}

          {sections.benefits && (
            <section aria-labelledby="benefits-heading" className="bg-green-50 dark:bg-green-900/10 rounded-xl p-6">
              <h2 id="benefits-heading" className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">Key Benefits</h2>
              <div className="text-gray-700 dark:text-gray-300 whitespace-pre-line leading-relaxed">{sections.benefits}</div>
            </section>
          )}

          {(sections.suitableFor || (data.subCategory && !GENERIC_LABELS.has(data.subCategory.toLowerCase())) || (data.productType && !GENERIC_LABELS.has(data.productType.toLowerCase()))) && (
            <section aria-labelledby="suitable-heading">
              <h2 id="suitable-heading" className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">Suitable For</h2>
              {sections.suitableFor ? (
                <div className="text-gray-700 dark:text-gray-300 whitespace-pre-line leading-relaxed">{sections.suitableFor}</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {[normalizedCategory, data.subCategory, data.productType]
                    .filter((t: string | null | undefined) => t && !GENERIC_LABELS.has(t.toLowerCase().trim()))
                    .map((tag: string) => (
                      <span key={tag} className="px-3 py-1 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 rounded-full text-sm font-medium">{tag}</span>
                    ))}
                </div>
              )}
            </section>
          )}

          {sections.nutritional && (
            <section aria-labelledby="nutrition-heading">
              <h2 id="nutrition-heading" className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">Nutritional Information</h2>
              <div className="text-gray-700 dark:text-gray-300 whitespace-pre-line leading-relaxed font-mono text-sm bg-gray-50 dark:bg-zinc-800/50 rounded-lg p-4">{sections.nutritional}</div>
            </section>
          )}

          <nav aria-label="Product taxonomy" className="bg-white dark:bg-zinc-900 rounded-xl p-6 shadow-sm">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Browse Related Categories</h3>
            <div className="flex flex-wrap gap-3">
              <Link href="/products" className="px-4 py-2 bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-700 dark:hover:text-green-400 transition-colors text-sm">
                All Products
              </Link>
              {normalizedCategory !== 'Veterinary Products' && data.category && !BLOCKED_CATEGORIES.has(data.category) && (
                <Link href={`/products/category/${correctCatSlug}`} className="px-4 py-2 bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-700 dark:hover:text-green-400 transition-colors text-sm">
                  {normalizedCategory}
                </Link>
              )}
              {data.categories
                .filter((c: { category: string }) => c.category !== data.category && !BLOCKED_CATEGORIES.has(c.category))
                .map((c: { category: string }) => (
                  <Link
                    key={c.category}
                    href={`/products/category/${toCategorySlug(c.category)}`}
                    className="px-4 py-2 bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-700 dark:hover:text-green-400 transition-colors text-sm"
                  >
                    {getDisplayLabel(c.category)}
                  </Link>
                ))}
              {data.company?.companyName && (
                <Link href={`/brands/${toSlug(data.company.companyName)}`} className="px-4 py-2 bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-700 dark:hover:text-green-400 transition-colors text-sm">
                  {data.company.companyName}
                </Link>
              )}
            </div>
          </nav>

          {data.pdf && (
            <section aria-labelledby="docs-heading" className="bg-white dark:bg-zinc-900 rounded-lg shadow-md p-6">
              <h2 id="docs-heading" className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-4">Product Documents</h2>
              <div className="flex items-center gap-4">
                <div className="flex-shrink-0 bg-green-100 dark:bg-green-900/30 p-3 rounded-lg">
                  <svg className="w-6 h-6 text-green-600 dark:text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                  </svg>
                </div>
                <div>
                  <p className="font-medium text-gray-900 dark:text-gray-100">Product Information PDF</p>
                  <a href={data.pdf.url} download={`${data.productName.replace(/\s+/g, '_')}_product_sheet.pdf`} target="_blank" rel="noopener noreferrer" className="text-green-600 dark:text-green-400 hover:text-green-800 dark:hover:text-green-300 text-sm flex items-center gap-1 mt-1">
                    Download PDF
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                  </a>
                </div>
              </div>
            </section>
          )}

          <section aria-labelledby="shipping-heading" className="bg-gray-50 dark:bg-zinc-800/50 rounded-xl p-6">
            <h2 id="shipping-heading" className="text-2xl font-semibold text-gray-900 dark:text-white mb-4">Shipping Information</h2>
            <dl className="grid sm:grid-cols-2 gap-4">
              {SHIPPING_INFO.map(({ label, value }) => (
                <div key={label} className="flex flex-col gap-0.5">
                  <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">{label}</dt>
                  <dd className="text-gray-900 dark:text-gray-100 font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">
              <Link href="/shipping-policy" className="text-emerald-600 dark:text-emerald-400 underline">Full shipping policy</Link>
              {' · '}
              <Link href="/contact" className="text-emerald-600 dark:text-emerald-400 underline">Contact us</Link>
            </p>
          </section>

          <section aria-labelledby="faq-heading">
            <h2 id="faq-heading" className="text-2xl font-semibold text-gray-900 dark:text-white mb-6">Frequently Asked Questions</h2>
            <dl className="space-y-4">
              {effectiveFaqs.map(({ q, a }) => (
                <div key={q} className="bg-white dark:bg-zinc-900 rounded-lg shadow-sm p-5">
                  <dt className="font-semibold text-gray-900 dark:text-white mb-2">{q}</dt>
                  <dd className="text-gray-700 dark:text-gray-300 leading-relaxed">{a}</dd>
                </div>
              ))}
            </dl>
          </section>

          {relatedProducts.length > 0 && (
            <section aria-labelledby="related-heading">
              <h2 id="related-heading" className="text-2xl font-semibold text-gray-900 dark:text-white mb-6">Related Products</h2>
              <RelatedProductsClient products={relatedProducts} />
            </section>
          )}

          <ProductReviewSection productId={numId} initialReviews={serializedReviews} />
        </div>
      </article>
    </>
  )
}
