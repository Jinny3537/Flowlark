import { after, describe, test } from 'node:test'
import { cleanup, html, newHub } from './helpers.js'

const dirs = []
after(() => dirs.forEach(cleanup))

describe('迭代', () => {
  test('新迭代保存目标、负责人和计划中状态', (t) => {
    const { root, hub } = newHub()
    dirs.push(root)
    const item = hub.createMilestone({ name: 'S0', title: '启动', goal: '完成联调', owner: 'zhangsan' })
    t.assert.strictEqual(item.goal, '完成联调')
    t.assert.strictEqual(item.owner, 'zhangsan')
    t.assert.strictEqual(item.status, 'planning')
  })

  test('显式固定需求、项目和版本，并报告草稿与基线漂移', (t) => {
    const { root, hub } = newHub()
    dirs.push(root)
    hub.createProject({ name: '订单', code: 'orders' })
    hub.createRequirement({ code: 'REQ-1', title: '需求一' })
    hub.addVersion('orders', { versionNo: 'v1', title: '一版', html: html(), requirements: ['REQ-1'] })
    const item = hub.createMilestone({
      name: '2026-S12', title: 'S12', items: [{ requirement: 'REQ-1', project: 'orders', version: 'v1' }]
    })
    t.assert.strictEqual(item.items[0].version, 'v1')
    t.assert.ok(item.warnings.some((warning) => warning.code === 'VERSION_DRAFT'))
    t.assert.ok(item.warnings.some((warning) => warning.code === 'BASELINE_DRIFT'))
    hub.setBaseline('orders', 'v1')
    t.assert.strictEqual(hub.getMilestone('2026-S12').ready, true)
  })

  test('引用不存在的需求或版本时提前拒绝', (t) => {
    const { root, hub } = newHub()
    dirs.push(root)
    hub.createProject({ name: '订单', code: 'orders' })
    t.assert.throws(() => hub.createMilestone({ name: 'S1', items: [{ requirement: 'REQ-X', project: 'orders', version: 'v1' }] }),
      (e) => e.code === 'MILESTONE_REQUIREMENT_MISSING')
  })

  test('迭代可直接关联项目版本并带出该版本资料', (t) => {
    const { root, hub } = newHub()
    dirs.push(root)
    hub.createProject({ name: '订单', code: 'orders' })
    hub.addVersion('orders', { versionNo: 'v1', title: '一版', html: html() })
    hub.setSpec('orders', 'v1', '# 技术规格说明书\n\n背景与目标')
    hub.addAttachment('orders', 'v1', { name: '评审纪要.md', content: '# 评审纪要' })

    hub.createRequirement({ code: 'REQ-DOC', title: '文档需求', project: 'orders' })
    hub.addVersion('orders', { versionNo: 'v2', title: '二版', html: html(), requirements: ['REQ-DOC'] })
    const created = hub.createMilestone({
      name: 'DOC-1', project: 'orders', versionNo: 'v1', requirements: ['REQ-DOC'],
      items: [{ requirement: 'REQ-DOC', project: 'orders', version: 'v2' }],
      versions: [{ project: 'orders', version: 'v1' }]
    })
    t.assert.strictEqual(created.versions.length, 1)
    t.assert.strictEqual(created.versions[0].hasSpec, true)
    t.assert.strictEqual(created.versions[0].attachments[0].name, '评审纪要.md')
    t.assert.strictEqual(created.items.length, 1)
    t.assert.ok(!created.ready, '草稿版本和基线漂移仍按原有规则提示')

    const updated = hub.updateMilestone('DOC-1', { versions: [] })
    t.assert.deepStrictEqual(updated.versions, [])
    t.assert.throws(() => hub.updateMilestone('DOC-1', { versions: [{ project: 'orders', version: 'v404' }] }),
      (e) => e.code === 'NOT_FOUND')
    t.assert.deepStrictEqual(hub.getMilestone('DOC-1').versions, [])
  })

  test('删除迭代进入回收站并可恢复，名称被重新占用时拒绝恢复', (t) => {
    const { root, hub } = newHub()
    dirs.push(root)
    const created = hub.createMilestone({ name: 'DEL-1', title: '待删除', goal: '验证删除' })
    hub.removeMilestone('DEL-1')
    t.assert.throws(() => hub.getMilestone('DEL-1'), (e) => e.code === 'NOT_FOUND')
    const trashed = hub.listDeletedMilestones()
    t.assert.strictEqual(trashed.length, 1)
    t.assert.strictEqual(trashed[0].name, 'DEL-1')
    const restored = hub.restoreMilestone(trashed[0].id)
    t.assert.strictEqual(restored.name, 'DEL-1')
    t.assert.strictEqual(hub.getMilestone('DEL-1').goal, created.goal)
    t.assert.deepStrictEqual(hub.listDeletedMilestones(), [])

    hub.removeMilestone('DEL-1')
    hub.createMilestone({ name: 'DEL-1', title: '同名新迭代' })
    const conflict = hub.listDeletedMilestones()[0]
    t.assert.throws(() => hub.restoreMilestone(conflict.id), (e) => e.code === 'MILESTONE_EXISTS')
    t.assert.strictEqual(hub.getMilestone('DEL-1').title, '同名新迭代')
  })
})
