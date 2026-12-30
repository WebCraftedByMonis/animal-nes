import { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { toSlug, isValidCategory, toProductUrl } from '@/lib/slug-utils'
import { getSiteUrl } from '@/lib/site-url'

export const revalidate = 86400
export const dynamicParams = true

const BASE_URL = getSiteUrl()
const PER_PAGE = 60

type CountRow = { name: string; count: bigint }

async function getAllValidCategories(): Promise<CountRow[]> {
  const rows = await prisma.$queryRaw<CountRow[]>`
    SELECT category AS name, COUNT(*) as count FROM (
      SELECT DISTINCT p.category AS category, p.id AS productId
      FROM Product p
      WHERE p.isActive = 1 AND p.category IS NOT NULL AND p.category != ''
      UNION
      SELECT DISTINCT pc.category AS category, pc.productId AS productId
      FROM ProductCategory pc
      INNER JOIN Product p ON p.id = pc.productId
      WHERE p.isActive = 1
    ) combined
    GROUP BY category
    HAVING count >= 5
    ORDER BY count DESC
  `
  return rows.filter(r => isValidCategory(r.name, Number(r.count)))
}

async function getAllValidSubcategories(): Promise<CountRow[]> {
  return prisma.$queryRaw<CountRow[]>`
    SELECT subCategory AS name, COUNT(*) as count
    FROM Product
    WHERE isActive = 1
      AND subCategory IS NOT NULL
      AND CHAR_LENGTH(TRIM(subCategory)) > 2
      AND LOWER(TRIM(subCategory)) NOT IN ('null', 'n/a', 'other', 'general', 'uncategorized', '')
    GROUP BY subCategory
    HAVING count >= 3
    ORDER BY count DESC
  `
}

async function getSubcategoriesForCategory(categoryName: string): Promise<CountRow[]> {
  return prisma.$queryRaw<CountRow[]>`
    SELECT subCategory AS name, COUNT(*) as count
    FROM Product
    WHERE isActive = 1
      AND category = ${categoryName}
      AND subCategory IS NOT NULL
      AND CHAR_LENGTH(TRIM(subCategory)) > 2
      AND LOWER(TRIM(subCategory)) NOT IN ('null', 'n/a', 'other', 'general', 'uncategorized', '')
    GROUP BY subCategory
    HAVING count >= 3
    ORDER BY count DESC
  `
}

type HubType = 'category' | 'subcategory'
type HubMatch = { type: HubType; name: string; count: number }

async function resolveSlug(slug: string): Promise<HubMatch | null> {
  const cats = await getAllValidCategories()
  const catMatch = cats.find(r => toSlug(r.name) === slug)
  if (catMatch) return { type: 'category', name: catMatch.name, count: Number(catMatch.count) }

  const subs = await getAllValidSubcategories()
  const subMatch = subs.find(r => toSlug(r.name) === slug)
  if (subMatch) return { type: 'subcategory', name: subMatch.name, count: Number(subMatch.count) }

  return null
}

const CATEGORY_INTROS: Record<string, string> = {
  'Livestock': 'Veterinary medicines, feed supplements, and health products for cattle, buffalo, sheep, goats, and other farm animals. Trusted brands used by Pakistani livestock farmers and veterinarians.',
  'Poultry': 'Antibiotics, vaccines, feed additives, and biosecurity products for broiler, layer, and breeder flocks. Formulated for the Pakistani poultry industry.',
  'Pets': 'Food, treats, grooming, accessories, and health products for dogs, cats, and companion animals. Premium imported and local brands available across Pakistan.',
  'Equine': 'Performance supplements, dewormers, and health products for horses and camels. Supporting racing, breeding, and working equines.',
  'Aquarium': 'Fish food, water treatment, tank accessories, and aquatic health products for freshwater and marine setups.',
  'Birds': 'Seed mixes, cages, supplements, and health products for pet and aviary birds including parrots, finches, and pigeons.',
  'Veterinary': 'Professional veterinary instruments, diagnostics, surgical supplies, and clinic equipment for practicing veterinarians.',
}

export async function generateStaticParams() {
  const [cats, subs] = await Promise.all([getAllValidCategories(), getAllValidSubcategories()])
  return [
    ...cats.map(r => ({ slug: toSlug(r.name) })),
    ...subs.map(r => ({ slug: toSlug(r.name) })),
  ]
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const hub = await resolveSlug(slug)
  if (!hub) return { title: 'Category Not Found | Animal Wellness' }

  const { name, count } = hub
  return {
    title: `${name} — Buy Online in Pakistan | Animal Wellness`,
    description: `Shop ${count}+ ${name} products at Animal Wellness. Veterinary-grade quality with fast delivery across Pakistan and UAE.`,
    alternates: { canonical: `${BASE_URL}/products/category/${slug}` },
  }
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const { slug } = await params
  const { page: pageParam } = await searchParams
  const page = Math.max(1, parseInt(pageParam ?? '1', 10))

  const hub = await resolveSlug(slug)
  if (!hub) notFound()

  const { type, name, count: totalCount } = hub
  const totalPages = Math.ceil(totalCount / PER_PAGE)
  const intro = type === 'category' ? CATEGORY_INTROS[name] ?? null : null

  const where = type === 'category'
    ? {
        isActive: true,
        OR: [
          { category: name },
          { categories: { some: { category: name } } },
        ],
      }
    : { isActive: true, subCategory: name }

  const [products, subcategories] = await Promise.all([
    prisma.product.findMany({
      where: where as Parameters<typeof prisma.product.findMany>[0]['where'],
      select: {
        id: true,
        productName: true,
        genericName: true,
        category: true,
        slug: true,
        image: { select: { url: true } },
        variants: {
          where: { customerPrice: { not: null } },
          select: { customerPrice: true },
          orderBy: { customerPrice: 'asc' },
          take: 1,
        },
      },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      orderBy: [{ isFeatured: 'desc' }, { id: 'asc' }],
    }),
    type === 'category' ? getSubcategoriesForCategory(name) : Promise.resolve([]),
  ])

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `${name} — Animal Wellness`,
    url: `${BASE_URL}/products/category/${slug}`,
    description: `${totalCount}+ ${name} products available at Animal Wellness Shop.`,
    numberOfItems: totalCount,
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="max-w-7xl mx-auto px-4 py-8">
        <nav className="text-sm text-gray-500 mb-4">
          <Link href="/products" className="hover:underline">Products</Link>
          {' › '}
          {type === 'subcategory' && (
            <>
              <Link href="/products" className="hover:underline">Categories</Link>
              {' › '}
            </>
          )}
          <span>{name}</span>
        </nav>

        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-1">
          {name}
        </h1>
        <p className="text-sm text-gray-500 mb-2">{totalCount} products</p>

        {intro && (
          <p className="text-gray-600 dark:text-gray-400 mb-6 max-w-3xl">{intro}</p>
        )}

        {subcategories.length > 0 && (
          <div className="mb-8">
            <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-3">Browse by Subcategory</h2>
            <div className="flex flex-wrap gap-2">
              {subcategories.map(s => (
                <Link
                  key={s.name}
                  href={`/products/category/${toSlug(s.name)}`}
                  className="px-3 py-1.5 text-sm rounded-full border border-green-300 dark:border-green-700 text-green-700 dark:text-green-300 hover:bg-green-50 dark:hover:bg-green-900/30 transition-colors"
                >
                  {s.name} ({Number(s.count)})
                </Link>
              ))}
            </div>
          </div>
        )}

        <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {products.map(p => {
            const price = p.variants[0]?.customerPrice
            return (
              <li key={p.id}>
                <Link
                  href={toProductUrl(p)}
                  className="block rounded-lg border border-gray-200 dark:border-gray-700 hover:border-green-400 transition-colors p-3 h-full"
                >
                  {p.image?.url && (
                    <img
                      src={p.image.url}
                      alt={p.productName}
                      className="w-full h-32 object-contain mb-2"
                      loading="lazy"
                    />
                  )}
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-200 line-clamp-2">
                    {p.productName}
                    {(() => {
                      const raw = (p.genericName ?? '').trim()
                      const skip = new Set(['veterinary', 'miscellaneous', 'null', '', 'n/a', 'general'])
                      if (!raw || skip.has(raw.toLowerCase()) || !/\d/.test(raw)) return ''
                      return ` (${raw})`
                    })()}
                  </p>
                  {price != null && (
                    <p className="text-sm font-semibold text-green-600 mt-1">
                      PKR {price.toLocaleString()}
                    </p>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>

        {totalPages > 1 && (
          <nav aria-label="Pagination" className="flex justify-center gap-2 mt-10 flex-wrap">
            {page > 1 && (
              <Link
                href={`/products/category/${slug}?page=${page - 1}`}
                className="px-3 py-1 rounded border border-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 text-sm"
              >
                ← Previous
              </Link>
            )}
            {Array.from({ length: Math.min(totalPages, 10) }, (_, i) => {
              const p = i + 1
              return (
                <a
                  key={p}
                  href={`/products/category/${slug}?page=${p}`}
                  className={`px-3 py-1 rounded border text-sm ${
                    p === page
                      ? 'bg-green-600 text-white border-green-600'
                      : 'border-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                  }`}
                >
                  {p}
                </a>
              )
            })}
            {totalPages > 10 && <span className="px-2 py-1 text-sm">…{totalPages}</span>}
            {page < totalPages && (
              <Link
                href={`/products/category/${slug}?page=${page + 1}`}
                className="px-3 py-1 rounded border border-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 text-sm"
              >
                Next →
              </Link>
            )}
          </nav>
        )}
      </div>
    </>
  )
}
