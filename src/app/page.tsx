

import type { Metadata } from 'next'
import LandingPage from "@/components/LandingPage";
import { prisma } from '@/lib/prisma'
import { getSiteUrl } from '@/lib/site-url'

// ISR Configuration - revalidate every 1800 seconds (30 minutes)
export const revalidate = 1800

// The homepage is the ONE page that should canonicalize to "/" — every
// other page must set its own. This used to live as a site-wide default in
// the root layout (alternates.canonical: "/"), which meant any page that
// forgot to set its own canonical silently inherited the homepage's URL
// instead of its own. Moved here so a missing canonical elsewhere just
// means no canonical tag (Google safely self-canonicalizes that), not a
// wrong one.
export const metadata: Metadata = {
  alternates: { canonical: getSiteUrl() },
}

// Generate static params for initial ISR generation
export async function generateStaticParams() {
  // Return empty array to generate on-demand
  return []
}

// Server-side data fetching for ISR
async function getInitialTestimonials() {
  try {
    const limit = 3
    const [testimonials, total] = await Promise.all([
      prisma.testimonial.findMany({
        where: {
          isApproved: true,
          isActive: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              image: true,
            },
          },
        },
      }),
      prisma.testimonial.count({
        where: {
          isApproved: true,
          isActive: true,
        },
      })
    ])

    return {
      data: testimonials.map(testimonial => ({
        ...testimonial,
        createdAt: testimonial.createdAt.toISOString()
      })),
      pagination: {
        hasMore: total > limit,
        total,
        page: 1,
        limit
      }
    }
  } catch (error) {
    console.error('Error fetching testimonials:', error)
    return {
      data: [],
      pagination: {
        hasMore: false,
        total: 0,
        page: 1,
        limit: 3
      }
    }
  }
}

// Real "Trending Now" — ordered by the ranking engine's score (see
// src/lib/ranking.ts / compute-rankings.js). Replaces the old hardcoded
// bestSellers array that never reflected the actual catalog.
async function getTrendingProducts() {
  try {
    const products = await prisma.product.findMany({
      where: { isActive: true, approvalStatus: 'APPROVED' },
      orderBy: [{ isFeatured: 'desc' }, { rankingScore: 'desc' }, { createdAt: 'desc' }],
      take: 8,
      include: {
        image: true,
        company: { select: { companyName: true } },
        variants: { select: { customerPrice: true }, take: 1 },
      },
    })
    return products.map((p) => ({
      id: p.id,
      productName: p.productName,
      category: p.category,
      image: p.image ? { url: p.image.url, alt: p.image.alt } : null,
      price: p.variants[0]?.customerPrice ?? null,
      companyName: p.company?.companyName ?? null,
      companyId: p.companyId ?? null,
    }))
  } catch (error) {
    console.error('Error fetching trending products:', error)
    return []
  }
}

async function getNewArrivals() {
  try {
    const products = await prisma.product.findMany({
      where: { isActive: true, approvalStatus: 'APPROVED' },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: {
        image: true,
        company: { select: { companyName: true } },
        variants: { select: { customerPrice: true }, take: 1 },
      },
    })
    return products.map((p) => ({
      id: p.id,
      productName: p.productName,
      category: p.category,
      image: p.image ? { url: p.image.url, alt: p.image.alt } : null,
      price: p.variants[0]?.customerPrice ?? null,
      companyName: p.company?.companyName ?? null,
      companyId: p.companyId ?? null,
    }))
  } catch (error) {
    console.error('Error fetching new arrivals:', error)
    return []
  }
}

// Companies approved/added in the last 30 days with at least one live
// product — gives new vendors real homepage exposure instead of only a
// score boost nobody sees (same fairness idea as the ranking engine's
// new-vendor boost).
async function getNewVendors() {
  try {
    const since = new Date()
    since.setDate(since.getDate() - 30)

    const companies = await prisma.company.findMany({
      where: {
        createdAt: { gte: since },
        products: { some: { isActive: true, approvalStatus: 'APPROVED' } },
      },
      orderBy: { createdAt: 'desc' },
      take: 6,
      include: {
        image: true,
        _count: { select: { products: { where: { isActive: true, approvalStatus: 'APPROVED' } } } },
      },
    })

    return companies.map((c) => ({
      id: c.id,
      companyName: c.companyName,
      image: c.image ? { url: c.image.url } : null,
      country: c.country,
      productCount: c._count.products,
    }))
  } catch (error) {
    console.error('Error fetching new vendors:', error)
    return []
  }
}

// Products with an ACTIVE, currently-running paid sponsorship (see
// prisma schema's ProductSponsorship / /dashboard/sponsorships). Kept as
// its own clearly-labeled rail rather than blended into "Trending" —
// paid placement should never look like an organic result.
async function getSponsoredProducts() {
  try {
    const now = new Date()
    const sponsorships = await prisma.productSponsorship.findMany({
      where: { status: 'ACTIVE', startDate: { lte: now }, endDate: { gte: now } },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: {
        product: {
          include: {
            image: true,
            company: { select: { companyName: true } },
            variants: { select: { customerPrice: true }, take: 1 },
          },
        },
      },
    })
    return sponsorships
      .filter((s) => s.product.isActive && s.product.approvalStatus === 'APPROVED')
      .map((s) => ({
        id: s.product.id,
        productName: s.product.productName,
        category: s.product.category,
        image: s.product.image ? { url: s.product.image.url, alt: s.product.image.alt } : null,
        price: s.product.variants[0]?.customerPrice ?? null,
        companyName: s.product.company?.companyName ?? null,
        companyId: s.product.companyId ?? null,
      }))
  } catch (error) {
    console.error('Error fetching sponsored products:', error)
    return []
  }
}

