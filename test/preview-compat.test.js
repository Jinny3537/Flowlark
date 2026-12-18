import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'
import { compatiblePreviewHtml } from '../src/server/preview-compat.js'
import { editablePreviewHtml } from '../src/server/index.js'

const marker = '<script id="flowlark-preview-compat">'
function runScripts(source, crypto) {
  const context = vm.createContext({ crypto })
  for (const match of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    vm.runInContext(match[1], context)
  }
  return context
}

test('LAN initialization succeeds with secure RFC 4122 v4 UUIDs before prototype scripts run', () => {
  let calls = 0
  const crypto = { getRandomValues(bytes) { calls++; return webcrypto.getRandomValues(bytes) } }
  const source = '<!DOCTYPE html><html><head><meta charset="utf-8"><script>globalThis.ids = Array.from({length: 100}, () => crypto.randomUUID())</script></head><body>原型</body></html>'
  assert.throws(() => runScripts(source, crypto), /randomUUID/)
  const { ids } = runScripts(compatiblePreviewHtml(Buffer.from(source)), crypto)
  assert.equal(calls, 100)
  assert.equal(new Set(ids).size, 100)
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.ok(compatiblePreviewHtml(source).startsWith('<!DOCTYPE html>'))
})

test('preserves native randomUUID and does not substitute weak randomness', () => {
  const native = () => 'native'
  const crypto = { randomUUID: native }
  runScripts(compatiblePreviewHtml(''), crypto)
  assert.equal(crypto.randomUUID, native)
  const missing = {}
  runScripts(compatiblePreviewHtml(''), missing)
  assert.equal(missing.randomUUID, undefined)
  assert.doesNotThrow(() => runScripts(compatiblePreviewHtml(''), undefined))
})

test('fragments, head attributes and script templates all receive the shim before scripts', () => {
  for (const source of [
    '<HEAD data-theme="dark"><script>globalThis.id = crypto.randomUUID()</script></HEAD>',
    '<!doctype html><script>globalThis.id = crypto.randomUUID()</script>',
    '<script>const template = "<head>"; globalThis.id = crypto.randomUUID()</script>'
  ]) {
    const result = runScripts(compatiblePreviewHtml(source), { getRandomValues: bytes => webcrypto.getRandomValues(bytes) })
    assert.equal(typeof result.id, 'string')
  }
})

test('editor serialization retains original source without compatibility code', () => {
  const original = '<!doctype html><html><head></head><body>原型</body></html>'
  const result = compatiblePreviewHtml(editablePreviewHtml(Buffer.from(original)))
  assert.ok(result.includes(marker))
  const savedSource = /const originalHtml = (.+)/.exec(result)
  assert.equal(JSON.parse(savedSource[1]), original)
})
