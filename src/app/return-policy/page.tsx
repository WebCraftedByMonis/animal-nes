import { Metadata } from 'next'
import Link from 'next/link'
import { getSiteUrl } from '@/lib/site-url'

export const metadata: Metadata = {
  title: 'Returns & Exchanges — Animal Wellness',
  description: 'Return, exchange, and refund policy for Animal Wellness orders. 30-day returns on unopened products.',
  alternates: {
    canonical: `${getSiteUrl()}/return-policy`,
  },
}

export default function ReturnPolicyPage() {
  return (
    <div className="min-h-screen bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <div className="container mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-3xl md:text-4xl font-bold mb-8">Returns &amp; Exchanges</h1>

        <p className="text-gray-700 dark:text-gray-300 leading-relaxed mb-8">
          We want you to be completely happy with your order. If something isn&rsquo;t right, here is how returns and exchanges work.
        </p>

        <section className="mb-8">
          <h2 className="text-2xl font-semibold mb-3">30-day returns</h2>
          <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
            You can return products within 30 days of delivery, as long as they are <strong>unopened, unused and in their original packaging</strong>. For hygiene and safety reasons, we cannot accept returns of opened food, supplements or care products.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-2xl font-semibold mb-3">Items that cannot be returned</h2>
          <ul className="list-disc pl-6 space-y-2 text-gray-700 dark:text-gray-300 leading-relaxed">
            <li><strong>Refrigerated items, including vaccines</strong>, cannot be returned or exchanged, because we cannot guarantee they were stored correctly after delivery.</li>
            <li>Products that have been opened or used.</li>
            <li>Products returned without their original packaging.</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className="text-2xl font-semibold mb-3">Your options</h2>
          <p className="text-gray-700 dark:text-gray-300 leading-relaxed mb-3">
            When we receive your return and confirm it is unopened, you can choose:
          </p>
          <ul className="list-disc pl-6 space-y-2 text-gray-700 dark:text-gray-300 leading-relaxed">
            <li><strong>Money back</strong> to your original payment method</li>
            <li><strong>An exchange</strong> for another product</li>
            <li><strong>Store credit</strong> to use on a future order</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className="text-2xl font-semibold mb-3">Return delivery costs</h2>
          <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
            The customer is responsible for the cost of sending the product back to us. We recommend using a trackable delivery service, as we cannot be responsible for returns lost in transit.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-2xl font-semibold mb-3">Damaged, faulty or wrong items</h2>
          <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
            If your order arrives damaged or you receive the wrong product, this is our mistake, not yours. Please contact us within 48 hours of delivery with a photo of the item and packaging. We will send a replacement or give you a full refund, and <strong>we will cover the delivery costs</strong>. This also applies to refrigerated items that arrive damaged.
          </p>
        </section>

        <section className="mb-8">
          <h2 className="text-2xl font-semibold mb-3">How to start a return</h2>
          <ol className="list-decimal pl-6 space-y-2 text-gray-700 dark:text-gray-300 leading-relaxed">
            <li>Contact our Customer Care team with your <strong>order number</strong> and the product you want to return.</li>
            <li>We will confirm your return and send you the return address.</li>
            <li>Send the product back in its original, unopened packaging.</li>
            <li>Once we receive and check it, we will process your refund, exchange or store credit and let you know.</li>
          </ol>
        </section>

        <section className="mb-8">
          <h2 className="text-2xl font-semibold mb-3">Questions?</h2>
          <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
            Our Customer Care team is available 10 AM to 5 PM on working days. <Link href="/contact" className="text-emerald-600 dark:text-emerald-400 underline">Contact us</Link> via WhatsApp or through our contact page.
          </p>
        </section>
      </div>
    </div>
  )
}
