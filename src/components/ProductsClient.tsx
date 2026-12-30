'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { toProductUrl } from '@/lib/slug-utils'
import { track } from '@/lib/trackingClient'
import axios from 'axios'
import { toast } from 'react-toastify'
import Image from 'next/image'
import ProductImageWatermark from '@/components/ProductImageWatermark'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Slider } from '@/components/ui/slider'
import { Label } from '@/components/ui/label'
import { Filter, X, Search, ArrowRight, PawPrint } from 'lucide-react'
import { Carousel, CarouselContent, CarouselItem, CarouselPrevious, CarouselNext } from '@/components/ui/carousel'
import { cn } from '@/lib/utils'
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet"
import { motion, AnimatePresence } from 'framer-motion'
import WishlistButton from './WishlistButton'
import QuickAddToCartButton from './QuickAddToCartButton'
import QuickBuyNowButton from './QuickBuyNowButton'
import { useCountry } from '@/contexts/CountryContext'
import { formatPrice } from '@/lib/currency-utils'
import { SearchableCombobox } from '@/components/shared/SearchableCombobox'
import ProductPortions from './products/ProductPortions'

interface Discount {
  id: number
  name: string
  percentage: number
  startDate: string
  endDate: string
  isActive: boolean
  companyId: number | null
  productId: number | null
  variantId: number | null
}

interface Product {
  id: number
  productName: string
  genericName: string | null
  category: string | null
  subCategory: string | null
  subsubCategory: string | null
  productType: string | null
  companyId: number
  partnerId: number
  description: string | null
  dosage: string | null
  productLink: string | null
  outofstock: boolean
  isFeatured: boolean
  isActive: boolean
  createdAt: Date
  updatedAt: Date
  company: { companyName: string | null } | null
  partner: { partnerName: string } | null
  image: { url: string; alt: string; publicId: string | null } | null
  variants: { id?: number; packingVolume: string | null; customerPrice: number | null; companyPrice?: number | null; dealerPrice?: number | null; inventory: number | null }[]
  discounts?: Discount[]
}

// Admin-picked homepage/shop-wide spotlight — see /api/featured-company and
// /dashboard/featured-company. `products` here is a lightweight subset
// (just enough for the carousel/card), distinct from the full `Product`
// shape the rest of this page fetches from /api/product.
interface FeaturedCompanyProduct {
  id: number
  productName: string
  category: string | null
  image: { url: string; alt: string } | null
  price: number | null
}

interface FeaturedCompany {
  companyId: number
  companyName: string | null
  country: string | null
  tagline: string | null
  ctaText: string | null
  bannerImageUrl: string | null
  products: FeaturedCompanyProduct[]
}

const categories = [
  "Veterinary","Poultry","Pets","Equine","Livestock Feed","Poultry Feed",
  "Instruments & Equipment","Fisheries & Aquaculture","Vaccination Services / Kits",
  "Herbal / Organic Products"
]

const subCategories = [
  "Antiparasitics","Antibiotics & Antibacterials","Vaccines & Immunologicals",
  "Nutritional Supplements","Growth Promoters","Coccidiostats","Pain Management / NSAIDs",
  "Reproductive Health / Hormones","Liver & Kidney Tonics","Respiratory Health / Expectorants"
]

const subSubCategories = [
  "Medicine","Supplements","Broad-Spectrum Dewormers","Multivitamins & Trace Elements",
  "Electrolytes & Hydration Solutions","Mineral Mixtures / Salt Licks","Probiotics & Enzymes",
  "Calcium / Phosphorus Supplements","Immuno-Stimulants","Hepato-Renal Protectants"
]

const productTypes = [
  "Injection (IV, IM, SC)","Tablet / Bolus / Pill","Oral Powder / Sachet","Oral Suspension / Syrup",
  "Spray / Aerosol","Oral Solution / Drops","Topical Application / Pour-on / Spot-on",
  "Premix (for feed inclusion)","Intrauterine / Intra-mammary","Transdermal Patch / Ointment / Cream"
]

// ----- Framer Motion variants -----
const gridVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.05, delayChildren: 0.05 }
  }
}

const cardVariants = {
  hidden: { opacity: 0, x: -24, y: -18 },
  show: {
    opacity: 1,
    x: [-24, -12, 0, 8, 0],          // slight curved/overshoot motion
    y: [-18, -8, 0, -4, 0],
    transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] }
  }
}

