import { Metadata } from 'next'
import { getSiteUrl } from '@/lib/site-url'

export const metadata: Metadata = {
  title: 'Return Policy — Animal Wellness',
  description: 'Return and refund policy for Animal Wellness orders.',
  robots: { index: false, follow: false },
  alternates: {
    canonical: `${getSiteUrl()}/return-policy`,
  },
}

export default function ReturnPolicyPage() {
  return (
    <div className="min-h-screen bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <div className="container mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-3xl md:text-4xl font-bold mb-8">Return Policy</h1>
        <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
          Our return policy is currently being updated. Please check back soon.
        </p>
      </div>
    </div>
  )
}
