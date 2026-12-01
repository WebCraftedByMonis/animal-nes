'use client'

export default function ProductImageWatermark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dims = size === 'sm' ? 'w-[4.5rem] h-[4.5rem]' : size === 'lg' ? 'w-[10.5rem] h-[10.5rem]' : 'w-[7.5rem] h-[7.5rem]'

  return (
    <img
      src="/logo.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`absolute top-1.5 left-1.5 ${dims} opacity-60 pointer-events-none select-none z-10`}
    />
  )
}
