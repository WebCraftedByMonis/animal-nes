import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { sanitizeText, xmlEscape } from "@/lib/xml-sanitize";
import RX_EXCLUDED_IDS from "@/lib/rx-excluded-ids.json";
import { getSiteUrl } from "@/lib/site-url";
import { isRestrictedUAE } from "@/lib/restrictions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE_URL = getSiteUrl();

// ─── Medicine exclusion ──────────────────────────────────────────────────────
// Google Merchant Center disapproves prescription drugs under "Healthcare and
// medicine: Prescription drugs". Exclude any product that looks like a medicine.

const MEDICINE_CATEGORIES = new Set([
  'veterinary',
  'veterinary medicines',
  'veterinary drugs',
  'veterinary medicines antibiotics',
  'veterinary antibiotics',
  'veterinary antibiotic',
  'veterinary antibiotic drug',
  'veterinary medicine',
  'veterinary medicine antibiotics',
  'veterinary medicines antiparasitic',
  'veterinary medicines nutrients',
  'veterinary medicines vaccines',
  'veterinary medicines poultry',
  'veterinary health products',
  'veterinary supplements',
  'veterinary vitamins',
  'animal medicine',
  'pet healthcare & medicine',
  'pet healthcare &amp; medicine',
  'antibiotic therapy',
  'antibiotic oral powder',
  'antibiotic combination therapy',
  'poultry antibiotics oral',
  'poultry medicine',
  'dewormer therapy',
  'nutritional supplement',
  'performance supplement',
  'vitamin supplement therapy',
  'vitamin and mineral supplement',
  'amino acid supplement',
  'animal health supplements',
  'nutritional support',
  'recovery and prevention',
  'first aid and skin treatment',
  'wound & skin care',
  'fly control',
  'animal nutrition product',
  'feed additive',
  'calming and behaviour',
  'veterinary supplies online',
  'vet and pet supplies',
]);

const MEDICINE_NAME_RE = /\b(injection|inj|bolus|tablet|drench|intramammary|antibiotic|dewormer)\b/i;
const MEDICINE_DOSAGE_RE = /\bLA\s+\d+\s*ml\b|\d+%\s+\d+\s*ml\b/i;

