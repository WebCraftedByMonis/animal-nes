import { NextRequest, NextResponse } from 'next/server';
import { validateAdminSession } from '@/lib/auth/admin-auth';
import { prisma } from '@/lib/prisma';
import { sanitizeHtml } from '@/lib/sanitize-html';

async function requireAdmin(request: NextRequest) {
  const token = request.cookies.get('admin-token')?.value;
  if (!token) return null;
  return validateAdminSession(token);
}

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '50')));
    const filter = searchParams.get('filter') || 'pending';

    let where: Record<string, unknown>;

    if (filter === 'undoable') {
      where = { previousDescription: { not: null } };
    } else {
      where = { draftDescription: { not: null } };
      if (filter === 'pending') {
        where.description = { equals: null };
      }
    }

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where: where as any,
        select: {
          id: true,
          productName: true,
          genericName: true,
          category: true,
          subCategory: true,
          description: true,
          draftDescription: true,
          previousDescription: true,
          image: { select: { url: true } },
          company: { select: { companyName: true } },
        },
        orderBy: filter === 'all' ? [{ category: 'asc' }, { id: 'asc' }] : { id: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.product.count({ where: where as any }),
    ]);

    return NextResponse.json({ products, total, page, limit });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { action, ids, editedHtml } = body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: 'No product IDs provided' }, { status: 400 });
    }

    if (ids.length > 200) {
      return NextResponse.json({ error: 'Max 200 products per batch' }, { status: 400 });
    }

    if (action === 'approve') {
      const products = await prisma.product.findMany({
        where: { id: { in: ids }, draftDescription: { not: null } },
        select: { id: true, description: true, draftDescription: true },
      });

      let approved = 0;
      for (const p of products) {
        const rawHtml = (ids.length === 1 && editedHtml != null) ? editedHtml : p.draftDescription;
        const cleanHtml = sanitizeHtml(rawHtml || '');
        await prisma.product.update({
          where: { id: p.id },
          data: {
            previousDescription: p.description,
            description: cleanHtml,
            draftDescription: cleanHtml,
          },
        });
        approved++;
      }

      return NextResponse.json({ approved, total: ids.length });
    }

    if (action === 'reject') {
      await prisma.product.updateMany({
        where: { id: { in: ids } },
        data: { draftDescription: null },
      });
      return NextResponse.json({ rejected: ids.length });
    }

    if (action === 'undo') {
      const products = await prisma.product.findMany({
        where: { id: { in: ids }, previousDescription: { not: null } },
        select: { id: true, previousDescription: true },
      });

      let undone = 0;
      for (const p of products) {
        await prisma.product.update({
          where: { id: p.id },
          data: {
            description: p.previousDescription,
            previousDescription: null,
          },
        });
        undone++;
      }

      return NextResponse.json({ undone, total: ids.length });
    }

    return NextResponse.json({ error: 'Invalid action (approve|reject|undo)' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
