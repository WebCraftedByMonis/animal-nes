'use client';

import { useEffect, useRef, useState } from 'react';
import { Truck, Banknote, ShieldCheck } from 'lucide-react';
import Image from 'next/image';
import ProductImageWatermark from '@/components/ProductImageWatermark';
import AddToCartClientWrapper from '@/components/AddToCartClientWrapper';
import BuyNowButton from '@/components/BuyNowButton';
import WishlistButton from '@/components/WishlistButton';
import ShareButton from '@/components/ShareButton';
import ProductSourceLink from '@/components/products/ProductSourceLink';
import { useCountry, Country } from '@/contexts/CountryContext';
import { track } from '@/lib/trackingClient';
import { isRestrictedUAE } from '@/lib/restrictions';

interface Discount {
  id: number;
  name: string;
  percentage: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
  productId: number | null;
  variantId: number | null;
}

export interface ProductData {
  id: number;
  productName: string;
  genericName: string | null;
  category: string;
  subCategory: string;
  subsubCategory: string;
  productType: string;
  description: string | null;
  dosage: string | null;
  isFeatured: boolean;
  isActive: boolean;
  outofstock: boolean;
  productLink: string | null;
  image: { url: string; alt: string } | null;
  pdf: { url: string } | null;
  company: { companyName: string; country?: string | null };
  partner: { partnerName: string; country?: string | null };
  variants: {
    id: number;
    packingVolume: string;
    customerPrice: number;
    dealerPrice: number | null;
    companyPrice: number | null;
    inventory: number;
  }[];
  discounts?: Discount[];
}

function resolveProductCountry(
  company?: { country?: string | null } | null,
  partner?: { country?: string | null } | null,
): Country | null {
  const raw = (company?.country || partner?.country || '').trim().toLowerCase();
  if (!raw) return null;
  if (['uae', 'ae', 'dubai', 'united arab emirates'].includes(raw)) return 'UAE';
  if (['pakistan', 'pk'].includes(raw)) return 'Pakistan';
  return null;
}

