// watermark-products.js
// Embosses the Animal Wellness Shop logo onto every product image.
// Resumable: skips images whose URL already points to a wm- file.
//
// Usage:  node watermark-products.js          (dry run — preview only)
//         node watermark-products.js --apply  (actually write)
//         node watermark-products.js --apply --local-only  (skip external URLs)
//
// Recommended:
//   node --expose-gc --max-old-space-size=512 watermark-products.js --apply

require('dotenv').config()
const { PrismaClient } = require('@prisma/client')
const sharp = require('sharp')
const https = require('https')
const http = require('http')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const prisma = new PrismaClient()

const APPLY = process.argv.includes('--apply')
const LOCAL_ONLY = process.argv.includes('--local-only')
const UPLOAD_DIR = path.join(process.cwd(), 'uploads', 'media')
const LOGO_PATH = path.join(process.cwd(), 'public', 'logo-removebg-preview.png')
const PROGRESS_FILE = path.join(process.cwd(), 'watermark-progress.json')
const DOWNLOAD_TIMEOUT_MS = 10000
const LOGO_WIDTH_RATIO = 0.15
const LOGO_OPACITY = 0.4
const LOGO_MARGIN = 16
const GC_EVERY = 50
const PROGRESS_SAVE_EVERY = 200

const BASE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  'https://app.animalwellness.shop'
).replace(/\/$/, '')

const IMAGE_SIGS = ['ffd8ff', '89504e47', '47494638', '52494646']
function isImageBuffer(buf) {
  if (buf.length < 4) return false
  const hex = buf.slice(0, 4).toString('hex')
  return IMAGE_SIGS.some(sig => hex.startsWith(sig))
}

function downloadImage(url) {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith('https') ? https : http
    const req = proto.get(url, { timeout: DOWNLOAD_TIMEOUT_MS, headers: { 'User-Agent': 'AnimalWellnessShop/1.0' } }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        return downloadImage(res.headers.location).then(resolve, reject)
      }
      if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}`))
      const chunks = []
      res.on('data', c => chunks.push(c))
      res.on('end', () => resolve(Buffer.concat(chunks)))
      res.on('error', reject)
    })
    req.on('error', reject)
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')) })
  })
}

function localPathFromUrl(url) {
  const match = url.match(/\/api\/admin\/media\/serve\/([^?]+)/)
  if (!match) return null
  const filename = decodeURIComponent(match[1])
  const full = path.join(UPLOAD_DIR, filename)
  return fs.existsSync(full) ? full : null
}

function isLocalUrl(url) {
  return url.includes('/api/admin/media/serve/') || url.includes('animalwellness.shop/api/admin/media/')
}

function isAlreadyWatermarked(url) {
  const filename = url.split('/').pop().split('?')[0]
  return decodeURIComponent(filename).startsWith('wm-')
}

// Pre-compute logo at common sizes to avoid re-resizing for every image
const logoCache = new Map()
async function getResizedLogo(logoBuffer, targetW) {
  const key = targetW
  if (logoCache.has(key)) return logoCache.get(key)

  const resized = await sharp(logoBuffer)
    .resize({ width: targetW, withoutEnlargement: false })
    .ensureAlpha()
    .composite([{
      input: Buffer.from(
        `<svg><rect x="0" y="0" width="${targetW}" height="${targetW}" fill="white" fill-opacity="${LOGO_OPACITY}"/></svg>`
      ),
      blend: 'dest-in'
    }])
    .png()
    .toBuffer()

  const meta = await sharp(resized).metadata()

  // Keep cache bounded
  if (logoCache.size > 100) logoCache.clear()
  const entry = { buf: resized, h: meta.height || targetW }
  logoCache.set(key, entry)
  return entry
}

async function watermarkSingle(imageBuffer, logoBuffer) {
  const meta = await sharp(imageBuffer).metadata()
  const imgW = meta.width || 800
  const imgH = meta.height || 800
  const logoW = Math.max(Math.round(imgW * LOGO_WIDTH_RATIO), 40)

  const { buf: resizedLogo, h: logoH } = await getResizedLogo(logoBuffer, logoW)

  return sharp(imageBuffer)
    .composite([{
      input: resizedLogo,
      left: Math.max(imgW - logoW - LOGO_MARGIN, 0),
      top: Math.max(imgH - logoH - LOGO_MARGIN, 0)
    }])
    .jpeg({ quality: 90 })
    .toBuffer()
}

function makeFilename(origUrl) {
  const urlBase = origUrl.split('/').pop().split('?')[0]
    .replace(/[^a-zA-Z0-9\-_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .toLowerCase()
    .slice(0, 50)
  const uid = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`
  return `wm-${urlBase}-${uid}.jpg`
}

function tryGC() {
  if (global.gc) global.gc()
}

function saveProgress(data) {
  fs.writeFileSync(PROGRESS_FILE, JSON.stringify(data, null, 2))
}

