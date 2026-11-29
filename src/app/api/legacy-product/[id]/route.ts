import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { toProductUrl, toCategorySlugForUrl, isValidCategory } from '@/lib/slug-utils';
import { getSiteUrl } from '@/lib/site-url';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const product = await prisma.product.findUnique({
    where: { id: Number(id) },
    select: { id: true, productName: true, category: true, isActive: true },
  });

  if (!product) {
    return new NextResponse('Gone', { status: 410 });
  }

  if (product.isActive) {
    return NextResponse.redirect(new URL(toProductUrl(product), getSiteUrl()), 301);
  }

  // Inactive product: redirect to its category page if it has a real one,
  // otherwise return 410 Gone so search engines drop the URL.
  const cat = product.category;
  if (cat && isValidCategory(cat, 5)) {
    const categoryUrl = `/products/category/${toCategorySlugForUrl(cat)}`;
    return NextResponse.redirect(new URL(categoryUrl, getSiteUrl()), 301);
  }

  return new NextResponse('Gone', { status: 410 });
}
