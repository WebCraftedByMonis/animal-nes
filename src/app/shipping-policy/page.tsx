import { Metadata } from 'next'
import Link from 'next/link'
import { getSiteUrl } from '@/lib/site-url'

export const metadata: Metadata = {
  title: 'Shipping Policy — Animal Wellness',
  description: 'Shipping rates, delivery times, and free delivery policy for Animal Wellness orders in Pakistan and UAE.',
  alternates: {
    canonical: `${getSiteUrl()}/shipping-policy`,
  },
}

export default function ShippingPolicyPage() {
  return (
    <div className="min-h-screen bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <div className="container mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-3xl md:text-4xl font-bold mb-8">Shipping Policy</h1>

        <section className="mb-10">
          <h2 className="text-2xl font-semibold mb-4">Pakistan</h2>
          <ul className="list-disc pl-6 space-y-2 text-gray-700 dark:text-gray-300 leading-relaxed">
            <li>Delivery within <strong>3–5 working days</strong> via TCS.</li>
            <li>Orders are dispatched within <strong>24 hours</strong> on working days.</li>
            <li>Delivery charge: <strong>PKR 350</strong>.</li>
            <li><strong>FREE delivery</strong> on orders of PKR 10,000 or more.</li>
            <li><strong>Cash on Delivery (COD)</strong> available nationwide.</li>
          </ul>
        </section>

        <section className="mb-10">
          <h2 className="text-2xl font-semibold mb-4">UAE</h2>
          <ul className="list-disc pl-6 space-y-2 text-gray-700 dark:text-gray-300 leading-relaxed">
            <li>Delivery within <strong>5–7 working days</strong>.</li>
            <li>Delivery charge: <strong>AED 25</strong>.</li>
            <li>Online payment only — no COD.</li>
          </ul>
        </section>

        <p className="text-gray-600 dark:text-gray-400 text-sm">
          Questions? <Link href="/contact" className="text-emerald-600 dark:text-emerald-400 underline">Contact us</Link>.
        </p>
      </div>
    </div>
  )
}