async function main() {
  const startTime = Date.now()
  console.log(`\n=== Product Image Watermarker (v3 — fast) ===`)
  console.log(`Mode: ${APPLY ? '*** LIVE ***' : 'DRY RUN (pass --apply to write)'}`)
  console.log(`Local only: ${LOCAL_ONLY ? 'YES — skipping external URLs' : 'no — processing all'}`)
  console.log(`Logo: ${LOGO_PATH}`)
  console.log(`Output: ${UPLOAD_DIR}\n`)

  if (!fs.existsSync(LOGO_PATH)) {
    console.error('Logo file not found:', LOGO_PATH)
    process.exit(1)
  }

  const logoBuffer = fs.readFileSync(LOGO_PATH)

  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true })
  }

  const PAGE_SIZE = 1000
  let cursor = 0
  let totalProcessed = 0
  let imagesSinceGC = 0
  const results = { ok: 0, skipped: 0, failed: 0, alreadyDone: 0, skippedExternal: 0 }
  const failures = []

  const totalCount = await prisma.productImage.count()
  console.log(`Total product images in DB: ${totalCount}\n`)

  let hasMore = true
  while (hasMore) {
    const images = await prisma.productImage.findMany({
      select: { id: true, url: true, product: { select: { id: true, productName: true } } },
      orderBy: { id: 'asc' },
      take: PAGE_SIZE,
      ...(cursor > 0 ? { cursor: { id: cursor }, skip: 1 } : {})
    })

    if (images.length === 0) break

    cursor = images[images.length - 1].id

    for (const img of images) {
      totalProcessed++
      const label = `[${img.id}] ${img.product?.productName || 'unknown'}`

      if (isAlreadyWatermarked(img.url)) {
        results.alreadyDone++
        continue
      }

      const isLocal = isLocalUrl(img.url)

      if (LOCAL_ONLY && !isLocal) {
        results.skippedExternal++
        continue
      }

      try {
        let buf
        if (isLocal) {
          const lp = localPathFromUrl(img.url)
          if (!lp) { results.failed++; console.log(`  FAIL ${label} — local file not found`); continue }
          buf = fs.readFileSync(lp)
        } else {
          buf = await downloadImage(img.url)
        }

        if (!isImageBuffer(buf)) {
          results.skipped++
          continue
        }

        const wmBuf = await watermarkSingle(buf, logoBuffer)
        const filename = makeFilename(img.url)
        const outPath = path.join(UPLOAD_DIR, filename)
        const newUrl = `${BASE_URL}/api/admin/media/serve/${encodeURIComponent(filename)}`

        if (APPLY) {
          fs.writeFileSync(outPath, wmBuf)
          await prisma.productImage.update({
            where: { id: img.id },
            data: { url: newUrl, publicId: filename }
          })
        }
        results.ok++
        imagesSinceGC++

        // Log every 20th success to reduce I/O
        if (results.ok % 20 === 0) {
          const elapsed = ((Date.now() - startTime) / 1000).toFixed(0)
          const rate = (results.ok / (Date.now() - startTime) * 1000).toFixed(1)
          console.log(`  OK #${results.ok} ${label} (${rate}/s, ${elapsed}s elapsed)`)
        }
      } catch (err) {
        results.failed++
        failures.push({ id: img.id, error: err.message })
        if (results.failed % 10 === 0) {
          console.log(`  FAIL #${results.failed} ${label} — ${err.message}`)
        }
      }

      if (imagesSinceGC >= GC_EVERY) {
        tryGC()
        imagesSinceGC = 0
      }

      if (totalProcessed % PROGRESS_SAVE_EVERY === 0) {
        const pct = ((totalProcessed / totalCount) * 100).toFixed(1)
        const elapsed = ((Date.now() - startTime) / 1000 / 60).toFixed(1)
        console.log(`\n  >>> ${totalProcessed}/${totalCount} (${pct}%) — OK: ${results.ok} | Fail: ${results.failed} | Done: ${results.alreadyDone} | ExtSkip: ${results.skippedExternal} | ${elapsed}min\n`)
        saveProgress({ totalProcessed, totalCount, ...results, lastId: img.id })
      }
    }

    tryGC()

    if (images.length < PAGE_SIZE) hasMore = false
  }

  const totalElapsed = ((Date.now() - startTime) / 1000 / 60).toFixed(1)
  console.log(`\n=== Done in ${totalElapsed} minutes ===`)
  console.log(`OK: ${results.ok} | Skipped: ${results.skipped} | Failed: ${results.failed} | Already done: ${results.alreadyDone} | External skipped: ${results.skippedExternal}`)
  if (failures.length) {
    console.log(`\nFailed (${failures.length}):`)
    failures.slice(0, 50).forEach(f => console.log(`  [${f.id}] ${f.error}`))
    if (failures.length > 50) console.log(`  ... and ${failures.length - 50} more`)
  }

  saveProgress({ done: true, totalElapsed, totalProcessed, ...results })
}

main()
  .catch(err => {
    console.error('\n!!! Script crashed:', err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
