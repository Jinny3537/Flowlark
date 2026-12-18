import { after, test } from 'node:test'
import { cleanup, html, newHub } from './helpers.js'
import { addDeliveryRecord, deleteDeliveryRecord, listDeliveryRecords, updateDeliveryRecord } from '../src/core/delivery-records.js'

const roots = []
after(() => roots.forEach(cleanup))

function fixture() {
  const result = newHub(); roots.push(result.root)
  const { hub } = result
  hub.createProject({ name: 'Orders', code: 'orders' })
  hub.createRequirement({ code: 'REQ-1', title: '订单查询' })
  hub.addVersion('orders', { versionNo: 'v1', title: '订单列表', html: html('v1'), requirements: ['REQ-1'] })
  hub.setBaseline('orders', 'v1')
  const snapshot = hub.createSnapshot({ name: 'delivery-1', items: [{ requirement: 'REQ-1', project: 'orders', version: 'v1' }], acceptance: '可以查询' })
  return { ...result, snapshot }
}

test('交付包提供独立门户、版本差异和研发反馈验收记录', t => {
  const { root, hub } = fixture()
  t.assert.match(hub.getSnapshotPortal('delivery-1').toString(), /研发交付包/)
  t.assert.equal(hub.getSnapshotDiff('delivery-1').hasPrevious, false)
  const feedback = addDeliveryRecord(root, { role: 'developer', id: 'dev-1' }, 'delivery-1', { type: 'feedback', title: '空状态缺少说明', content: '列表为空时没有提示', version: 'orders/v1' })
  t.assert.equal(listDeliveryRecords(root, 'delivery-1').feedback.open, 1)
  updateDeliveryRecord(root, { role: 'product', id: 'host' }, 'delivery-1', feedback.id, { status: 'resolved', evidence: '已在新原型补齐' })
  t.assert.equal(listDeliveryRecords(root, 'delivery-1').feedback.resolved, 1)
  t.assert.throws(() => addDeliveryRecord(root, { role: 'developer', id: 'dev-1' }, 'delivery-1', { type: 'acceptance', title: '验收', content: '通过', status: 'passed' }), /当前角色不能提交/)
})

test('交付记录可编辑并可带原因撤回，统计不再包含撤回记录', t => {
  const { root } = fixture()
  const record = addDeliveryRecord(root, { role: 'developer', id: 'dev-1' }, 'delivery-1', { type: 'feedback', title: '旧标题', content: '旧内容' })
  updateDeliveryRecord(root, { role: 'product', id: 'host' }, 'delivery-1', record.id, { title: '新标题', content: '新内容', evidence: '重现步骤已补充' })
  let listed = listDeliveryRecords(root, 'delivery-1')
  t.assert.equal(listed.feedback.total, 1)
  t.assert.equal(listed.records[0].title, '新标题')
  t.assert.throws(() => deleteDeliveryRecord(root, { role: 'product', id: 'host' }, 'delivery-1', record.id, ''), /必须填写原因/)
  const removed = deleteDeliveryRecord(root, { role: 'product', id: 'host' }, 'delivery-1', record.id, '重复提交，合并到另一条反馈')
  t.assert.equal(removed.deleteReason, '重复提交，合并到另一条反馈')
  listed = listDeliveryRecords(root, 'delivery-1')
  t.assert.equal(listed.feedback.total, 0)
  t.assert.equal(listed.records[0].deletedAt !== undefined, true)
})

test('作废交付包冻结已有反馈和验收记录', t => {
  const { root, hub } = fixture()
  const record = addDeliveryRecord(root, { role: 'developer', id: 'dev-1' }, 'delivery-1', { type: 'feedback', title: '问题', content: '待处理' })
  hub.voidSnapshot('delivery-1', '范围已拆分')
  t.assert.throws(() => updateDeliveryRecord(root, { role: 'product', id: 'host' }, 'delivery-1', record.id, { status: 'resolved' }), /交付包已作废/)
  t.assert.throws(() => deleteDeliveryRecord(root, { role: 'product', id: 'host' }, 'delivery-1', record.id, '重复提交'), /交付包已作废/)
})
