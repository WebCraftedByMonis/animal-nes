import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/lib/auth'
import { createProductSaleTransaction, createAnimalSaleTransaction } from '@/lib/autoTransaction'
import { getActiveDiscountForItem, calculateDiscountedPrice } from '@/lib/discount-utils'
import { getOrCreateVendorOrder, upsertVendorSaleEntry } from '@/lib/vendorLedger'
import { calculateOrderCommission } from '@/lib/affiliateLedger'
import { trackEvent, getSessionIdFromRequest } from '@/lib/tracking'
import nodemailer from 'nodemailer'
import { getShippingCharge } from '@/lib/shipping'
import { isRestrictedUAE } from '@/lib/restrictions'

const AFFILIATE_ATTRIBUTION_COOKIE = 'aw_aff'

interface CartItemInput {
  quantity: number
  product: { id: number; productName?: string | null; companyId?: number | null }
  variant: { id: number; customerPrice?: number | null; packingVolume?: string | null }
}

interface AnimalCartItemInput {
  quantity: number
  animal: { id: number; specie?: string | null; breed?: string | null }
}

interface EmailItem {
  name: string
  quantity: number
  price: number
}

async function sendOrderConfirmationEmail(to: string, name: string, orderId: string, total: number, paymentMethod: string, items: EmailItem[]) {
  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_APP_PASSWORD },
    })

    const itemRows = items.map(item => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0;">${item.name}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0;text-align:center;">${item.quantity}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0;text-align:right;">PKR ${item.price.toLocaleString()}</td>
      </tr>`).join('')

    const html = `
<!DOCTYPE html><html><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <div style="max-width:580px;margin:32px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
    <div style="background:linear-gradient(135deg,#16a34a,#15803d);padding:32px 40px;text-align:center;">
      <div style="width:64px;height:64px;background:rgba(255,255,255,0.2);border-radius:50%;display:inline-flex;align-items:center;justify-content:center;margin-bottom:12px;">
        <span style="font-size:28px;">✓</span>
      </div>
      <h1 style="margin:0;color:#fff;font-size:24px;">Order Confirmed!</h1>
      <p style="margin:8px 0 0;color:#bbf7d0;font-size:14px;">Thank you for shopping with AnimalWellness</p>
    </div>
    <div style="padding:32px 40px;">
      <p style="color:#374151;font-size:15px;">Hi <strong>${name || 'there'}</strong>,</p>
      <p style="color:#6b7280;font-size:14px;line-height:1.6;">We've received your order and it's being processed. You'll hear from us once it's dispatched.</p>

      <div style="background:#f9fafb;border-radius:8px;padding:16px 20px;margin:20px 0;">
        <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
          <span style="font-size:12px;color:#9ca3af;font-weight:600;text-transform:uppercase;">Order ID</span>
          <span style="font-size:13px;color:#374151;font-weight:600;">#${orderId.slice(-8).toUpperCase()}</span>
        </div>
        <div style="display:flex;justify-content:space-between;">
          <span style="font-size:12px;color:#9ca3af;font-weight:600;text-transform:uppercase;">Payment</span>
          <span style="font-size:13px;color:#374151;">${paymentMethod}</span>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
        <thead>
          <tr style="background:#f9fafb;">
            <th style="padding:8px 12px;text-align:left;font-size:12px;color:#9ca3af;font-weight:600;text-transform:uppercase;">Item</th>
            <th style="padding:8px 12px;text-align:center;font-size:12px;color:#9ca3af;font-weight:600;text-transform:uppercase;">Qty</th>
            <th style="padding:8px 12px;text-align:right;font-size:12px;color:#9ca3af;font-weight:600;text-transform:uppercase;">Price</th>
          </tr>
        </thead>
        <tbody>${itemRows}</tbody>
        <tfoot>
          <tr>
            <td colspan="2" style="padding:12px;text-align:right;font-weight:700;font-size:15px;color:#374151;">Total:</td>
            <td style="padding:12px;text-align:right;font-weight:700;font-size:15px;color:#16a34a;">PKR ${total.toLocaleString()}</td>
          </tr>
        </tfoot>
      </table>

      <div style="border-top:1px solid #f0f0f0;padding-top:20px;text-align:center;">
        <p style="margin:0 0 12px;font-size:13px;color:#6b7280;">Stay connected with us on WhatsApp</p>
        <a href="https://chat.whatsapp.com/CqLyuyp92ex6cZ7EtpfwaU" style="display:inline-block;background:#25D366;color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px;font-size:13px;font-weight:600;margin-right:8px;">Join Community</a>
        <a href="https://whatsapp.com/channel/0029VaeV6OQ9mrGjhvOQkW2t" style="display:inline-block;background:#fff;border:2px solid #25D366;color:#25D366;text-decoration:none;padding:10px 20px;border-radius:8px;font-size:13px;font-weight:600;">Follow Channel</a>
      </div>
    </div>
    <div style="padding:20px 40px;background:#f9fafb;border-top:1px solid #e5e7eb;text-align:center;">
      <p style="margin:0;font-size:12px;color:#9ca3af;">© ${new Date().getFullYear()} AnimalWellness · 67-K Block DHA Phase-1, Lahore</p>
    </div>
  </div>
</body></html>`

    // Send to customer
    await transporter.sendMail({
      from: `"AnimalWellness" <${process.env.EMAIL_USER}>`,
      to,
      subject: `Order Confirmed #${orderId.slice(-8).toUpperCase()} — AnimalWellness`,
      html,
    })

    // Notify admin
    const adminHtml = `
<!DOCTYPE html><html><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <div style="max-width:580px;margin:32px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
    <div style="background:#1e293b;padding:24px 32px;">
      <h2 style="margin:0;color:#fff;font-size:20px;">🛒 New Order Received</h2>
      <p style="margin:4px 0 0;color:#94a3b8;font-size:13px;">${new Date().toLocaleString()}</p>
    </div>
    <div style="padding:28px 32px;color:#374151;">
      <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
        <tr><td style="padding:6px 0;font-size:13px;color:#6b7280;width:120px;">Order ID</td><td style="padding:6px 0;font-size:13px;font-weight:600;">#${orderId.slice(-8).toUpperCase()}</td></tr>
        <tr><td style="padding:6px 0;font-size:13px;color:#6b7280;">Customer</td><td style="padding:6px 0;font-size:13px;">${name || 'N/A'} (${to})</td></tr>
        <tr><td style="padding:6px 0;font-size:13px;color:#6b7280;">Payment</td><td style="padding:6px 0;font-size:13px;">${paymentMethod}</td></tr>
        <tr><td style="padding:6px 0;font-size:13px;color:#6b7280;">Total</td><td style="padding:6px 0;font-size:15px;font-weight:700;color:#16a34a;">PKR ${total.toLocaleString()}</td></tr>
      </table>
      <table style="width:100%;border-collapse:collapse;">
        <thead><tr style="background:#f8fafc;"><th style="padding:8px 10px;text-align:left;font-size:12px;color:#94a3b8;">Item</th><th style="padding:8px 10px;text-align:center;font-size:12px;color:#94a3b8;">Qty</th><th style="padding:8px 10px;text-align:right;font-size:12px;color:#94a3b8;">Price</th></tr></thead>
        <tbody>${itemRows}</tbody>
      </table>
      <div style="margin-top:20px;text-align:center;">
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard" style="display:inline-block;background:#16a34a;color:#fff;text-decoration:none;padding:10px 24px;border-radius:8px;font-size:13px;font-weight:600;">View in Dashboard</a>
      </div>
    </div>
  </div>
</body></html>`

    await transporter.sendMail({
      from: `"AnimalWellness Orders" <${process.env.EMAIL_USER}>`,
      to: 'animalwellnessshop@gmail.com',
      subject: `🛒 New Order #${orderId.slice(-8).toUpperCase()} — PKR ${total.toLocaleString()} (${paymentMethod})`,
      html: adminHtml,
    })
  } catch (e) {
    console.error('Order confirmation email failed:', e)
  }
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json()
  const {
    city,
    province,
    address,
    shippingAddress,
    paymentMethod,
    paymentScreenshotUrl,
    paymentScreenshotPublicId,
    referrer,
    utmSource,
    utmMedium,
    utmCampaign,
    landingPage,
    sourceLabel,
  } = body
  const cart: CartItemInput[] = Array.isArray(body.cart) ? body.cart : []
  const animalCart: AnimalCartItemInput[] = Array.isArray(body.animalCart) ? body.animalCart : []

  // [checkout-debug] Dump what actually arrived before touching it — this is
  // the fastest way to spot a malformed item (missing product/variant,
  // null customerPrice, etc.) that would otherwise blow up the loop below
  // with a generic 500 and no indication of which product caused it.
  console.error('[checkout-debug] incoming cart:', JSON.stringify(
    cart.map(item => ({
      productId: item?.product?.id ?? 'MISSING_PRODUCT',
      productName: item?.product?.productName,
      variantId: item?.variant?.id ?? 'MISSING_VARIANT',
      customerPrice: item?.variant?.customerPrice,
      companyId: item?.product?.companyId,
      quantity: item?.quantity,
    }))
  ))
  console.error('[checkout-debug] incoming animalCart count:', animalCart.length)

  // An unpriced variant (customerPrice null) coerces to 0 in the arithmetic
  // below rather than throwing — so without this check the order would
  // silently go through with that item charged at 0 instead of failing loudly.
  const unpricedItem = cart.find(item => !item?.variant?.customerPrice || item.variant.customerPrice <= 0)
  if (unpricedItem) {
    console.error('[checkout-debug] rejecting checkout — unpriced item:', JSON.stringify({
      productId: unpricedItem?.product?.id,
      productName: unpricedItem?.product?.productName,
      variantId: unpricedItem?.variant?.id,
      customerPrice: unpricedItem?.variant?.customerPrice,
    }))
    return NextResponse.json({
      error: `"${unpricedItem?.product?.productName || 'An item'}" doesn't have a price yet. Please contact us on WhatsApp for pricing.`
    }, { status: 400 })
  }

  try {
    // --- SERVER-SIDE SHIPPING (computed after subtotal) ---
    const countryKey = (typeof body.country === 'string' ? body.country.toLowerCase() : 'pakistan')

    // --- SERVER-SIDE PRICE LOOKUP ---
    const variantIds = cart.map(item => item?.variant?.id).filter(Boolean)
    const productIds = cart.map(item => item?.product?.id).filter(Boolean)

    const [dbVariants, dbProducts] = await Promise.all([
      prisma.productVariant.findMany({
        where: { id: { in: variantIds } },
        select: { id: true, customerPrice: true, dealerPrice: true, companyPrice: true },
      }),
      prisma.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true, companyId: true, genericName: true, productName: true },
      }),
    ])

    const isUAE = countryKey === 'uae' || countryKey === 'ae' || countryKey === 'united arab emirates'
    if (isUAE) {
      const restricted = dbProducts.find(p => isRestrictedUAE(p.genericName))
      if (restricted) {
        return NextResponse.json({
          error: `"${restricted.productName}" contains a substance restricted for UAE delivery and cannot be shipped there.`,
        }, { status: 400 })
      }
    }

    const variantMap = new Map(dbVariants.map(v => [v.id, v]))
    const productMap = new Map(dbProducts.map(p => [p.id, p.companyId]))

    let calculatedSubtotal = 0

    for (const item of cart) {
      if (!item?.product?.id || !item?.variant?.id) {
        console.error('[checkout-debug] cart item missing product/variant:', JSON.stringify(item))
        return NextResponse.json({ error: 'Invalid cart item.' }, { status: 400 })
      }
      const dbVariant = variantMap.get(item.variant.id)
      if (!dbVariant || !dbVariant.customerPrice || dbVariant.customerPrice <= 0) {
        console.error(`[checkout-debug] variant ${item.variant.id} has no/zero DB price: ${dbVariant?.customerPrice}`)
        return NextResponse.json({
          error: `"${item.product.productName || 'An item'}" doesn't have a price yet. Please contact us on WhatsApp for pricing.`,
        }, { status: 400 })
      }
      const originalPrice = dbVariant.customerPrice
      const companyId = productMap.get(item.product.id) ?? undefined
      const discount = await getActiveDiscountForItem(item.product.id, item.variant.id, companyId)
      const finalPrice = discount ? calculateDiscountedPrice(originalPrice, discount.percentage) : originalPrice
      calculatedSubtotal += item.quantity * finalPrice
    }

    // Animal cart — look up real price from DB too
    const animalIds = animalCart.map(item => item?.animal?.id).filter(Boolean)
    let animalPriceMap = new Map<number, { totalPrice: number; purchasePrice: number | null }>()
    if (animalIds.length > 0) {
      const dbAnimals = await prisma.sellAnimal.findMany({
        where: { id: { in: animalIds } },
        select: { id: true, totalPrice: true, purchasePrice: true },
      })
      animalPriceMap = new Map(dbAnimals.map(a => [a.id, { totalPrice: a.totalPrice, purchasePrice: a.purchasePrice }]))
      for (const item of animalCart) {
        const realPrice = animalPriceMap.get(item.animal.id)?.totalPrice ?? 0
        calculatedSubtotal += item.quantity * realPrice
      }
    }

    const validatedShippingCharge = getShippingCharge(countryKey, calculatedSubtotal)

    const calculatedTotal = calculatedSubtotal + validatedShippingCharge

    // Prepare cart items with DB-verified prices
    const cartItemsWithDiscounts = await Promise.all(
      cart.map(async (item) => {
        const dbVariant = variantMap.get(item.variant.id)!
        const originalPrice = dbVariant.customerPrice!
        const companyId = productMap.get(item.product.id) ?? undefined
        const discount = await getActiveDiscountForItem(item.product.id, item.variant.id, companyId)
        const finalPrice = discount ? calculateDiscountedPrice(originalPrice, discount.percentage) : originalPrice
        return {
          ...item,
          originalPrice,
          finalPrice,
          discountPercentage: discount ? discount.percentage : null,
          dbDealerPrice: dbVariant.dealerPrice,
          dbCompanyPrice: dbVariant.companyPrice,
        }
      })
    )

    // ✅ Create order
    const order = await prisma.checkout.create({
      data: {
        user: { connect: { email: session.user.email } },
        city,
        province,
        address,
        shippingAddress,
        paymentMethod,
        shipmentcharges: validatedShippingCharge.toString(),
        total: calculatedTotal,
        status: 'pending',
        ...(paymentScreenshotUrl ? { paymentScreenshotUrl, paymentScreenshotPublicId: paymentScreenshotPublicId || null } : {}),
        referrer: typeof referrer === 'string' ? referrer.substring(0, 500) : null,
        utmSource: typeof utmSource === 'string' ? utmSource.substring(0, 100) : null,
        utmMedium: typeof utmMedium === 'string' ? utmMedium.substring(0, 100) : null,
        utmCampaign: typeof utmCampaign === 'string' ? utmCampaign.substring(0, 200) : null,
        landingPage: typeof landingPage === 'string' ? landingPage.substring(0, 500) : null,
        sourceLabel: typeof sourceLabel === 'string' ? sourceLabel.substring(0, 50) : null,
        items: {
          create: [
            ...cartItemsWithDiscounts.map((item) => {
              if (item.product) {
                return {
                  product: { connect: { id: item.product.id } },
                  variant: { connect: { id: item.variant.id } },
                  quantity: item.quantity,
                  price: item.finalPrice, // Use discounted price
                  originalPrice: item.originalPrice, // Store original price
                  discountPercentage: item.discountPercentage, // Store discount percentage
                  purchasedPrice: item.dbDealerPrice || item.dbCompanyPrice || null,
                }
              }
              throw new Error('Unknown item type in cart')
            }),
            ...animalCart.map((item) => {
              const dbAnimal = animalPriceMap.get(item.animal.id)
              return {
                animal: { connect: { id: item.animal.id } },
                quantity: item.quantity,
                price: dbAnimal?.totalPrice ?? 0,
                originalPrice: dbAnimal?.totalPrice ?? 0,
                discountPercentage: null,
                purchasedPrice: dbAnimal?.purchasePrice || null,
              }
            })
          ]
        }
      }
    })

    // ✅ Clear both product and animal cart items
    await prisma.cartItem.deleteMany({
      where: { user: { email: session.user.email } },
    })
    await prisma.animalCart.deleteMany({
      where: { user: { email: session.user.email } },
    })

    // ✅ Auto-create CNS transactions for each item sold with profit tracking
    // Fetch created order items to get their IDs
    const createdOrder = await prisma.checkout.findUnique({
      where: { id: order.id },
      include: { items: true }
    })

    if (createdOrder) {
      // Create transactions for products (use discounted prices)
      for (const item of cartItemsWithDiscounts) {
        if (item.product) {
          const createdItem = createdOrder.items.find(i => i.productId === item.product.id && i.variantId === item.variant.id)
          if (createdItem) {
            const productAmount = item.quantity * item.finalPrice // Use discounted price
            const purchasedPrice = item.dbDealerPrice || item.dbCompanyPrice || null

            await createProductSaleTransaction(
              order.id,
              createdItem.id,
              productAmount,
              purchasedPrice,
              `${item.product.productName} (${item.variant.packingVolume || 'N/A'})`,
              paymentMethod,
              'PENDING'
            )

            // Split this item into its vendor's (company's) sub-order and
            // record what the platform now owes that vendor
            const companyId = item.product.companyId
            if (companyId) {
              const vendorOrder = await getOrCreateVendorOrder(order.id, companyId)
              await prisma.checkoutItem.update({
                where: { id: createdItem.id },
                data: { vendorOrderId: vendorOrder.id },
              })
              await upsertVendorSaleEntry({
                companyId,
                checkoutItemId: createdItem.id,
                vendorOrderId: vendorOrder.id,
                purchasedPrice,
                quantity: item.quantity,
              })
            }
          }
        }
      }

      // Create transactions for animals
      for (const item of animalCart) {
        const createdItem = createdOrder.items.find(i => i.animalId === item.animal.id)
        if (createdItem) {
          const dbAnimal = animalPriceMap.get(item.animal.id)
          const animalAmount = item.quantity * (dbAnimal?.totalPrice ?? 0)
          const purchasedPrice = dbAnimal?.purchasePrice || null

          await createAnimalSaleTransaction(
            order.id,
            createdItem.id,
            animalAmount,
            purchasedPrice,
            `${item.animal.specie} - ${item.animal.breed}`,
            paymentMethod,
            'PENDING'
          )
        }
      }
    }

    const user = await prisma.user.findUnique({ where: { email: session.user.email! }, select: { id: true, name: true, email: true } })

    // ✅ Central event tracking: every completed purchase is logged
    // regardless of affiliate attribution.
    await trackEvent({
      type: 'PURCHASE',
      sessionId: getSessionIdFromRequest(req),
      userId: user?.id,
      checkoutId: order.id,
      metadata: { total: calculatedTotal },
    })

    // ✅ Affiliate attribution — the outbound click already set an aw_aff
    // cookie (see src/app/go/[code]/route.ts). If it's present and still
    // valid, credit the order to that affiliate and record their commission.
    const attributionToken = req.cookies.get(AFFILIATE_ATTRIBUTION_COOKIE)?.value
    if (attributionToken) {
      try {
        const click = await prisma.affiliateClick.findUnique({
          where: { clickToken: attributionToken },
          include: { affiliatePartner: { select: { id: true, status: true } } },
        })
        if (click && click.affiliatePartner.status === 'APPROVED') {
          const commissionAmount = await calculateOrderCommission(
            cartItemsWithDiscounts.map((item) => ({
              product: item.product ? { id: item.product.id } : null,
              quantity: item.quantity,
              finalPrice: item.finalPrice,
            })),
            click.affiliatePartnerId
          )

          const conversion = await prisma.affiliateConversion.create({
            data: {
              clickId: click.id,
              linkId: click.linkId,
              affiliatePartnerId: click.affiliatePartnerId,
              checkoutId: order.id,
              orderTotal: calculatedTotal,
            },
          })

          if (commissionAmount > 0) {
            await prisma.affiliateCommission.create({
              data: {
                affiliatePartnerId: click.affiliatePartnerId,
                type: 'EARNED',
                amount: commissionAmount,
                conversionId: conversion.id,
              },
            })
          }
        }
      } catch (affiliateError) {
        // Attribution must never block the order from completing.
        console.error('Affiliate attribution error:', affiliateError)
      }
    }

    // Send order confirmation email (non-blocking)
    if (user?.email) {
      const emailItems = [
        ...cartItemsWithDiscounts.map((item) => ({
          name: `${item.product?.productName || 'Product'} — ${item.variant?.packingVolume || ''}`.trim(),
          quantity: item.quantity,
          price: item.finalPrice * item.quantity,
        })),
        ...animalCart.map((item) => {
          const dbAnimal = animalPriceMap.get(item.animal?.id)
          return {
            name: `${item.animal?.specie || 'Animal'} — ${item.animal?.breed || ''}`.trim(),
            quantity: item.quantity,
            price: (dbAnimal?.totalPrice ?? 0) * item.quantity,
          }
        }),
      ]
      sendOrderConfirmationEmail(user.email, user.name || '', String(order.id), calculatedTotal, paymentMethod, emailItems)
    }

    return NextResponse.json({
      success: true,
      orderId: order.id,
      total: calculatedTotal,
      shippingCharges: validatedShippingCharge
    })
  } catch (error) {
    console.error('[checkout-debug] Checkout error:', error instanceof Error ? error.stack : error)
    console.error('[checkout-debug] Checkout error occurred for cart:', JSON.stringify(
      cart.map(item => ({ productId: item?.product?.id, variantId: item?.variant?.id }))
    ))
    return NextResponse.json({ error: 'Failed to process order' }, { status: 500 })
  }
}
