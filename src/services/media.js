const IMAGE_URL_PATTERN = /^(https?:\/\/|\/|data:image\/|blob:)/i
const LOCAL_DEV_URL_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i

/**
 * Resolve a stored media URL safely for the current browser origin.
 * Prevents HTTPS pages from requesting dead http://localhost dev media URLs.
 */
export function resolveMediaUrl(value) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (!IMAGE_URL_PATTERN.test(trimmed)) return ''

  if (typeof window !== 'undefined' && window.location?.protocol === 'https:') {
    const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname)
    if (!isLocalHost && LOCAL_DEV_URL_PATTERN.test(trimmed)) {
      return ''
    }
    if (trimmed.toLowerCase().startsWith('http://')) {
      return `https://${trimmed.slice(7)}`
    }
  }

  return trimmed
}

export function isImageUrl(value) {
  return Boolean(resolveMediaUrl(value))
}
