export const FREE_SHIPPING_THRESHOLD_PKR = 10_000

export const SHIPPING_RATES: Record<string, { rate: number; currency: string }> = {
  pakistan: { rate: 350, currency: 'PKR' },
  uae: { rate: 25, currency: 'AED' },
}

export function getShippingCharge(country: string, subtotal: number): number {
  const key = country.toLowerCase()
  const config = SHIPPING_RATES[key] ?? SHIPPING_RATES.pakistan

  if (
    key === 'pakistan' &&
    FREE_SHIPPING_THRESHOLD_PKR > 0 &&
    subtotal >= FREE_SHIPPING_THRESHOLD_PKR
  ) {
    return 0
  }

  return config.rate
}

export function getAmountUntilFreeShipping(country: string, subtotal: number): number | null {
  if (country.toLowerCase() !== 'pakistan' || FREE_SHIPPING_THRESHOLD_PKR <= 0) return null
  const remaining = FREE_SHIPPING_THRESHOLD_PKR - subtotal
  return remaining > 0 ? remaining : null
}
