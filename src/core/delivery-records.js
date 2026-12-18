import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { err } from './errors.js'
import { INTERNAL_DIR } from './repo.js'
import { readSnapshot } from './snapshots.js'

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const TYPES = new Set(['feedback', 'acceptance'])
const FEEDBACK_STATUS = new Set(['open', 'in_progress', 'resolved', 'wont_fix'])
const ACCEPTANCE_STATUS = new Set(['passed', 'failed', 'blocked'])

function safeName(name) {
  const value = String(name || '').trim()
  if (!NAME_RE.test(value)) throw err.bad('DELIVERY_NAME_INVALID', '交付包标识不合法')
  return value
}
function dir(root, name) { return path.join(root, INTERNAL_DIR, 'collaboration', 'delivery', safeName(name)) }
function allowed(actor, type) {
  if (type === 'feedback') return ['product', 'developer', 'tester'].includes(actor.role)
  return ['product', 'tester'].includes(actor.role)
}
function all(root, name) {
  const target = dir(root, name)
  if (!fs.existsSync(target)) return []
  return fs.readdirSync(target).filter((item) => item.endsWith('.json')).map((item) => JSON.parse(fs.readFileSync(path.join(target, item), 'utf8')))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
}

export function listDeliveryRecords(root, name) {
  readSnapshot(root, name)
  const records = all(root, name)
  const active = records.filter(item => !item.deletedAt)
  return {
    records,
    feedback: { total: active.filter(item => item.type === 'feedback').length, open: active.filter(item => item.type === 'feedback' && !['resolved', 'wont_fix'].includes(item.status)).length, resolved: active.filter(item => item.type === 'feedback' && ['resolved', 'wont_fix'].includes(item.status)).length },
    acceptance: { total: active.filter(item => item.type === 'acceptance').length, passed: active.filter(item => item.type === 'acceptance' && item.status === 'passed').length, failed: active.filter(item => item.type === 'acceptance' && item.status === 'failed').length, blocked: active.filter(item => item.type === 'acceptance' && item.status === 'blocked').length },
  }
}

export function addDeliveryRecord(root, actor, name, body) {
  const snapshot = readSnapshot(root, name)
  if (snapshot.status === 'void') throw err.conflict('DELIVERY_VOIDED', '交付包已作废，不能新增反馈或验收记录')
  const type = String(body.type || '')
  if (!TYPES.has(type) || !allowed(actor, type)) throw err.forbidden('DELIVERY_RECORD_FORBIDDEN', '当前角色不能提交此类交付记录')
  const title = String(body.title || '').trim()
  const content = String(body.content || '').trim()
  if (!title || title.length > 240 || !content || content.length > 10000) throw err.bad('DELIVERY_RECORD_INVALID', '请填写标题和 1–10000 字的记录内容')
  const status = String(body.status || (type === 'feedback' ? 'open' : 'blocked'))
  const statuses = type === 'feedback' ? FEEDBACK_STATUS : ACCEPTANCE_STATUS
  if (!statuses.has(status)) throw err.bad('DELIVERY_STATUS_INVALID', '交付记录状态不合法')
  const requirement = String(body.requirement || '').trim()
  if (requirement && !(snapshot.items || []).some(item => item.requirement === requirement)) throw err.bad('DELIVERY_REQUIREMENT_INVALID', '需求不在本次冻结交付范围内')
  const version = String(body.version || '').trim()
  if (version && !(snapshot.items || []).some(item => `${item.project}/${item.version}` === version || item.version === version)) throw err.bad('DELIVERY_VERSION_INVALID', '版本不在本次冻结交付范围内')
  const record = {
    id: crypto.randomUUID(), snapshot: snapshot.name, type, status, title, content,
    evidence: String(body.evidence || '').trim(), requirement: requirement || null, version: version || null,
    replyTo: body.replyTo ? String(body.replyTo) : null,
    author: { role: actor.role, id: actor.id || 'host', name: actor.user?.name || null },
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  }
  const target = dir(root, name)
  fs.mkdirSync(target, { recursive: true })
  fs.writeFileSync(path.join(target, `${record.id}.json`), JSON.stringify(record, null, 2) + '\n', { flag: 'wx' })
  return record
}

export function updateDeliveryRecord(root, actor, name, id, body) {
  const snapshot = readSnapshot(root, name)
  if (snapshot.status === 'void') throw err.conflict('DELIVERY_VOIDED', '交付包已作废，不能修改或撤回交付记录')
  const target = dir(root, name)
  const file = path.join(target, `${String(id)}.json`)
  if (!fs.existsSync(file)) throw err.notFound('交付记录')
  const record = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (record.deletedAt) throw err.conflict('DELIVERY_RECORD_DELETED', '交付记录已撤回，不能继续修改')
  if (record.type === 'feedback' && !['product', 'developer', 'tester'].includes(actor.role)) throw err.forbidden('DELIVERY_RECORD_FORBIDDEN', '当前角色不能更新研发反馈')
  if (record.type === 'acceptance' && !['product', 'tester'].includes(actor.role)) throw err.forbidden('DELIVERY_RECORD_FORBIDDEN', '当前角色不能更新验收结果')
  const status = body.status === undefined ? record.status : String(body.status)
  const statuses = record.type === 'feedback' ? FEEDBACK_STATUS : ACCEPTANCE_STATUS
  if (!statuses.has(status)) throw err.bad('DELIVERY_STATUS_INVALID', '交付记录状态不合法')
  if (body.title !== undefined) {
    const title = String(body.title || '').trim()
    if (!title || title.length > 240) throw err.bad('DELIVERY_RECORD_INVALID', '记录标题不能为空且不能超过 240 字')
    record.title = title
  }
  if (body.evidence !== undefined) record.evidence = String(body.evidence || '').trim()
  if (body.content !== undefined) {
    const content = String(body.content || '').trim()
    if (!content || content.length > 10000) throw err.bad('DELIVERY_RECORD_INVALID', '记录内容不能为空且不能超过 10000 字')
    record.content = content
  }
  record.status = status; record.updatedAt = new Date().toISOString()
  fs.writeFileSync(file, JSON.stringify(record, null, 2) + '\n')
  return record
}

export function deleteDeliveryRecord(root, actor, name, id, reason = '') {
  const snapshot = readSnapshot(root, name)
  if (snapshot.status === 'void') throw err.conflict('DELIVERY_VOIDED', '交付包已作废，不能修改或撤回交付记录')
  const target = dir(root, name)
  const file = path.join(target, `${String(id)}.json`)
  if (!fs.existsSync(file)) throw err.notFound('交付记录')
  const record = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (record.type === 'feedback' && !['product', 'developer', 'tester'].includes(actor.role)) throw err.forbidden('DELIVERY_RECORD_FORBIDDEN', '当前角色不能撤回研发反馈')
  if (record.type === 'acceptance' && !['product', 'tester'].includes(actor.role)) throw err.forbidden('DELIVERY_RECORD_FORBIDDEN', '当前角色不能撤回验收结果')
  if (record.deletedAt) return record
  const note = String(reason || '').trim()
  if (!note || note.length > 1000) throw err.bad('DELIVERY_RECORD_DELETE_REASON_REQUIRED', '撤回记录必须填写原因（1–1000 字）')
  record.deletedAt = new Date().toISOString()
  record.deletedBy = { role: actor.role, id: actor.id || 'host', name: actor.user?.name || null }
  record.deleteReason = note
  record.updatedAt = record.deletedAt
  fs.writeFileSync(file, JSON.stringify(record, null, 2) + '\n')
  return record
}
