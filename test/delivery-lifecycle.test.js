import { after, test } from 'node:test'
import { cleanup, html, newHub } from './helpers.js'
import { addDeliveryRecord, listDeliveryRecords, updateDeliveryRecord } from '../src/core/delivery-records.js'

const roots = []
after(() => roots.forEach(cleanup))

test('上传原型到研发交付包的主线可闭环', t => {
  const result = newHub(); roots.push(result.root)
  const { root, hub } = result
  hub.createProject({ name: '订单', code: 'orders' })
  hub.createRequirement({ code: 'REQ-1', title: '订单查询', acceptanceCriteria: '有权限用户可查询' })
  hub.addVersion('orders', { versionNo: 'v1', title: '订单列表', html: html('v1'), requirements: ['REQ-1'] })
  hub.setBaseline('orders', 'v1')
  const items = [{ requirement: 'REQ-1', project: 'orders', version: 'v1' }]

  const first = hub.createSnapshot({ name: 'orders-handoff', items, summary: '首版研发交接', acceptance: '主流程可查询' })
  const revision = hub.createSnapshot({ name: 'orders-handoff-r2', items, supersedes: first.name, summary: '补充权限说明', acceptance: '有权限可查询；无权限不可见' })
  t.assert.equal(revision.diff.hasPrevious, true)
  t.assert.equal(revision.diff.from, first.name)

  const feedback = addDeliveryRecord(root, { role: 'developer', id: 'dev-1' }, revision.name, { type: 'feedback', title: '空状态缺少说明', content: '列表为空时没有提示', version: 'orders/v1' })
  addDeliveryRecord(root, { role: 'tester', id: 'tester-1' }, revision.name, { type: 'acceptance', title: '权限验收', content: '已验证未授权用户不可见', status: 'passed', requirement: 'REQ-1' })
  updateDeliveryRecord(root, { role: 'product', id: 'host' }, revision.name, feedback.id, { status: 'resolved', evidence: '已补充空状态' })
  t.assert.equal(listDeliveryRecords(root, revision.name).feedback.resolved, 1)
  t.assert.equal(listDeliveryRecords(root, revision.name).acceptance.passed, 1)

  hub.voidSnapshot(revision.name, '范围已合并到下一轮交付')
  t.assert.throws(() => addDeliveryRecord(root, { role: 'developer', id: 'dev-1' }, revision.name, { type: 'feedback', title: '不应新增', content: '交付已作废' }), e => e.code === 'DELIVERY_VOIDED')
})