const MEDICINE_INGREDIENT_RE = new RegExp('\\b(' + [
  'oxyclozanide',
  'levamisole', 'levamisole hcl', 'tetramisole',
  'albendazole', 'albendazole sulphoxide', 'albendazole sulfoxide',
  'oxfendazole',
  'triclabendazole',
  'ricobendazole',
  'ivermectin',
  'oxytetracycline', 'otc',
  'doxycycline', 'doxycycline hyclate',
  'tylosin', 'tylosin tartrate',
  'colistin', 'colistin sulphate', 'polymyxin e',
  'enrofloxacin',
  'furaltadone',
  'neomycin', 'neomycine',
  'streptomycin', 'streptomycine', 'dihydrostreptomycin',
  'gentamicin', 'gentamycin', 'gentamycine',
  'penicillin', 'benzylpenicillin', 'procaine', 'benzathine',
  'amoxicillin', 'amoxycillin', 'amoxicilin', 'ampicillin', 'cloxacillin', 'clavulanic',
  'florfenicol',
  'chloramphenicol',
  'chlortetracycline', 'chlortetracyclin', 'tetracycline hydrochloride', 'tetracycline hcl',
  'sulphadiazine', 'sulfadiazine', 'sulphadimidine', 'sulphamerazine', 'sulphathiazole',
  'sulphamethoxazole', 'sulphamethoxypyridazine', 'sulphaquinoxaline', 'sulfaquinoxaline',
  'sulphaguanidine', 'sulphachloropyridazine', 'sulphaclozine', 'sulfa', 'trimethoprim', 'diaveridine',
  'meloxicam', 'flunixin', 'phenylbutazone', 'ketoprofen', 'novaminsulfon', 'metamizole',
  'methampyrone', 'aminopyrine', 'acetylsalicylic', 'aspirin', 'sodium salicylate', 'diclofenac',
  'dexamethasone', 'prednisolone', 'betamethasone', 'hydrocortisone',
  'bromhexine', 'bromhexin',
  'buserelin', 'lecirelin',
  'kaolin', 'pectin', 'bismuth',
  'clorsulon',
  'buparvaquone',
  'imidocarb', 'diminazene', 'diminazine', 'diminazene aceturate',
  'toltrazuril', 'diclazuril', 'ponazuril',
  'amprolium',
  'cloprostenol', 'd-cloprostenol', 'dinoprost', 'pgf2', 'prostaglandin',
  'permethrin', 'cypermethrin', 'alpha-cypermethrin', 'deltamethrin', 'flumethrin',
  'cyfluthrin', 'lambda-cyhalothrin', 'pyrethrin', 'pyrethrum',
  'trichlorfon', 'trichlorphon', 'metrifonate', 'dichlorvos', 'diazinon',
  'coumaphos', 'chlorpyrifos', 'malathion', 'phoxim', 'fenthion',
  'lincomycin', 'lincomycine', 'clindamycin', 'pirlimycin',
  'gentian violet', 'crystal violet', 'methyl violet',
  'mepyramine', 'pheniramine', 'chlorphenamine', 'chlorpheniramine',
  'promethazine', 'diphenhydramine', 'cetirizine',
  'hyoscine', 'butylscopolamine', 'scopolamine', 'butylbromide',
].map(a => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'i');

function isMedicine(p: {
  genericName: string | null;
  category: string | null;
  subCategory: string | null;
  subsubCategory: string | null;
  productName: string;
}): boolean {
  if (p.genericName && /\d/.test(p.genericName)) return true;
  const cats = [p.category, p.subCategory, p.subsubCategory];
  if (cats.some(c => c && MEDICINE_CATEGORIES.has(c.toLowerCase()))) return true;
  if (MEDICINE_NAME_RE.test(p.productName)) return true;
  if (MEDICINE_DOSAGE_RE.test(p.productName)) return true;
  const text = `${p.productName} ${p.genericName || ''}`;
  if (MEDICINE_INGREDIENT_RE.test(text)) return true;
  return false;
}

function toCleanImageUrl(url: string): string {
  const filename = url.split('/').pop() ?? '';
  if (!filename.startsWith('wm-')) return url;
  const m = filename.match(/^wm-(product-\d+-[a-f0-9]+)_(png|jpe?g|webp)-/);
  if (!m) return url;
  const base = url.substring(0, url.lastIndexOf('/') + 1);
  return `${base}${m[1]}.${m[2]}`;
}

function productUrl(p: { id: number; productName: string; category?: string | null }): string {
  const catSlug = p.category ? p.category.toLowerCase().replace(/&amp;/g, 'and').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'general' : 'general'
  const prodSlug = (p.productName.toLowerCase().replace(/&amp;/g, 'and').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'product') + '-' + p.id
  return `/products/${catSlug}/${prodSlug}`
}

const GOOGLE_CATEGORY_MAP: Record<string, string> = {
  "Veterinary": "Animals &amp; Pet Supplies &gt; Pet Supplies",
  "Poultry": "Animals &amp; Pet Supplies &gt; Pet Supplies",
  "Pets": "Animals &amp; Pet Supplies &gt; Pet Supplies",
  "Equine": "Animals &amp; Pet Supplies &gt; Pet Supplies &gt; Horse Supplies",
  "Livestock Feed": "Animals &amp; Pet Supplies &gt; Pet Supplies",
  "Poultry Feed": "Animals &amp; Pet Supplies &gt; Pet Supplies",
  "Instruments & Equipment": "Animals &amp; Pet Supplies &gt; Pet Supplies",
  "Fisheries & Aquaculture": "Animals &amp; Pet Supplies &gt; Pet Supplies",
  "Herbal / Organic Products": "Animals &amp; Pet Supplies &gt; Pet Supplies",
};

// ─── Types ────────────────────────────────────────────────────────────────────

type ProductRow = {
  id: number;
  productName: string;
  genericName: string | null;
  description: string | null;
  category: string | null;
  subCategory: string | null;
  subsubCategory: string | null;
  productType: string | null;
  dosage: string | null;
  outofstock: boolean;
  company: { companyName: string | null } | null;
  partner: { partnerName: string | null } | null;
  image: { url: string } | null;
  variants: { id: number; packingVolume: string | null; customerPrice: number | null }[];
  schemaBrand: string | null;
  sku: string | null;
  gtin: string | null;
  mpn: string | null;
};

interface FeedBuilder {
  channelOpen: () => string;
  buildItem: (p: ProductRow, currency: string) => string;
}

// ─── Shared helpers ───────────────────────────────────────────────────────────

// Logs to stderr whenever sanitization changes a value so you can identify
// which product IDs and fields have corrupted data.
function sf(productId: number, field: string, raw: unknown): string {
  const rawStr = raw == null ? "" : String(raw);
  const cleaned = sanitizeText(rawStr);
  if (cleaned !== rawStr) {
    const rawBytes   = Buffer.byteLength(rawStr,   "utf8");
    const cleanBytes = Buffer.byteLength(cleaned, "utf8");
    console.warn(
      `[feed-sanitize] id=${productId} field=${field} ` +
      `raw_bytes=${rawBytes} clean_bytes=${cleanBytes}`
    );
  }
  return cleaned
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function ensureHttps(url: string): string {
  return url.replace(/^http:\/\//, "https://");
}

// Prefers a real admin-set GTIN, then a real MPN, falling back to the old
// genericName-derived pseudo-MPN so products nobody has filled in yet still
// submit the same as before. `includeIdentifierExists` is Google-only — see
// the Meta field-list note above buildMetaItem.
function renderIdentifiers(p: ProductRow, includeIdentifierExists: boolean): string {
  const identifierExists = (value: "yes" | "no") =>
    includeIdentifierExists ? `<g:identifier_exists>${value}</g:identifier_exists>\n      ` : "";

  if (p.gtin?.trim()) {
    const gtinTag = `<g:gtin>${sf(p.id, "gtin", p.gtin.trim())}</g:gtin>`;
    const mpnTag = p.mpn?.trim() ? `\n      <g:mpn>${sf(p.id, "mpn", p.mpn.trim())}</g:mpn>` : "";
    return `${identifierExists("yes")}${gtinTag}${mpnTag}`;
  }
  if (p.mpn?.trim()) {
    return `${identifierExists("yes")}<g:mpn>${sf(p.id, "mpn", p.mpn.trim())}</g:mpn>`;
  }
  return `${identifierExists("no")}${p.genericName ? `<g:mpn>${sf(p.id, "mpn", p.genericName)}</g:mpn>` : ""}`;
}

// Convert ALL-CAPS titles to Title Case to avoid GMC excessive-capitalization flag
function normalizeTitle(raw: string): string {
  const alpha = raw.replace(/[^a-zA-Z]/g, "");
  if (alpha.length === 0) return raw;
  const upperCount = (raw.match(/[A-Z]/g) ?? []).length;
  if (upperCount / alpha.length > 0.6) {
    return raw.toLowerCase().replace(/\b([a-z])/g, (_, c: string) => c.toUpperCase());
  }
  return raw;
}

function buildDescription(p: {
  description?: string | null;
  genericName?: string | null;
  category?: string | null;
  subCategory?: string | null;
  productType?: string | null;
  dosage?: string | null;
  productName: string;
  company?: { companyName?: string | null } | null;
}): string {
  if (p.description && p.description.trim().length > 20) {
    return p.description.trim();
  }
  const parts: string[] = [];
  if (p.genericName)           parts.push(`Generic: ${p.genericName}`);
  if (p.category)              parts.push(`Category: ${p.category}`);
  if (p.subCategory)           parts.push(`Type: ${p.subCategory}`);
  if (p.productType)           parts.push(`Form: ${p.productType}`);
  if (p.dosage)                parts.push(`Dosage: ${p.dosage}`);
  if (p.company?.companyName)  parts.push(`By: ${p.company.companyName}`);
  return parts.length > 0
    ? `${p.productName} — ${parts.join(". ")}.`
    : `${p.productName} - Quality veterinary product available at Animal Wellness Shop.`;
}

// ─── Google feed builder ──────────────────────────────────────────────────────
// Output is identical to the original route — no behavioural changes.

function isAiGeneratedImage(url: string | null | undefined): boolean {
  return !!url && url.includes('gemini_generated');
}

function buildGoogleItem(p: ProductRow, currency: string): string {
  const rawImageUrl = p.image?.url ? toCleanImageUrl(ensureHttps(p.image.url)) : null;
  if (!rawImageUrl || isAiGeneratedImage(rawImageUrl)) return "";

  const imageUrl     = xmlEscape(rawImageUrl);
  const availability = p.outofstock ? "out of stock" : "in stock";
  const description  = sf(p.id, "description", buildDescription(p));
  const brand        = sf(p.id, "brand", p.schemaBrand?.trim() || p.company?.companyName || p.partner?.partnerName || "Animal Wellness");

  const productType = [p.category, p.subCategory, p.subsubCategory]
    .filter((s): s is string => s != null && s !== "")
    .map((s) => sf(p.id, "productType_segment", s))
    .join(" &gt; ");

  const googleCategory =
    GOOGLE_CATEGORY_MAP[p.category ?? ""] ??
    "Animals &amp; Pet Supplies &gt; Pet Supplies";

  // Only variants with a real positive price — zero prices cause GMC "invalid price" rejection
  const pricedVariants = p.variants.filter((v) => v.customerPrice != null && v.customerPrice > 0);
  if (pricedVariants.length === 0) return "";
  // Submit only the cheapest variant: all variants share the same product URL, so Google
  // crawls the page and sees the default (cheapest) price — submitting higher-priced variants
  // causes "mismatched price" disapprovals.
  const cheapest = pricedVariants.reduce((min, v) =>
    v.customerPrice! < min.customerPrice! ? v : min
  );
  const feedVariants = [cheapest];
  const hasMultipleVariants = false;

  let xml = "";
  for (const v of feedVariants) {
    const price  = `${v.customerPrice} ${currency}`;
    const itemId = String(p.id);
    const title  = sf(p.id, "title", normalizeTitle(`${p.productName}${v.packingVolume ? ` ${v.packingVolume}` : ""}`));

    xml += `    <item>
      <g:id>${itemId}</g:id>
      <g:title>${title}</g:title>
      <g:description>${description}</g:description>
      <g:link>${BASE_URL}${productUrl(p)}</g:link>
      <g:image_link>${imageUrl}</g:image_link>
      <g:availability>${availability}</g:availability>
      <g:price>${price}</g:price>
      <g:condition>new</g:condition>
      <g:brand>${brand}</g:brand>
      ${renderIdentifiers(p, true)}
      ${productType ? `<g:product_type>${productType}</g:product_type>` : ""}
      <g:google_product_category>${googleCategory}</g:google_product_category>
      ${v.packingVolume ? `<g:size>${sf(p.id, "size", v.packingVolume)}</g:size>` : ""}
      ${hasMultipleVariants ? `<g:item_group_id>${p.id}</g:item_group_id>` : ""}
    </item>\n`;
  }
  return xml;
}

const googleBuilder: FeedBuilder = {
  channelOpen: () =>
    `  <channel>\n` +
    `    <title>Animal Wellness Shop - Veterinary Products</title>\n` +
    `    <link>${BASE_URL}</link>\n` +
    `    <description>Quality veterinary products, pet care supplies and animal health solutions from Animal Wellness Shop.</description>\n`,
  buildItem: buildGoogleItem,
};

// ─── Meta feed builder ────────────────────────────────────────────────────────
// Confirmed Meta Commerce Manager RSS fields used here:
//   g:id, g:title, g:description, g:link, g:image_link, g:availability,
//   g:price, g:condition, g:brand, g:mpn, g:google_product_category,
//   g:product_type, g:size, g:item_group_id
// Omitted vs Google:
//   g:identifier_exists — not in Meta's confirmed catalog field spec
// Source: developers.facebook.com/docs/marketing-api/catalog/reference

function buildMetaItem(p: ProductRow, currency: string): string {
  const rawImageUrl = p.image?.url ? toCleanImageUrl(ensureHttps(p.image.url)) : null;
  if (!rawImageUrl || isAiGeneratedImage(rawImageUrl)) return "";

  const imageUrl     = xmlEscape(rawImageUrl);
  const availability = p.outofstock ? "out of stock" : "in stock";
  const description  = sf(p.id, "description", buildDescription(p));
  const brand        = sf(p.id, "brand", p.schemaBrand?.trim() || p.company?.companyName || p.partner?.partnerName || "Animal Wellness");

  const productType = [p.category, p.subCategory, p.subsubCategory]
    .filter((s): s is string => s != null && s !== "")
    .map((s) => sf(p.id, "productType_segment", s))
    .join(" &gt; ");

  const googleCategory =
    GOOGLE_CATEGORY_MAP[p.category ?? ""] ??
    "Animals &amp; Pet Supplies &gt; Pet Supplies";

  const pricedVariants = p.variants.filter((v) => v.customerPrice != null && v.customerPrice > 0);
  if (pricedVariants.length === 0) return "";
  const cheapest = pricedVariants.reduce((min, v) =>
    v.customerPrice! < min.customerPrice! ? v : min
  );
  const feedVariants = [cheapest];
  const hasMultipleVariants = false;

  let xml = "";
  for (const v of feedVariants) {
    const price  = `${v.customerPrice} ${currency}`;
    const itemId = String(p.id);
    const title  = sf(p.id, "title", normalizeTitle(`${p.productName}${v.packingVolume ? ` ${v.packingVolume}` : ""}`));

    xml += `    <item>
      <g:id>${itemId}</g:id>
      <g:title>${title}</g:title>
      <g:description>${description}</g:description>
      <g:link>${BASE_URL}${productUrl(p)}</g:link>
      <g:image_link>${imageUrl}</g:image_link>
      <g:availability>${availability}</g:availability>
      <g:price>${price}</g:price>
      <g:condition>new</g:condition>
      <g:brand>${brand}</g:brand>
      ${renderIdentifiers(p, false)}
      ${productType ? `<g:product_type>${productType}</g:product_type>` : ""}
      <g:google_product_category>${googleCategory}</g:google_product_category>
      ${v.packingVolume ? `<g:size>${sf(p.id, "size", v.packingVolume)}</g:size>` : ""}
      ${hasMultipleVariants ? `<g:item_group_id>${p.id}</g:item_group_id>` : ""}
    </item>\n`;
  }
  return xml;
}

const metaBuilder: FeedBuilder = {
  channelOpen: () =>
    `  <channel>\n` +
    `    <title>Animal Wellness Shop - Product Catalog</title>\n` +
    `    <link>${BASE_URL}</link>\n` +
    `    <description>Veterinary products, pet care supplies and animal health solutions — Meta Commerce catalog for Animal Wellness Shop.</description>\n`,
  buildItem: buildMetaItem,
};

// ─── Platform dispatch map ────────────────────────────────────────────────────

const BUILDERS: Record<string, FeedBuilder> = {
  google: googleBuilder,
  meta:   metaBuilder,
};

// ─── Route handler ────────────────────────────────────────────────────────────
// GET /products-feed.xml?platform=google&country=PK  → Google feed, PKR
// GET /products-feed.xml?platform=google&country=AE  → Google feed, AED
// GET /products-feed.xml?platform=meta&country=PK    → Meta feed,   PKR
// GET /products-feed.xml?platform=meta&country=AE    → Meta feed,   AED
// Unknown platform falls back to google.

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const platformParam = (searchParams.get("platform") ?? "google").toLowerCase();
  const countryParam  = (searchParams.get("country")  ?? "PK").toUpperCase();

  const currency = countryParam === "AE" ? "AED" : "PKR";
  const builder  = BUILDERS[platformParam] ?? BUILDERS.google;

  const products = await prisma.product.findMany({
    where: { isActive: true, id: { notIn: RX_EXCLUDED_IDS } },
    select: {
      id: true,
      productName: true,
      genericName: true,
      description: true,
      category: true,
      subCategory: true,
      subsubCategory: true,
      productType: true,
      dosage: true,
      outofstock: true,
      schemaBrand: true,
      sku: true,
      gtin: true,
      mpn: true,
      canonicalProductId: true,
      company: { select: { companyName: true } },
      partner: { select: { partnerName: true } },
      image: { select: { url: true } },
      variants: {
        select: { id: true, packingVolume: true, customerPrice: true },
      },
    },
    orderBy: { id: "asc" },
  });

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode(
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n` +
        builder.channelOpen()
      ));

      for (const p of products) {
        if (p.canonicalProductId) continue;
        if (isMedicine(p)) continue;
        if (countryParam === "AE" && isRestrictedUAE(p.genericName)) continue;
        const chunk = builder.buildItem(p as ProductRow, currency);
        if (chunk) controller.enqueue(encoder.encode(chunk));
      }

      controller.enqueue(encoder.encode("  </channel>\n</rss>"));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
