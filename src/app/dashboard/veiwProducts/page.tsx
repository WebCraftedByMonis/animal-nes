'use client'

import { useState, useEffect, useCallback } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { formatDistanceToNow } from 'date-fns'
import Image from 'next/image'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Pencil, Trash2, Loader2, Link, Plus, X, Eye, Search, CheckSquare, Download } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { SuggestiveInput } from '@/components/shared/SuggestiveInput'
import { TagsInput } from '@/components/shared/TagsInput'
import { ComboboxSelect } from '@/components/shared/ComboboxSelect'
import { useCountry } from '@/contexts/CountryContext'
import { Checkbox } from '@/components/ui/checkbox'

interface ProductVariant {
  id?: number
  packingVolume: string
  companyPrice: number | null
  dealerPrice: number | null
  customerPrice: number
  inventory: number
}

interface ProductFaq {
  id?: number
  question: string
  answer: string
}

interface Product {
  id: number
  productName: string
  genericName: string | null
  productLink: string | null
  category: string
  categories: { category: string }[]
  subCategory: string
  subsubCategory: string
  productType: string
  companyId: number
  partnerId: number
  description: string | null
  dosage: string | null
  isFeatured: boolean
  isActive: boolean
  outofstock: boolean
  createdAt: string
  company: {
    companyName: string
  }
  partner: {
    partnerName: string
  }
  variants: ProductVariant[]
  image: {
    url: string
    alt: string
    publicId: string | null
  } | null
  pdf: {
    url: string
    publicId: string | null
  } | null
  metaTitle: string | null
  metaDescription: string | null
  focusKeyword: string | null
  schemaBrand: string | null
  sku: string | null
  gtin: string | null
  mpn: string | null
  faqs: ProductFaq[]
}

