import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Alert, App, Button, Modal, Select, Space, Table, Tag } from 'antd';
import { api } from '@/services/api';
import { errorText } from '@/services/requestModel.js';
import { contextualRoute } from './workflowModel.js';

export function MilestoneVersionLinks({ item, writable, onManage }: {
  item: any; writable: boolean; onManage: () => void;
}) {
  const versions = item?.versions || [];
  const location = useLocation();
  return <section className="fl-detail-section">
    <h2>项目版本与资料 · {versions.length}</h2>
    <Space>
      <span className="fl-muted">原型、技术规格说明书和附件直接沿用项目版本中的资料。</span>
      {writable && item ? <Button type="link" size="small" onClick={onManage}>关联项目版本</Button> : null}
    </Space>
    {versions.length ? <Table
      rowKey={(entry: any) => `${entry.project}:${entry.version}`}
      size="small"
      pagination={false}
      dataSource={versions}
      locale={{ emptyText: '尚未关联项目版本' }}
      columns={[
        { title: '版本', render: (_, entry: any) => entry.missing
          ? <span>{entry.project} / {entry.version} · 已缺失</span>
          : <Link to={contextualRoute(`/projects/${encodeURIComponent(entry.project)}/versions/${encodeURIComponent(entry.version)}`, location.pathname + location.search, `迭代 ${item.name}`)}>{entry.project} / {entry.version} · {entry.title}</Link> },
        { title: '状态', width: 130, render: (_, entry: any) => <Space size={4}><Tag color={entry.display?.color}>{entry.display?.label}</Tag>{entry.currentBaseline ? <Tag color="success">基线</Tag> : null}</Space> },
        { title: '资料', width: 320, render: (_, entry: any) => <Space size={[4, 4]} wrap>
          {entry.platforms?.length ? <span>{entry.platforms.map((p: string) => p === 'web' ? 'Web' : p === 'mobile' ? '移动端' : p).join(' / ')} 原型</span> : null}
          {entry.hasSpec ? <Link to={contextualRoute(`/projects/${encodeURIComponent(entry.project)}/versions/${encodeURIComponent(entry.version)}?tab=spec`, location.pathname + location.search, `迭代 ${item.name}`)}>技术规格说明书</Link> : null}
          {entry.attachments?.length ? <Link to={contextualRoute(`/projects/${encodeURIComponent(entry.project)}/versions/${encodeURIComponent(entry.version)}?tab=files`, location.pathname + location.search, `迭代 ${item.name}`)}>附件 {entry.attachments.length}</Link> : null}
          {!entry.platforms?.length && !entry.hasSpec && !entry.attachments?.length ? <span className="fl-muted">暂无资料</span> : null}
        </Space> },
      ]}
    /> : <p className="fl-muted">尚未关联项目版本。关联后可直接打开该版本的原型、技术规格说明书和附件。</p>}
  </section>;
}

export function MilestoneVersionDialog({ open, item, projects, writable, onClose, onChanged }: {
  open: boolean; item: any; projects: any[]; writable: boolean; onClose: () => void; onChanged: () => Promise<void> | void;
}) {
  const { message } = App.useApp();
  const [selected, setSelected] = useState<any[]>([]);
  const [options, setOptions] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setSelected((item?.versions || []).map((entry: any) => ({ project: entry.project, version: entry.version })));
    setError('');
    setLoading(true);
    let active = true;
    Promise.all(projects.map(project => api.listVersions(project.slug, { includeDraft: true, includeVoid: false })))
      .then(lists => { if (active) setOptions(lists.flatMap((versions, index) => versions.map(version => ({
        value: `${projects[index].slug}:${version.versionNo}`,
        label: `${projects[index].name || projects[index].slug} / ${version.versionNo} · ${version.title}`,
      })))) })
      .catch(e => { if (active) setError(errorText(e, '无法读取项目版本')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, item?.versions]);
  const save = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await api.updateMilestone(item.name, { versions: selected, expectedRevision: item.revision });
      message.success('项目版本关联已更新');
      onClose();
      await onChanged();
    } catch (e) {
      setError(errorText(e, '关联项目版本失败'));
    } finally { setBusy(false); }
  };
  return <Modal
    title="关联项目版本"
    open={open}
    width={640}
    okText="保存"
    confirmLoading={busy}
    okButtonProps={{ disabled: !writable }}
    onOk={() => void save()}
    onCancel={onClose}
  >
    {error ? <Alert type="error" showIcon title={error} /> : null}
    <p className="fl-muted">关联后，迭代可以直接打开该版本下的原型、技术规格说明书和附件。</p>
    <Select
      mode="multiple"
      aria-label="项目版本"
      style={{ width: '100%' }}
      loading={loading}
      value={selected.map(entry => `${entry.project}:${entry.version}`)}
      onChange={values => setSelected(values.map(value => { const [project, version] = value.split(':'); return { project, version }; }))}
      options={options}
      placeholder="选择一个或多个项目版本"
    />
  </Modal>;
}
