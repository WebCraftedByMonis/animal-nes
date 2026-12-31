'use client'

import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'

export default function ProductSourceLink({ productId }: { productId: number }) {
  const [link, setLink] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/admin/product-source?id=${productId}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data?.productLink) setLink(data.productLink)
      })
      .catch(() => {})
  }, [productId])

  if (!link) return null

  return (
    <div className="pt-2 text-sm">
      <a
        href={link}
        target="_blank"
        rel="nofollow noopener noreferrer"
        className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
      >
        <ExternalLink className="w-3.5 h-3.5" />
        Source
      </a>
    </div>
  )
}