export default function ViewProductsPage() {
  const { country } = useCountry()
  const [products, setProducts] = useState<Product[]>([])
  const [search, setSearch] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [sortBy, setSortBy] = useState<'id' | 'productName'>('id')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')
  const [limit, setLimit] = useState(10)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [lastCreatedAt, setLastCreatedAt] = useState<string | null>(null)

  const [editId, setEditId] = useState<number | null>(null)
  const [editProductName, setEditProductName] = useState('')
  const [editGenericName, setEditGenericName] = useState('')
  const [editProductLink, setEditProductLink] = useState('')
  const [editCategory, setEditCategory] = useState('')
  const [editAdditionalCategories, setEditAdditionalCategories] = useState<string[]>([])
  const [editSubCategory, setEditSubCategory] = useState('')
  const [editSubsubCategory, setEditSubsubCategory] = useState('')
  const [editProductType, setEditProductType] = useState('')
  const [editCompanyId, setEditCompanyId] = useState('')
  const [editPartnerId, setEditPartnerId] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editDosage, setEditDosage] = useState('')
  const [editIsFeatured, setEditIsFeatured] = useState(false)
  const [editIsActive, setEditIsActive] = useState(false)
  const [editOutofstock, setEditOutofstock] = useState(false)
  const [editProductImage, setEditProductImage] = useState<File | null>(null)
  const [editProductImagePreview, setEditProductImagePreview] = useState<string | null>(null)
  const [editImageUrl, setEditImageUrl] = useState('')
  const [editProductPdf, setEditProductPdf] = useState<File | null>(null)
  const [editVariants, setEditVariants] = useState<ProductVariant[]>([])
  const [editMetaTitle, setEditMetaTitle] = useState('')
  const [editMetaDescription, setEditMetaDescription] = useState('')
  const [editFocusKeyword, setEditFocusKeyword] = useState('')
  const [editSchemaBrand, setEditSchemaBrand] = useState('')
  const [editSku, setEditSku] = useState('')
  const [editGtin, setEditGtin] = useState('')
  const [editMpn, setEditMpn] = useState('')
  const [editFaqs, setEditFaqs] = useState<ProductFaq[]>([])
  const [open, setOpen] = useState(false)

  const [isUpdating, setIsUpdating] = useState(false)
  const [isDeleting, setIsDeleting] = useState<number | null>(null)
  const [isBulkDeleting, setIsBulkDeleting] = useState(false)
  const [companies, setCompanies] = useState<{id: number, companyName: string}[]>([])
  const [partners, setPartners] = useState<{id: number, partnerName: string}[]>([])

  const [filterCompanyId, setFilterCompanyId] = useState('')
  const [filterPartnerId, setFilterPartnerId] = useState('')
  const [qualityFilter, setQualityFilter] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [isBulkDeactivating, setIsBulkDeactivating] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)

  const fetchProducts = useCallback(async () => {
    try {
      const params: any = { search, sortBy, sortOrder, page, limit, includeVariants: true, country }
      if (minPrice) params.minPrice = parseFloat(minPrice)
      if (maxPrice) params.maxPrice = parseFloat(maxPrice)
      if (filterCompanyId) params.companyId = parseInt(filterCompanyId)
      if (filterPartnerId) params.partnerId = parseInt(filterPartnerId)
      if (qualityFilter === 'noPrice') params.noPrice = true
      if (qualityFilter === 'noImage') params.noImage = true
      if (qualityFilter === 'noDescription') params.noDescription = true

      const { data } = await axios.get('/api/product', {
        params,
      })

      setProducts(data.data)
      setTotal(data.total)
      setLastCreatedAt(data.lastSubmittedAt)
      setSelectedIds(new Set())
    } catch (error) {
      console.log(error)
      toast.error('Failed to fetch products')
    }
  }, [search, sortBy, sortOrder, page, limit, minPrice, maxPrice, country, filterCompanyId, filterPartnerId, qualityFilter])

  const fetchCompaniesAndPartners = useCallback(async () => {
    try {
      const [companiesRes, partnersRes] = await Promise.all([
        axios.get(`/api/company?limit=all&country=${country}`),
        axios.get(`/api/partner?limit=all&country=${country}`)
      ])
      setCompanies(companiesRes.data.data || [])
      setPartners(partnersRes.data.data || [])
    } catch (error) {
      console.error('Failed to fetch companies or partners', error)
    }
  }, [country])

  useEffect(() => {
    fetchProducts()
    fetchCompaniesAndPartners()
  }, [fetchProducts, fetchCompaniesAndPartners])

  const handleUpdate = async () => {
    if (!editId) return

    setIsUpdating(true)
    try {
      const formData = new FormData()
      
      // Add all the regular fields
      formData.append('productName', editProductName)
      if (editGenericName) formData.append('genericName', editGenericName)
      if (editProductLink) formData.append('productLink', editProductLink)
      formData.append('category', editCategory)
      formData.append('additionalCategoriesProvided', 'true')
      editAdditionalCategories.forEach((cat) => formData.append('additionalCategories', cat))
      formData.append('subCategory', editSubCategory)
      formData.append('subsubCategory', editSubsubCategory)
      formData.append('productType', editProductType)
      formData.append('companyId', editCompanyId.toString())
      formData.append('partnerId', editPartnerId.toString())
      if (editDescription) formData.append('description', editDescription)
      if (editDosage) formData.append('dosage', editDosage)
      formData.append('isFeatured', String(editIsFeatured))
      formData.append('isActive', String(editIsActive))
      formData.append('outofstock', String(editOutofstock))

      // SEO & Schema fields
      if (editMetaTitle) formData.append('metaTitle', editMetaTitle)
      if (editMetaDescription) formData.append('metaDescription', editMetaDescription)
      if (editFocusKeyword) formData.append('focusKeyword', editFocusKeyword)
      if (editSchemaBrand) formData.append('schemaBrand', editSchemaBrand)
      if (editSku) formData.append('sku', editSku)
      if (editGtin) formData.append('gtin', editGtin)
      if (editMpn) formData.append('mpn', editMpn)

      formData.append('faqsProvided', 'true')
      editFaqs
        .filter((faq) => faq.question.trim() && faq.answer.trim())
        .forEach((faq, i) => {
          formData.append(`faqs[${i}][question]`, faq.question.trim())
          formData.append(`faqs[${i}][answer]`, faq.answer.trim())
        })

      // Add variants properly
      editVariants.forEach((variant, i) => {
        formData.append(`variants[${i}][packingVolume]`, variant.packingVolume)
        if (variant.companyPrice !== null && variant.companyPrice !== undefined) {
          formData.append(`variants[${i}][companyPrice]`, variant.companyPrice.toString())
        }
        if (variant.dealerPrice !== null && variant.dealerPrice !== undefined) {
          formData.append(`variants[${i}][dealerPrice]`, variant.dealerPrice.toString())
        }
        formData.append(`variants[${i}][customerPrice]`, variant.customerPrice.toString())
        formData.append(`variants[${i}][inventory]`, variant.inventory.toString())
      })
      
      // Add files if they exist
      if (editProductImage) {
        formData.append('image', editProductImage)
      }
      if (editImageUrl) {
        formData.append('imageUrl', editImageUrl)
      }
      if (editProductPdf) {
        formData.append('pdf', editProductPdf)
      }

      const response = await axios.put(`/api/product?id=${editId}`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      })

      toast.success('Product updated')
      setOpen(false)
      fetchProducts()
    } catch (error) {
      console.error('Update error:', error)
      if (axios.isAxiosError(error) && error.response) {
        console.error('Error response:', error.response.data)
        toast.error(error.response.data.error || 'Failed to update product')
      } else {
        toast.error('Failed to update product')
      }
    } finally {
      setIsUpdating(false)
    }
  }

  const handleDelete = async (id: number) => {
    setIsDeleting(id)
    try {
      await axios.delete('/api/product', { params: { id } })
      toast.success('Product deleted')
      fetchProducts()
    } catch {
      toast.error('Failed to delete product')
    } finally {
      setIsDeleting(null)
    }
  }

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return
    if (!confirm(`Delete ${selectedIds.size} selected product(s)?`)) return

    setIsBulkDeleting(true)
    try {
      await axios.delete('/api/product', { params: { ids: Array.from(selectedIds).join(',') } })
      toast.success(`${selectedIds.size} products deleted`)
      setSelectedIds(new Set())
      fetchProducts()
    } catch {
      toast.error('Failed to delete selected products')
    } finally {
      setIsBulkDeleting(false)
    }
  }

  const handleBulkDeactivate = async () => {
    if (selectedIds.size === 0) return
    if (!confirm(`Deactivate ${selectedIds.size} selected product(s)? They will be hidden from the site and GMC feed but can be reactivated later.`)) return

    setIsBulkDeactivating(true)
    try {
      await axios.patch('/api/product/bulk', { ids: Array.from(selectedIds), isActive: false })
      toast.success(`${selectedIds.size} products deactivated`)
      setSelectedIds(new Set())
      fetchProducts()
    } catch {
      toast.error('Failed to deactivate selected products')
    } finally {
      setIsBulkDeactivating(false)
    }
  }

  const handleDownload = async () => {
    setIsDownloading(true)
    try {
      const params = new URLSearchParams()
      if (filterCompanyId) params.set('companyId', filterCompanyId)
      if (filterPartnerId) params.set('partnerId', filterPartnerId)
      if (search) params.set('search', search)
      if (country) params.set('country', country)
      if (qualityFilter) params.set('qualityFilter', qualityFilter)

      const response = await axios.get(`/api/product/export?${params.toString()}`, {
        responseType: 'blob',
      })

      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      const disposition = response.headers['content-disposition']
      const fileName = disposition
        ? disposition.split('filename=')[1]?.replace(/"/g, '')
        : 'products.xlsx'
      link.setAttribute('download', fileName)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      toast.success('Download started')
    } catch {
      toast.error('Failed to download products')
    } finally {
      setIsDownloading(false)
    }
  }

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (selectedIds.size === products.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(products.map(p => p.id)))
    }
  }

  const handleSortChange = (value: string) => {
    const [sortBy, sortOrder] = value.split('-')
    setSortBy(sortBy as 'id' | 'productName')
    setSortOrder(sortOrder as 'asc' | 'desc')
  }

  const handleSearch = () => {
    setSearch(searchTerm)
    setPage(1) // Reset to first page when searching
  }

  const handlePriceFilter = () => {
    setPage(1) // Reset to first page when filtering
    fetchProducts()
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch()
    }
  }

  const handleAddVariant = () => {
    setEditVariants([...editVariants, {
      packingVolume: '',
      companyPrice: null,
      dealerPrice: null,
      customerPrice: 0,
      inventory: 0
    }])
  }

  const handleRemoveVariant = (index: number) => {
    setEditVariants(editVariants.filter((_, i) => i !== index))
  }

  const handleVariantChange = (index: number, field: keyof ProductVariant, value: string | number | null) => {
    const newVariants = [...editVariants]
    newVariants[index] = { ...newVariants[index], [field]: value }
    setEditVariants(newVariants)
  }

  const handleAddFaq = () => {
    setEditFaqs([...editFaqs, { question: '', answer: '' }])
  }

  const handleRemoveFaq = (index: number) => {
    setEditFaqs(editFaqs.filter((_, i) => i !== index))
  }

  const handleFaqChange = (index: number, field: keyof ProductFaq, value: string) => {
    const newFaqs = [...editFaqs]
    newFaqs[index] = { ...newFaqs[index], [field]: value }
    setEditFaqs(newFaqs)
  }

  const totalPages = Math.ceil(total / limit)

  return (
    <div className="p-6 space-y-6 w-full max-w-7xl mx-auto">
      <h1 className="text-2xl font-bold text-center text-green-500">Products</h1>

    <div className="flex flex-col gap-3 flex-wrap">
  {/* Row 1: Search + Price Filter */}
  <div className="flex flex-col sm:flex-row gap-2 flex-wrap">
    <div className="flex gap-1 w-full sm:w-auto">
      <Input
        placeholder="Search products..."
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        onKeyPress={handleKeyPress}
        className="focus:ring-green-500 w-full"
      />
      <Button
        onClick={handleSearch}
        size="sm"
        className="bg-green-500 hover:bg-green-600 px-3"
      >
        <Search className="h-4 w-4" />
      </Button>
    </div>
    <div className="flex gap-1 w-full sm:w-auto">
      <Input
        type="number"
        placeholder="Min price"
        value={minPrice}
        onChange={(e) => setMinPrice(e.target.value)}
        className="focus:ring-green-500 w-full sm:w-[120px]"
      />
      <Input
        type="number"
        placeholder="Max price"
        value={maxPrice}
        onChange={(e) => setMaxPrice(e.target.value)}
        className="focus:ring-green-500 w-full sm:w-[120px]"
      />
      <Button
        onClick={handlePriceFilter}
        size="sm"
        className="bg-blue-500 hover:bg-blue-600 px-3"
      >
        Filter
      </Button>
    </div>
  </div>

  {/* Row 2: Company + Partner filters + Sort + Limit */}
  <div className="flex flex-col sm:flex-row gap-2 flex-wrap items-center">
    <div className="w-full sm:w-[220px]">
      <ComboboxSelect
        options={[{ id: 0, label: 'All Companies' }, ...companies.map(c => ({ id: c.id, label: c.companyName }))]}
        value={filterCompanyId}
        onChange={(v) => { setFilterCompanyId(v === '0' ? '' : v); setPage(1) }}
        placeholder="Filter by company"
      />
    </div>
    <div className="w-full sm:w-[220px]">
      <ComboboxSelect
        options={[{ id: 0, label: 'All Partners' }, ...partners.map(p => ({ id: p.id, label: p.partnerName }))]}
        value={filterPartnerId}
        onChange={(v) => { setFilterPartnerId(v === '0' ? '' : v); setPage(1) }}
        placeholder="Filter by partner"
      />
    </div>
    <Select value={`${sortBy}-${sortOrder}`} onValueChange={handleSortChange}>
      <SelectTrigger className="w-full sm:w-[180px]">
        <SelectValue placeholder="Sort by" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="id-asc">ID (Asc)</SelectItem>
        <SelectItem value="id-desc">ID (Desc)</SelectItem>
        <SelectItem value="productName-asc">Name (A-Z)</SelectItem>
        <SelectItem value="productName-desc">Name (Z-A)</SelectItem>
      </SelectContent>
    </Select>
    <Select value={qualityFilter || 'all'} onValueChange={(v) => { setQualityFilter(v === 'all' ? '' : v); setPage(1) }}>
      <SelectTrigger className="w-full sm:w-[200px]">
        <SelectValue placeholder="Quality issues" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All products</SelectItem>
        <SelectItem value="noPrice">⚠ Missing price</SelectItem>
        <SelectItem value="noImage">⚠ Missing image</SelectItem>
        <SelectItem value="noDescription">⚠ Missing description</SelectItem>
      </SelectContent>
    </Select>
    <div className="flex items-center gap-1">
      <span>Show</span>
      <Select value={String(limit)} onValueChange={(v) => setLimit(Number(v))}>
        <SelectTrigger className="w-[80px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {[10, 25, 50, 100].map((n) => (
            <SelectItem key={n} value={String(n)}>{n}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span>entries</span>
    </div>
    <div className="ml-auto flex gap-2">
      <Button
        size="sm"
        variant="outline"
        onClick={handleDownload}
        disabled={isDownloading}
        className="border-green-400 text-green-600 hover:bg-green-50"
      >
        {isDownloading ? (
          <Loader2 className="h-4 w-4 animate-spin mr-1" />
        ) : (
          <Download className="h-4 w-4 mr-1" />
        )}
        Download{filterCompanyId || filterPartnerId ? ' (Filtered)' : ' All'}
      </Button>
      {selectedIds.size > 0 && (
        <>
          <Button
            size="sm"
            variant="outline"
            onClick={handleBulkDeactivate}
            disabled={isBulkDeactivating}
            className="border-orange-400 text-orange-600 hover:bg-orange-50"
          >
            {isBulkDeactivating ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1" />
            ) : (
              <CheckSquare className="h-4 w-4 mr-1" />
            )}
            Deactivate ({selectedIds.size})
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={handleBulkDelete}
            disabled={isBulkDeleting}
          >
            {isBulkDeleting ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1" />
            ) : (
              <Trash2 className="h-4 w-4 mr-1" />
            )}
            Delete ({selectedIds.size})
          </Button>
        </>
      )}
    </div>
  </div>
