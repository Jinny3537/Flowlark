import { CompatList } from '@/components/CompatList';
import {
  Alert,
  App,
  Button,
  Checkbox,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Select,
  Space,
  Spin,
  Tag,
} from 'antd';
import type { FormInstance } from 'antd';
import {
  ApiOutlined,
  CheckCircleOutlined,
  ClusterOutlined,
  CloseCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  FileTextOutlined,
  PlusOutlined,
  ReloadOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/services/api';
import { errorText } from '@/services/requestModel.js';
import { capabilityPayload, parseHeaders, serverForm, serverPayload } from './mcpModel.js';
import { McpRuntimeFields } from './McpRuntimeFields';

export type McpServer = {
  id: string;
  name: string;
  type?: string;
  adapter?: string;
  runtimeProfile?: string;
  enabled?: boolean;
  url?: string;
  timeoutMs?: number;
  headers?: Record<string, string>;
};

export type McpCapability = {
  enabled?: boolean;
  server?: string;
  label?: string;
  category?: string;
  description?: string;
  project?: string;
  options?: Record<string, unknown>;
  tools?: Record<string, string>;
};

export type McpInfo = {
  file?: string;
  exists?: boolean;
  problems?: string[];
  config?: {
    servers?: McpServer[];
    capabilities?: Record<string, McpCapability>;
  };
};

type ServerValues = {
  id: string;
  name: string;
  type: string;
  adapter: string;
  runtimeProfile: string;
  enabled: boolean;
  url: string;
  timeoutMs: number;
  headersText: string;
};

type CapabilityValues = {
  protocol?: string;
  scope?: string;
  enabled: boolean;
  server: string;
  label: string;
  category: string;
  description: string;
  project: string;
  optionsText: string;
  toolsText: string;
};

type ExtensionValues = CapabilityValues & { name: string };

type TestResult = { type: 'success' | 'error'; text: string };

const REQUIREMENT_DEFAULTS = {
  enabled: false,
  server: '',
  label: '需求',
  category: 'product',
  description: '搜索、导入和回写外部需求',
  project: '',
  options: {},
  tools: {
    test: 'requirements.test',
    search: 'requirements.search',
    get: 'requirements.get',
    comment: 'requirements.comment',
  },
};

const MILESTONE_DEFAULTS = {
  enabled: false,
  server: '',
  label: '迭代',
  category: 'delivery',
  description: '拉取和回写任务平台迭代计划',
  project: '',
  options: {},
  tools: {
    test: 'milestones.test',
    list: 'milestones.list',
    get: 'milestones.get',
    upsert: 'milestones.upsert',
  },
};

const EMPTY_EXTENSION: ExtensionValues = {
  name: '',
  enabled: false,
  server: '',
  label: '',
  category: 'extension',
  description: '',
  project: '',
  optionsText: '{}',
  toolsText: '{\n  "test": ""\n}',
};

export function capabilityForm(capability: McpCapability | undefined, defaults: typeof REQUIREMENT_DEFAULTS): CapabilityValues {
  const value = { ...defaults, ...(capability || {}) };
  return {
    protocol: String(capability?.options?.protocol || 'custom'),
    scope: String(capability?.options?.scope || (value.project ? 'single' : 'all')),
    enabled: value.enabled === true,
    server: value.server || '',
    label: value.label || defaults.label,
    category: value.category || defaults.category,
    description: value.description || defaults.description,
    project: value.project || '',
    optionsText: JSON.stringify(capability?.options || defaults.options || {}, null, 2),
    toolsText: JSON.stringify({ ...defaults.tools, ...(capability?.tools || {}) }, null, 2),
  };
}

function extensionForm(name: string, capability: McpCapability): ExtensionValues {
  return {
    name,
    enabled: capability.enabled === true,
    server: capability.server || '',
    label: capability.label || name,
    category: capability.category || 'extension',
    description: capability.description || '',
    project: capability.project || '',
    optionsText: JSON.stringify(capability.options || {}, null, 2),
    toolsText: JSON.stringify(capability.tools || { test: '' }, null, 2),
  };
}

function validateHeaders(_: unknown, value: string) {
  try {
    parseHeaders(value);
    return Promise.resolve();
  } catch (error) {
    return Promise.reject(new Error(errorText(error, '请求头 JSON 不合法')));
  }
}

function validateMcpUrl(_: unknown, value: string) {
  if (!String(value || '').trim()) return Promise.resolve();
  try {
    const url = new URL(value);
    if (url.protocol === 'http:' || url.protocol === 'https:') return Promise.resolve();
  } catch {
    // Use the same stable message for malformed and unsupported URLs.
  }
  return Promise.reject(new Error('请填写有效的 HTTP/HTTPS URL'));
}

function validateTools(_: unknown, value: string) {
  try {
    capabilityPayload({
      enabled: false,
      server: '',
      label: '',
      category: '',
      description: '',
      project: '',
      toolsText: value,
    });
    return Promise.resolve();
  } catch (error) {
    return Promise.reject(new Error(errorText(error, '工具映射 JSON 不合法')));
  }
}

function testResultText(result: any) {
  if (result?.identity) return `连接成功：${result.identity}`;
  if (result?.name) return `连接成功：${result.name}`;
  if (result?.result !== undefined) {
    if (typeof result.result === 'string') return `连接成功：${result.result}`;
    try {
      return `连接成功：${JSON.stringify(result.result)}`;
    } catch {
      return '连接成功，已收到服务返回结果';
    }
  }
  return '连接成功';
}

function ServerBadge({ type }: { type?: string }) {
  if (type === 'stdio') return <Tag className="fl-mcp-badge">本机 stdio</Tag>;
  if (type === 'sse') return <Tag className="fl-mcp-badge">SSE</Tag>;
  return <Tag className="fl-mcp-badge">HTTP</Tag>;
}

function ServerEndpoint({ server }: { server: McpServer }) {
  if (server.type === 'stdio') return <span className="fl-mcp-endpoint">本机运行 · {server.runtimeProfile || server.id}</span>;
  return <span className="fl-mcp-endpoint">{server.url || '未填写地址'}</span>;
}

function statusTone(enabled?: boolean) {
  return enabled === false ? 'off' : 'on';
}

type CapabilityEditorProps = {
  name: 'requirements' | 'milestones';
  serverLabel: string;
  nameLabel: string;
  form: FormInstance<CapabilityValues>;
  serverOptions: { value: string; label: string }[];
  canWrite: boolean;
  saving: string;
  testing: string;
  result?: TestResult;
  onSave: (name: string, form: FormInstance<CapabilityValues>, successText: string) => Promise<void>;
  onTest: (name: string) => Promise<void>;
};

function CapabilityEditor({
  name,
  serverLabel,
  nameLabel,
  form,
  serverOptions,
  canWrite,
  saving,
  testing,
  result,
  onSave,
  onTest,
}: CapabilityEditorProps) {
  const noun = name === 'requirements' ? '需求' : '迭代';
  const protocol = Form.useWatch('protocol', form);
  const scope = Form.useWatch('scope', form);
  return (
    <div className="fl-mcp-capability">
      <Form<CapabilityValues> name={`mcp-${name}`} form={form} layout="vertical" disabled={!canWrite}>
        <div className="fl-mcp-form-grid">
          <Form.Item name="enabled" label="启用" valuePropName="checked">
            <Checkbox>启用{noun} MCP 能力</Checkbox>
          </Form.Item>
          <Form.Item name="server" label={serverLabel}>
            <Select options={serverOptions} placeholder="选择 MCP 服务" allowClear />
          </Form.Item>
        </div>
        {name === 'requirements' && <div className="fl-mcp-form-grid">
          <Form.Item name="protocol" label="需求来源"><Select options={[{ value: 'hubpool', label: 'HubPooL 需求池' }, { value: 'custom', label: '自定义 MCP' }]} /></Form.Item>
          {protocol === 'hubpool' && <Form.Item name="scope" label="同步范围" extra="查询全部源项目的需求并保留归属，不同步到项目模块。"><Select options={[{ value: 'all', label: '全部项目（推荐）' }, { value: 'single', label: '指定项目' }]} /></Form.Item>}
        </div>}
        <div className="fl-mcp-form-grid">
          {!(protocol === 'hubpool' && scope === 'all') && <Form.Item name="project" label={`${noun}外部项目标识`} rules={protocol === 'hubpool' ? [{ required: true, whitespace: true, message: '请填写项目 ID，或选择全部项目' }] : []}><Input placeholder={protocol === 'hubpool' ? 'HubPooL 项目 ID' : '可选'} /></Form.Item>}
          <Form.Item name="label" label={nameLabel} rules={[{ required: true, whitespace: true, message: `请填写${noun}能力名称` }]}>
            <Input />
          </Form.Item>
        </div>
        <div className="fl-mcp-form-grid">
          <Form.Item name="category" label={`${noun}能力分类`} rules={[{ required: true, whitespace: true, message: `请填写${noun}能力分类` }]}>
            <Input className="fl-mono" />
          </Form.Item>
          <Form.Item name="description" label={`${noun}能力说明`}><Input /></Form.Item>
        </div>
        <details><summary>高级设置：工具映射与能力选项</summary>
        <Form.Item name="toolsText" label="工具映射 JSON" rules={[{ validator: validateTools }]}>
          <Input.TextArea rows={5} className="fl-mono" spellCheck={false} />
        </Form.Item>
        <Form.Item name="optionsText" label="能力选项 JSON" extra={name === 'milestones' ? '迭代配置：ownerId、taskType、priorities、members、timezoneOffset。上线联动另需 getVersion、closeVersion 工具映射，以及 releaseClosure 中的 sprintEndedStatuses、versionClosedStatuses、taskCompletedStatuses（填写平台真实状态值）。' : undefined}>
          <Input.TextArea rows={4} className="fl-mono" spellCheck={false} />
        </Form.Item>
        </details>
        <Space wrap>
          <Button type="primary" loading={saving === name} disabled={!canWrite || Boolean(saving)} onClick={() => void onSave(name, form, `${noun} MCP 映射已保存`)}>
            保存{noun}能力
          </Button>
          <Button loading={testing === name} disabled={!canWrite || Boolean(testing)} onClick={() => void onTest(name)}>
            测试{noun}能力
          </Button>
        </Space>
      </Form>
      {result ? <Alert className="fl-mcp-result" showIcon type={result.type} title={result.text} /> : null}
    </div>
  );
}

export function McpSection({ canWrite }: { canWrite: boolean }) {
  const { message, modal } = App.useApp();
  const [serverAntForm] = Form.useForm<ServerValues>();
  const [requirementForm] = Form.useForm<CapabilityValues>();
  const [milestoneForm] = Form.useForm<CapabilityValues>();
  const [extensionAntForm] = Form.useForm<ExtensionValues>();
  const [info, setInfo] = useState<McpInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState('');
  const [testing, setTesting] = useState('');
  const [serverEditor, setServerEditor] = useState<'new' | McpServer | null>(null);
  const [capabilityPanel, setCapabilityPanel] = useState<'requirements' | 'milestones' | null>(null);
  const [secret, setSecret] = useState('');
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({});
  const [discoveredTools, setDiscoveredTools] = useState<any[]>([]);
  const editingServer = serverEditor !== null && serverEditor !== 'new';
  const [extensionPanel, setExtensionPanel] = useState<'new' | string | null>(null);
  const [serverDraft, setServerDraft] = useState<Partial<ServerValues>>({});
  const [extensionDraft, setExtensionDraft] = useState<Partial<ExtensionValues>>({});
  const serverId = String(serverDraft.id || '');
  const serverType = serverDraft.type || 'http';
  const runtimeProfile = serverDraft.runtimeProfile || '';
  const extensionName = String(extensionDraft.name || '');
  const extensionLabel = String(extensionDraft.label || extensionName || '扩展能力');

  const openCapability = (name: 'requirements' | 'milestones') => {
    if (!info) return;
    const form = name === 'requirements' ? requirementForm : milestoneForm;
    const defaults = name === 'requirements' ? REQUIREMENT_DEFAULTS : MILESTONE_DEFAULTS;
    form.setFieldsValue(capabilityForm(info.config?.capabilities?.[name], defaults));
    setCapabilityPanel(name);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const next: McpInfo = await api.getMcpConfig();
      setInfo(next);
      setSecret('');
      setDiscoveredTools([]);
    } catch (error) {
      setLoadError(errorText(error, '无法读取 MCP 配置'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const servers = info?.config?.servers || [];
  const capabilities = info?.config?.capabilities || {};
  const customCapabilities = useMemo(() => Object.entries(capabilities)
    .filter(([name]) => !['requirements', 'milestones'].includes(name))
    .map(([name, capability]) => ({ name, capability })), [capabilities]);
  const enabledCapabilityCount = Object.values(capabilities).filter((capability) => capability?.enabled).length;
  const serverOptions = servers.map((server) => ({
    value: server.id,
    label: `${server.name || server.id} · ${server.id}${server.enabled === false ? '（停用）' : ''}`,
  }));

  const openNewServer = () => {
    setSecret('');
    setDiscoveredTools([]);
    serverAntForm.resetFields();
    setServerDraft({});
    setServerEditor('new');
  };

  const editServer = (server: McpServer) => {
    setSecret('');
    setDiscoveredTools([]);
    const values = serverForm(server);
    serverAntForm.setFieldsValue(values);
    setServerDraft(values);
    setServerEditor(server);
  };

  const closeServerEditor = () => {
    setServerEditor(null);
    setSecret('');
    setDiscoveredTools([]);
  };

  const saveServer = async () => {
    let values: ServerValues;
    try {
      values = await serverAntForm.validateFields();
    } catch {
      return;
    }
    const id = values.id.trim();
    const affected = Object.entries(info?.config?.capabilities || {}).filter(([, capability]) => capability.server === id && capability.enabled !== false).map(([key, capability]) => capability.label || key);
    if (!values.enabled && affected.length) {
      const confirmed = await modal.confirm({ title: '停用此连接？', content: `以下能力将无法使用：${affected.join('、')}。能力映射会保留。`, okText: '停用连接' });
      if (!confirmed) return;
    }
    setSaving('server');
    try {
      const next: McpInfo = await api.saveMcpServer(id, serverPayload(values));
      if (secret) await api.setMcpServerSecret(id, secret);
      setSecret('');
      setInfo(next);
      const saved = next.config?.servers?.find((server) => server.id === id);
      if (saved) {
        const values = serverForm(saved);
        serverAntForm.setFieldsValue(values);
        setServerDraft(values);
        setServerEditor(saved);
      }
      message.success('MCP 服务已保存');
    } catch (error) {
      message.error(errorText(error, 'MCP 服务保存失败'));
    } finally {
      setSaving('');
    }
  };

  const discoverTools = async () => {
    const id = String(serverAntForm.getFieldValue('id') || '').trim();
    if (!id) return;
    setTesting('discover');
    try {
      const result: any = await api.discoverMcpServerTools(id);
      setDiscoveredTools(result.tools || []);
      message.success(`已发现 ${result.tools?.length || 0} 个工具`);
    } catch (error) {
      message.error(errorText(error, 'MCP 工具发现失败'));
    } finally {
      setTesting('');
    }
  };

  const removeServer = (id: string) => {
    modal.confirm({
      title: '删除 MCP 服务？',
      content: `删除 ${id} 后，绑定该服务的能力会自动停用：${Object.entries(info?.config?.capabilities || {}).filter(([, capability]) => capability.server === id).map(([key, capability]) => capability.label || key).join('、') || '无绑定能力'}。`,
      okText: '删除',
      okButtonProps: { danger: true },
      onOk: async () => {
        setSaving(`removeServer:${id}`);
        try {
          const next: McpInfo = await api.removeMcpServer(id);
          setInfo(next);
          if (serverId === id) closeServerEditor();
          message.success('MCP 服务已删除');
        } catch (error) {
          message.error(errorText(error, 'MCP 服务删除失败'));
          throw error;
        } finally {
          setSaving('');
        }
      },
    });
  };

  const saveSecret = async () => {
    const id = String(serverAntForm.getFieldValue('id') || '').trim();
    if (!id || !secret) return;
    setSaving('secret');
    try {
      await api.setMcpServerSecret(id, secret);
      setSecret('');
      message.success('MCP 密钥已保存到本机');
    } catch (error) {
      message.error(errorText(error, 'MCP 密钥保存失败'));
    } finally {
      setSaving('');
    }
  };

  const deleteSecret = () => {
    const id = String(serverAntForm.getFieldValue('id') || '').trim();
    if (!id) return;
    modal.confirm({
      title: '删除本机 MCP 密钥？',
      content: `只删除服务 ${id} 在本机保存的密钥，不修改仓库中的 MCP 配置。`,
      okText: '删除密钥',
      okButtonProps: { danger: true },
      onOk: async () => {
        setSaving('deleteSecret');
        try {
          await api.deleteMcpServerSecret(id);
          setSecret('');
          message.success('MCP 密钥已删除');
        } catch (error) {
          message.error(errorText(error, 'MCP 密钥删除失败'));
          throw error;
        } finally {
          setSaving('');
        }
      },
    });
  };

  const saveCapability = async (name: string, form: FormInstance<CapabilityValues>, successText: string) => {
    let values: CapabilityValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(name);
    try {
      const next: McpInfo = await api.saveMcpCapability(name, capabilityPayload(values));
      setInfo(next);
      message.success(successText);
    } catch (error) {
      message.error(errorText(error, successText.replace('已保存', '保存失败')));
    } finally {
      setSaving('');
    }
  };

  const testCapability = async (name: string) => {
    setTesting(name);
    try {
      const result = await api.testMcpCapability(name);
      const text = testResultText(result);
      setTestResults((current) => ({ ...current, [name]: { type: 'success', text } }));
      message.success(text);
    } catch (error) {
      const text = errorText(error, 'MCP 连接测试失败');
      setTestResults((current) => ({ ...current, [name]: { type: 'error', text } }));
      message.error(text);
    } finally {
      setTesting('');
    }
  };

  const editExtension = (name: string, capability: McpCapability) => {
    const values = extensionForm(name, capability);
    extensionAntForm.setFieldsValue(values);
    setExtensionDraft(values);
    setExtensionPanel(name);
  };

  const saveExtension = async () => {
    let values: ExtensionValues;
    try {
      values = await extensionAntForm.validateFields();
    } catch {
      return;
    }
    const name = values.name.trim();
    setSaving('extension');
    try {
      const next: McpInfo = await api.saveMcpCapability(name, capabilityPayload(values));
      setInfo(next);
      setExtensionPanel(name);
      const saved = next.config?.capabilities?.[name];
      if (saved) { const values = extensionForm(name, saved); extensionAntForm.setFieldsValue(values); setExtensionDraft(values); }
      message.success('扩展 MCP 能力已保存');
    } catch (error) {
      message.error(errorText(error, '扩展 MCP 能力保存失败'));
    } finally {
      setSaving('');
    }
  };

  const removeExtension = (name: string, label: string) => {
    modal.confirm({
      title: '删除扩展 MCP 能力？',
      content: `${label}（${name}）`,
      okText: '删除',
      okButtonProps: { danger: true },
      onOk: async () => {
        setSaving(`removeExtension:${name}`);
        try {
          const next: McpInfo = await api.removeMcpCapability(name);
          setInfo(next);
          if (extensionPanel === name) setExtensionPanel(null);
          message.success('扩展 MCP 能力已删除');
        } catch (error) {
          message.error(errorText(error, '扩展 MCP 能力删除失败'));
          throw error;
        } finally {
          setSaving('');
        }
      },
    });
  };

  return (
    <section className="fl-settings-section fl-mcp-section" aria-busy={loading}>
      {loadError ? <Alert className="fl-settings-status" type="error" showIcon title={loadError} action={<Button size="small" onClick={() => void load()}>重试</Button>} /> : null}
      {(info?.problems || []).map((problem) => <Alert key={problem} className="fl-settings-status" type="warning" showIcon title={problem} />)}

      <Spin spinning={loading && !info}>
        {info ? (
          <div className="fl-mcp-stack">
            <div className="fl-mcp-toolbar">
              <div className="fl-mcp-toolbar-copy">
                <strong>MCP 服务</strong>
                <span>能力通过服务连接外部系统；密钥只保存在本机。</span>
              </div>
              <Space wrap>
                <Button icon={<ReloadOutlined />} loading={loading} onClick={() => void load()}>刷新</Button>
                <Button type="primary" icon={<PlusOutlined />} disabled={!canWrite} onClick={openNewServer}>新增服务</Button>
              </Space>
            </div>

            <div className="fl-mcp-server-grid">
              {servers.length ? servers.map((server) => {
                const bound = Object.entries(capabilities).filter(([, capability]) => capability.server === server.id);
                return (
                  <article key={server.id} className={`fl-mcp-server-card fl-mcp-server-card--${statusTone(server.enabled)}`}>
                    <div className="fl-mcp-server-head">
                      <span className="fl-mcp-server-icon" aria-hidden="true"><ApiOutlined /></span>
                      <div className="fl-mcp-server-title">
                        <strong>{server.name || server.id}</strong>
                        <code>{server.id}</code>
                      </div>
                      <span className={`fl-mcp-state fl-mcp-state--${statusTone(server.enabled)}`}>
                        {server.enabled === false ? <CloseCircleOutlined /> : <CheckCircleOutlined />}
                        {server.enabled === false ? '已停用' : '已启用'}
                      </span>
                    </div>
                    <div className="fl-mcp-server-meta">
                      <ServerBadge type={server.type} />
                      <ServerEndpoint server={server} />
                    </div>
                    <div className="fl-mcp-server-foot">
                      <span className="fl-mcp-binding">{bound.length ? `绑定 ${bound.map(([key, capability]) => capability.label || key).join('、')}` : '尚未绑定能力'}</span>
                      <Space size={4}>
                        <Button size="small" type="text" icon={<EditOutlined />} onClick={() => editServer(server)}>编辑</Button>
                        <Button size="small" type="text" danger icon={<DeleteOutlined />} disabled={!canWrite || Boolean(saving)} loading={saving === `removeServer:${server.id}`} onClick={() => removeServer(server.id)}>删除</Button>
                      </Space>
                    </div>
                  </article>
                );
              }) : (
                <div className="fl-mcp-empty">
                  <ApiOutlined />
                  <strong>还没有 MCP 服务</strong>
                  <span>添加一个服务后，需求、迭代等能力才能连接到外部系统。</span>
                  <Button type="primary" icon={<PlusOutlined />} disabled={!canWrite} onClick={openNewServer}>新增服务</Button>
                </div>
              )}
            </div>

            <div className="fl-mcp-capability-section">
              <div className="fl-mcp-capability-head">
                <div>
                  <strong>业务能力</strong>
                  <span>决定 Flowlark 从哪里读取需求、回写迭代，以及调用哪些工具。</span>
                </div>
              </div>
              <div className="fl-mcp-capability-grid">
                <article className={`fl-mcp-capability-card fl-mcp-capability-card--${capabilities.requirements?.enabled ? 'on' : 'off'}`}>
                  <div className="fl-mcp-capability-card-head">
                    <span className="fl-mcp-capability-icon" aria-hidden="true"><FileTextOutlined /></span>
                    <strong>需求</strong>
                    <span className={`fl-mcp-state fl-mcp-state--${capabilities.requirements?.enabled ? 'on' : 'off'}`}>{capabilities.requirements?.enabled ? '已启用' : '未启用'}</span>
                  </div>
                  <p className="fl-mcp-capability-desc">{capabilities.requirements?.description || '搜索、导入和回写外部需求'}</p>
                  <div className="fl-mcp-capability-foot">
                    <span>{capabilities.requirements?.server ? serverOptions.find((option) => option.value === capabilities.requirements?.server)?.label || capabilities.requirements?.server : '未绑定服务'}</span>
                    <Button size="small" onClick={() => openCapability('requirements')}>配置</Button>
                  </div>
                </article>
                <article className={`fl-mcp-capability-card fl-mcp-capability-card--${capabilities.milestones?.enabled ? 'on' : 'off'}`}>
                  <div className="fl-mcp-capability-card-head">
                    <span className="fl-mcp-capability-icon" aria-hidden="true"><ClusterOutlined /></span>
                    <strong>迭代</strong>
                    <span className={`fl-mcp-state fl-mcp-state--${capabilities.milestones?.enabled ? 'on' : 'off'}`}>{capabilities.milestones?.enabled ? '已启用' : '未启用'}</span>
                  </div>
                  <p className="fl-mcp-capability-desc">{capabilities.milestones?.description || '拉取和回写任务平台迭代计划'}</p>
                  <div className="fl-mcp-capability-foot">
                    <span>{capabilities.milestones?.server ? serverOptions.find((option) => option.value === capabilities.milestones?.server)?.label || capabilities.milestones?.server : '未绑定服务'}</span>
                    <Button size="small" onClick={() => openCapability('milestones')}>配置</Button>
                  </div>
                </article>
              </div>
            </div>

            <div className="fl-mcp-capability-section">
              <div className="fl-mcp-capability-head">
                <div>
                  <strong>扩展能力</strong>
                  <span>只有业务页面已经接入某个 MCP 能力时，才需要增加扩展映射。</span>
                </div>
                <Button icon={<PlusOutlined />} disabled={!canWrite} onClick={() => { extensionAntForm.resetFields(); setExtensionDraft({}); setExtensionPanel('new'); }}>新增扩展</Button>
              </div>
              {customCapabilities.length ? (
                <div className="fl-mcp-extension-list">
                  {customCapabilities.map(({ name, capability }) => {
                    const label = capability.label || name;
                    return (
                      <div key={name} className="fl-mcp-extension-row">
                        <span className="fl-mcp-extension-icon" aria-hidden="true"><ThunderboltOutlined /></span>
                        <div className="fl-mcp-extension-copy">
                          <strong>{label} <code>{name}</code></strong>
                          <span>{capability.description || '未填写说明'} · {capability.server ? serverOptions.find((option) => option.value === capability.server)?.label || capability.server : '未绑定服务'}</span>
                        </div>
                        <span className={`fl-mcp-state fl-mcp-state--${capability.enabled ? 'on' : 'off'}`}>{capability.enabled ? '已启用' : '已停用'}</span>
                        <Space size={4}>
                          <Button size="small" type="text" icon={<EditOutlined />} onClick={() => editExtension(name, capability)}>编辑</Button>
                          <Button size="small" type="text" danger icon={<DeleteOutlined />} disabled={!canWrite || Boolean(saving)} loading={saving === `removeExtension:${name}`} onClick={() => removeExtension(name, label)}>删除</Button>
                        </Space>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="fl-mcp-empty fl-mcp-empty--compact">
                  <ThunderboltOutlined />
                  <span>暂无扩展能力，需要接入新的业务工具时再添加。</span>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Spin>

      <Drawer
        className="fl-mcp-drawer"
        title={editingServer ? '编辑 MCP 服务' : '新增 MCP 服务'}
        size="large"
        open={serverEditor !== null}
        onClose={closeServerEditor}
        extra={<Button onClick={saveServer} type="primary" loading={saving === 'server'} disabled={!canWrite || Boolean(saving)}>保存服务</Button>}
      >
        <Form<ServerValues> name="mcp-server" form={serverAntForm} layout="vertical" disabled={!canWrite} initialValues={serverForm()} onValuesChange={(_, values) => setServerDraft(values)}>
          <div className="fl-mcp-form-grid">
            <Form.Item name="id" label="服务标识" rules={[
              { required: true, whitespace: true, message: '请填写 MCP 服务标识' },
              { pattern: /^[a-z0-9._-]{1,64}$/, message: '只能包含小写字母、数字、点、下划线和连字符' },
            ]}>
              <Input className="fl-mono" disabled={editingServer || !canWrite} placeholder="requirements-mcp" />
            </Form.Item>
            <Form.Item name="name" label="显示名称" rules={[{ required: true, whitespace: true, message: '请填写显示名称' }]}>
              <Input placeholder="需求系统 MCP" />
            </Form.Item>
          </div>
          <div className="fl-mcp-form-grid">
            <Form.Item name="type" label="传输类型"><Select options={[{ value: 'http', label: 'HTTP' }, { value: 'sse', label: 'SSE' }, { value: 'stdio', label: '本机 stdio' }]} /></Form.Item>
            <Form.Item name="timeoutMs" label="超时（毫秒）" rules={[{ required: true, message: '请填写超时时间' }]}>
              <InputNumber min={100} step={1000} className="fl-full-width" />
            </Form.Item>
          </div>
          {serverType === 'stdio' ? (
            <div className="fl-mcp-form-grid">
              <Form.Item name="adapter" label="平台适配器" rules={[{ required: true, whitespace: true, message: '请填写平台适配器' }]}>
                <Select options={[{ value: 'assess-task', label: 'Assess Task · 研发任务管理' }]} />
              </Form.Item>
              <Form.Item name="runtimeProfile" label="本机运行配置标识" rules={[
                { required: true, whitespace: true, message: '请填写本机运行配置标识' },
                { pattern: /^[a-z0-9._-]{1,64}$/, message: '只能包含小写字母、数字、点、下划线和连字符' },
              ]}>
                <Input className="fl-mono" placeholder="assess-task-local" />
              </Form.Item>
            </div>
          ) : (
            <>
              <Form.Item name="url" label="MCP URL" rules={[
                { required: true, whitespace: true, message: '请填写 MCP URL' },
                { validator: validateMcpUrl },
              ]}>
                <Input placeholder="http://127.0.0.1:9000/mcp" />
              </Form.Item>
              <Form.Item label="本机密钥" extra="已保存的密钥不会回显；留空保存服务时不会覆盖原值。">
                <Input.Password value={secret} autoComplete="new-password" placeholder="只保存在本机，不写入仓库" onChange={(event) => setSecret(event.target.value)} />
              </Form.Item>
            </>
          )}
          <Form.Item name="enabled" label="服务状态" valuePropName="checked"><Checkbox>启用服务</Checkbox></Form.Item>
          {serverType !== 'stdio' ? (
            <details><summary>高级设置：请求头 JSON</summary>
            <Form.Item name="headersText" label="请求头 JSON" rules={[{ validator: validateHeaders }]}>
              <Input.TextArea rows={5} className="fl-mono" spellCheck={false} />
            </Form.Item></details>
          ) : null}
          <Space wrap>
            {serverType !== 'stdio' ? <Button loading={saving === 'secret'} disabled={!canWrite || Boolean(saving) || !secret || !String(serverId).trim()} onClick={() => void saveSecret()}>保存密钥</Button> : null}
            {serverType !== 'stdio' ? <Button danger loading={saving === 'deleteSecret'} disabled={!canWrite || Boolean(saving) || !String(serverId).trim()} onClick={deleteSecret}>删除本机密钥</Button> : null}
          </Space>
          {serverType === 'stdio' ? <McpRuntimeFields runtimeProfile={runtimeProfile} canWrite={canWrite} /> : null}
          {serverType === 'stdio' ? (
            <div className="fl-mcp-runtime">
              <Space wrap>
                <Button loading={testing === 'discover'} disabled={!String(serverId).trim() || Boolean(testing)} onClick={() => void discoverTools()}>发现并审阅工具</Button>
                <span className="fl-muted">只读取工具名、说明和输入 Schema，不执行业务写操作。</span>
              </Space>
              {discoveredTools.length ? (
                <CompatList
                  className="fl-mcp-result"
                  size="small"
                  dataSource={discoveredTools}
                  renderItem={(tool: any) => (
                    <CompatList.Item>
                      <CompatList.Item.Meta title={<code>{tool.name}</code>} description={tool.description || '未提供工具说明'} />
                    </CompatList.Item>
                  )}
                />
              ) : null}
            </div>
          ) : null}
        </Form>
      </Drawer>

      <Drawer
        className="fl-mcp-drawer"
        title={capabilityPanel === 'requirements' ? '需求能力' : '迭代能力'}
        size="large"
        open={capabilityPanel !== null}
        forceRender
        onClose={() => setCapabilityPanel(null)}
      >
        {capabilityPanel === 'requirements' ? (
          <CapabilityEditor
            name="requirements"
            serverLabel="需求绑定服务"
            nameLabel="需求能力名称"
            form={requirementForm}
            serverOptions={serverOptions}
            canWrite={canWrite}
            saving={saving}
            testing={testing}
            result={testResults.requirements}
            onSave={saveCapability}
            onTest={testCapability}
          />
        ) : capabilityPanel === 'milestones' ? (
          <CapabilityEditor
            name="milestones"
            serverLabel="迭代绑定服务"
            nameLabel="迭代能力名称"
            form={milestoneForm}
            serverOptions={serverOptions}
            canWrite={canWrite}
            saving={saving}
            testing={testing}
            result={testResults.milestones}
            onSave={saveCapability}
            onTest={testCapability}
          />
        ) : null}
      </Drawer>

      <Drawer
        className="fl-mcp-drawer"
        title={extensionPanel === 'new' ? '新增扩展能力' : `编辑 ${extensionLabel}`}
        size="large"
        open={extensionPanel !== null}
        onClose={() => setExtensionPanel(null)}
      >
        <Form<ExtensionValues> name="mcp-extension" form={extensionAntForm} layout="vertical" disabled={!canWrite} initialValues={EMPTY_EXTENSION} onValuesChange={(_, values) => setExtensionDraft(values)}>
          <div className="fl-mcp-form-grid">
            <Form.Item name="name" label="能力标识" rules={[
              { required: true, whitespace: true, message: '请填写 MCP 能力标识' },
              { pattern: /^[a-z0-9._-]{1,64}$/, message: '只能包含小写字母、数字、点、下划线和连字符' },
              { validator: (_, value) => ['requirements', 'milestones'].includes(String(value || '').trim()) ? Promise.reject(new Error('内置能力请在业务能力中配置')) : Promise.resolve() },
            ]}>
              <Input className="fl-mono" disabled={extensionPanel !== 'new'} placeholder="tickets" />
            </Form.Item>
            <Form.Item name="label" label="扩展名称" rules={[{ required: true, whitespace: true, message: '请填写扩展名称' }]}>
              <Input placeholder="工单" />
            </Form.Item>
          </div>
          <div className="fl-mcp-form-grid">
            <Form.Item name="enabled" label="启用" valuePropName="checked"><Checkbox>启用扩展能力</Checkbox></Form.Item>
            <Form.Item name="server" label="扩展绑定服务"><Select options={serverOptions} placeholder="选择 MCP 服务" allowClear /></Form.Item>
          </div>
          <div className="fl-mcp-form-grid">
            <Form.Item name="category" label="扩展能力分类" rules={[{ required: true, whitespace: true, message: '请填写扩展能力分类' }]}>
              <Input className="fl-mono" />
            </Form.Item>
            <Form.Item name="project" label="扩展外部项目标识"><Input placeholder="可选" /></Form.Item>
          </div>
          <Form.Item name="description" label="扩展能力说明"><Input /></Form.Item>
          <Form.Item name="toolsText" label="扩展工具映射 JSON" rules={[{ validator: validateTools }]}>
            <Input.TextArea rows={5} className="fl-mono" spellCheck={false} />
          </Form.Item>
          <Form.Item name="optionsText" label="扩展能力选项 JSON">
            <Input.TextArea rows={3} className="fl-mono" spellCheck={false} />
          </Form.Item>
          <Space wrap>
            <Button type="primary" loading={saving === 'extension'} disabled={!canWrite || Boolean(saving)} onClick={() => void saveExtension()}>保存扩展能力</Button>
            <Button loading={Boolean(extensionName) && testing === extensionName} disabled={!canWrite || Boolean(testing) || !extensionName || extensionPanel === 'new'} onClick={() => void testCapability(extensionName)}>测试 {extensionLabel}</Button>
          </Space>
          {extensionName && testResults[extensionName] ? <Alert className="fl-mcp-result" showIcon type={testResults[extensionName].type} title={testResults[extensionName].text} /> : null}
        </Form>
      </Drawer>
    </section>
  );
}
