import path from 'node:path'
import { err } from '../core/errors.js'
import { ok } from './ui.js'
import { hub } from './commands.js'

export async function exportPackage(pos, values) {
  const [type, name] = pos
  if (!['req', 'requirement', 'milestone', 'delivery', 'snapshot'].includes(type) || !name) {
    throw err.bad('EXPORT_INPUT_INVALID', '用法：flowlark export delivery <标识> -d <目录>、flowlark export req <编号> -d <目录> 或 flowlark export milestone <标识> -d <目录>')
  }
  const h = hub()
  const output = values.dir ? path.resolve(values.dir) : null
  if (type === 'delivery' || type === 'snapshot') {
    const result = h.exportSnapshot(name, output)
    ok(`已导出研发交付包到 ${result.file}`)
    return
  }
  const result = type === 'milestone' ? await h.exportMilestone(name, output) : await h.exportRequirement(name, output)
  ok(`已导出 ${result.itemCount} 个版本到 ${result.outputDir}`)
}

export function deliveryContext(pos, values) {
  const name = pos[0]
  if (!name) throw err.bad('DELIVERY_REQUIRED', '请提供交付标识', 'flowlark context <交付标识>')
  const h = hub()
  const relative = values.json ? 'delivery/flowlark-context.json' : 'delivery/implementation-context.md'
  process.stdout.write(h.getSnapshotFile(name, relative).toString('utf8'))
}
