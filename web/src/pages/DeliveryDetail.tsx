import { CompatList } from '@/components/CompatList';
import { contextualRoute } from './workflowModel.js';
import { SourceContext } from './WorkflowLinks';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Alert, App, Button, Descriptions, Input, Modal, Space, Tabs, Tag } from 'antd';
import { DownloadOutlined, LinkOutlined } from '@ant-design/icons';
import { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { State } from '@/components/State';
import { api } from '@/services/api';
import { fmtTime, fmtSize, textOf } from '@/utils/format';
import { purposeLabels } from './delivery/DeliveryComposer';
import DeliveryRecords from './delivery/DeliveryRecords';
import './delivery/Delivery.css';

const fileKinds: Record<string, string> = { portal: '独立门户', prototype: '产品原型', spec: '技术规格说明书', requirement: '需求文档', delivery: '研发交付文档', attachment: '附件', metadata: '版本信息' };
export default function DeliveryDetail() {
  const { name = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const linked = (target: string) => contextualRoute(target, location.pathname + location.search, `交付 ${name}`);
  const { message } = App.useApp();
  const [item, setItem] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState('');
  const [diff, setDiff] = useState<any>(null);
  const [kind, setKind] = useState('all');
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);
  const load = useCallback(async () => {
    if (!name) return;
    setLoading(true); setError(''); setItem(null);
    try {
      const snapshot = await api.getSnapshot(name)
      setItem(snapshot)
      if (snapshot.diff) setDiff(snapshot.diff)
      else {
        try { setDiff(await api.getSnapshotDiff(name)) }
        catch { setDiff(null) }
      }
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : '无法读取交付包'); }
    finally { setLoading(false); }
  }, [name]);
  useEffect(() => { void load(); }, [load]);
  async function download(relative?: string) {
    setDownloading(relative || 'package');
    try {
      const response = await fetch(`/api/snapshots/${encodeURIComponent(name)}/${relative ? `file?path=${encodeURIComponent(relative)}` : 'download'}`);
      if (!response.ok) { const result = await response.json(); throw new Error(result.message || '下载失败'); }
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = relative?.split('/').pop() || `${name}.zip`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) { message.error(cause instanceof Error ? cause.message : '下载失败'); }
    finally { setDownloading(''); }
  }
  async function voidDelivery() {
    if (!voidReason.trim()) { message.warning('请填写作废原因'); return; }
    setVoiding(true);
    try { await api.voidSnapshot(name, voidReason); setVoidOpen(false); setVoidReason(''); await load(); message.success('交付包已作废，材料仍保留用于追溯'); }
    catch (cause) { message.error(cause instanceof Error ? cause.message : '作废失败'); }
    finally { setVoiding(false); }
  }
  const frozen = item?.schemaVersion === 2;
  const handoffPackage = item?.purpose === 'development' || Boolean(item?.deliveryPackageVersion);
  const versions = item?.versions || item?.items || [];
  const files = item?.files || [];
  const missingHandoffFields = handoffPackage && ['nonGoals', 'constraints', 'openQuestions'].filter((key) => !String(item?.[key] || '').trim());
  return <main className="fl-page">
    <SourceContext />
    <PageHeader eyebrow={purposeLabels[item?.purpose] || '历史交付快照'} title={item?.title || name} backTo="/deliveries"
      description={frozen ? '需求、原型与技术文件已固定在本次交付中。请按此材料沟通和追溯。' : '历史快照保留版本范围，不包含当时的完整材料副本。'}
      actions={<Space wrap>{item?.milestone && <Link to={`/milestones/${encodeURIComponent(item.milestone)}`}>返回来源迭代</Link>}<Button icon={<LinkOutlined />} onClick={async () => { try { await navigator.clipboard.writeText(window.location.href); message.success('交付地址已复制'); } catch { message.error('复制失败，请复制浏览器地址'); } }}>复制交付地址</Button>{frozen && item?.status !== 'void' && <><Button onClick={() => navigate(`/deliveries?draft=${encodeURIComponent(name)}`)}>创建修订版</Button><Button danger onClick={() => { setVoidReason(''); setVoidOpen(true); }}>作废交付包</Button></>}{frozen && <Button onClick={() => window.open(api.snapshotPortalUrl(name), '_blank', 'noopener,noreferrer')}>打开独立门户</Button>}<Button type="primary" icon={<DownloadOutlined />} disabled={!frozen || Boolean(downloading)} loading={downloading === 'package'} onClick={() => download()}>下载完整交付包</Button></Space>} />
    <State loading={loading} error={error} onRetry={load} empty={!item} emptyText="没有找到交付包">
      <div className="fl-detail-stack">
        {item?.status === 'void' && <Alert type="warning" showIcon title="交付包已作废" description={`作废原因：${item.voidReason || '未填写'}。原始材料仍可浏览和导出用于追溯，但不得继续作为当前研发实现依据。`} />}
        {!frozen && <Alert type="warning" showIcon title="旧快照仅保存版本引用" description="无法证明源技术规格说明书和附件与交付当时一致。如需完整固定材料，请新建交付包。" />}
        <section className="fl-detail-summary">
          <Descriptions column={{ xs: 1, sm: 2 }}>
            <Descriptions.Item label="交付名称">{textOf(item?.title)}</Descriptions.Item>
              <Descriptions.Item label="交付标识"><span className="fl-mono">{name}</span></Descriptions.Item>
            <Descriptions.Item label="材料状态"><Tag color={item?.status === 'void' ? 'error' : frozen ? 'success' : 'warning'}>{item?.status === 'void' ? '已作废' : frozen ? '材料已冻结' : '仅版本引用'}</Tag></Descriptions.Item>
            <Descriptions.Item label="创建人">{textOf(item?.createdBy)}</Descriptions.Item>
            <Descriptions.Item label="创建时间">{fmtTime(item?.createdAt)}</Descriptions.Item>
            <Descriptions.Item label="交付对象">{item?.audience || '未填写'}</Descriptions.Item>
            <Descriptions.Item label="来源迭代">{item?.milestone ? <Link to={linked(`/milestones/${encodeURIComponent(item.milestone)}`)}>{item.milestone}</Link> : '手动选择版本'}</Descriptions.Item>
            {item?.supersedes && <Descriptions.Item label="上次交付"><Link to={`/deliveries/${encodeURIComponent(item.supersedes)}`}>{item.supersedes}</Link></Descriptions.Item>}
          </Descriptions>
        </section>
        <section className="fl-detail-section delivery-table">
          <Tabs items={[
            { key: 'handoff', label: '交接说明', children: <>
              <div className="delivery-guide"><div><b>产品 / 讲清范围</b><p>确认目标、范围、非目标和业务规则。</p></div><div><b>研发 / 对照实现</b><p>优先阅读实现上下文、规格和验收清单，再查看原型和附件。</p></div><div><b>测试 / 记录结果</b><p>依据验收清单逐项验证，并把证据回填到团队流程。</p></div></div>
              {item?.deliveryPackageVersion && <Alert type="success" showIcon title="研发交付包已生成" description="交付包内含需求说明、研发规格、验收清单、变更日志和 AI 可读取的实现上下文。" />}
              {!!missingHandoffFields?.length && <Alert type="warning" showIcon title="部分交接字段未保存" description={`以下字段为空：${missingHandoffFields.join('、')}。请确认服务已升级并重新创建交付包，避免研发按缺失约束自行判断。`} />}
              {[['本次交付说明', item?.summary], ['本次不做什么', item?.nonGoals], ['实施约束', item?.constraints], ['验收口径', item?.acceptance], ['待确认问题', item?.openQuestions], ['风险与依赖', item?.risks]].map(([label, value]) => <div key={label}><h3>{label}</h3><p className="delivery-text">{value || '未填写，请与产品确认'}</p></div>)}
              {!!item?.warnings?.length && <Alert type="warning" showIcon title="冻结时的材料提示" description={item.warnings.map((entry: any, i: number) => <div key={i}>{entry.message}</div>)} />}
            </> },
            { key: 'requirements', label: `需求范围 (${item?.requirements?.length ?? new Set((item?.items || []).map((entry: any) => entry.requirement).filter(Boolean)).size})`, children: <CompatList locale={{ emptyText: frozen ? '本次未关联需求，请参考交接说明' : '旧快照未保存需求正文，请查阅版本范围' }} dataSource={item?.requirements || []} renderItem={(entry: any) => <CompatList.Item><CompatList.Item.Meta title={`${entry.code} · ${entry.title}`} description={<div className="delivery-text">{entry.description || '未填写需求描述'}<br />负责人：{entry.owner || '未填写'}</div>} /><Tag>冻结时内容</Tag></CompatList.Item>} /> },
            { key: 'versions', label: `原型版本 (${versions.length})`, children: <CompatList dataSource={versions} renderItem={(entry: any) => <CompatList.Item>
              <CompatList.Item.Meta title={`${entry.project} / ${entry.version || entry.versionNo || entry.no}`} description={<><div>{entry.title || ''}</div><div>{(item?.items || []).filter((mapping: any) => mapping.project === entry.project && mapping.version === entry.version).map((mapping: any) => mapping.requirement).filter(Boolean).join(' · ')}</div>{(entry.changes || []).map((change: any, i: number) => <div key={i}>{change.type} · {change.location}：{change.content}</div>)}</>} />
              <Space wrap>{frozen && <Button disabled={Boolean(downloading)} onClick={() => download(`versions/${entry.project}/${entry.version}/prototype.html`)}>下载冻结原型</Button>}<Link to={linked(`/projects/${encodeURIComponent(entry.project)}/versions/${encodeURIComponent(entry.version || entry.versionNo || entry.no)}`)}>查看源版本与协作记录</Link></Space>
            </CompatList.Item>} /> },
            { key: 'records', label: '研发反馈 / 验收', children: <DeliveryRecords name={name} items={item?.items || []} voided={item?.status === 'void'} /> },
            { key: 'diff', label: '版本差异', children: <div className="delivery-diff"><Alert type={diff?.hasPrevious ? 'info' : item?.supersedes ? 'warning' : 'success'} showIcon title={diff?.hasPrevious ? `相对 ${diff.from} 的冻结差异` : item?.supersedes ? '版本差异暂不可用' : '首个交付包'} description={diff?.hasPrevious ? `新增 ${diff.summary?.added || 0} 项，移除 ${diff.summary?.removed || 0} 项，变更 ${diff.summary?.changed || 0} 项。` : item?.supersedes ? `已关联上次交付 ${item.supersedes}，但当前服务未返回差异数据。重新启动服务或刷新后重试。` : '暂无上一个交付包可比较。'} />{diff?.hasPrevious && <><h3>范围新增</h3><CompatList dataSource={diff.scope?.added || []} locale={{ emptyText: '无' }} renderItem={(entry: string) => <CompatList.Item>{entry}</CompatList.Item>} /><h3>范围移除</h3><CompatList dataSource={diff.scope?.removed || []} locale={{ emptyText: '无' }} renderItem={(entry: string) => <CompatList.Item>{entry}</CompatList.Item>} /><h3>需求与版本变化</h3><CompatList dataSource={[...(diff.requirements?.added || []).map((entry: string) => `新增需求 ${entry}`), ...(diff.requirements?.removed || []).map((entry: string) => `移除需求 ${entry}`), ...(diff.requirements?.changed || []).map((entry: string) => `变更需求 ${entry}`), ...(diff.versions?.added || []).map((entry: string) => `新增版本 ${entry}`), ...(diff.versions?.removed || []).map((entry: string) => `移除版本 ${entry}`), ...(diff.versions?.changed || []).map((entry: string) => `变更版本 ${entry}`), ...(diff.fields || []).map((entry: string) => `交付字段 ${entry}`)]} locale={{ emptyText: '无' }} renderItem={(entry: string) => <CompatList.Item>{entry}</CompatList.Item>} /></>}</div> },
            { key: 'files', label: `交付文件 (${files.length})`, children: <>
              <Alert type="info" showIcon title="下载的是冻结副本" description="原型保留原始 HTML，CDN 和接口可能需要网络。在线文档仅保留链接，不包含远端正文。技术方案、接口文档和测试用例可在源版本附件中补充，变更后另建交付。" />
              <Tabs activeKey={kind} onChange={setKind} items={[{ key: 'all', label: '全部文件' }, ...Object.entries(fileKinds).map(([key, label]) => ({ key, label }))]} />
              <CompatList dataSource={files.filter((file: any) => kind === 'all' || file.kind === kind)} locale={{ emptyText: '本次没有此类文件' }} renderItem={(file: any) => <CompatList.Item>
                <CompatList.Item.Meta title={file.path.split('/').pop()} description={<span className="delivery-file-path">{file.path} · {fmtSize(file.size)}</span>} />
                <Space><Tag>{fileKinds[file.kind] || file.kind}</Tag><Button icon={<DownloadOutlined />} loading={downloading === file.path} disabled={Boolean(downloading) && downloading !== file.path} onClick={() => download(file.path)}>下载</Button></Space>
              </CompatList.Item>} />
            </> },
          ]} />
        </section>
      </div>
    </State>
    <Modal title="作废交付包" open={voidOpen} confirmLoading={voiding} onCancel={() => setVoidOpen(false)} onOk={() => void voidDelivery()} okText="确认作废" okButtonProps={{ danger: true }}>
      <Alert type="warning" showIcon title="作废不会删除冻结材料" description="系统会保留原交付包、研发反馈和验收记录，并在后续交付中保留版本差异。" />
      <Input.TextArea value={voidReason} onChange={(event) => setVoidReason(event.target.value)} rows={4} placeholder="请填写作废原因，例如：需求拆分、范围失效或误发版本" style={{ marginTop: 16 }} />
    </Modal>
  </main>;
}