// The admin-picked homepage/shop-wide spotlight (see /dashboard/featured-
// company and prisma's FeaturedCompany model). Free, curated by us — unlike
// the vendor-paid getSponsoredProducts() above. Returns null when nothing
// is active so the banner section just doesn't render.
async function getFeaturedCompany() {
  try {
    const featured = await prisma.featuredCompany.findUnique({
      where: { id: 1 },
      include: { company: { select: { id: true, companyName: true, country: true, image: { select: { url: true } } } } },
    })
    if (!featured || !featured.isActive || !featured.company) return null

    const products = await prisma.product.findMany({
      where: { isActive: true, approvalStatus: 'APPROVED', companyId: featured.company.id },
      orderBy: [{ isFeatured: 'desc' }, { rankingScore: 'desc' }, { createdAt: 'desc' }],
      take: 8,
      include: {
        image: true,
        variants: { select: { customerPrice: true }, take: 1 },
      },
    })

    return {
      companyId: featured.company.id,
      companyName: featured.company.companyName,
      // Homepage is ISR-cached and served identically to every visitor — the
      // actual visitor-country match happens client-side in LandingPage.tsx
      // (useCountry() has no server-readable signal, see tech_reference
      // memory), this is just passed through for that comparison.
      country: featured.company.country,
      tagline: featured.tagline,
      ctaText: featured.ctaText || 'Shop Now',
      // No dedicated banner upload — always the company's own logo/image.
      bannerImageUrl: featured.company.image?.url ?? null,
      products: products.map((p) => ({
        id: p.id,
        productName: p.productName,
        category: p.category,
        image: p.image ? { url: p.image.url, alt: p.image.alt } : null,
        price: p.variants[0]?.customerPrice ?? null,
        companyName: featured.company!.companyName,
        companyId: featured.company!.id,
      })),
    }
  } catch (error) {
    console.error('Error fetching featured company:', error)
    return null
  }
}

export default async function Home() {
  // Fetch initial testimonials and homepage product sections on the server for ISR
  const [initialTestimonials, trendingProducts, newArrivals, newVendors, sponsoredProducts, featuredCompany] = await Promise.all([
    getInitialTestimonials(),
    getTrendingProducts(),
    getNewArrivals(),
    getNewVendors(),
    getSponsoredProducts(),
    getFeaturedCompany(),
  ])

  // Organization structured data
  const organizationData = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Animal Wellness",
    description: "Complete veterinary solutions and pet care products marketplace",
    url: getSiteUrl(),
    logo: `${getSiteUrl()}/logo.png`,
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      availableLanguage: "English"
    },
    sameAs: [
      getSiteUrl()
    ],
    serviceArea: {
      "@type": "Country",
      name: "Pakistan"
    },
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: "Animal Wellness Products",
      itemListElement: {
        "@type": "OfferCatalog",
        name: "Veterinary Products"
      }
    },
    hasShippingService: {
      "@type": "ShippingService",
      name: "Standard Delivery — Pakistan",
      handlingTime: {
        "@type": "ServicePeriod",
        duration: {
          "@type": "QuantitativeValue",
          minValue: 0,
          maxValue: 1,
          unitCode: "DAY"
        }
      },
      shippingConditions: [
        {
          "@type": "ShippingConditions",
          shippingDestination: {
            "@type": "DefinedRegion",
            addressCountry: "PK"
          },
          orderValue: {
            "@type": "MonetaryAmount",
            minValue: 0,
            maxValue: 9999.99,
            currency: "PKR"
          },
          shippingRate: {
            "@type": "MonetaryAmount",
            value: 350,
            currency: "PKR"
          },
          transitTime: {
            "@type": "ServicePeriod",
            duration: {
              "@type": "QuantitativeValue",
              minValue: 3,
              maxValue: 5,
              unitCode: "DAY"
            }
          }
        },
        {
          "@type": "ShippingConditions",
          shippingDestination: {
            "@type": "DefinedRegion",
            addressCountry: "PK"
          },
          orderValue: {
            "@type": "MonetaryAmount",
            minValue: 10000,
            currency: "PKR"
          },
          shippingRate: {
            "@type": "MonetaryAmount",
            value: 0,
            currency: "PKR"
          },
          transitTime: {
            "@type": "ServicePeriod",
            duration: {
              "@type": "QuantitativeValue",
              minValue: 3,
              maxValue: 5,
              unitCode: "DAY"
            }
          }
        }
      ]
    },
    hasMerchantReturnPolicy: {
      "@type": "MerchantReturnPolicy",
      applicableCountry: ["PK", "AE"],
      returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: 30,
      returnMethod: "https://schema.org/ReturnByMail",
      returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
      itemCondition: "https://schema.org/NewCondition",
      url: `${getSiteUrl()}/return-policy`
    }
  };

  // Website structured data
  const websiteData = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Animal Wellness",
    url: getSiteUrl(),
    description: "Your trusted partner for comprehensive animal wellness solutions",
    potentialAction: {
      "@type": "SearchAction",
      target: `${getSiteUrl()}/products?search={search_term_string}`,
      "query-input": "required name=search_term_string"
    }
  };

  return (
    <div className="">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationData) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteData) }}
      />
      <LandingPage
        initialTestimonials={initialTestimonials}
        trendingProducts={trendingProducts}
        newArrivals={newArrivals}
        newVendors={newVendors}
        sponsoredProducts={sponsoredProducts}
        featuredCompany={featuredCompany}
      />
    </div>
  );
}