export default function ProductClient({ product, overview }: { product: ProductData; overview?: string | null }) {
  const [selectedVariantId, setSelectedVariantId] = useState<number>(
    product.variants[0]?.id || 0
  );
  const { country, setCountry, currencySymbol } = useCountry();

  // Fires per real browser visit — this page is ISR-cached, so tracking
  // can't happen server-side during render without undercounting views.
  useEffect(() => {
    track('PRODUCT_VIEW', { productId: product.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id]);

  // Sticky buy bar: the PDP below this component is very long (overview,
  // benefits, shipping, FAQ, reviews…) with no way to buy once the main
  // CTA scrolls off. Watch that CTA row and pin a compact price + buttons
  // bar to the bottom of the viewport once it's scrolled up out of view.
  const actionsRef = useRef<HTMLDivElement>(null);
  const [showStickyBar, setShowStickyBar] = useState(false);
  useEffect(() => {
    const el = actionsRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyBar(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [country]);

  const productCountry = resolveProductCountry(product.company, product.partner);

  if (productCountry && productCountry !== country) {
    return (
      <div className="flex flex-col md:flex-row gap-8">
        <div className="md:w-1/2">
          <div className="bg-white dark:bg-zinc-900 rounded-lg shadow-md overflow-hidden relative">
            {product.image ? (
              <>
                <Image
                  src={product.image.url.replace(/^http:\/\//, 'https://')}
                  alt={product.image.alt || product.productName}
                  width={600}
                  height={600}
                  className="w-full h-auto object-contain opacity-40"
                  priority
                  referrerPolicy="no-referrer"
                />
                <ProductImageWatermark size="lg" />
              </>
            ) : (
              <div className="bg-gray-100 dark:bg-zinc-800 aspect-square flex items-center justify-center">
                <span className="text-gray-400 dark:text-gray-600">No Image Available</span>
              </div>
            )}
          </div>
          {product.image?.url?.includes('gemini_generated') && (
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 text-center leading-relaxed">
              Image for illustration only. Actual packing may differ.<br />
              <span dir="rtl" lang="ur">تصویر صرف وضاحت کے لیے ہے۔ اصل پیکنگ مختلف ہو سکتی ہے۔</span>
            </p>
          )}
        </div>
        <div className="md:w-1/2 flex items-center justify-center">
          <div className="text-center p-8 border-2 border-dashed border-gray-200 dark:border-zinc-700 rounded-xl max-w-sm">
            <div className="text-4xl mb-4">{productCountry === 'UAE' ? '🇦🇪' : '🇵🇰'}</div>
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
              Not available in {country}
            </h2>
            <p className="text-gray-500 dark:text-gray-400 text-sm mb-6">
              This product is only available for {productCountry}. Switch your country to view pricing and place an order.
            </p>
            <button
              onClick={() => setCountry(productCountry)}
              className="w-full bg-green-600 hover:bg-green-700 text-white font-medium py-3 px-6 rounded-lg transition-colors"
            >
              Switch to {productCountry}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const selectedVariant = product.variants.find((v) => v.id === selectedVariantId);
  const isOutOfStock = product.outofstock || !product.isActive;
  const uaeRestricted = country === 'UAE' && isRestrictedUAE(product.genericName);

  const getActiveDiscount = (variantId: number): Discount | null => {
    if (!product.discounts?.length) return null;
    const now = new Date();
    const active = product.discounts.filter(
      (d) => d.isActive && now >= new Date(d.startDate) && now <= new Date(d.endDate)
    );
    if (!active.length) return null;
    const variantDiscount = active.find((d) => d.variantId === variantId);
    if (variantDiscount) return variantDiscount;
    const productLevel = active.filter((d) => d.productId !== null && d.variantId === null);
    if (productLevel.length) return productLevel.reduce((a, b) => (a.percentage > b.percentage ? a : b));
    return active[0];
  };

  const calcDiscounted = (price: number, pct: number) =>
    Math.round((price - (price * pct) / 100) * 100) / 100;

  const formatTimeLeft = (endDate: string): string => {
    const diff = new Date(endDate).getTime() - Date.now();
    if (diff <= 0) return 'Expired';
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    if (days > 0) return `${days}d ${hours}h left`;
    if (hours > 0) return `${hours}h left`;
    return `${Math.floor((diff % 3600000) / 60000)}m left`;
  };

  const activeDiscount = selectedVariant ? getActiveDiscount(selectedVariant.id) : null;
  const originalPrice = selectedVariant?.customerPrice || 0;
  const discountedPrice = activeDiscount
    ? calcDiscounted(originalPrice, activeDiscount.percentage)
    : originalPrice;
  const isEndingSoon =
    activeDiscount &&
    new Date(activeDiscount.endDate).getTime() - Date.now() < 86400000;

  return (
    <>
    <div className="flex flex-col md:flex-row gap-8">
      {/* ── Product Image ─────────────────────────────────────────── */}
      <div className="md:w-1/2">
        <div className="bg-white dark:bg-zinc-900 rounded-lg shadow-md overflow-hidden relative">
          {product.image ? (
            <>
              <Image
                src={product.image.url.replace(/^http:\/\//, 'https://')}
                alt={product.image.alt || product.productName}
                width={600}
                height={600}
                className="w-full h-auto object-contain"
                priority
                referrerPolicy="no-referrer"
              />
              <ProductImageWatermark size="lg" />
              <WishlistButton productId={product.id} />
              <ShareButton
                title={product.productName}
                text={(() => {
                  const raw = (product.genericName ?? '').trim()
                  const skip = new Set(['veterinary', 'miscellaneous', 'null', '', 'n/a', 'general'])
                  if (!raw || skip.has(raw.toLowerCase()) || !/\d/.test(raw)) return product.productName
                  return `${product.productName} - ${raw}`
                })()}
                productId={product.id}
              />
            </>
          ) : (
            <div className="bg-gray-100 dark:bg-zinc-800 aspect-square flex items-center justify-center">
              <span className="text-gray-400 dark:text-gray-600">No Image Available</span>
            </div>
          )}
        </div>
        {product.image?.url?.includes('gemini_generated') && (
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 text-center leading-relaxed">
            Image for illustration only. Actual packing may differ.<br />
            <span dir="rtl" lang="ur">تصویر صرف وضاحت کے لیے ہے۔ اصل پیکنگ مختلف ہو سکتی ہے۔</span>
          </p>
        )}
      </div>

      {/* ── Purchase Info ─────────────────────────────────────────── */}
      <div className="md:w-1/2">
        <div className="space-y-4">
          {/* Badges */}
          <div className="flex flex-wrap gap-2">
            {activeDiscount && (
              <span className="bg-red-500 text-white text-xs font-bold px-2.5 py-0.5 rounded">
                {activeDiscount.percentage}% OFF
              </span>
            )}
            {product.isFeatured && (
              <span className="bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200 text-xs font-medium px-2.5 py-0.5 rounded">
                Featured
              </span>
            )}
          </div>

          {overview && (
            <p className="text-gray-600 dark:text-gray-400 text-base leading-relaxed">
              {overview}
            </p>
          )}

          {(() => {
            const raw = (product.genericName ?? '').trim()
            const skip = new Set(['veterinary', 'miscellaneous', 'null', '', 'n/a', 'general'])
            if (!raw || skip.has(raw.toLowerCase())) return null
            const label = /\d/.test(raw) ? raw : 'see pack label'
            return (
              <p className="text-gray-600 dark:text-gray-400">
                Composition: {label}
              </p>
            )
          })()}

          {/* Price */}
          {selectedVariant && (
            <div className="space-y-2">
              {activeDiscount ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <p className="text-3xl font-bold text-green-600 dark:text-green-400">
                      {currencySymbol} {discountedPrice.toLocaleString()}
                    </p>
                    <p className="text-xl text-gray-500 dark:text-gray-400 line-through">
                      {currencySymbol} {originalPrice.toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-green-600 dark:text-green-400 font-medium">
                      You save {currencySymbol}{' '}
                      {(originalPrice - discountedPrice).toLocaleString()}
                    </span>
                    {isEndingSoon && (
                      <span className="text-xs bg-orange-100 dark:bg-orange-900 text-orange-700 dark:text-orange-300 px-2 py-0.5 rounded">
                        {formatTimeLeft(activeDiscount.endDate)}
                      </span>
                    )}
                  </div>
                </div>
              ) : selectedVariant.customerPrice != null && selectedVariant.customerPrice > 10 ? (
                <p className="text-3xl font-bold text-green-600 dark:text-green-400">
                  {currencySymbol} {selectedVariant.customerPrice.toLocaleString()}
                </p>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="text-2xl font-bold text-orange-600 dark:text-orange-400">Ask for Price</span>
                  <a
                    href={`https://wa.me/923354145431?text=${encodeURIComponent(`Hi, I'd like to know the price for: ${product.productName}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 bg-green-500 hover:bg-green-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
                  >
                    WhatsApp Us
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Variant Selection */}
          <div className="space-y-3">
            <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
              Select Variant
            </h3>
            <div className="flex flex-wrap gap-2">
              {product.variants.map((variant) => (
                <button
                  key={variant.id}
                  onClick={() => setSelectedVariantId(variant.id)}
                  className={`px-4 py-2 rounded-lg transition-all text-sm font-medium ${
                    selectedVariantId === variant.id
                      ? 'border-2 border-green-500 bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                      : 'border-2 border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-gray-700 dark:text-gray-300 hover:border-gray-300 dark:hover:border-zinc-600'
                  }`}
                >
                  {variant.packingVolume}
                </button>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div ref={actionsRef} className="flex flex-col sm:flex-row gap-4 pt-2">
            {uaeRestricted ? (
              <div className="flex-1 bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 py-3 px-6 rounded-lg text-center font-medium">
                Not available for UAE delivery.
              </div>
            ) : !isOutOfStock && selectedVariantId && selectedVariant ? (
              <>
                <AddToCartClientWrapper
                  productId={product.id}
                  variantId={selectedVariantId}
                  isActive={product.isActive && !product.outofstock}
                />
                <BuyNowButton
                  productId={product.id}
                  variantId={selectedVariantId}
                  isActive={product.isActive && !product.outofstock}
                />
              </>
            ) : (
              <button
                disabled
                className="flex-1 bg-gray-300 dark:bg-zinc-700 text-gray-500 dark:text-gray-400 py-3 px-6 rounded-lg font-medium cursor-not-allowed"
              >
                Out of Stock
              </button>
            )}
          </div>

          {/* Delivery & trust — hoisted from the Shipping section far below
              so the reassurance sits at the point of decision, not 2000px
              down. COD + delivery-day claims are Pakistan terms, so gate
              them on country; authenticity shows everywhere. */}
          <ul className="pt-3 space-y-2 text-sm text-gray-600 dark:text-gray-400">
            {country === 'Pakistan' && (
              <>
                <li className="flex items-center gap-2">
                  <Truck className="w-4 h-4 shrink-0 text-green-600 dark:text-green-400" />
                  Delivery in 2–5 days · 1–2 days in major cities
                </li>
                <li className="flex items-center gap-2">
                  <Banknote className="w-4 h-4 shrink-0 text-green-600 dark:text-green-400" />
                  Cash on delivery available
                </li>
              </>
            )}
            <li className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 text-green-600 dark:text-green-400" />
              {product.company?.companyName
                ? `Authentic — sourced direct from ${product.company.companyName}`
                : 'Authentic — sourced direct from the manufacturer'}
            </li>
          </ul>

          {/* Manufacturer */}
          <div className="pt-4 text-sm">
            <p className="font-medium text-gray-500 dark:text-gray-400">Manufacturer</p>
            <p className="text-gray-900 dark:text-gray-100">
              {product.company.companyName}
            </p>
          </div>

          <ProductSourceLink productId={product.id} />
        </div>
      </div>
    </div>

    {/* ── Sticky buy bar ───────────────────────────────────────────
        Appears once the main CTA row above has scrolled out of view.
        Mirrors the selected variant's price + discount and reuses the
        same Add to Cart / Buy Now components. */}
    {showStickyBar && (
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-3 sm:gap-4">
          {/* Product identity — tablet/desktop only */}
          <div className="hidden sm:flex items-center gap-3 min-w-0 flex-1">
            {product.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.image.url.replace(/^http:\/\//, 'https://')}
                alt={product.image.alt || product.productName}
                className="w-11 h-11 rounded-md object-contain bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 shrink-0"
                referrerPolicy="no-referrer"
              />
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{product.productName}</p>
              {selectedVariant?.packingVolume && (
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{selectedVariant.packingVolume}</p>
              )}
            </div>
          </div>

          {/* Price */}
          <div className="shrink-0 text-right">
            {selectedVariant && selectedVariant.customerPrice != null && selectedVariant.customerPrice > 10 ? (
              <>
                <p className="text-lg font-bold text-green-600 dark:text-green-400 leading-none">
                  {currencySymbol} {discountedPrice.toLocaleString()}
                </p>
                {activeDiscount && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 line-through leading-none mt-0.5">
                    {currencySymbol} {originalPrice.toLocaleString()}
                  </p>
                )}
              </>
            ) : (
              <p className="text-base font-bold text-orange-600 dark:text-orange-400 leading-none">Ask for Price</p>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 flex-1 sm:flex-none sm:w-[280px]">
            {uaeRestricted ? (
              <span className="flex-1 text-center text-red-600 dark:text-red-400 text-sm font-medium py-3 px-4">
                Not available for UAE delivery
              </span>
            ) : isOutOfStock ? (
              <button
                disabled
                className="flex-1 bg-gray-300 dark:bg-zinc-700 text-gray-500 dark:text-gray-400 py-3 px-4 rounded-md font-medium text-sm cursor-not-allowed"
              >
                Out of Stock
              </button>
            ) : selectedVariant && selectedVariantId && selectedVariant.customerPrice != null && selectedVariant.customerPrice > 10 ? (
              <>
                <AddToCartClientWrapper
                  productId={product.id}
                  variantId={selectedVariantId}
                  isActive={product.isActive && !product.outofstock}
                />
                <BuyNowButton
                  productId={product.id}
                  variantId={selectedVariantId}
                  isActive={product.isActive && !product.outofstock}
                />
              </>
            ) : (
              <a
                href={`https://wa.me/923354145431?text=${encodeURIComponent(`Hi, I'd like to know the price for: ${product.productName}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 bg-green-500 hover:bg-green-600 text-white py-3 px-4 rounded-md text-sm font-medium transition-colors"
              >
                WhatsApp Us
              </a>
            )}
          </div>
        </div>
      </div>
    )}
    </>
  );
}
