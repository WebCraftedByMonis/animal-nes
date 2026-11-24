import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { validateAdminSession } from '@/lib/auth/admin-auth';
import * as XLSX from 'xlsx';

// ─── shared auth helper ───────────────────────────────────────────────────────
async function requireAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get('admin-token')?.value;
  if (!token) return null;
  return validateAdminSession(token);
}

export const runtime = 'nodejs';
export const maxDuration = 60;

type BackupType = 'products' | 'companies' | 'partners' | 'thin-descriptions';

function toIso(value: Date | null | undefined) {
  return value ? value.toISOString() : null;
}

const EXCEL_MAX_CELL_LENGTH = 32767;

function truncateForExcel(value: unknown): unknown {
  if (typeof value === 'string' && value.length > EXCEL_MAX_CELL_LENGTH) {
    return value.slice(0, EXCEL_MAX_CELL_LENGTH);
  }
  return value;
}

function sanitizeRow(row: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    sanitized[key] = truncateForExcel(value);
  }
  return sanitized;
}

function fileNameForType(type: BackupType, country: string) {
  const stamp = new Date().toISOString().slice(0, 10);
  if (type === 'thin-descriptions') return `thin-descriptions-${stamp}.xlsx`;
  return `${type}-backup-${country}-${stamp}.xlsx`;
}

export async function GET(request: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type') as BackupType | null;
  const country = searchParams.get('country') || 'Pakistan';

  if (!type || !['products', 'companies', 'partners', 'thin-descriptions'].includes(type)) {
    return NextResponse.json(
      { error: 'Invalid backup type. Use products, companies, partners, or thin-descriptions.' },
      { status: 400 }
    );
  }

  let rows: Record<string, unknown>[] = [];
  let sheetName = '';

  if (type === 'products') {
    const products = await prisma.product.findMany({
      where: {
        OR: [
          { company: { country: country } },
          { partner: { country: country } },
        ],
      },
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
    });

    // One row per variant (or one row for products with no variants)
    rows = products.flatMap((product) => {
      const faqsText = (product.faqs || [])
        .map((f: any, i: number) => `Q${i + 1}: ${f.question}\nA${i + 1}: ${f.answer}`)
        .join('\n\n');

      const base = {
        ProductID: product.id,
        ProductName: product.productName,
        GenericName: product.genericName,
        Category: product.category,
        AdditionalCategories: product.categories.map((c: any) => c.category).join(', '),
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
        OutOfStock: product.outofstock,
        IsFeatured: product.isFeatured,
        IsActive: product.isActive,
        ApprovalStatus: product.approvalStatus,
        SubmittedByRole: product.submittedByRole,
        MetaTitle: product.metaTitle,
        MetaDescription: product.metaDescription,
        FocusKeyword: product.focusKeyword,
        SchemaBrand: product.schemaBrand,
        SKU: product.sku,
        GTIN: product.gtin,
        MPN: product.mpn,
        FAQs: faqsText || null,
        ImageURL: product.image?.url ?? null,
        ImageAlt: product.image?.alt ?? null,
        PdfURL: product.pdf?.url ?? null,
        CreatedAt: toIso(product.createdAt),
        UpdatedAt: toIso(product.updatedAt),
      };
      if (product.variants.length === 0) {
        return [{ ...base, VariantID: null, PackingVolume: null, RetailPrice: null, PurchasePrice: null, OurPrice: null, Inventory: null }];
      }
      return product.variants.map((v: any) => ({
        ...base,
        VariantID: v.id,
        PackingVolume: v.packingVolume,
        RetailPrice: v.companyPrice,
        PurchasePrice: v.dealerPrice,
        OurPrice: v.customerPrice,
        Inventory: v.inventory,
      }));
    });

    sheetName = 'Products';
  }

  if (type === 'companies') {
    const companies = await prisma.company.findMany({
      where: { country: country },
      orderBy: { id: 'asc' },
    });

    rows = companies.map((company) => ({
      id: company.id,
      companyName: company.companyName,
      mobileNumber: company.mobileNumber,
      address: company.address,
      country: company.country,
      email: company.email,
      createdAt: toIso(company.createdAt ?? undefined),
      updatedAt: toIso(company.updatedAt ?? undefined),
    }));

    sheetName = 'Companies';
  }

  if (type === 'partners') {
    const partners = await prisma.partner.findMany({
      where: { country: country },
      orderBy: { id: 'asc' },
    });

    rows = partners.map((partner) => ({
      id: partner.id,
      partnerName: partner.partnerName,
      partnerEmail: partner.partnerEmail,
      shopName: partner.shopName,
      partnerMobileNumber: partner.partnerMobileNumber,
      cityName: partner.cityName,
      country: partner.country,
      fullAddress: partner.fullAddress,
      rvmpNumber: partner.rvmpNumber,
      qualificationDegree: partner.qualificationDegree,
      zipcode: partner.zipcode,
      state: partner.state,
      areaTown: partner.areaTown,
      specialization: partner.specialization,
      species: partner.species,
      partnerType: partner.partnerType,
      numberOfAnimals: partner.numberOfAnimals,
      isPremium: partner.isPremium,
      referralCode: partner.referralCode,
      walletBalance: partner.walletBalance,
      createdAt: toIso(partner.createdAt ?? undefined),
      updatedAt: toIso(partner.updatedAt ?? undefined),
    }));

    sheetName = 'Partners';
  }

  if (type === 'thin-descriptions') {
    // Products where description is null, empty, or < 150 chars
    const thinIds = await prisma.$queryRaw<{ id: number }[]>`
      SELECT id FROM Product
      WHERE isActive = 1
        AND (description IS NULL OR description = '' OR CHAR_LENGTH(description) < 150)
      ORDER BY id ASC
    `;

    const ids = thinIds.map(r => r.id);
    const products = await prisma.product.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        productName: true,
        genericName: true,
        category: true,
        subCategory: true,
        subsubCategory: true,
        productType: true,
        description: true,
        company: { select: { companyName: true } },
      },
      orderBy: { id: 'asc' },
    });

    rows = products.map(p => ({
      ProductID:       p.id,
      ProductName:     p.productName,
      GenericName:     p.genericName,
      Category:        p.category,
      SubCategory:     p.subCategory,
      SubSubCategory:  p.subsubCategory,
      ProductType:     p.productType,
      CompanyName:     p.company?.companyName ?? null,
      Description:     p.description,   // current thin/empty value — keep for context
      NewDescription:  '',              // fill this column with the new description
    }));

    sheetName = 'ThinDescriptions';
  }

  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.json_to_sheet(rows.map(sanitizeRow));
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  const filename = fileNameForType(type, country);

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}

