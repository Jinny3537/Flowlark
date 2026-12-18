// Runs before prototype scripts in the preview document.
// Keep this function self-contained: it is serialized into the preview response.
function installPreviewCompatibility() {
  if (!globalThis.crypto || typeof globalThis.crypto.randomUUID === 'function' ||
      typeof globalThis.crypto.getRandomValues !== 'function') return
  Object.defineProperty(globalThis.crypto, 'randomUUID', {
    configurable: true,
    writable: true,
    value: function randomUUID() {
      const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16))
      bytes[6] = (bytes[6] & 15) | 64
      bytes[8] = (bytes[8] & 63) | 128
      const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    }
  })
}

export function compatiblePreviewHtml(html) {
  const source = html.toString('utf8')
  const script = `<script id="flowlark-preview-compat">(${installPreviewCompatibility.toString()})()</script>`
  // Preserve the doctype and execute before the first prototype script. A fragment
  // may contain a head tag in a script template, so only use an earlier head tag.
  const head = /<head\b[^>]*>/i.exec(source)
  const firstScript = /<script\b/i.exec(source)
  const doctype = /^\s*<!doctype\b[^>]*>/i.exec(source)
  const offset = head && (!firstScript || head.index < firstScript.index)
    ? head.index + head[0].length
    : doctype ? doctype[0].length : 0
  return source.slice(0, offset) + script + source.slice(offset)
}
