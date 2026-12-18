import { Alert, Button, Card, Form, Input, List, Modal, Select, Space, Tag, Tabs, message } from 'antd';
import { useEffect, useState } from 'react';
import { api } from '@/services/api';
import { fmtTime } from '@/utils/format';

const feedbackStatuses = [{ value: 'open', label: '待处理' }, { value: 'in_progress', label: '处理中' }, { value: 'resolved', label: '已解决' }, { value: 'wont_fix', label: '不处理' }];
const acceptanceStatuses = [{ value: 'passed', label: '通过' }, { value: 'failed', label: '不通过' }, { value: 'blocked', label: '阻塞' }];

export default function DeliveryRecords({ name, items = [], voided = false }: { name: string; items?: any[]; voided?: boolean }) {
  const [data, setData] = useState<any>({ records: [], feedback: {}, acceptance: {} });
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [form] = Form.useForm();
  const [editForm] = Form.useForm();
  const [type, setType] = useState<'feedback' | 'acceptance'>('feedback');
  const [editing, setEditing] = useState<any>(null);
  const [deleting, setDeleting] = useState<any>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const load = async () => { setLoading(true); setLoadError(''); try { setData(await api.deliveryRecords(name)); } catch (cause: any) { const text = cause instanceof Error ? cause.message : '无法读取交付记录'; setLoadError(cause?.code === 'NO_ROUTE' || /团队接口不存在|没有这个接口/.test(text) ? '当前服务尚未启用交付协作接口，请重启 Flowlark 服务后刷新。' : text); } finally { setLoading(false); } };
  useEffect(() => { void load(); void api.teamSession().then(setSession).catch(() => setSession(null)); }, [name]);
  const records = (data.records || []).filter((item: any) => item.type === type).reverse();
  const canWrite = session?.host || ['product', 'developer', 'tester'].includes(session?.role);
  const canWriteType = session?.host || (type === 'feedback' ? ['product', 'developer', 'tester'].includes(session?.role) : ['product', 'tester'].includes(session?.role));
  async function submit(values: any) {
    try { await api.addDeliveryRecord(name, { ...values, type }); form.resetFields(); await load(); message.success(type === 'feedback' ? '研发反馈已记录' : '验收结果已记录'); }
    catch (cause) { message.error(cause instanceof Error ? cause.message : '提交失败'); }
  }
  async function update(record: any, status: string) { try { await api.updateDeliveryRecord(name, record.id, { status }); await load(); } catch (cause) { message.error(cause instanceof Error ? cause.message : '更新失败'); } }
  function startEdit(record: any) { setEditing(record); editForm.setFieldsValue({ title: record.title, content: record.content, evidence: record.evidence || '', status: record.status }); }
  async function saveEdit() {
    try {
      const values = await editForm.validateFields();
      setSavingEdit(true);
      await api.updateDeliveryRecord(name, editing.id, values);
      setEditing(null); await load(); message.success('交付记录已更新');
    } catch (cause) { if (!(cause as any)?.errorFields) message.error(cause instanceof Error ? cause.message : '更新失败'); }
    finally { setSavingEdit(false); }
  }
  async function removeRecord() {
    if (!deleting) return;
    if (!deleteReason.trim()) { message.warning('请填写撤回原因'); return; }
    try { await api.deleteDeliveryRecord(name, deleting.id, deleteReason); setDeleting(null); setDeleteReason(''); await load(); message.success('交付记录已撤回'); }
    catch (cause) { message.error(cause instanceof Error ? cause.message : '撤回失败'); }
  }
  return <div className="delivery-records">
    <Tabs activeKey={type} onChange={(key) => setType(key as any)} items={[{ key: 'feedback', label: `研发反馈 (${data.feedback?.total || 0})` }, { key: 'acceptance', label: `验收结果 (${data.acceptance?.total || 0})` }]} />
    {loadError && <Alert type="warning" showIcon title="交付协作暂不可用" description={loadError} action={<Button size="small" onClick={() => void load()}>重新读取</Button>} />}
    {!session?.role && !session?.host && <Alert type="info" showIcon title="请选择协作角色后提交" description="只读浏览无需登录；研发反馈由研发或测试提交，验收结果由测试或产品提交。" />}
    {voided && <Alert type="info" showIcon title="交付包已作废，记录已冻结" description="历史反馈和验收结果仍可浏览，但不能继续新增、编辑或撤回。需要继续推进时，请创建修订版交付包。" style={{ marginBottom: 16 }} />}
    {canWriteType && !voided && !loadError && <Card size="small" title={type === 'feedback' ? '新增研发反馈' : '记录验收结果'} style={{ marginBottom: 16 }}>
      <Form form={form} layout="vertical" onFinish={submit} initialValues={{ status: type === 'feedback' ? 'open' : 'blocked' }}>
        <Form.Item name="title" label="标题" rules={[{ required: true, message: '请填写标题' }]}><Input placeholder={type === 'feedback' ? '例如：订单列表缺少空状态' : '例如：主流程验收'} /></Form.Item>
        <Form.Item name="content" label={type === 'feedback' ? '问题描述' : '验收说明'} rules={[{ required: true, message: '请填写内容' }]}><Input.TextArea rows={3} placeholder="记录事实、复现步骤或验证结论" /></Form.Item>
        <Space wrap>
          <Form.Item name="requirement" label="关联需求"><Select allowClear placeholder="选择需求" style={{ width: 180 }} options={items.filter((item: any) => item.requirement).map((item: any) => ({ value: item.requirement, label: item.requirement }))} /></Form.Item>
          <Form.Item name="version" label="关联版本"><Select allowClear placeholder="选择版本" style={{ width: 180 }} options={items.map((item: any) => ({ value: `${item.project}/${item.version}`, label: `${item.project}/${item.version}` }))} /></Form.Item>
          <Form.Item name="status" label="结果"><Select style={{ width: 140 }} options={type === 'feedback' ? feedbackStatuses : acceptanceStatuses} /></Form.Item>
        </Space>
        <Form.Item name="evidence" label="证据链接或备注"><Input placeholder="测试地址、截图路径、日志或复现环境" /></Form.Item>
        <Button type="primary" htmlType="submit">提交记录</Button>
      </Form>
    </Card>}
    {!canWriteType && canWrite && !loadError && <Alert type="info" showIcon title="当前角色只读此类记录" description={type === 'feedback' ? '研发反馈由产品、研发或测试维护。' : '验收结果由产品或测试维护。'} />}
    <List loading={loading} locale={{ emptyText: type === 'feedback' ? '暂无研发反馈' : '暂无验收结果' }} dataSource={records} renderItem={(record: any) => record.deletedAt ? <List.Item>
      <List.Item.Meta title={<Space><Tag color="red">已撤回</Tag>{record.title}</Space>} description={<><div>{record.content}</div><div className="muted">原记录：{record.author?.name || record.author?.role || '协作者'} · {fmtTime(record.createdAt)} · 撤回原因：{record.deleteReason || '未填写'}</div></>} />
    </List.Item> : <List.Item actions={canWriteType && !voided ? [<Select key="status" size="small" value={record.status} options={type === 'feedback' ? feedbackStatuses : acceptanceStatuses} onChange={(value) => update(record, value)} />, <Button key="edit" type="link" size="small" onClick={() => startEdit(record)}>编辑</Button>, <Button key="delete" type="link" danger size="small" onClick={() => { setDeleting(record); setDeleteReason(''); }}>撤回</Button>] : undefined}>
      <List.Item.Meta title={<Space>{record.title}<Tag>{record.status}</Tag></Space>} description={<><div>{record.content}</div><div className="muted">{record.author?.name || record.author?.role || '协作者'} · {fmtTime(record.createdAt)}{record.requirement ? ` · ${record.requirement}` : ''}{record.version ? ` · ${record.version}` : ''}</div>{record.evidence && <div>证据：{record.evidence}</div>}</>} />
    </List.Item>} />
    <Modal title="编辑交付记录" open={Boolean(editing)} confirmLoading={savingEdit} onCancel={() => setEditing(null)} onOk={() => void saveEdit()} okText="保存修改">
      <Form form={editForm} layout="vertical">
        <Form.Item name="title" label="标题" rules={[{ required: true, message: '请填写标题' }]}><Input /></Form.Item>
        <Form.Item name="content" label="记录内容" rules={[{ required: true, message: '请填写内容' }]}><Input.TextArea rows={4} /></Form.Item>
        <Form.Item name="status" label="状态"><Select options={type === 'feedback' ? feedbackStatuses : acceptanceStatuses} /></Form.Item>
        <Form.Item name="evidence" label="证据链接或备注"><Input /></Form.Item>
      </Form>
    </Modal>
    <Modal title="撤回交付记录" open={Boolean(deleting)} onCancel={() => setDeleting(null)} onOk={() => void removeRecord()} okText="确认撤回" okButtonProps={{ danger: true }}>
      <Alert type="warning" showIcon title="撤回不会删除审计痕迹" description="记录会保留在交付包历史中，并从统计结果中移除。请填写撤回原因。" />
      <Input.TextArea value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} rows={3} placeholder="例如：重复提交，已合并到另一条反馈" style={{ marginTop: 16 }} />
    </Modal>
  </div>;
}