// ─── POST — restore / upload backup ──────────────────────────────────────────
export async function POST(request: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const formData = await request.formData();
  const type = formData.get('type') as BackupType | null;
  const country = (formData.get('country') as string | null) || 'Pakistan';
  const file = formData.get('file') as File | null;

  if (!type || !['products', 'companies', 'partners'].includes(type)) {
    return NextResponse.json({ error: 'Invalid backup type' }, { status: 400 });
  }
  if (!file) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }

  // Read the xlsx file into rows
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const allRows: Record<string, unknown>[] = XLSX.utils.sheet_to_json(firstSheet, { defval: null });

  // For companies and partners the backup includes a `country` column — only
  // restore rows that match the currently selected country so a Pakistan backup
  // can't accidentally overwrite UAE records (and vice-versa).
  // Products don't carry a direct country field so we skip that filter for them.
  const rows = (type === 'products')
    ? allRows
    : allRows.filter((r: any) => !r.country || r.country === country);

  const skippedByCountry = allRows.length - rows.length;

  let imported = 0;
  let failed = 0;
  const errors: string[] = [];

  if (skippedByCountry > 0) {
    errors.push(`${skippedByCountry} row(s) skipped — country does not match "${country}"`);
  }

  if (type === 'companies') {
    for (const raw of rows) {
      const row = raw as Record<string, any>;
      const s = (v: any) => (v == null || v === '' ? null : String(v).trim());
      const companyName = s(row.companyName);
      if (!companyName) { failed++; errors.push(`Row skipped — missing companyName`); continue; }
      try {
        const data = {
          companyName,
          mobileNumber: s(row.mobileNumber),
          address:      s(row.address),
          country:      s(row.country),
          email:        s(row.email),
        };
        const rowId = row.id ? parseInt(String(row.id)) : null;
        let existing = null;
        if (rowId && !isNaN(rowId)) {
          existing = await prisma.company.findUnique({ where: { id: rowId } });
        }
        if (!existing) {
          existing = await prisma.company.findFirst({ where: { companyName } });
        }
        if (existing) {
          await prisma.company.update({ where: { id: existing.id }, data });
        } else {
          await prisma.company.create({ data });
        }
        imported++;
      } catch (e: any) {
        failed++;
        errors.push(`Company "${companyName}": ${e.message}`);
      }
    }
  }

  if (type === 'partners') {
    const s  = (v: any) => (v == null || v === '' ? null : String(v).trim());
    const n  = (v: any) => { if (v == null || v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null; };
    const ni = (v: any) => { const x = n(v); return x == null ? null : Math.trunc(x); };
    const b  = (v: any) => {
      if (v == null || v === '') return null;
      if (typeof v === 'boolean') return v;
      const norm = String(v).trim().toLowerCase();
      if (['true', 'yes', 'y', '1'].includes(norm)) return true;
      if (['false', 'no', 'n', '0'].includes(norm)) return false;
      return null;
    };

    for (const raw of rows) {
      const row = raw as Record<string, any>;
      const partnerName         = s(row.partnerName);
      if (!partnerName) { failed++; errors.push(`Row skipped — missing partnerName`); continue; }

      const partnerEmail        = s(row.partnerEmail);
      const partnerMobileNumber = s(row.partnerMobileNumber);
      const cityName            = s(row.cityName);
      const rowCountry          = s(row.country);

      // Build only non-null fields (mirrors compactData in import script)
      const data: Record<string, any> = {};
      const set = (k: string, v: any) => { if (v != null) data[k] = v; };
      set('partnerName',         partnerName);
      set('partnerEmail',        partnerEmail);
      set('shopName',            s(row.shopName));
      set('partnerMobileNumber', partnerMobileNumber);
      set('cityName',            cityName);
      set('country',             rowCountry);
      set('fullAddress',         s(row.fullAddress));
      set('rvmpNumber',          s(row.rvmpNumber));
      set('qualificationDegree', s(row.qualificationDegree));
      set('zipcode',             s(row.zipcode));
      set('state',               s(row.state));
      set('areaTown',            s(row.areaTown));
      set('specialization',      s(row.specialization));
      set('species',             s(row.species));
      set('partnerType',         s(row.partnerType));
      set('numberOfAnimals',     ni(row.numberOfAnimals));
      set('isPremium',           b(row.isPremium));
      set('referralCode',        s(row.referralCode));
      set('walletBalance',       n(row.walletBalance));

      try {
        // Match by email first, then by name+mobile+city+country (mirrors import script)
        const where: Record<string, any> = {};
        if (partnerEmail) {
          where.partnerEmail = partnerEmail;
        } else {
          if (partnerName)         where.partnerName         = partnerName;
          if (partnerMobileNumber) where.partnerMobileNumber = partnerMobileNumber;
          if (cityName)            where.cityName            = cityName;
          if (rowCountry)          where.country             = rowCountry;
        }
        if (Object.keys(where).length === 0) {
          failed++; errors.push(`Row skipped — not enough unique data to match "${partnerName}"`); continue;
        }

        const rowId = row.id ? parseInt(String(row.id)) : null;
        let existing = null;
        if (rowId && !isNaN(rowId)) {
          existing = await prisma.partner.findUnique({ where: { id: rowId } });
        }
        if (!existing) {
          existing = await prisma.partner.findFirst({ where });
        }
        if (existing) {
          await prisma.partner.update({ where: { id: existing.id }, data });
        } else {
          await prisma.partner.create({ data });
        }
        imported++;
      } catch (e: any) {
        failed++;
        errors.push(`Partner "${partnerName}": ${e.message}`);
      }
    }
  }

  if (type === 'products') {
    const companyCache = new Map<string, number>();
    const partnerCache = new Map<string, number>();

    for (const raw of rows) {
      const row = raw as Record<string, any>;
      const s = (v: any) => (v == null || v === '' ? null : String(v).trim());

      const productName = s(row.productName ?? row.ProductName);
      const companyName = s(row.companyName ?? row.CompanyName);
      const partnerName = s(row.partnerName ?? row.PartnerName);
      const imageUrl    = s(row.imageUrl ?? row.imageURL ?? row.ImageUrl ?? row.ImageURL ?? row.image_url ?? row.image ?? row.Image);
      const imageAlt    = s(row.imageAlt ?? row.ImageAlt ?? row.image_alt) || productName;
      const imagePublicId = s(row.imagePublicId ?? row.ImagePublicId ?? row.image_public_id);

      if (!productName) {
        failed++;
        errors.push(`Row skipped — missing productName`);
        continue;
      }

      try {
        // Resolve companyId — by name first, then by stored numeric id
        let resolvedCompanyId: number | null = null;
        if (companyName) {
          if (companyCache.has(companyName)) {
            resolvedCompanyId = companyCache.get(companyName)!;
          } else {
            let company = await prisma.company.findFirst({ where: { companyName } });
            if (!company) company = await prisma.company.create({ data: { companyName } });
            resolvedCompanyId = company.id;
            companyCache.set(companyName, resolvedCompanyId);
          }
        } else if (row.companyId) {
          const numId = parseInt(String(row.companyId));
          if (!isNaN(numId)) {
            const company = await prisma.company.findUnique({ where: { id: numId } });
            if (company) resolvedCompanyId = company.id;
          }
        }

        // Resolve partnerId — by name first, then by stored numeric id
        let resolvedPartnerId: number | null = null;
        if (partnerName) {
          if (partnerCache.has(partnerName)) {
            resolvedPartnerId = partnerCache.get(partnerName)!;
          } else {
            let partner = await prisma.partner.findFirst({ where: { partnerName } });
            if (!partner) partner = await prisma.partner.create({ data: { partnerName } });
            resolvedPartnerId = partner.id;
            partnerCache.set(partnerName, resolvedPartnerId);
          }
        } else if (row.partnerId) {
          const numId = parseInt(String(row.partnerId));
          if (!isNaN(numId)) {
            const partner = await prisma.partner.findUnique({ where: { id: numId } });
            if (partner) resolvedPartnerId = partner.id;
          }
        }

        if (!resolvedCompanyId || !resolvedPartnerId) {
          failed++;
          errors.push(`Row skipped — could not resolve company or partner for "${productName}"`);
          continue;
        }

        // AdditionalCategories column is a comma-separated list, mirroring
        // how it's written out on export. Only touched when the column is
        // actually present in the row — an older backup file without it
        // leaves the product's existing extra categories untouched instead
        // of silently wiping them.
        const additionalCategoriesRaw = row.additionalCategories ?? row.AdditionalCategories;
        const hasAdditionalCategoriesCol = additionalCategoriesRaw !== undefined;
        const resolvedCategory = s(row.category ?? row.Category);
        const additionalCategories = hasAdditionalCategoriesCol
          ? [...new Set(
              String(additionalCategoriesRaw ?? '')
                .split(',')
                .map((c) => c.trim())
                .filter((c) => c && c !== resolvedCategory)
            )]
          : null;

        const productData = {
          productName,
          genericName:    s(row.genericName    ?? row.GenericName),
          category:       resolvedCategory,
          subCategory:    s(row.subCategory    ?? row.SubCategory),
          subsubCategory: s(row.subsubCategory ?? row.SubSubCategory),
          productType:    s(row.productType    ?? row.ProductType),
          description:    s(row.description    ?? row.Description),
          productLink:    s(row.productLink    ?? row.ProductLink),
          dosage:         s(row.dosage         ?? row.Dosage),
          outofstock: [true, 'true', 1].includes(row.outofstock ?? row.OutOfStock),
          isFeatured: [true, 'true', 1].includes(row.isFeatured ?? row.IsFeatured),
          isActive:   [true, 'true', 1].includes(row.isActive   ?? row.IsActive),
          companyId: resolvedCompanyId,
          partnerId: resolvedPartnerId,
        };

        // Check if product already exists — try stored id first, then name+company+partner
        const rowProductId = (row.id ?? row.ProductID) ? parseInt(String(row.id ?? row.ProductID)) : null;
        let existing = null;
        if (rowProductId && !isNaN(rowProductId)) {
          existing = await prisma.product.findUnique({ where: { id: rowProductId } });
        }
        if (!existing) {
          existing = await prisma.product.findFirst({
            where: { productName, companyId: resolvedCompanyId, partnerId: resolvedPartnerId },
          });
        }

        // Read variant columns (present in both new and existing rows)
        const packingVolume  = s(row.packingVolume  ?? row.PackingVolume);
        const companyPrice   = row.companyPrice  != null && row.companyPrice  !== '' ? parseFloat(row.companyPrice)  : (row.CompanyPrice  != null && row.CompanyPrice  !== '' ? parseFloat(row.CompanyPrice)  : null);
        const dealerPrice    = row.dealerPrice   != null && row.dealerPrice   !== '' ? parseFloat(row.dealerPrice)   : (row.DealerPrice   != null && row.DealerPrice   !== '' ? parseFloat(row.DealerPrice)   : null);
        const customerPrice  = row.customerPrice != null && row.customerPrice !== '' ? parseFloat(row.customerPrice) : (row['Customer Price'] != null && row['Customer Price'] !== '' ? parseFloat(row['Customer Price']) : null);
        const inventory      = row.inventory != null && row.inventory !== '' ? parseInt(String(row.inventory)) : (row.Inventory != null && row.Inventory !== '' ? parseInt(String(row.Inventory)) : 0);
        const hasVariant     = packingVolume || companyPrice != null || dealerPrice != null || customerPrice != null;

        if (existing) {
          await prisma.product.update({ where: { id: existing.id }, data: productData });
          // Upsert variant — match by stored variantId, then by packingVolume, then update first variant
          if (hasVariant) {
            const variantData = {
              packingVolume: packingVolume || productName,
              companyPrice:  Number.isFinite(companyPrice!)  ? companyPrice  : null,
              dealerPrice:   Number.isFinite(dealerPrice!)   ? dealerPrice   : null,
              customerPrice: Number.isFinite(customerPrice!) ? customerPrice : null,
              inventory:     Number.isFinite(inventory)      ? inventory     : 0,
            };
            const rowVariantId = (row.variantId ?? row.VariantID) ? parseInt(String(row.variantId ?? row.VariantID)) : null;
            let existingVariant = null;
            if (rowVariantId && !isNaN(rowVariantId)) {
              existingVariant = await prisma.productVariant.findUnique({ where: { id: rowVariantId } });
            }
            if (!existingVariant && packingVolume) {
              existingVariant = await prisma.productVariant.findFirst({
                where: { productId: existing.id, packingVolume },
              });
            }
            if (!existingVariant) {
              existingVariant = await prisma.productVariant.findFirst({ where: { productId: existing.id } });
            }
            if (existingVariant) {
              await prisma.productVariant.update({ where: { id: existingVariant.id }, data: variantData });
            } else {
              await prisma.productVariant.create({ data: { productId: existing.id, ...variantData } });
            }
          }
          if (imageUrl) {
            await prisma.productImage.upsert({
              where: { productId: existing.id },
              update: { url: imageUrl, alt: imageAlt, publicId: imagePublicId },
              create: { url: imageUrl, alt: imageAlt, publicId: imagePublicId, productId: existing.id },
            });
          }
          if (additionalCategories !== null) {
            const existingId = existing.id;
            await prisma.productCategory.deleteMany({ where: { productId: existingId } });
            if (additionalCategories.length > 0) {
              await prisma.productCategory.createMany({
                data: additionalCategories.map((category) => ({ productId: existingId, category })),
              });
            }
          }
        } else {
          const newProduct = await prisma.product.create({
            data: {
              ...productData,
              ...(hasVariant ? {
                variants: {
                  create: {
                    packingVolume: packingVolume || productName,
                    companyPrice:  Number.isFinite(companyPrice!)  ? companyPrice  : null,
                    dealerPrice:   Number.isFinite(dealerPrice!)   ? dealerPrice   : null,
                    customerPrice: Number.isFinite(customerPrice!) ? customerPrice : null,
                    inventory:     Number.isFinite(inventory)      ? inventory     : 0,
                  },
                },
              } : {}),
            },
          });
          if (imageUrl) {
            await prisma.productImage.create({
              data: { url: imageUrl, alt: imageAlt, publicId: imagePublicId, productId: newProduct.id },
            });
          }
          if (additionalCategories && additionalCategories.length > 0) {
            await prisma.productCategory.createMany({
              data: additionalCategories.map((category) => ({ productId: newProduct.id, category })),
            });
          }
        }
        imported++;
      } catch (e: any) {
        failed++;
        errors.push(`"${productName}": ${e.message}`);
      }
    }
  }

  return NextResponse.json({ imported, failed, errors: errors.slice(0, 20) });
}
