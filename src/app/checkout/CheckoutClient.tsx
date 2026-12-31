'use client'

import { useState, useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { CartItem, Discount } from '../../../types/cart'
import { AnimalCartItem } from '../../../types/animal'
import { SuggestiveInput } from '@/components/shared/SuggestiveInput'
import { getWhatsAppUrl } from '@/lib/whatsapp-utils'
import { track } from '@/lib/trackingClient'
import { getShippingCharge, getAmountUntilFreeShipping } from '@/lib/shipping'

interface CheckoutProps {
    cartItems: CartItem[]
    animalCartItems: AnimalCartItem[]
}

const COUNTRY_CONFIG = {
    pakistan: {
        currency: 'PKR',
        provinces: ['Punjab', 'Sindh', 'Balochistan', 'Khyber Pakhtunkhwa', 'Gilgit Baltistan', 'Kashmir', 'Islamabad'],
    },
    uae: {
        currency: 'AED',
        provinces: ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah'],
    },
} as const

type CountryKey = keyof typeof COUNTRY_CONFIG

// Helper to get active discount for an item
// Priority: variant-level > product-level > company-level
function getActiveDiscount(item: CartItem): Discount | null {
  // Check variant-level discount first
  if (item.variant.discounts && item.variant.discounts.length > 0) {
    const variantDiscount = item.variant.discounts.find(d => d.isActive)
    if (variantDiscount) return variantDiscount
  }

  // Then check product-level discount
  if (item.product.discounts && item.product.discounts.length > 0) {
    const productDiscounts = item.product.discounts.filter(d =>
      d.isActive && d.productId !== null && d.variantId === null && !d.companyId
    )
    if (productDiscounts.length > 0) {
      return productDiscounts.reduce((a, b) => a.percentage > b.percentage ? a : b)
    }

    // Finally check company-level discount
    const companyDiscounts = item.product.discounts.filter(d =>
      d.isActive && d.companyId !== null && d.productId === null && d.variantId === null
    )
    if (companyDiscounts.length > 0) {
      return companyDiscounts.reduce((a, b) => a.percentage > b.percentage ? a : b)
    }
  }

  return null
}

// Calculate discounted price
function calculateDiscountedPrice(price: number, percentage: number): number {
  return Math.round((price - (price * percentage / 100)) * 100) / 100
}

// Get final price for cart item
function getFinalPrice(item: CartItem): number {
  const discount = getActiveDiscount(item)
  if (discount) {
    return calculateDiscountedPrice(item.variant.customerPrice, discount.percentage)
  }
  return item.variant.customerPrice
}

export default function CheckoutClient({ cartItems, animalCartItems }: CheckoutProps) {
    const { data: session } = useSession()
    const router = useRouter()

    // Existing states
    const [province, setProvince] = useState('')
    const [address, setAddress] = useState('')
    const [shippingAddress, setShippingAddress] = useState('')
    const [paymentMethod, setPaymentMethod] = useState('')
    const [termsAccepted, setTermsAccepted] = useState(false)
    const [showFullTerms, setShowFullTerms] = useState(false)
    const [loading, setLoading] = useState(false)
    const [screenshotFile, setScreenshotFile] = useState<File | null>(null)
    const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null)
    const [screenshotPublicId, setScreenshotPublicId] = useState<string | null>(null)
    const [uploadingScreenshot, setUploadingScreenshot] = useState(false)

    // Country and city state
    const [country, setCountry] = useState<CountryKey>('pakistan')
    const [city, setCity] = useState('')

    // Load saved country from localStorage
    useEffect(() => {
        const saved = localStorage.getItem('selectedCountry') as CountryKey | null
        if (saved && saved in COUNTRY_CONFIG) setCountry(saved)
    }, [])

    // Central event tracking — fires once when the checkout page is reached.
    useEffect(() => {
        track('CHECKOUT_START', { metadata: { itemCount: cartItems.length + animalCartItems.length } })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const handleCountryChange = (value: CountryKey) => {
        setCountry(value)
        setProvince('')
        localStorage.setItem('selectedCountry', value)
    }

    const config = COUNTRY_CONFIG[country]
    const { currency } = config

    // Calculate subtotal with discounted prices
    const subtotal =
        cartItems.reduce((sum, item) => sum + item.quantity * getFinalPrice(item), 0) +
        animalCartItems.reduce((sum, item) => sum + item.quantity * item.animal.totalPrice, 0)

    // Calculate original subtotal (without discounts) for showing savings
    const originalSubtotal =
        cartItems.reduce((sum, item) => sum + item.quantity * item.variant.customerPrice, 0) +
        animalCartItems.reduce((sum, item) => sum + item.quantity * item.animal.totalPrice, 0)

    const totalSavings = originalSubtotal - subtotal

    const deliveryCharge = getShippingCharge(country, subtotal)
    const amountUntilFree = getAmountUntilFreeShipping(country, subtotal)
    const total = subtotal + deliveryCharge

    const isOnlinePayment = paymentMethod && !paymentMethod.startsWith('CASH ON DELIVERY')

    const handleScreenshotChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        setScreenshotFile(file)
        setUploadingScreenshot(true)
        try {
            const fd = new FormData()
            fd.append('screenshot', file)
            const res = await fetch('/api/upload/payment-screenshot', { method: 'POST', body: fd })
            if (!res.ok) throw new Error('Upload failed')
            const data = await res.json()
            setScreenshotUrl(data.url)
            setScreenshotPublicId(data.publicId)
        } catch {
            alert('Screenshot upload failed. Please try again.')
            setScreenshotFile(null)
        } finally {
            setUploadingScreenshot(false)
        }
    }

    const handleSubmit = async () => {
        if (!termsAccepted || !paymentMethod) {
            return alert('Please accept terms and select payment method.')
        }
        if (isOnlinePayment && !screenshotUrl) {
            return alert('Please upload your payment screenshot before placing the order.')
        }
        if (!city.trim()) {
            return alert('Please enter your city.')
        }

        setLoading(true)

        // [checkout-debug] Log exactly what's being submitted — if a
        // particular product is failing, this shows whether the bad data is
        // already here on the client (missing product/variant/price) before
        // it even reaches the server.
        // Using console.error (not .log) here on purpose — next.config.ts
        // strips console.log from production builds, but keeps .error/.warn,
        // so this is the only way these show up once you rebuild+deploy.
        console.error('[checkout-debug] submitting cart:', cartItems.map((item: any) => ({
            productId: item?.product?.id,
            productName: item?.product?.productName,
            variantId: item?.variant?.id,
            customerPrice: item?.variant?.customerPrice,
            quantity: item?.quantity,
        })))
        console.error('[checkout-debug] submitting animalCart count:', animalCartItems.length, 'total:', total)

        // Read first-touch source attribution cookie
        let sourceData: Record<string, string> = {}
        try {
            const srcMatch = document.cookie.match(/(?:^|; )aw_src=([^;]*)/)
            if (srcMatch) sourceData = JSON.parse(decodeURIComponent(srcMatch[1]))
        } catch { /* ignore malformed cookie */ }

        const res = await fetch('/api/checkout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                city: city.trim(),
                province,
                address,
                shippingAddress,
                paymentMethod,
                cart: cartItems,
                animalCart: animalCartItems,
                subtotal,
                shippingCharges: deliveryCharge,
                currency,
                country,
                total,
                paymentScreenshotUrl: screenshotUrl ?? undefined,
                paymentScreenshotPublicId: screenshotPublicId ?? undefined,
                ...sourceData,
            }),
        })

        setLoading(false)

        if (res.ok) {
            router.push('/thankyou')
        } else {
            const errorBody = await res.json().catch(() => null)
            console.error('[checkout-debug] checkout request failed:', res.status, errorBody)
            alert(errorBody?.error || 'Checkout failed. Please try again.')
        }
    }

    return (
        <div className="max-w-4xl dark:bg-gray-900 mx-auto p-6">
            <h1 className="text-3xl font-bold text-green-500 mb-6">Checkout Form</h1>

            <form className="space-y-4">
                <input
                    type="text"
                    value={session?.user?.name || ''}
                    disabled
                    className="w-full border dark:border-zinc-600 dark:bg-zinc-800 dark:text-gray-100 p-2 rounded"
                />
                <input
                    type="email"
                    value={session?.user?.email || ''}
                    disabled
                    className="w-full border dark:border-zinc-600 dark:bg-zinc-800 dark:text-gray-100 p-2 rounded"
                />

                <input
                    type="text"
                    placeholder="Mobile No."
                    value={shippingAddress}
                    onChange={e => setShippingAddress(e.target.value)}
                    className="w-full border dark:border-zinc-600 dark:bg-zinc-800 dark:text-gray-100 p-2 rounded"
                />

                {/* Country selector */}
                <div className="space-y-2">
                    <label className="text-sm font-medium">Country *</label>
                    <select
                        value={country}
                        onChange={e => handleCountryChange(e.target.value as CountryKey)}
                        className="w-full border dark:border-zinc-600 dark:bg-zinc-800 dark:text-gray-100 p-2 rounded"
                    >
                        <option value="pakistan">Pakistan</option>
                        <option value="uae">United Arab Emirates (UAE)</option>
                    </select>
                </div>

                {/* City input */}
                <div className="space-y-2">
                    <label className="text-sm font-medium">City *</label>
                    <input
                        type="text"
                        placeholder="Enter your city"
                        value={city}
                        onChange={e => setCity(e.target.value)}
                        className="w-full border dark:border-zinc-600 dark:bg-zinc-800 dark:text-gray-100 p-2 rounded"
                        required
                    />
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                        {deliveryCharge === 0 ? (
                            <span className="font-semibold text-green-500">Free delivery</span>
                        ) : (
                            <>Delivery charges: <span className="font-semibold text-green-500">{currency} {deliveryCharge.toFixed(2)}</span></>
                        )}
                    </p>
                    {amountUntilFree !== null && (
                        <p className="text-xs text-green-600 dark:text-green-400 mt-1">
                            Add {currency} {amountUntilFree.toLocaleString()} more for free delivery
                        </p>
                    )}
                </div>

                <SuggestiveInput
                    suggestions={config.provinces as unknown as string[]}
                    value={province}
                    onChange={(v) => setProvince(v)}
                    placeholder={country === 'uae' ? 'Emirate' : 'Province'}
                />

                <input 
                    type="text" 
                    placeholder="Address/ Shipping Address" 
                    value={address} 
                    onChange={e => setAddress(e.target.value)} 
                    className="w-full border dark:border-zinc-600 dark:bg-zinc-800 dark:text-gray-100 p-2 rounded"
                />

                <div className="mt-6">
                    <h2 className="text-xl font-semibold mb-2">Cart Summary</h2>
                    <table className="w-full border text-sm">
                        <thead>
                            <tr className="border-b">
                                <th className="p-2 text-left">Product/Animal</th>
                                <th className="p-2 text-left">Description</th>
                                <th className="p-2 text-right">Price</th>
                            </tr>
                        </thead>
                        <tbody>
                            {cartItems.map(item => {
                                const discount = getActiveDiscount(item)
                                const finalPrice = getFinalPrice(item)
                                return (
                                    <tr key={`product-${item.id}`} className="border-b">
                                        <td className="p-2">
                                            {item.product.productName}
                                            {discount && (
                                                <span className="ml-2 text-xs bg-red-500 text-white px-1.5 py-0.5 rounded">
                                                    {discount.percentage}% OFF
                                                </span>
                                            )}
                                        </td>
                                        <td className="p-2">Qty: {item.quantity} - {item.variant.packingVolume}</td>
                                        <td className="p-2 text-right">
                                            {discount ? (
                                                <div>
                                                    <span className="text-green-600 font-medium">{currency} {(finalPrice * item.quantity).toFixed(2)}</span>
                                                    <span className="text-gray-400 line-through text-sm ml-2">
                                                        {currency} {(item.variant.customerPrice * item.quantity).toFixed(2)}
                                                    </span>
                                                </div>
                                            ) : (
                                                <span>{currency} {(item.variant.customerPrice * item.quantity).toFixed(2)}</span>
                                            )}
                                        </td>
                                    </tr>
                                )
                            })}
                            {animalCartItems.map(item => (
                                <tr key={`animal-${item.id}`} className="border-b">
                                    <td className="p-2">{item.animal.specie} - {item.animal.breed}</td>
                                    <td className="p-2">Qty: {item.quantity}</td>
                                    <td className="p-2 text-right">{currency} {(item.animal.totalPrice * item.quantity).toFixed(2)}</td>
                                </tr>
                            ))}
                            <tr className="border-t-2">
                                <td colSpan={2} className="text-right p-2">Subtotal:</td>
                                <td className="text-right p-2">{currency} {subtotal.toFixed(2)}</td>
                            </tr>
                            {totalSavings > 0 && (
                                <tr className="text-green-600">
                                    <td colSpan={2} className="text-right p-2">Discount Savings:</td>
                                    <td className="text-right p-2">- {currency} {totalSavings.toFixed(2)}</td>
                                </tr>
                            )}
                            <tr>
                                <td colSpan={2} className="text-right p-2">
                                    Delivery Charges:
                                </td>
                                <td className="text-right p-2">
                                    {deliveryCharge === 0 ? (
                                        <span className="text-green-500 font-medium">Free</span>
                                    ) : (
                                        <>{currency} {deliveryCharge.toFixed(2)}</>
                                    )}
                                </td>
                            </tr>
                            <tr className="font-bold bg-gray-50 dark:bg-gray-800">
                                <td colSpan={2} className="text-right p-2">Total:</td>
                                <td className="text-right p-2 text-green-500">{currency} {total.toFixed(2)}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <div className="mt-4">
                    <h3 className="font-semibold mb-2">Select Payment Method</h3>
                    <div className="flex flex-col gap-2">
                        <label className="flex items-center gap-2">
                            <input
                                type="radio"
                                name="payment"
                                value="Jazz cash 0300-8424741 Muhammad Fiaz Qamar"
                                onChange={e => setPaymentMethod(e.target.value)}
                            />
                            Jazz cash <a href={getWhatsAppUrl("0300-8424741")} target="_blank" rel="noopener noreferrer" className="text-green-600 hover:underline" onClick={e => e.stopPropagation()}>0300-8424741</a> Muhammad Fiaz Qamar
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="radio"
                                name="payment"
                                value="Easypaisa 03354145431 Ghazala Yasmeen"
                                onChange={e => setPaymentMethod(e.target.value)}
                            />
                            Easypaisa <a href={getWhatsAppUrl("03354145431")} target="_blank" rel="noopener noreferrer" className="text-green-600 hover:underline" onClick={e => e.stopPropagation()}>03354145431</a> Ghazala Yasmeen
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="radio"
                                name="payment"
                                value="CASH ON DELIVERY(COD)"
                                onChange={e => { setPaymentMethod(e.target.value); setScreenshotUrl(null); setScreenshotFile(null); setScreenshotPublicId(null) }}
                            />
                            CASH ON DELIVERY(COD)
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="radio"
                                name="payment"
                                value="Bank Alfalah: ZAIDIS INTERNATIONAL: 01531002450497: IBAN PK82ALFH0153001002450497 Swift code ALFHPKKAXXX Chauburji Branch, Lahore Branch Code 0153"
                                onChange={e => setPaymentMethod(e.target.value)}
                            />
                            Bank Alfalah: ZAIDIS INTERNATIONAL: 01531002450497: IBAN PK82ALFH0153001002450497 Swift code ALFHPKKAXXX Chauburji Branch, Lahore Branch Code 0153
                        </label>
                    </div>
                </div>

                {isOnlinePayment && (
                    <div className="mt-4 p-4 border border-green-200 dark:border-green-800 rounded-lg bg-green-50 dark:bg-green-950/20">
                        <h3 className="font-semibold mb-1 text-green-700 dark:text-green-400">Upload Payment Screenshot <span className="text-red-500">*</span></h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                            After transferring the amount, please upload a screenshot of your payment confirmation.
                        </p>
                        <input
                            type="file"
                            accept="image/*"
                            onChange={handleScreenshotChange}
                            className="block w-full text-sm text-gray-700 dark:text-gray-300 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-sm file:font-medium file:bg-green-600 file:text-white hover:file:bg-green-700 cursor-pointer"
                        />
                        {uploadingScreenshot && (
                            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">Uploading...</p>
                        )}
                        {screenshotUrl && !uploadingScreenshot && (
                            <div className="mt-3">
                                <p className="text-xs text-green-600 dark:text-green-400 font-medium mb-1">Screenshot uploaded</p>
                                <img
                                    src={screenshotUrl}
                                    alt="Payment screenshot"
                                    className="max-h-48 rounded border border-green-200 dark:border-green-700 object-contain"
                                />
                            </div>
                        )}
                    </div>
                )}

                <h1 className='text-3xl font-semibold text-green-500'>Privacy</h1>

                <div className="mt-4">
                    <label className="flex items-start gap-2">
                        <div>
                            <p className="text-sm text-gray-700 dark:text-gray-300">
                                Note: Please note that some products are not eligible for a return if the product is "No longer needed."
                                {showFullTerms ? (
                                    <>
                                        {' '}
                                        All customers are hereby notified that as per the terms and conditions of COD, the courier company/Delivery Personnel will not allow the customer to open the package before payment. Customers are subjected to pay for delivery charges when used other delivery services like bus services and courier services or builty services. Prices are subject to change anytime without further notice and animal nexus can cancel any order prior any notice. We reserve the right to change our product's prices at any time without further notice as complied by our suppliers and manufactures. Vaccination will be delivered in cold storage and will have extra charges. Delivery times will be agreed with you at the time of placing your order. Product packaging of actual product delivered may differ based on region and recent stock. You can cancel or change any of your current orders by contacting us on our support number before the dispatch of the order.
                                    </>
                                ) : (
                                    <> <button type="button" onClick={() => setShowFullTerms(true)} className="text-green-500 underline ml-1 text-sm">Read more</button></>
                                )}
                            </p>
                        </div>
                    </label>
                </div>

                <div className="mt-4">
                    <label className="flex items-center gap-2">
                        <input 
                            type="checkbox" 
                            checked={termsAccepted} 
                            onChange={e => setTermsAccepted(e.target.checked)} 
                        />
                        I agree to the Privacy Policy and Terms & Conditions
                    </label>
                </div>

                <Button 
                    type="button" 
                    className="bg-green-500 text-white mt-4" 
                    disabled={loading || !city.trim()} 
                    onClick={handleSubmit}
                >
                    {loading ? 'Placing Order...' : 'Place Order'}
                </Button>

            </form>
        </div>
    )
}