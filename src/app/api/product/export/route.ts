import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { validateAdminSession } from '@/lib/auth/admin-auth'
import * as XLSX from 'xlsx'

export const runtime = 'nodejs'
export const maxDuration = 120

async function requireAdmin() {
  const cookieStore = await cookies()
  const token = cookieStore.get('admin-token')?.value
  if (!token) return null
  return validateAdminSession(token)
}

function toIso(value: Date | null | undefined) {
  return value ? value.toISOString() : null
}

const EXCEL_MAX_CELL_LENGTH = 32767

function truncateForExcel(value: unknown): unknown {
  if (typeof value === 'string' && value.length > EXCEL_MAX_CELL_LENGTH) {
    return value.slice(0, EXCEL_MAX_CELL_LENGTH)
  }
  return value
}

function sanitizeRow(row: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) {
    sanitized[key] = truncateForExcel(value)
  }
  return sanitized
}

export async function GET(request: NextRequest) {
  const admin = await requireAdmin()
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const companyId = searchParams.get('companyId') ? parseInt(searchParams.get('companyId')!) : undefined
  const partnerId = searchParams.get('partnerId') ? parseInt(searchParams.get('partnerId')!) : undefined
  const search = searchParams.get('search') || ''
  const country = searchParams.get('country') || ''
  const qualityFilter = searchParams.get('qualityFilter') || ''

  const where: any = {}

  if (companyId) where.companyId = companyId
  if (partnerId) where.partnerId = partnerId

  if (country && country !== 'all') {
    where.company = { country }
  }

  if (search) {
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : []),
      {
        OR: [
          { productName: { contains: search } },
          { genericName: { contains: search } },
          { description: { contains: search } },
        ],
      },
    ]
  }

  if (qualityFilter === 'noPrice') {
    where.variants = { none: { customerPrice: { not: null } } }
  }
  if (qualityFilter === 'noImage') {
    where.image = { is: null }
  }
  if (qualityFilter === 'noDescription') {
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : []),
      { OR: [{ description: null }, { description: '' }] },
    ]
  }

  const products = await prisma.product.findMany({
    where,
    include: {
      company: { select: { id: true, companyName: true } },
      partner: { select: { id: true, partnerName: true } },
      variants: { orderBy: { id: 'asc' } },
      image: true,
      pdf: true,
      categories: true,
      faqs: { orderBy: { order: 'asc' } },
    },
    orderBy: { id: 'asc' },
  })

  const rows = products.flatMap((product) => {
    const faqsText = product.faqs
      .map((f, i) => `Q${i + 1}: ${f.question}\nA${i + 1}: ${f.answer}`)
      .join('\n\n')

    const base = {
      ProductID: product.id,
      ProductName: product.productName,
      GenericName: product.genericName,
      Category: product.category,
      AdditionalCategories: product.categories.map((c) => c.category).join(', '),
      SubCategory: product.subCategory,
      SubSubCategory: product.subsubCategory,
      ProductType: product.productType,
      CompanyID: product.companyId,
      CompanyName: product.company?.companyName ?? null,
      PartnerID: product.partnerId,
      PartnerName: product.partner?.partnerName ?? null,
      Description: product.description,
      ProductLink: product.productLink,
      Dosage: product.dosage,
      OutOfStock: product.outofstock ? 'Yes' : 'No',
      IsFeatured: product.isFeatured ? 'Yes' : 'No',
      IsActive: product.isActive ? 'Yes' : 'No',
      ApprovalStatus: product.approvalStatus,
      SubmittedByRole: product.submittedByRole,
      RejectionReason: product.rejectionReason,
      // SEO & Schema fields
      MetaTitle: product.metaTitle,
      MetaDescription: product.metaDescription,
      FocusKeyword: product.focusKeyword,
      SchemaBrand: product.schemaBrand,
      SKU: product.sku,
      GTIN: product.gtin,
      MPN: product.mpn,
      FAQs: faqsText || null,
      // Image
      ImageURL: product.image?.url ?? null,
      ImageAlt: product.image?.alt ?? null,
      // PDF
      PdfURL: product.pdf?.url ?? null,
      // Timestamps
      CreatedAt: toIso(product.createdAt),
      UpdatedAt: toIso(product.updatedAt),
    }

    if (product.variants.length === 0) {
      return [sanitizeRow({
        ...base,
        VariantID: null,
        PackingVolume: null,
        RetailPrice: null,
        PurchasePrice: null,
        OurPrice: null,
        Inventory: null,
      })]
    }

    return product.variants.map((v) =>
      sanitizeRow({
        ...base,
        VariantID: v.id,
        PackingVolume: v.packingVolume,
        RetailPrice: v.companyPrice,
        PurchasePrice: v.dealerPrice,
        OurPrice: v.customerPrice,
        Inventory: v.inventory,
      })
    )
  })

  const ws = XLSX.utils.json_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Products')

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })

  const parts: string[] = ['products']
  if (companyId) {
    const name = products[0]?.company?.companyName || `company-${companyId}`
    parts.push(name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase())
  }
  if (partnerId) {
    const name = products[0]?.partner?.partnerName || `partner-${partnerId}`
    parts.push(name.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase())
  }
  parts.push(new Date().toISOString().slice(0, 10))
  const fileName = `${parts.join('-')}.xlsx`

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${fileName}"`,
    },
  })
}