</div>


      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[40px]">
                <Checkbox
                  checked={products.length > 0 && selectedIds.size === products.length}
                  onCheckedChange={toggleSelectAll}
                />
              </TableHead>
              <TableHead className="w-[50px]">ID</TableHead>
              <TableHead className="w-[80px]">Image</TableHead>
              <TableHead>Product Name</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Partner</TableHead>
              <TableHead>Variants</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead>Focus Keyword</TableHead>
              <TableHead>Meta Title</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.map((product) => (
              <TableRow key={product.id} className={selectedIds.has(product.id) ? 'bg-muted/50' : ''}>
                <TableCell>
                  <Checkbox
                    checked={selectedIds.has(product.id)}
                    onCheckedChange={() => toggleSelect(product.id)}
                  />
                </TableCell>
                <TableCell className="font-medium">{product.id}</TableCell>
                <TableCell>
                  {product.image ? (
                    <div className="relative w-16 h-16">
                      <Image
                        src={product.image.url}
                        alt={product.image.alt}
                        fill
                        className="rounded object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-16 h-16 bg-gray-200 rounded flex items-center justify-center text-xs text-gray-500">
                      No image
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  <div>
                    <p className="font-medium">{product.productName}</p>
                    {product.genericName && (
                      <p className="text-sm text-muted-foreground">{product.genericName}</p>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="text-sm">
                    <p>{product.category}</p>
                    <p className="text-muted-foreground">{product.subCategory}</p>
                  </div>
                </TableCell>
                <TableCell>{product.company?.companyName}</TableCell>
                <TableCell>{product.partner?.partnerName}</TableCell>
                <TableCell>
                  <div className="space-y-1">
                    {product.variants && product.variants.length > 0 ? (
                      product.variants.map((variant, index) => (
                        <div key={variant.id || index} className="text-sm">
                          <span className="font-medium">{variant.packingVolume}</span>
                          <span className="text-muted-foreground ml-2">
                            PKR {variant.customerPrice} | Stock: {variant.inventory}
                          </span>
                        </div>
                      ))
                    ) : (
                      <span className="text-sm text-muted-foreground">No variants</span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    <Badge variant={product.isActive ? 'default' : 'destructive'} className={product.isActive ? 'bg-green-500' : ''}>
                      {product.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                    <Badge variant={!product.outofstock ? 'default' : 'destructive'} className={!product.outofstock ? 'bg-green-500' : ''}>
                      {!product.outofstock ? 'In stock' : 'Out of stock'}
                    </Badge>
                    {product.isFeatured && (
                      <Badge className="bg-blue-500">Featured</Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground max-w-[100px] truncate" title={product.sku || ''}>
                  {product.sku || <span className="text-gray-400">—</span>}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground max-w-[120px] truncate" title={product.focusKeyword || ''}>
                  {product.focusKeyword || <span className="text-gray-400">—</span>}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground max-w-[150px] truncate" title={product.metaTitle || ''}>
                  {product.metaTitle || <span className="text-gray-400">—</span>}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {formatDistanceToNow(new Date(product.createdAt))} ago
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex gap-2 justify-end">
                    {product.productLink && (
                      <Button size="sm" variant="ghost" asChild>
                        <a href={product.productLink} target="_blank" rel="noopener noreferrer">
                          <Link className="h-4 w-4" />
                        </a>
                      </Button>
                    )}
                    {product.pdf && (
                      <Button size="sm" variant="ghost" asChild>
                        <a href={product.pdf.url} target="_blank" rel="noopener noreferrer">
                          <Eye className="h-4 w-4" />
                        </a>
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditId(product.id)
                        setEditProductName(product.productName)
                        setEditGenericName(product.genericName || '')
                        setEditProductLink(product.productLink || '')
                        setEditCategory(product.category)
                        setEditAdditionalCategories(product.categories.map(c => c.category))
                        setEditSubCategory(product.subCategory)
                        setEditSubsubCategory(product.subsubCategory)
                        setEditProductType(product.productType)
                        setEditCompanyId(product.companyId.toString())
                        setEditPartnerId(product.partnerId.toString())
                        setEditDescription(product.description || '')
                        setEditDosage(product.dosage || '')
                        setEditIsFeatured(product.isFeatured)
                        setEditIsActive(product.isActive)
                        setEditOutofstock(product.outofstock)
                        setEditProductImagePreview(product.image?.url || null)
                        setEditImageUrl(product.image?.url || '')
                        setEditVariants(product.variants.map(v => ({
                          id: v.id,
                          packingVolume: v.packingVolume,
                          companyPrice: v.companyPrice,
                          dealerPrice: v.dealerPrice,
                          customerPrice: v.customerPrice,
                          inventory: v.inventory
                        })))
                        setEditMetaTitle(product.metaTitle || '')
                        setEditMetaDescription(product.metaDescription || '')
                        setEditFocusKeyword(product.focusKeyword || '')
                        setEditSchemaBrand(product.schemaBrand || '')
                        setEditSku(product.sku || '')
                        setEditGtin(product.gtin || '')
                        setEditMpn(product.mpn || '')
                        setEditFaqs((product.faqs || []).map(f => ({ id: f.id, question: f.question, answer: f.answer })))
                        setEditProductImage(null)
                        setEditProductPdf(null)
                        setOpen(true)
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleDelete(product.id)}
                      disabled={isDeleting === product.id}
                    >
                      {isDeleting === product.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
   <div className="flex flex-col md:flex-row justify-between items-center gap-4 mt-4">
  <p className="text-sm text-muted-foreground">
    Total entries: {total} | Page {page} of {totalPages}
  </p>

  <div className="flex items-center gap-2 flex-wrap">
    <Button size="sm" variant="outline" onClick={() => setPage(1)} disabled={page === 1}>First</Button>
    <Button size="sm" variant="outline" onClick={() => setPage(page - 1)} disabled={page === 1}>Previous</Button>
    
    {[...Array(totalPages)].slice(Math.max(0, page - 2), page + 1).map((_, i) => {
      const pageNum = i + Math.max(1, page - 2)
      return (
        <Button
          key={pageNum}
          size="sm"
          variant={page === pageNum ? "default" : "outline"}
          onClick={() => setPage(pageNum)}
        >
          {pageNum}
        </Button>
      )
    })}
    
    <Button size="sm" variant="outline" onClick={() => setPage(page + 1)} disabled={page === totalPages}>Next</Button>
    <Button size="sm" variant="outline" onClick={() => setPage(totalPages)} disabled={page === totalPages}>Last</Button>
  </div>
</div>


      <Dialog open={open} onOpenChange={(newOpen) => {
  setOpen(newOpen)
  if (!newOpen) {
    setEditProductImage(null)
    setEditProductPdf(null)
    setEditProductImagePreview(null)
    setEditImageUrl('')
    setEditAdditionalCategories([])
  }
}}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Product</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <Label>Product Name*</Label>
                <Input 
                  value={editProductName} 
                  onChange={(e) => setEditProductName(e.target.value)} 
                  placeholder="Enter product name"
                />
              </div>
              <div>
                <Label>Generic Name</Label>
                <Input 
                  value={editGenericName} 
                  onChange={(e) => setEditGenericName(e.target.value)} 
                  placeholder="Enter generic name"
                />
              </div>
              <div>
                <Label>Product Link</Label>
                <Input 
                  value={editProductLink} 
                  onChange={(e) => setEditProductLink(e.target.value)} 
                  placeholder="Enter product link"
                />
              </div>
              <div>
                <Label>Category*</Label>
                <SuggestiveInput
                  suggestions={[
                    "Veterinary",
                    "Poultry",
                    "Pets",
                    "Equine",
                    "Livestock Feed",
                    "Poultry Feed",
                    "Instruments & Equipment",
                    "Fisheries & Aquaculture",
                    "Vaccination Services / Kits",
                    "Herbal / Organic Products",
                  ]}
                  value={editCategory}
                  onChange={(v) => setEditCategory(v)}
                  placeholder="Enter category"
                />
              </div>

              <div>
                <Label>Additional Categories <span className="text-muted-foreground font-normal">(optional)</span></Label>
                <TagsInput
                  suggestions={[
                    "Veterinary",
                    "Poultry",
                    "Pets",
                    "Equine",
                    "Livestock Feed",
                    "Poultry Feed",
                    "Instruments & Equipment",
                    "Fisheries & Aquaculture",
                    "Vaccination Services / Kits",
                    "Herbal / Organic Products",
                  ]}
                  value={editAdditionalCategories}
                  onChange={setEditAdditionalCategories}
                  placeholder="Type a category and press Enter"
                />
                <p className="text-xs text-muted-foreground mt-1">Also shows this product on these category pages.</p>
              </div>

              <div>
                <Label>Sub-Category*</Label>
                <SuggestiveInput
                  suggestions={[
                    "Antiparasitics",
                    "Antibiotics & Antibacterials",
                    "Vaccines & Immunologicals",
                    "Nutritional Supplements",
                    "Growth Promoters",
                    "Coccidiostats",
                    "Pain Management / NSAIDs",
                    "Reproductive Health / Hormones",
                    "Liver & Kidney Tonics",
                    "Respiratory Health / Expectorants",
                  ]}
                  value={editSubCategory}
                  onChange={(v) => setEditSubCategory(v)}
                  placeholder="Enter sub-category"
                />
              </div>

              <div>
                <Label>Sub-Sub-Category*</Label>
                <SuggestiveInput
                  suggestions={[
                    "Endoparasiticides (e.g., dewormers)",
                    "Ectoparasiticides (e.g., tick/flea/mite treatment)",
                    "Broad-Spectrum Dewormers",
                    "Multivitamins & Trace Elements",
                    "Electrolytes & Hydration Solutions",
                    "Mineral Mixtures / Salt Licks",
                    "Probiotics & Enzymes",
                    "Calcium / Phosphorus Supplements",
                    "Immuno-Stimulants",
                    "Hepato-Renal Protectants",
                  ]}
                  value={editSubsubCategory}
                  onChange={(v) => setEditSubsubCategory(v)}
                  placeholder="Enter sub-sub-category"
                />
              </div>

              <div>
                <Label>Product Type*</Label>
                <SuggestiveInput
                  suggestions={[
                    "Injection (IV, IM, SC)",
                    "Tablet / Bolus / Pill",
                    "Oral Powder / Sachet",
                    "Oral Suspension / Syrup",
                    "Spray / Aerosol",
                    "Oral Solution / Drops",
                    "Topical Application / Pour-on / Spot-on",
                    "Premix (for feed inclusion)",
                    "Intrauterine / Intra-mammary",
                    "Transdermal Patch / Ointment / Cream"
                  ]}
                  value={editProductType}
                  onChange={(v) => setEditProductType(v)}
                  placeholder="Enter product type"
                />
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <Label>Company*</Label>
                <ComboboxSelect
                  options={companies.map((company) => ({
                    id: company.id,
                    label: company.companyName,
                  }))}
                  value={editCompanyId}
                  onChange={setEditCompanyId}
                  placeholder="Select company"
                />
              </div>

              <div>
                <Label>Partner*</Label>
                <ComboboxSelect
                  options={partners.map((partner) => ({
                    id: partner.id,
                    label: partner.partnerName,
                  }))}
                  value={editPartnerId}
                  onChange={setEditPartnerId}
                  placeholder="Select partner"
                />
              </div>

              <div className="flex items-center gap-4">
                <div className="flex items-center space-x-2">
                  <Label>Featured</Label>
                  <Switch 
                    checked={editIsFeatured} 
                    onCheckedChange={setEditIsFeatured} 
                  />
                </div>
                <div className="flex items-center space-x-2">
                  <Label>Active</Label>
                  <Switch 
                    checked={editIsActive} 
                    onCheckedChange={setEditIsActive} 
                  />
                </div>
                <div className="flex items-center space-x-2">
                  <Label>Out of Stock</Label>
                  <Switch 
                    checked={editOutofstock} 
                    onCheckedChange={setEditOutofstock} 
                  />
                </div>
              </div>
            </div>
            
            <div className="md:col-span-2 space-y-4">
              <div>
                <Label>Description</Label>
                <Textarea 
                  value={editDescription} 
                  onChange={(e) => setEditDescription(e.target.value)} 
                  placeholder="Enter product description"
                  rows={3}
                />
              </div>
              <div>
                <Label>Dosage</Label>
                <Textarea 
                  value={editDosage} 
                  onChange={(e) => setEditDosage(e.target.value)} 
                  placeholder="Enter dosage information"
                  rows={2}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label>Variants</Label>
                  <Button type="button" variant="outline" size="sm" onClick={handleAddVariant}>
                    <Plus className="h-4 w-4 mr-1" /> Add Variant
                  </Button>
                </div>
                <div className="space-y-4">
                  {editVariants.map((variant, index) => (
                    <div key={index} className="p-4 border rounded-lg space-y-3">
                      <div className="flex justify-between items-center">
                        <h4 className="font-medium">Variant {index + 1}</h4>
                        {editVariants.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemoveVariant(index)}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label>Packing Volume*</Label>
                          <Input
                            placeholder="e.g., 500ml, 1L"
                            value={variant.packingVolume}
                            onChange={(e) => handleVariantChange(index, 'packingVolume', e.target.value)}
                          />
                        </div>
                        <div>
                          <Label>Our Price*</Label>
                          <Input
                            type="number"
                            placeholder="Our price"
                            value={variant.customerPrice}
                            onChange={(e) => handleVariantChange(index, 'customerPrice', Number(e.target.value))}
                          />
                        </div>
                        <div>
                          <Label>Retail Price</Label>
                          <Input
                            type="number"
                            placeholder="Retail Price"
                            value={variant.companyPrice || ''}
                            onChange={(e) => handleVariantChange(index, 'companyPrice', e.target.value ? Number(e.target.value) : null)}
                          />
                        </div>
                        <div>
                          <Label>Purchase Price</Label>
                          <Input
                            type="number"
                            placeholder="Purchase price"
                            value={variant.dealerPrice || ''}
                            onChange={(e) => handleVariantChange(index, 'dealerPrice', e.target.value ? Number(e.target.value) : null)}
                          />
                        </div>
                        <div>
                          <Label>Inventory*</Label>
                          <Input
                            type="number"
                            placeholder="Stock quantity"
                            value={variant.inventory}
                            onChange={(e) => handleVariantChange(index, 'inventory', Number(e.target.value))}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                  {editVariants.length === 0 && (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      No variants added. Click "Add Variant" to create one.
                    </p>
                  )}
                </div>
              </div>
              
              <div className="border rounded-lg p-4 space-y-4">
                <Label className="text-base font-semibold">SEO &amp; Schema (for Google)</Label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label>Focus Keyword</Label>
                    <Input value={editFocusKeyword} onChange={(e) => setEditFocusKeyword(e.target.value)} placeholder="e.g. iodine supplement for cattle" />
                  </div>
                  <div>
                    <Label>SEO Title</Label>
                    <Input value={editMetaTitle} onChange={(e) => setEditMetaTitle(e.target.value)} placeholder="Leave blank to auto-generate" maxLength={70} />
                  </div>
                  <div className="md:col-span-2">
                    <Label>Meta Description</Label>
                    <Textarea value={editMetaDescription} onChange={(e) => setEditMetaDescription(e.target.value)} rows={2} placeholder="Leave blank to auto-generate from the description" maxLength={200} />
                  </div>
                  <div>
                    <Label>Brand Name <span className="text-muted-foreground font-normal">(for schema)</span></Label>
                    <Input value={editSchemaBrand} onChange={(e) => setEditSchemaBrand(e.target.value)} placeholder="Leave blank to use the company" />
                  </div>
                  <div>
                    <Label>SKU</Label>
                    <Input value={editSku} onChange={(e) => setEditSku(e.target.value)} placeholder="e.g. CC-D3K2-001" />
                  </div>
                  <div>
                    <Label>GTIN / Barcode</Label>
                    <Input value={editGtin} onChange={(e) => setEditGtin(e.target.value)} placeholder="8, 12, 13 or 14-digit barcode" />
                  </div>
                  <div>
                    <Label>MPN <span className="text-muted-foreground font-normal">(alternative to GTIN)</span></Label>
                    <Input value={editMpn} onChange={(e) => setEditMpn(e.target.value)} placeholder="Manufacturer part number" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Label>Frequently Asked Questions <span className="text-muted-foreground font-normal">(powers FAQ rich results)</span></Label>
                    <Button type="button" variant="outline" size="sm" onClick={handleAddFaq}>
                      <Plus className="h-4 w-4 mr-1" /> Add FAQ
                    </Button>
                  </div>
                  <div className="space-y-3">
                    {editFaqs.map((faq, index) => (
                      <div key={index} className="p-3 border rounded-lg space-y-2">
                        <div className="flex justify-between items-center">
                          <h4 className="text-sm font-medium">FAQ {index + 1}</h4>
                          <Button type="button" variant="ghost" size="sm" onClick={() => handleRemoveFaq(index)}>
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                        <Input
                          placeholder="Question"
                          value={faq.question}
                          onChange={(e) => handleFaqChange(index, 'question', e.target.value)}
                        />
                        <Textarea
                          placeholder="Answer"
                          rows={2}
                          value={faq.answer}
                          onChange={(e) => handleFaqChange(index, 'answer', e.target.value)}
                        />
                      </div>
                    ))}
                    {editFaqs.length === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-2">
                        No FAQs yet — the product page shows the site-wide default FAQ instead.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <Label>Image URL</Label>
                <Input
                  value={editImageUrl}
                  onChange={(e) => {
                    setEditImageUrl(e.target.value)
                    setEditProductImagePreview(e.target.value || null)
                  }}
                  placeholder="Enter image URL (or upload a file below)"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label>Product Image (Upload to replace)</Label>
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null
                      setEditProductImage(file)
                      if (file) {
                        setEditProductImagePreview(URL.createObjectURL(file))
                        setEditImageUrl('')
                      }
                    }}
                  />
                  {editProductImagePreview && (
                    <div className="mt-2 relative aspect-square w-32">
                      <Image
                        src={editProductImagePreview}
                        alt="Preview"
                        fill
                        className="rounded object-cover"
                      />
                    </div>
                  )}
                </div>
                <div>
                  <Label>Product PDF</Label>
                  <Input 
                    type="file" 
                    accept=".pdf" 
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null
                      setEditProductPdf(file)
                    }} 
                  />
                </div>
              </div>
            </div>
          </div>
          <DialogFooter className="mt-4">
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={isUpdating}>Cancel</Button>
            <Button className="bg-green-500 hover:bg-green-600" onClick={handleUpdate} disabled={isUpdating}>
              {isUpdating ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Updating...</>) : 'Update'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}