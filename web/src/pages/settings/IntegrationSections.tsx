import { useEffect, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Input,
  Select,
  Space,
  Tag,
} from 'antd';
import {
  CheckCircleOutlined,
  GithubOutlined,
  GitlabOutlined,
  KeyOutlined,
  SendOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import { api, type ConfigItem } from '@/services/api';
import { errorText } from '@/services/requestModel.js';

const ISSUE_PROVIDERS = [
  { value: 'markdown', label: 'Markdown 导出', hint: '导出 Markdown 文件，手动粘贴到反馈系统', icon: null },
  { value: 'github', label: 'GitHub', hint: '直接创建 Issue 并打上反馈标签', icon: <GithubOutlined /> },
  { value: 'gitlab', label: 'GitLab', hint: '在指定项目中创建 Issue', icon: <GitlabOutlined /> },
  { value: 'gitee', label: 'Gitee', hint: '在指定仓库中创建 Issue', icon: null },
];

const NOTIFICATION_PROVIDERS = [
  { value: 'none', label: '暂不通知', hint: '不发送任何团队事件通知' },
  { value: 'wecom', label: '企业微信', hint: '通过群机器人 Webhook 或企业微信 CLI 发送' },
  { value: 'dingtalk', label: '钉钉', hint: '通过群机器人 Webhook 发送' },
  { value: 'slack', label: 'Slack', hint: '通过 Incoming Webhook 发送' },
];

const EVENT_LABELS: Record<string, string> = {
  'baseline.created': '基线已创建',
  'snapshot.created': '快照已创建',
  'review.questions': '评审待处理',
};

export function FeedbackSection({
  items,
  canWrite,
  onSave,
  onConfirmSave,
}: {
  items: ConfigItem[];
  canWrite: boolean;
  onSave: (key: string, value: unknown) => Promise<{ needsRestart?: boolean }>;
  onConfirmSave: (item: ConfigItem, value: unknown) => void;
}) {
  const { message } = App.useApp();
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const item = (key: string) => items.find((entry) => entry.key === `integrations.${key}`);
  const value = (key: string) => item(key)?.value;
  const provider = String(value('issueProvider') || 'markdown');

  const run = async (action: () => Promise<unknown>, text: string) => {
    setBusy('action');
    setResult(null);
    try {
      await action();
      setResult({ ok: true, text });
    } catch (error) {
      setResult({ ok: false, text: errorText(error, '操作失败，请检查配置与授权') });
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="fl-integration-stack">
      <section className="fl-settings-section">
        <div className="fl-section-head">
          <div>
            <h2>反馈平台</h2>
            <p>评审意见提交到哪里。未配置或远端失败时，始终可以导出 Markdown。</p>
          </div>
        </div>
        <div className="fl-integration-choice-grid" role="radiogroup" aria-label="反馈平台">
          {ISSUE_PROVIDERS.map((option) => (
            <button
              type="button"
              key={option.value}
              role="radio"
              aria-checked={provider === option.value}
              className={`fl-integration-choice${provider === option.value ? ' fl-integration-choice--active' : ''}`}
              disabled={!canWrite || Boolean(busy)}
              onClick={() => {
                const target = item('issueProvider');
                if (target && provider !== option.value) onConfirmSave(target, option.value);
              }}
            >
              <span className="fl-integration-choice-head">
                <strong>{option.label}</strong>
                {provider === option.value ? <CheckCircleOutlined className="fl-integration-choice-check" /> : null}
              </span>
              <span className="fl-integration-choice-hint">{option.hint}</span>
            </button>
          ))}
        </div>
        {provider !== 'markdown' ? (
          <div className="fl-integration-detail">
            <div className="fl-integration-detail-head">
              <strong>连接 {provider === 'github' ? 'GitHub' : provider === 'gitlab' ? 'GitLab' : 'Gitee'}</strong>
              <span>凭据仅保存在本机秘密存储，不写入工作区配置或 Git。</span>
            </div>
            <FeedbackFields
              items={items}
              provider={provider}
              canWrite={canWrite}
              busy={busy}
              onSave={onSave}
            />
            <div className="fl-integration-credential">
              <div className="fl-integration-credential-copy">
                <strong><KeyOutlined /> 访问令牌</strong>
                <span>不回显已有令牌；留空保存不会覆盖原值。</span>
              </div>
              <Space.Compact className="fl-full-width">
                <Input.Password
                  aria-label="平台访问令牌"
                  autoComplete="new-password"
                  placeholder="输入平台访问令牌"
                  value={secret}
                  disabled={!canWrite || Boolean(busy)}
                  onChange={(event) => setSecret(event.target.value)}
                />
                <Button
                  disabled={!canWrite || Boolean(busy) || !secret.trim()}
                  loading={busy === 'saveSecret'}
                  onClick={() => void run(async () => {
                    await api.setIssueToken(provider, secret.trim());
                    setSecret('');
                  }, '本机凭据已保存；请重新测试')}
                >
                  保存
                </Button>
              </Space.Compact>
              <div className="fl-integration-credential-actions">
                <Button
                  size="small"
                  type="text"
                  danger
                  disabled={!canWrite || Boolean(busy)}
                  onClick={() => void run(() => api.deleteIssueToken(provider), '本机凭据已移除')}
                >
                  移除本机凭据
                </Button>
                <span className="fl-muted">环境变量中的凭据不受影响。</span>
              </div>
            </div>
            <div className="fl-integration-test">
              <div>
                <strong>连接测试</strong>
                <span>只读验证已保存的连接，不会创建 Issue。</span>
              </div>
              <Button
                icon={<SyncOutlined />}
                disabled={!canWrite || Boolean(busy)}
                loading={busy === 'action' && !secret}
                onClick={() => void run(() => api.testIssueIntegration(provider), `已验证 ${provider} 连接；验证时间 ${new Date().toLocaleString()}`)}
              >
                测试已保存连接（只读）
              </Button>
            </div>
            {result ? <Alert type={result.ok ? 'success' : 'error'} showIcon title={result.text} /> : null}
          </div>
        ) : (
          <p className="fl-settings-help">当前反馈只会导出 Markdown，不需要凭据。选择 GitHub、GitLab 或 Gitee 后再填写连接信息。</p>
        )}
      </section>
    </div>
  );
}

function FeedbackFields({
  items,
  provider,
  canWrite,
  busy,
  onSave,
}: {
  items: ConfigItem[];
  provider: string;
  canWrite: boolean;
  busy: string;
  onSave: (key: string, value: unknown) => Promise<{ needsRestart?: boolean }>;
}) {
  const { message } = App.useApp();
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const value = (key: string) => draft[key] ?? items.find((entry) => entry.key === key)?.value;
  const keys = provider === 'gitlab'
    ? ['integrations.issueBaseUrl', 'integrations.issueProject']
    : ['integrations.issueBaseUrl', 'integrations.issueOwner', 'integrations.issueRepo'];
  const changed = keys.filter((key) => JSON.stringify(value(key)) !== JSON.stringify(items.find((entry) => entry.key === key)?.value));

  const edit = (key: string, next: unknown) => { setDraft((current) => ({ ...current, [key]: next })); setError(''); };
  const submit = async () => {
    if (!changed.length) return;
    const missing = provider === 'gitlab'
      ? !String(value('integrations.issueProject') || '').trim()
      : ['integrations.issueOwner', 'integrations.issueRepo'].some((key) => !String(value(key) || '').trim());
    if (missing) {
      setError(provider === 'gitlab' ? '请填写 GitLab 项目标识' : '请填写组织/用户和仓库');
      return;
    }
    setSaving(true);
    setError('');
    let completed = 0;
    try {
      for (const key of changed) {
        await onSave(key, value(key));
        completed++;
        setDraft((current) => { const next = { ...current }; delete next[key]; return next; });
      }
      message.success('已保存，配置已生效');
    } catch (error) {
      setError(`${completed ? `已保存 ${completed} 项；其余输入已保留。` : ''}${errorText(error, '保存失败')}`);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="fl-integration-fields">
      {error ? <Alert type="error" showIcon title={error} /> : null}
      <div className="fl-mcp-form-grid">
        {keys.map((key) => {
          const entry = items.find((candidate) => candidate.key === key);
          if (!entry) return null;
          return (
            <label key={key} className="fl-integration-field">
              <span>{entry.label}</span>
              <Input
                aria-label={entry.label}
                value={String(value(key) ?? '')}
                placeholder={String(entry.default || '')}
                disabled={!canWrite || Boolean(busy) || saving}
                onChange={(event) => edit(key, event.target.value)}
              />
              {entry.note ? <small>{entry.note}</small> : null}
            </label>
          );
        })}
      </div>
      <div className="fl-integration-fields-actions">
        <Button type="primary" disabled={!canWrite || Boolean(busy) || saving || !changed.length} loading={saving} onClick={() => void submit()}>保存设置</Button>
        <Button disabled={!Object.keys(draft).length} onClick={() => { setDraft({}); setError(''); }}>取消修改</Button>
        <span className="fl-muted">{changed.length ? `${changed.length} 项待保存` : '无待保存修改'}</span>
      </div>
      <details className="fl-settings-help"><summary>反馈标签</summary>
        <FeedbackLabels items={items} canWrite={canWrite} busy={busy} onSave={onSave} />
      </details>
      <details className="fl-settings-help"><summary>高级信息：配置键</summary>
        {items.filter((entry) => entry.key.startsWith('integrations.issue')).map((entry) => <div key={entry.key}>{entry.label}：<code>{entry.key}</code></div>)}
      </details>
    </div>
  );
}

function FeedbackLabels({ items, canWrite, busy, onSave }: { items: ConfigItem[]; canWrite: boolean; busy: string; onSave: (key: string, value: unknown) => Promise<unknown> }) {
  const entry = items.find((candidate) => candidate.key === 'integrations.issueLabels');
  const [labels, setLabels] = useState<string[]>([]);
  useEffect(() => { setLabels(Array.isArray(entry?.value) ? entry.value.map(String) : []); }, [entry?.value]);
  if (!entry) return null;
  return (
    <div className="fl-integration-labels">
      <Select
        aria-label="反馈标签"
        mode="tags"
        value={labels}
        disabled={!canWrite || Boolean(busy)}
        placeholder="回车添加"
        onChange={setLabels}
      />
      <Button size="small" disabled={!canWrite || Boolean(busy) || JSON.stringify(labels) === JSON.stringify(entry.value)} onClick={() => void onSave(entry.key, labels).catch(() => setLabels(Array.isArray(entry.value) ? entry.value : []))}>保存标签</Button>
    </div>
  );
  }

export function NotificationSection({
  items,
  canWrite,
  onSave,
  onConfirmSave,
}: {
  items: ConfigItem[];
  canWrite: boolean;
  onSave: (key: string, value: unknown) => Promise<{ needsRestart?: boolean }>;
  onConfirmSave: (item: ConfigItem, value: unknown) => void;
}) {
  const { modal } = App.useApp();
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const item = (key: string) => items.find((entry) => entry.key === `integrations.${key}`);
  const value = (key: string) => item(key)?.value;
  const provider = String(value('notificationProvider') || 'none');
  const transport = String(value('wecomTransport') || 'webhook');
  const chatId = String(value('wecomChatId') || '');
  const cli = provider === 'wecom' && (transport === 'cli' || Boolean(chatId));
  const events = Array.isArray(value('notificationEvents')) ? value('notificationEvents') as string[] : [];

  const run = async (action: () => Promise<unknown>, text: string) => {
    setBusy('action');
    setResult(null);
    try {
      await action();
      setResult({ ok: true, text });
    } catch (error) {
      setResult({ ok: false, text: errorText(error, '操作失败，请检查配置与授权') });
    } finally {
      setBusy('');
    }
  };

  const sendTest = () => {
    const template = String(value('notificationTemplate') || '');
    modal.confirm({
      title: `向 ${provider} 发送测试通知？`,
      content: (
        <div>
          <p>目标：{cli ? `企业微信会话 ${chatId || '未配置'}` : `${provider} 已保存的 Webhook（或环境变量配置）`}</p>
          <p>使用已保存的模板：{template}</p>
          <p>事件为 test，项目为当前工作区名称，其余字段为空。此操作会实际发送一条消息。</p>
        </div>
      ),
      okText: '发送测试通知',
      onOk: () => run(() => api.testNotification({ provider }), '测试通知已发送'),
    });
  };

  const saveEvents = (next: string[]) => onConfirmSave(item('notificationEvents')!, next);
  const saveTemplate = (next: string) => onConfirmSave(item('notificationTemplate')!, next);

  return (
    <section className="fl-settings-section">
      <div className="fl-section-head">
        <div>
          <h2>通知渠道</h2>
          <p>团队事件通知。项目发版邮件仍在项目设置中管理。</p>
        </div>
        {provider !== 'none' ? <Tag color="green">通知已启用</Tag> : null}
      </div>
      <div className="fl-integration-choice-grid fl-integration-choice-grid--four" role="radiogroup" aria-label="通知平台">
        {NOTIFICATION_PROVIDERS.map((option) => (
          <button
            type="button"
            key={option.value}
            role="radio"
            aria-checked={provider === option.value}
            className={`fl-integration-choice${provider === option.value ? ' fl-integration-choice--active' : ''}`}
            disabled={!canWrite || Boolean(busy)}
            onClick={() => {
              const target = item('notificationProvider');
              if (target && provider !== option.value) onConfirmSave(target, option.value);
            }}
          >
            <span className="fl-integration-choice-head">
              <strong>{option.label}</strong>
              {provider === option.value ? <CheckCircleOutlined className="fl-integration-choice-check" /> : null}
            </span>
            <span className="fl-integration-choice-hint">{option.hint}</span>
          </button>
        ))}
      </div>
      {provider !== 'none' ? (
        <div className="fl-integration-detail">
          <div className="fl-integration-detail-head">
            <strong>{NOTIFICATION_PROVIDERS.find((option) => option.value === provider)?.label} 通知</strong>
            <span>{cli ? '使用本机企业微信 CLI 授权。' : 'Webhook 只保存在本机秘密存储。'}</span>
          </div>
          <div className="fl-integration-field-grid">
            <label className="fl-integration-field">
              <span>通知事件</span>
              <Select
                aria-label="通知事件"
                mode="multiple"
                value={events}
                disabled={!canWrite || Boolean(busy)}
                options={Object.entries(EVENT_LABELS).map(([value, label]) => ({ value, label }))}
                onChange={(next) => saveEvents(next)}
              />
              <small>只有勾选的事件才会入队，保存后立即生效。</small>
            </label>
            <label className="fl-integration-field">
              <span>通知模板</span>
              <Input
                aria-label="通知模板"
                value={String(value('notificationTemplate') || '')}
                disabled={!canWrite || Boolean(busy)}
                onChange={(event) => saveTemplate(event.target.value)}
              />
              <small>支持 event、project、version、requirement、milestone、snapshot、reviewStatus、url、changeCount。</small>
            </label>
          </div>
          {provider === 'wecom' ? (
            <div className="fl-integration-wecom">
              <div className="fl-integration-choice-grid fl-integration-choice-grid--two" role="radiogroup" aria-label="企业微信发送方式">
                {[
                  { value: 'webhook', label: '群机器人 Webhook', hint: '适合固定群通知，配置一个 Webhook 地址即可' },
                  { value: 'cli', label: '企业微信 CLI', hint: '使用本机已授权的 @wecom/cli，可指定会话 ID' },
                ].map((option) => (
                  <button
                    type="button"
                    key={option.value}
                    role="radio"
                    aria-checked={transport === option.value}
                    className={`fl-integration-choice${transport === option.value ? ' fl-integration-choice--active' : ''}`}
                    disabled={!canWrite || Boolean(busy)}
                    onClick={() => onConfirmSave(item('wecomTransport')!, option.value)}
                  >
                    <span className="fl-integration-choice-head"><strong>{option.label}</strong></span>
                    <span className="fl-integration-choice-hint">{option.hint}</span>
                  </button>
                ))}
              </div>
              {cli ? <WecomCliFields items={items} canWrite={canWrite} busy={busy} onSave={onSave} /> : null}
            </div>
          ) : null}
          {!cli ? (
            <div className="fl-integration-credential">
              <div className="fl-integration-credential-copy">
                <strong><KeyOutlined /> Webhook 地址</strong>
                <span>不回显已有地址；留空保存不会覆盖原值。</span>
              </div>
              <Space.Compact className="fl-full-width">
                <Input.Password
                  aria-label="通知 Webhook"
                  autoComplete="new-password"
                  placeholder="输入通知 Webhook 地址"
                  value={secret}
                  disabled={!canWrite || Boolean(busy)}
                  onChange={(event) => setSecret(event.target.value)}
                />
                <Button
                  disabled={!canWrite || Boolean(busy) || !secret.trim()}
                  loading={busy === 'saveSecret'}
                  onClick={() => void run(async () => {
                    const clean = secret.trim();
                    const url = new URL(clean);
                    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Webhook 必须使用 HTTP 或 HTTPS');
                    await api.setNotificationWebhook(provider, clean);
                    setSecret('');
                  }, '本机 Webhook 已保存；请重新测试')}
                >
                  保存
                </Button>
              </Space.Compact>
              <div className="fl-integration-credential-actions">
                <Button
                  size="small"
                  type="text"
                  danger
                  disabled={!canWrite || Boolean(busy)}
                  onClick={() => void run(() => api.deleteNotificationWebhook(provider), '本机 Webhook 已移除')}
                >
                  移除本机 Webhook
                </Button>
                <span className="fl-muted">环境变量中的凭据不受影响。</span>
              </div>
            </div>
          ) : (
            <Alert type="info" showIcon title="企业微信 CLI 使用本机已有授权" description="CLI 命令与会话 ID 在上方配置。正式发版邮件的收件人和模板仍由项目管理。" />
          )}
          <div className="fl-integration-test">
            <div>
              <strong>发送测试</strong>
              <span>会实际向目标发送一条 test 事件消息。</span>
            </div>
            <Button icon={<SendOutlined />} disabled={!canWrite || Boolean(busy)} loading={busy === 'action'} onClick={sendTest}>发送测试通知…</Button>
          </div>
          {result ? <Alert type={result.ok ? 'success' : 'error'} showIcon title={result.text} /> : null}
        </div>
      ) : (
        <p className="fl-settings-help">当前不会发送通知。选择企业微信、钉钉或 Slack 后再配置事件和凭据。</p>
      )}
    </section>
  );
}

function WecomCliFields({ items, canWrite, busy, onSave }: {
  items: ConfigItem[];
  canWrite: boolean;
  busy: string;
  onSave: (key: string, value: unknown) => Promise<unknown>;
}) {
  const { message } = App.useApp();
  const read = (key: string) => String(items.find((entry) => entry.key === `integrations.${key}`)?.value ?? '');
  const [draft, setDraft] = useState({ cliCommand: '', chatId: '' });
  const [saving, setSaving] = useState(false);
  const loaded = `${read('wecomCliCommand')}\n${read('wecomChatId')}`;
  useEffect(() => { setDraft({ cliCommand: read('wecomCliCommand'), chatId: read('wecomChatId') }); }, [loaded]);
  const changed = draft.cliCommand !== read('wecomCliCommand') || draft.chatId !== read('wecomChatId');
  const submit = async () => {
    setSaving(true);
    try {
      if (draft.cliCommand !== read('wecomCliCommand')) await onSave('integrations.wecomCliCommand', draft.cliCommand);
      if (draft.chatId !== read('wecomChatId')) await onSave('integrations.wecomChatId', draft.chatId);
      message.success('企业微信 CLI 配置已保存');
    } catch (error) {
      message.error(errorText(error, '保存失败'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="fl-integration-fields">
      <div className="fl-integration-field-grid">
        <label className="fl-integration-field">
          <span>企业微信 CLI 命令</span>
          <Input
            aria-label="企业微信 CLI 命令"
            value={draft.cliCommand}
            disabled={!canWrite || Boolean(busy) || saving}
            onChange={(event) => setDraft((current) => ({ ...current, cliCommand: event.target.value }))}
          />
          <small>安装 @wecom/cli 后保持默认即可；自定义安装路径时填写可执行文件路径。</small>
        </label>
        <label className="fl-integration-field">
          <span>企业微信会话 ID</span>
          <Input
            aria-label="企业微信会话 ID"
            value={draft.chatId}
            disabled={!canWrite || Boolean(busy) || saving}
            onChange={(event) => setDraft((current) => ({ ...current, chatId: event.target.value }))}
          />
          <small>填写后通过 wecom-cli 发送 Markdown；清空后继续使用 Webhook。</small>
        </label>
      </div>
      <div className="fl-integration-fields-actions">
        <Button type="primary" disabled={!canWrite || Boolean(busy) || saving || !changed} loading={saving} onClick={() => void submit()}>保存设置</Button>
        <Button disabled={!changed || saving} onClick={() => setDraft({ cliCommand: read('wecomCliCommand'), chatId: read('wecomChatId') })}>取消修改</Button>
      </div>
    </div>
  );
}
