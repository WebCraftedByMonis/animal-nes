import { NextRequest, NextResponse } from 'next/server'
import { readFile, writeFile } from 'fs/promises'
import { existsSync } from 'fs'
import path from 'path'
import sharp from 'sharp'

const UPLOAD_DIR = path.join(process.cwd(), 'uploads', 'media')
const LOGO_PATH = path.join(process.cwd(), 'public', 'logo.png')
const CACHE_DIR = path.join(UPLOAD_DIR, '.wm-cache')
const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp'])
const LOGO_WIDTH_RATIO = 0.25
const LOGO_OPACITY = 0.6

const MIME_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  avi: 'video/x-msvideo',
}

let logoBuffer: Buffer | null = null
async function getLogo(): Promise<Buffer | null> {
  if (logoBuffer) return logoBuffer
  if (!existsSync(LOGO_PATH)) return null
  logoBuffer = await readFile(LOGO_PATH)
  return logoBuffer
}

async function getWatermarked(filePath: string, safeName: string): Promise<Buffer> {
  const cachePath = path.join(CACHE_DIR, safeName)
  if (existsSync(cachePath)) return readFile(cachePath)

  const [original, logo] = await Promise.all([readFile(filePath), getLogo()])
  if (!logo) return original

  const meta = await sharp(original).metadata()
  const imgW = meta.width || 800
  const imgH = meta.height || 800
  const logoW = Math.max(Math.round(imgW * LOGO_WIDTH_RATIO), 60)

  const resizedLogo = await sharp(logo)
    .resize({ width: logoW, withoutEnlargement: false })
    .ensureAlpha()
    .composite([{
      input: Buffer.from(
        `<svg><rect x="0" y="0" width="${logoW}" height="${logoW}" fill="white" fill-opacity="${LOGO_OPACITY}"/></svg>`
      ),
      blend: 'dest-in' as const
    }])
    .png()
    .toBuffer()

  const logoMeta = await sharp(resizedLogo).metadata()
  const logoH = logoMeta.height || logoW

  const result = await sharp(original)
    .composite([{
      input: resizedLogo,
      left: Math.round((imgW - logoW) / 2),
      top: Math.round((imgH - logoH) / 2)
    }])
    .jpeg({ quality: 90 })
    .toBuffer()

  try {
    if (!existsSync(CACHE_DIR)) {
      const { mkdir } = await import('fs/promises')
      await mkdir(CACHE_DIR, { recursive: true })
    }
    await writeFile(cachePath, result)
  } catch {}

  return result
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  const { filename } = await params

  const safeName = path.basename(filename)
  const filePath = path.join(UPLOAD_DIR, safeName)

  if (!existsSync(filePath)) {
    return new NextResponse('Not found', { status: 404 })
  }

  const ext = safeName.split('.').pop()?.toLowerCase() ?? ''
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream'

  let buffer: Buffer
  if (IMAGE_EXTS.has(ext)) {
    try {
      buffer = await getWatermarked(filePath, safeName)
    } catch {
      buffer = await readFile(filePath)
    }
  } else {
    buffer = await readFile(filePath)
  }

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': IMAGE_EXTS.has(ext) ? 'image/jpeg' : contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}