export default function ProductsClient() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { country, currencySymbol } = useCountry()
  const isUAE = country === 'UAE'

  // Initialize state from URL params
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '')
  const [search, setSearch] = useState(searchParams.get('search') || '')

  const [sortBy, setSortBy] = useState<'relevance' | 'createdAt' | 'productName'>((searchParams.get('sortBy') as 'relevance' | 'createdAt' | 'productName') || 'relevance')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>((searchParams.get('sortOrder') as 'asc' | 'desc') || 'desc')
  const [limit, setLimit] = useState(Number(searchParams.get('limit')) || 16)
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1)
  const [total, setTotal] = useState(0)

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<string>(searchParams.get('category') || 'all')
  const [subCategoryFilter, setSubCategoryFilter] = useState<string>(searchParams.get('subCategory') || 'all')
  const [subSubCategoryFilter, setSubSubCategoryFilter] = useState<string>(searchParams.get('subsubCategory') || 'all')
  const [productTypeFilter, setProductTypeFilter] = useState<string>(searchParams.get('productType') || 'all')
  const [companyFilter, setCompanyFilter] = useState<string>(searchParams.get('companyId') || '')
  const [partnerFilter, setPartnerFilter] = useState<string>(searchParams.get('partnerId') || '')

  // Admin-picked homepage/shop-wide spotlight (see /dashboard/featured-company).
  // Drives both the amber highlight on matching product cards and the rail
  // below the filters — no visible "featured/sponsored" label anywhere, this
  // isn't a disclosed placement, just a nicer presentation for one company.
  const [rawFeaturedCompany, setRawFeaturedCompany] = useState<FeaturedCompany | null>(null)
  const [featuredCompanyLoading, setFeaturedCompanyLoading] = useState(true)
  useEffect(() => {
    fetch('/api/featured-company')
      .then((res) => res.json())
      .then((data) => setRawFeaturedCompany(data.featured ?? null))
      .catch(() => {})
      .finally(() => setFeaturedCompanyLoading(false))
  }, [])
  // Country match happens here (unlike the ISR-cached homepage, this is a
  // client component so useCountry() already knows the real visitor
  // country) — a company with no country set shows to everyone (fail-open)
  // rather than disappearing over a blank field. Everything below reads
  // this derived value, never rawFeaturedCompany directly.
  const featuredCompany =
    rawFeaturedCompany && (!rawFeaturedCompany.country || rawFeaturedCompany.country === country) ? rawFeaturedCompany : null
  const featuredCompanyId = featuredCompany?.companyId ?? null

  // Dismissible, keyed to companyId — dismissing one company's rail doesn't
  // hide a *different* company's rail if the admin changes the spotlight.
  const [dismissedFeaturedId, setDismissedFeaturedId] = useState<number | null>(null)
  useEffect(() => {
    try {
      const stored = localStorage.getItem('dismissedFeaturedCompanyId')
      if (stored) setDismissedFeaturedId(Number(stored))
    } catch {}
  }, [])
  const dismissFeaturedRail = (companyId: number) => {
    setDismissedFeaturedId(companyId)
    try {
      localStorage.setItem('dismissedFeaturedCompanyId', String(companyId))
    } catch {}
  }

  // Track if price filter was explicitly applied by user (via URL params or button click)
  const hasPriceFilterFromUrl = searchParams.get('minPrice') !== null || searchParams.get('maxPrice') !== null
  const [priceFilterApplied, setPriceFilterApplied] = useState(hasPriceFilterFromUrl)
  const initialPriceSetRef = useRef(false)

  const [priceRange, setPriceRange] = useState<number[]>([
    Number(searchParams.get('minPrice')) || 0,
    Number(searchParams.get('maxPrice')) || 100000
  ])
  const [appliedPriceRange, setAppliedPriceRange] = useState<number[]>([
    Number(searchParams.get('minPrice')) || 0,
    Number(searchParams.get('maxPrice')) || 100000
  ])
  const [minPriceLimit, setMinPriceLimit] = useState(0)
  const [maxPriceLimit, setMaxPriceLimit] = useState(100000)
  const [showFilters, setShowFilters] = useState(false)

  // Update URL params when filters change
  const updateURL = useCallback((params: {
    page?: number
    search?: string
    sortBy?: string
    sortOrder?: string
    limit?: number
    category?: string
    subCategory?: string
    subsubCategory?: string
    productType?: string
    minPrice?: number
    maxPrice?: number
    companyId?: string
    partnerId?: string
  }) => {
    const urlParams = new URLSearchParams()

    const p = params.page ?? page
    const s = params.search ?? search
    const sb = params.sortBy ?? sortBy
    const so = params.sortOrder ?? sortOrder
    const l = params.limit ?? limit
    const cat = params.category ?? categoryFilter
    const subCat = params.subCategory ?? subCategoryFilter
    const subSubCat = params.subsubCategory ?? subSubCategoryFilter
    const pt = params.productType ?? productTypeFilter
    const cid = params.companyId !== undefined ? params.companyId : companyFilter
    const pid = params.partnerId !== undefined ? params.partnerId : partnerFilter

    if (p > 1) urlParams.set('page', String(p))
    if (s) urlParams.set('search', s)
    if (sb !== 'relevance') urlParams.set('sortBy', sb)
    if (so !== 'desc') urlParams.set('sortOrder', so)
    if (l !== 16) urlParams.set('limit', String(l))
    if (cat !== 'all') urlParams.set('category', cat)
    if (subCat !== 'all') urlParams.set('subCategory', subCat)
    if (subSubCat !== 'all') urlParams.set('subsubCategory', subSubCat)
    if (pt !== 'all') urlParams.set('productType', pt)
    if (cid) urlParams.set('companyId', cid)
    if (pid) urlParams.set('partnerId', pid)

    // Only add price params if explicitly provided (when user clicks Apply Price Filter)
    if (params.minPrice !== undefined) urlParams.set('minPrice', String(params.minPrice))
    if (params.maxPrice !== undefined) urlParams.set('maxPrice', String(params.maxPrice))

    const queryString = urlParams.toString()
    router.push(queryString ? `/products?${queryString}` : '/products', { scroll: false })
  }, [router, page, search, sortBy, sortOrder, limit, categoryFilter, subCategoryFilter, subSubCategoryFilter, productTypeFilter, companyFilter, partnerFilter])

  // No search/filter active: the page shows the portioned, category-by-
  // category view (ProductPortions) instead of fetching + rendering the
  // flat all-products grid below. Any search or filter switches back to
  // the classic flat grid.
  const isPortionedView =
    !search &&
    categoryFilter === 'all' &&
    subCategoryFilter === 'all' &&
    subSubCategoryFilter === 'all' &&
    productTypeFilter === 'all' &&
    !companyFilter &&
    !partnerFilter &&
    !priceFilterApplied

  // Featured Company rail: render behaviour is a function of page state, not
  // just page identity — a carousel above search results does real damage
  // to someone hunting a specific brand-name product, so it only ever shows
  // on the truly unfiltered/unsearched view or a filtered view where it can
  // narrow (not distract). Never past page 1 — pagination is precisely when
  // someone has committed to a specific slice of results.
  // - 'full': no search, no filters (isPortionedView) — the company's
  //   generic top products (static, from /api/featured-company).
  // - 'scoped': filters active but no search text — that company's
  //   products *within the current filters* (live query below), so the
  //   rail narrows instead of advertises.
  // - 'hidden': a search term is present, page > 1, or the grid is already
  //   filtered down to just this company (the rail would be redundant).
  const featuredRailMode: 'full' | 'scoped' | 'hidden' = (() => {
    if (!featuredCompany || featuredCompany.companyId === dismissedFeaturedId) return 'hidden'
    if (search) return 'hidden'
    if (page !== 1) return 'hidden'
    if (companyFilter === String(featuredCompany.companyId)) return 'hidden'
    return isPortionedView ? 'full' : 'scoped'
  })()

  // Live-scoped rail data for 'scoped' mode — a separate, small query
  // (reuses /api/product, same indexes and caching as the main grid, no new
  // caching surface to maintain) rather than joined into the main filtered
  // query, so it can never slow down the grid's own fetch.
  const [scopedFeaturedProducts, setScopedFeaturedProducts] = useState<FeaturedCompanyProduct[] | null>(null)
  const [scopedFeaturedTotal, setScopedFeaturedTotal] = useState(0)
  useEffect(() => {
    if (featuredRailMode !== 'scoped' || !featuredCompany) {
      setScopedFeaturedProducts(null)
      return
    }
    let cancelled = false
    axios
      .get('/api/product', {
        params: {
          publicOnly: true,
          companyId: featuredCompany.companyId,
          category: categoryFilter === 'all' ? undefined : categoryFilter,
          subCategory: subCategoryFilter === 'all' ? undefined : subCategoryFilter,
          subsubCategory: subSubCategoryFilter === 'all' ? undefined : subSubCategoryFilter,
          productType: productTypeFilter === 'all' ? undefined : productTypeFilter,
          minPrice: priceFilterApplied ? appliedPriceRange[0] : undefined,
          maxPrice: priceFilterApplied ? appliedPriceRange[1] : undefined,
          sortBy: 'relevance',
          limit: 12,
        },
      })
      .then(({ data }) => {
        if (cancelled) return
        setScopedFeaturedProducts(
          (data.data || []).map((p: Product) => ({
            id: p.id,
            productName: p.productName,
            category: p.category,
            image: p.image ? { url: p.image.url, alt: p.image.alt } : null,
            price: p.variants?.[0]?.customerPrice ?? null,
          }))
        )
        setScopedFeaturedTotal(data.total || 0)
      })
      .catch(() => {
        if (!cancelled) setScopedFeaturedProducts([])
      })
    return () => {
      cancelled = true
    }
  }, [featuredRailMode, featuredCompany, categoryFilter, subCategoryFilter, subSubCategoryFilter, productTypeFilter, priceFilterApplied, appliedPriceRange])

  // De-dupe: never show a product in the rail that's already sitting in the
  // grid's first row, or the same company occupies the whole top of the
  // page twice. Only matters in 'scoped' mode — 'full' mode shows the
  // portioned view instead of this page's `products` grid state.
  const featuredRailProductsRaw =
    featuredRailMode === 'full' ? featuredCompany?.products ?? [] : featuredRailMode === 'scoped' ? scopedFeaturedProducts ?? [] : []
  const gridIdsAboveFold = new Set(featuredRailMode === 'scoped' ? products.slice(0, 8).map((p) => p.id) : [])
  const featuredRailProducts = featuredRailProductsRaw.filter((p) => !gridIdsAboveFold.has(p.id))

  const activeFilterLabel =
    subSubCategoryFilter !== 'all' ? subSubCategoryFilter :
    subCategoryFilter !== 'all' ? subCategoryFilter :
    categoryFilter !== 'all' ? categoryFilter :
    productTypeFilter !== 'all' ? productTypeFilter :
    'your filters'

  const fetchProducts = useCallback(async () => {
    if (isPortionedView) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const { data } = await axios.get('/api/product', {
        params: {
          publicOnly: true,
          search: search || undefined,
          sortBy,
          sortOrder,
          page,
          limit,
          category: categoryFilter === 'all' ? undefined : categoryFilter,
          subCategory: subCategoryFilter === 'all' ? undefined : subCategoryFilter,
          subsubCategory: subSubCategoryFilter === 'all' ? undefined : subSubCategoryFilter,
          productType: productTypeFilter === 'all' ? undefined : productTypeFilter,
          companyId: companyFilter || undefined,
          partnerId: partnerFilter || undefined,
          // Only send price filter when explicitly applied by user
          minPrice: priceFilterApplied ? appliedPriceRange[0] : undefined,
          maxPrice: priceFilterApplied ? appliedPriceRange[1] : undefined,
          // Filter by country
          country: country,
        },
      })

      setProducts(data.data || [])
      setTotal(data.total || 0)

      if (data.minPrice !== undefined && data.maxPrice !== undefined) {
        setMinPriceLimit(data.minPrice)
        setMaxPriceLimit(data.maxPrice)
        // Update only the slider display range on first load (not appliedPriceRange)
        if (!initialPriceSetRef.current) {
          initialPriceSetRef.current = true
          setPriceRange([data.minPrice, data.maxPrice])
        }
      }
    } catch (err) {
      console.error(err)
      toast.error('Failed to fetch products')
      setProducts([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [isPortionedView, page, limit, search, sortBy, sortOrder, categoryFilter, subCategoryFilter, subSubCategoryFilter, productTypeFilter, companyFilter, partnerFilter, appliedPriceRange, priceFilterApplied, country])

  // Fetch data when dependencies change
  useEffect(() => {
    fetchProducts()
  }, [fetchProducts])

  // One impression per product shown on this page of results — feeds the
  // ranking engine's CTR/relevance signals (see src/lib/ranking.ts).
  useEffect(() => {
    products.forEach((product) => track('PRODUCT_IMPRESSION', { productId: product.id }))
  }, [products])

  const handleSearch = () => {
    setSearch(searchInput)
    setPage(1)
    updateURL({ page: 1, search: searchInput })
    if (searchInput.trim()) track('SEARCH', { searchQuery: searchInput.trim() })
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch()
    }
  }

  const handlePriceFilter = () => {
    setPriceFilterApplied(true)
    setAppliedPriceRange([...priceRange])
    setPage(1)
    updateURL({ page: 1, minPrice: priceRange[0], maxPrice: priceRange[1] })
  }

  const handleSortChange = (value: string) => {
    const [field, order] = value.split('-')
    setSortBy(field as 'relevance' | 'createdAt' | 'productName')
    setSortOrder(order as 'asc' | 'desc')
    setPage(1)
    updateURL({ page: 1, sortBy: field, sortOrder: order })
  }

  const handleCategoryChange = (value: string) => {
    setCategoryFilter(value)
    setPage(1)
    updateURL({ page: 1, category: value })
  }

  const handleSubCategoryChange = (value: string) => {
    setSubCategoryFilter(value)
    setPage(1)
    updateURL({ page: 1, subCategory: value })
  }

  const handleSubSubCategoryChange = (value: string) => {
    setSubSubCategoryFilter(value)
    setPage(1)
    updateURL({ page: 1, subsubCategory: value })
  }

  const handleProductTypeChange = (value: string) => {
    setProductTypeFilter(value)
    setPage(1)
    updateURL({ page: 1, productType: value })
  }

  const handleCompanyChange = (value: string) => {
    setCompanyFilter(value)
    setPage(1)
    updateURL({ page: 1, companyId: value })
  }

  const handlePartnerChange = (value: string) => {
    setPartnerFilter(value)
    setPage(1)
    updateURL({ page: 1, partnerId: value })
  }

  const handleLimitChange = (value: string) => {
    const newLimit = Number(value)
    setLimit(newLimit)
    setPage(1)
    updateURL({ page: 1, limit: newLimit })
  }

  const handlePageChange = (newPage: number) => {
    setPage(newPage)
    updateURL({ page: newPage })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const clearFilters = () => {
    setSearchInput('')
    setSearch('')
    setCategoryFilter('all')
    setSubCategoryFilter('all')
    setSubSubCategoryFilter('all')
    setProductTypeFilter('all')
    setCompanyFilter('')
    setPartnerFilter('')
    setPriceRange([minPriceLimit, maxPriceLimit])
    setAppliedPriceRange([minPriceLimit, maxPriceLimit])
    setPriceFilterApplied(false)
    initialPriceSetRef.current = true // Keep as true since we already know the limits
    setPage(1)
    router.push('/products', { scroll: false })
  }

  const navigateToProduct = (p: Product) => {
    track('PRODUCT_CLICK', { productId: p.id })
    router.push(toProductUrl(p))
  }

  const totalPages = Math.ceil(total / limit)

  const FiltersContent = () => (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Category</Label>
        <Select value={categoryFilter} onValueChange={handleCategoryChange}>
          <SelectTrigger><SelectValue placeholder="All Categories" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {categories.map(c => (<SelectItem key={c} value={c}>{c}</SelectItem>))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label>Sub Category</Label>
        <Select value={subCategoryFilter} onValueChange={handleSubCategoryChange}>
          <SelectTrigger><SelectValue placeholder="All Sub Categories" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sub Categories</SelectItem>
            {subCategories.map(c => (<SelectItem key={c} value={c}>{c}</SelectItem>))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label>Sub-Sub Category</Label>
        <Select value={subSubCategoryFilter} onValueChange={handleSubSubCategoryChange}>
          <SelectTrigger><SelectValue placeholder="All Sub-Sub Categories" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sub-Sub Categories</SelectItem>
            {subSubCategories.map(c => (<SelectItem key={c} value={c}>{c}</SelectItem>))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label>Product Type</Label>
        <Select value={productTypeFilter} onValueChange={handleProductTypeChange}>
          <SelectTrigger><SelectValue placeholder="All Product Types" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Product Types</SelectItem>
            {productTypes.map(t => (<SelectItem key={t} value={t}>{t}</SelectItem>))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label>Company</Label>
        <SearchableCombobox
          apiEndpoint="/api/company"
          searchKey="companyName"
          value={companyFilter}
          onChange={handleCompanyChange}
          placeholder="All Companies"
          extraParams={{ country }}
        />
      </div>

      <div className="space-y-2">
        <Label>Partner</Label>
        <SearchableCombobox
          apiEndpoint="/api/partner"
          searchKey="partnerName"
          value={partnerFilter}
          onChange={handlePartnerChange}
          placeholder="All Partners"
          extraParams={{ country }}
        />
      </div>

      <div className="space-y-2">
        <Label>Price Range: {currencySymbol} {priceRange[0].toLocaleString()} - {currencySymbol} {priceRange[1].toLocaleString()}</Label>
        <Slider
          value={priceRange}
          onValueChange={(v) => setPriceRange(v as number[])}
          max={maxPriceLimit}
          min={minPriceLimit}
          step={100}
          className="w-full"
        />
        <Button
          onClick={handlePriceFilter}
          size="sm"
          className="w-full bg-blue-500 hover:bg-blue-600"
        >
          Apply Price Filter
        </Button>
      </div>

      <Button variant="outline" className="w-full" onClick={clearFilters}>
        <X className="mr-2 h-4 w-4" /> Clear Filters
      </Button>
    </div>
  )

  // Helper to pick a single variant (cheapest, fall back to first)
  const pickOneVariant = (p: Product) => {
    if (!p.variants || p.variants.length === 0) return null
    const validVariants = p.variants.filter(v => v.customerPrice !== null)
    if (validVariants.length === 0) return p.variants[0]
    const cheapest = validVariants.reduce((a, b) =>
      (a.customerPrice || 0) <= (b.customerPrice || 0) ? a : b
    )
    return cheapest ?? p.variants[0]
  }

  // Helper to get active discount for a product/variant
  // Priority: variant-level > product-level > company-level
  const getActiveDiscount = (product: Product, variantId?: number): Discount | null => {
    if (!product.discounts || product.discounts.length === 0) return null

    const now = new Date()
    const activeDiscounts = product.discounts.filter(d => {
      if (!d.isActive) return false
      const start = new Date(d.startDate)
      const end = new Date(d.endDate)
      return now >= start && now <= end
    })

    if (activeDiscounts.length === 0) return null

    // Prioritize variant-specific discount
    if (variantId) {
      const variantDiscount = activeDiscounts.find(d => d.variantId === variantId)
      if (variantDiscount) return variantDiscount
    }

    // Then product-level discount (highest percentage)
    const productDiscounts = activeDiscounts.filter(d => d.productId !== null && d.variantId === null && d.companyId === null)
    if (productDiscounts.length > 0) {
      return productDiscounts.reduce((a, b) => a.percentage > b.percentage ? a : b)
    }

    // Finally company-level discount (highest percentage)
    const companyDiscounts = activeDiscounts.filter(d => d.companyId !== null && d.productId === null && d.variantId === null)
    if (companyDiscounts.length > 0) {
      return companyDiscounts.reduce((a, b) => a.percentage > b.percentage ? a : b)
    }

    return activeDiscounts[0]
  }

  // Calculate discounted price
  const calculateDiscountedPrice = (price: number, percentage: number): number => {
    return Math.round((price - (price * percentage / 100)) * 100) / 100
  }

  return (
    <div className="space-y-6">
      {/* Desktop Controls */}
      <div className="hidden lg:flex flex-wrap items-center gap-4">
        <div className="flex gap-1">
          <Input
            placeholder="Search product (details)..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyPress={handleKeyPress}
            className="focus:ring-green-500 w-[200px]"
          />
          <Button
            onClick={handleSearch}
            size="sm"
            className="bg-green-500 hover:bg-green-600 px-3"
          >
            <Search className="h-4 w-4" />
          </Button>
        </div>

        <Select value={`${sortBy}-${sortOrder}`} onValueChange={handleSortChange}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="relevance-desc">Recommended</SelectItem>
            <SelectItem value="createdAt-desc">Latest</SelectItem>
            <SelectItem value="createdAt-asc">Oldest</SelectItem>
            <SelectItem value="productName-asc">A - Z</SelectItem>
            <SelectItem value="productName-desc">Z - A</SelectItem>
          </SelectContent>
        </Select>

        <Select value={categoryFilter} onValueChange={handleCategoryChange}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="All Categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {categories.map((cat) => (<SelectItem key={cat} value={cat}>{cat}</SelectItem>))}
          </SelectContent>
        </Select>

        <Select value={subCategoryFilter} onValueChange={handleSubCategoryChange}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="All Sub Categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sub Categories</SelectItem>
            {subCategories.map((cat) => (<SelectItem key={cat} value={cat}>{cat}</SelectItem>))}
          </SelectContent>
        </Select>

        <Select value={subSubCategoryFilter} onValueChange={handleSubSubCategoryChange}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Sub-Sub Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sub-Sub Categories</SelectItem>
            {subSubCategories.map((cat) => (<SelectItem key={cat} value={cat}>{cat}</SelectItem>))}
          </SelectContent>
        </Select>

        <Select value={productTypeFilter} onValueChange={handleProductTypeChange}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="All Product Types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Product Types</SelectItem>
            {productTypes.map((type) => (<SelectItem key={type} value={type}>{type}</SelectItem>))}
          </SelectContent>
        </Select>

        <div className="w-[180px]">
          <SearchableCombobox
            apiEndpoint="/api/company"
            searchKey="companyName"
            value={companyFilter}
            onChange={handleCompanyChange}
            placeholder="All Companies"
            extraParams={{ country }}
          />
        </div>

        <div className="w-[180px]">
          <SearchableCombobox
            apiEndpoint="/api/partner"
            searchKey="partnerName"
            value={partnerFilter}
            onChange={handlePartnerChange}
            placeholder="All Partners"
            extraParams={{ country }}
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm">Show</span>
          <Select value={String(limit)} onValueChange={handleLimitChange}>
            <SelectTrigger className="w-[80px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[16, 24, 32, 40, 50].map((n) => (<SelectItem key={n} value={String(n)}>{n}</SelectItem>))}
            </SelectContent>
          </Select>
          <span className="text-sm">entries</span>
        </div>

        <Button variant="outline" onClick={clearFilters}>
          <X className="mr-2 h-4 w-4" /> Clear
        </Button>
      </div>

      {/* Mobile Controls */}
      <div className="lg:hidden flex flex-col gap-4">
        <div className="flex gap-2">
          <div className="flex gap-1 flex-1">
            <Input
              placeholder="Search product (details)..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyPress={handleKeyPress}
              className="focus:ring-green-500 flex-1"
            />
            <Button
              onClick={handleSearch}
              size="sm"
              className="bg-green-500 hover:bg-green-600 px-3"
            >
              <Search className="h-4 w-4" />
            </Button>
          </div>
          <Sheet open={showFilters} onOpenChange={setShowFilters}>
            <SheetTrigger asChild>
              <Button variant="outline">
                <Filter className="mr-2 h-4 w-4" /> Apply Filters
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Filters</SheetTitle>
                <SheetDescription>Apply filters to narrow down your search</SheetDescription>
              </SheetHeader>
              <div className="mt-6">
                <FiltersContent />
              </div>
            </SheetContent>
          </Sheet>
        </div>

        <div className="flex gap-2">
          <Select value={`${sortBy}-${sortOrder}`} onValueChange={handleSortChange}>
            <SelectTrigger className="flex-1">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="relevance-desc">Recommended</SelectItem>
              <SelectItem value="createdAt-desc">Latest</SelectItem>
              <SelectItem value="createdAt-asc">Oldest</SelectItem>
              <SelectItem value="productName-asc">A - Z</SelectItem>
              <SelectItem value="productName-desc">Z - A</SelectItem>
            </SelectContent>
          </Select>

          <Select value={String(limit)} onValueChange={handleLimitChange}>
            <SelectTrigger className="w-[100px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[16, 24, 32, 40, 50].map((n) => (<SelectItem key={n} value={String(n)}>{n}</SelectItem>))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Desktop Price Range */}
      <div className="hidden lg:block">
        <div className="flex items-center gap-4">
          <Label>Price Range:</Label>
          <span>{currencySymbol} {priceRange[0].toLocaleString()}</span>
          <Slider
            value={priceRange}
            onValueChange={(v) => setPriceRange(v as number[])}
            max={maxPriceLimit}
            min={minPriceLimit}
            step={100}
            className="w-[300px]"
          />
          <span>{currencySymbol} {priceRange[1].toLocaleString()}</span>
          <Button 
            onClick={handlePriceFilter} 
            size="sm" 
            className="bg-blue-500 hover:bg-blue-600"
          >
            Apply Price Filter
          </Button>
        </div>
      </div>

      {/* Skeleton for the block below, shown only while we don't yet know if
          there's anything to show — same rounded-3xl hero + card-row shape
          so there's no layout jump when the real thing (or nothing) lands.
          Gated on the same top-level page-state rules (no search, page 1)
          so it never promises a banner on a page state where one could
          never actually appear. */}
      {featuredCompanyLoading && !search && page === 1 && (
        <div className="space-y-4">
          <Skeleton className="w-full h-56 md:h-72 rounded-3xl" />
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="aspect-square w-full rounded-2xl" />
            ))}
          </div>
        </div>
      )}

      {/* Featured Company spotlight — see /dashboard/featured-company.
          Same hero treatment as the homepage banner on purpose (gradient
          panel, watermark, logo panel) so it reads as one brand moment
          sitewide, not a bolted-on widget. Sits below the filters, not
          above — someone came here to search/filter, not to read a banner
          first. No "Featured"/"Sponsored"-style label anywhere on it — this
          isn't disclosing an ad, it's just making a brand look good, so the
          gradient treatment and logo do the talking instead of a badge.
          Visibility follows featuredRailMode: hidden on an explicit search,
          past page 1, or once already filtered to just this company; shows
          generic top products on the plain unfiltered view, or narrows to
          match the active filters once some are applied. */}
      {featuredRailMode !== 'hidden' && featuredCompany && featuredRailProducts.length > 0 && (
        <div className="space-y-4">
          <div
            className={cn(
              "relative overflow-hidden rounded-3xl shadow-xl",
              isUAE
                ? "bg-gradient-to-br from-[#7a0f1a] via-[#a3121f] to-[#EF3340]"
                : "bg-gradient-to-br from-emerald-950 via-emerald-800 to-emerald-600"
            )}
          >
            <PawPrint className="absolute -right-10 -bottom-10 w-64 h-64 text-white/5 rotate-12 pointer-events-none" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(255,255,255,0.12),_transparent_55%)] pointer-events-none" />

            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => dismissFeaturedRail(featuredCompany.companyId)}
              className="absolute top-4 right-4 z-10 h-7 w-7 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-sm text-white/80 hover:text-white transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>

            <div className="relative grid md:grid-cols-5 items-stretch">
              <div className="md:col-span-3 p-6 md:p-10 flex flex-col justify-center">
                <h2 className="text-2xl md:text-4xl font-bold text-white mb-3 leading-tight">
                  {featuredCompany.companyName}
                </h2>
                <p className="text-white/80 text-sm md:text-base max-w-xl mb-6">
                  {featuredRailMode === 'scoped'
                    ? `${scopedFeaturedTotal} pick${scopedFeaturedTotal === 1 ? '' : 's'} in ${activeFilterLabel}, just for you.`
                    : featuredCompany.tagline || "Handpicked essentials, worth a closer look."}
                </p>
                <Button
                  onClick={() => handleCompanyChange(String(featuredCompany.companyId))}
                  className="bg-amber-400 hover:bg-amber-300 text-emerald-950 font-bold px-6 py-5 text-sm md:text-base w-fit"
                >
                  {featuredRailMode === 'scoped' ? `See all ${scopedFeaturedTotal}` : featuredCompany.ctaText || 'Shop Now'}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>

              <div className="md:col-span-2 relative h-40 md:h-auto">
                {featuredCompany.bannerImageUrl ? (
                  <Image
                    src={featuredCompany.bannerImageUrl.replace(/^http:\/\//, 'https://')}
                    alt={featuredCompany.companyName || 'Spotlight'}
                    fill
                    className="object-cover"
                    sizes="(max-width: 768px) 100vw, 40vw"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <PawPrint className="w-20 h-20 text-white/20" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-r from-emerald-900/40 md:from-emerald-900/70 md:via-emerald-900/10 to-transparent" />
              </div>
            </div>
          </div>

          <Carousel opts={{ loop: false, align: 'start' }} className="w-full [overscroll-behavior-x:contain]">
            <CarouselContent>
              {featuredRailProducts.map((product, i) => (
                // Same size as the grid below (basis matches its
                // grid-cols-1/2/3/4 breakpoints) and the same card shell —
                // bg-card, border, hover:shadow-lg, paw-print fallback —
                // just without the cart/wishlist buttons, which need
                // variant data this lighter carousel payload doesn't carry.
                <CarouselItem key={product.id} className="basis-full sm:basis-1/2 md:basis-1/3 lg:basis-1/4">
                  <Link
                    href={toProductUrl(product)}
                    onClick={() => track('PRODUCT_CLICK', { productId: product.id, metadata: { source: 'products-page-featured-carousel' } })}
                    className="block rounded-2xl overflow-hidden bg-card border border-border hover:shadow-lg transition-shadow duration-200"
                  >
                    <div className="relative aspect-square w-full bg-muted flex items-center justify-center overflow-hidden">
                      {product.image ? (
                        <>
                          <Image
                            src={product.image.url.replace(/^http:\/\//, 'https://')}
                            alt={product.image.alt || product.productName}
                            fill
                            className="object-cover"
                            sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, 25vw"
                            priority={i < 3}
                          />
                          <ProductImageWatermark size="sm" />
                        </>
                      ) : (
                        <PawPrint className="w-10 h-10 text-muted-foreground/40" />
                      )}
                    </div>
                    <div className="p-4">
                      <p className="font-bold text-sm md:text-base line-clamp-2">{product.productName}</p>
                      {product.price !== null && (
                        <p className="text-sm font-bold text-green-600 mt-1">
                          {currencySymbol} {product.price.toLocaleString()}
                        </p>
                      )}
                    </div>
                  </Link>
                </CarouselItem>
              ))}
            </CarouselContent>
            <CarouselPrevious className="hidden sm:flex -left-3 h-7 w-7" />
            <CarouselNext className="hidden sm:flex -right-3 h-7 w-7" />
          </Carousel>
        </div>
      )}

      {/* Default view: catalog split into category portions instead of one
          flat list of everything. Any search/filter switches to the classic
          grid below. */}
      {isPortionedView ? (
        <ProductPortions />
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {Array.from({ length: limit }).map((_, i) => (<ProductCardSkeleton key={i} />))}
        </div>
      ) : (
        <>
          <AnimatePresence mode="popLayout">
            <motion.div
              className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6"
              variants={gridVariants}
              initial="hidden"
              animate="show"
              exit="hidden"
              key={`${search}-${page}-${sortBy}-${sortOrder}-${categoryFilter}-${subCategoryFilter}-${subSubCategoryFilter}-${productTypeFilter}-${companyFilter}-${partnerFilter}-${appliedPriceRange.join('-')}`}
            >
              {products.map((product) => {
                const v = pickOneVariant(product)
                const discount = getActiveDiscount(product, v?.id)
                const originalPrice = v?.customerPrice || 0
                const discountedPrice = discount ? calculateDiscountedPrice(originalPrice, discount.percentage) : originalPrice
                // Purely visual — no badge/label, just makes the card read as
                // a little more special. Suppressed while the rail above is
                // already carrying that identity (one signal per viewport).
                const isSpotlighted = featuredRailMode !== 'scoped' && featuredCompanyId !== null && product.companyId === featuredCompanyId

                return (
                  <motion.div
                    key={product.id}
                    variants={cardVariants}
                    whileHover={{ scale: 1.015 }}
                    transition={{ type: 'spring', stiffness: 200, damping: 18 }}
                    onClick={() => navigateToProduct(product)}
                    className={cn(
                      // Same shell language as the homepage's product cards
                      // (ProductShowcaseCard in LandingPage.tsx) — plain
                      // border + bg-card + a shadow that only appears on
                      // hover, not the old always-on neumorphism shadow.
                      "cursor-pointer rounded-2xl overflow-hidden flex flex-col bg-card",
                      "hover:shadow-lg transition-shadow duration-200",
                      isSpotlighted ? "border-2 border-amber-400" : "border border-border"
                    )}
                  >
                    {/* Image area — bg-muted + a PawPrint fallback for no-image
                        products, same as the homepage cards, instead of the
                        image block just vanishing and leaving a shorter card. */}
                    <div className="relative aspect-square w-full bg-muted flex items-center justify-center overflow-hidden">
                      {product.image ? (
                        <>
                          <Image
                            src={product.image.url.replace(/^http:\/\//, 'https://')}
                            alt={product.image.alt || product.productName}
                            fill
                            className="object-cover"
                            sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, 33vw"
                            priority={false}
                            referrerPolicy="no-referrer"
                          />
                          <ProductImageWatermark size="sm" />
                        </>
                      ) : (
                        <PawPrint className="w-10 h-10 text-muted-foreground/40" />
                      )}
                      {/* Discount badge — no separate label for a spotlighted product,
                          that's the amber card border above, silently. */}
                      {discount && (
                        <div className="absolute top-3 left-3 z-10">
                          <span className="bg-red-500 text-white text-xs font-bold px-2 py-1 rounded-full shadow-lg">
                            {discount.percentage}% OFF
                          </span>
                        </div>
                      )}
                      <WishlistButton productId={product.id} />
                      <div className="absolute bottom-3 right-3 z-10 flex gap-2">
                        <QuickAddToCartButton
                          productId={product.id}
                          variantId={v?.id}
                        />
                        <QuickBuyNowButton
                          productId={product.id}
                          variantId={v?.id}
                        />
                      </div>
                    </div>

                    {/* Card body */}
                    <div className="p-4 flex flex-col flex-1 gap-2">
                      <h3 className="font-bold text-sm md:text-base line-clamp-2">{product.productName}</h3>
                      {(() => {
                        const raw = (product.genericName ?? '').trim()
                        const skip = new Set(['veterinary', 'miscellaneous', 'null', '', 'n/a', 'general'])
                        if (!raw || skip.has(raw.toLowerCase())) return null
                        const label = /\d/.test(raw) ? raw : 'see pack label'
                        return <p className="text-xs text-muted-foreground line-clamp-1">{label}</p>
                      })()}

                      {/* Single variant (cheapest) with discount */}
                      {v && v.customerPrice && v.customerPrice > 10 ? (
                        <div className="pt-1">
                          {discount ? (
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-2">
                                <span className="text-lg font-bold text-green-600 dark:text-green-400">
                                  {currencySymbol} {discountedPrice.toLocaleString()}
                                </span>
                                <span className="text-sm text-zinc-500 line-through">
                                  {currencySymbol} {originalPrice.toLocaleString()}
                                </span>
                              </div>
                              <Badge variant="outline" className="text-zinc-600 border-zinc-400/40 bg-white/60 dark:bg-zinc-900/60 w-fit">
                                {v.packingVolume || 'N/A'}
                              </Badge>
                            </div>
                          ) : (
                            <Badge variant="outline" className="text-green-700 border-green-600/40 bg-white/60 dark:bg-zinc-900/60">
                              {v.packingVolume || 'N/A'} – {currencySymbol} {v.customerPrice.toLocaleString()}
                            </Badge>
                          )}
                        </div>
                      ) : (
                        <div className="pt-1">
                          <Badge variant="outline" className="text-orange-600 border-orange-400/40 bg-orange-50/60 dark:bg-orange-900/20">
                            Get Quote
                          </Badge>
                        </div>
                      )}

                      <div className="mt-auto text-xs text-muted-foreground line-clamp-1 pt-1">
                        {product.company?.companyName}
                      </div>
                    </div>
                  </motion.div>
                )
              })}
            </motion.div>
          </AnimatePresence>

          {products.length === 0 && (
            <div className="text-center py-12">
              <p className="text-muted-foreground">No products found</p>
            </div>
          )}

          {totalPages > 1 && (
            <div className="mt-6 flex justify-center gap-2">
              <Button variant="outline" disabled={page === 1} onClick={() => handlePageChange(page - 1)}>Previous</Button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum
                if (totalPages <= 5) pageNum = i + 1
                else if (page <= 3) pageNum = i + 1
                else if (page >= totalPages - 2) pageNum = totalPages - 4 + i
                else pageNum = page - 2 + i
                return (
                  <Button
                    key={pageNum}
                    variant={pageNum === page ? 'default' : 'outline'}
                    onClick={() => handlePageChange(pageNum)}
                    className={pageNum === page ? 'bg-green-500 hover:bg-green-600' : ''}
                  >
                    {pageNum}
                  </Button>
                )
              })}
              <Button variant="outline" disabled={page === totalPages} onClick={() => handlePageChange(page + 1)}>Next</Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function ProductCardSkeleton() {
  return (
    <div className="rounded-2xl overflow-hidden bg-card border border-border p-0">
      <Skeleton className="aspect-square w-full" />
      <div className="p-4 space-y-2">
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <div className="flex justify-between">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-4 w-16" />
        </div>
        <Skeleton className="h-4 w-5/6" />
      </div>
    </div>
  )
}