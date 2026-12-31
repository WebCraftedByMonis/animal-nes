'use client'

import { useEffect } from 'react'

const COOKIE_NAME = 'aw_src'
const COOKIE_DAYS = 30

function setCookie(name: string, value: string, days: number) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString()
  document.cookie = `${name}=${encodeURIComponent(value)};expires=${expires};path=/;SameSite=Lax`
}

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'))
  return match ? decodeURIComponent(match[1]) : null
}

function computeSourceLabel(referrer: string, utmSource: string, utmMedium: string): string {
  const src = utmSource.toLowerCase()
  const med = utmMedium.toLowerCase()

  if (src) {
    if (src === 'google' && (med === 'cpc' || med === 'ppc')) return 'Google Ads'
    if (src === 'google') return 'Google Organic'
    if (src === 'facebook') return 'Facebook'
    if (src === 'instagram') return 'Instagram'
    if (src === 'whatsapp') return 'WhatsApp'
    if (src === 'youtube') return 'YouTube'
    if (src === 'tiktok') return 'TikTok'
    if (src === 'twitter' || src === 'x') return 'X/Twitter'
    if (src === 'linkedin') return 'LinkedIn'
    return `Campaign: ${utmSource}`
  }

  if (referrer && !referrer.includes('animalwellness.shop')) {
    if (referrer.includes('google.')) return 'Google Organic'
    if (referrer.includes('facebook.com') || referrer.includes('fb.com')) return 'Facebook'
    if (referrer.includes('instagram.com')) return 'Instagram'
    if (referrer.includes('whatsapp.') || referrer.includes('wa.me')) return 'WhatsApp'
    if (referrer.includes('youtube.com')) return 'YouTube'
    if (referrer.includes('tiktok.com')) return 'TikTok'
    if (referrer.includes('twitter.com') || referrer.includes('x.com')) return 'X/Twitter'
    if (referrer.includes('linkedin.com')) return 'LinkedIn'
    return 'Other'
  }

  return 'Direct'
}

export default function SourceCapture() {
  useEffect(() => {
    if (getCookie(COOKIE_NAME)) return

    const params = new URLSearchParams(window.location.search)
    const referrer = document.referrer || ''
    const utmSource = params.get('utm_source') || ''
    const utmMedium = params.get('utm_medium') || ''
    const utmCampaign = params.get('utm_campaign') || ''
    const landingPage = window.location.pathname + window.location.search

    const sourceLabel = computeSourceLabel(referrer, utmSource, utmMedium)

    const data = JSON.stringify({
      referrer: referrer.substring(0, 500),
      utmSource: utmSource.substring(0, 100),
      utmMedium: utmMedium.substring(0, 100),
      utmCampaign: utmCampaign.substring(0, 200),
      landingPage: landingPage.substring(0, 500),
      sourceLabel,
    })

    setCookie(COOKIE_NAME, data, COOKIE_DAYS)
  }, [])

  return null
}
