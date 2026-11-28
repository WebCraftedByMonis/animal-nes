'use client'

export default function ProductImageWatermark({
  size = 'md',
  position = 'bl'
}: {
  size?: 'sm' | 'md' | 'lg'
  position?: 'bl' | 'br'
}) {
  const dims = size === 'sm' ? 'w-6 h-6' : size === 'lg' ? 'w-14 h-14' : 'w-10 h-10'
  const pos = position === 'br' ? 'bottom-1.5 right-1.5' : 'bottom-1.5 left-1.5'

  return (
    <img
      src="/logo-removebg-preview.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`absolute ${pos} ${dims} opacity-40 pointer-events-none select-none z-10`}
    />
  )
}
