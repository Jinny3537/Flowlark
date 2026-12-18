import { CompatList } from '@/components/CompatList';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, App, Button, Checkbox, Divider, Dropdown, Empty, Form, Input, Modal, Select, Space, Switch, Tag } from 'antd';
import { ArrowRightOutlined, DeleteOutlined, UndoOutlined, EditOutlined, MoreOutlined, PlusOutlined } from '@ant-design/icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { State } from '@/components/State';
import { useTeamAccess } from '@/runtime/TeamAccess';
import { useAppRuntime } from '@/runtime/AppRuntime';
import { api } from '@/services/api';
import { ApiError, errorText } from '@/services/requestModel.js';
import { fmtTime, textOf } from '@/utils/format';
import {
  filterProjects, initialProjectValues, isProjectCodeAllowed, projectPayload, PROJECT_PRIORITIES,
} from './projectsModel.js';
import { projectContinueRoute, sortProjectsByRecent } from './recentWorkModel.js';

export default function Projects() {
  const navigate = useNavigate();
  const { session } = useTeamAccess();
  const browseFirst = Boolean(session && !session.host);
  const { message, modal } = App.useApp();
  const { health } = useAppRuntime();
  const writable = health?.canWrite !== false;
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<any>(null);
  const [query, setQuery] = useState('');
  const [archiveFilter, setArchiveFilter] = useState('all');
  const [saving, setSaving] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [deleted, setDeleted] = useState<any[]>([]);
  const [restoring, setRestoring] = useState('');
  const [form] = Form.useForm();
  const filtered = useMemo(
    () => sortProjectsByRecent(filterProjects(items, { query, archived: archiveFilter })),
    [archiveFilter, items, query],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setItems(await api.listProjects());
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : '无法读取项目');
    } finally {
      setLoading(false);
    }
  }, []);

  const startCreate = useCallback(() => {
    setEditingProject(null);
    form.setFieldsValue(initialProjectValues());
    setEditorOpen(true);
  }, [form]);

  const startEdit = useCallback((project: any) => {
    setEditingProject(project);
    form.resetFields();
    form.setFieldsValue(initialProjectValues(project));
    setEditorOpen(true);
  }, [form]);

  const closeEditor = useCallback(() => {
    setEditorOpen(false);
    setEditingProject(null);
    form.resetFields();
  }, [form]);

  const saveProject = useCallback(async () => {
    let values: any;
    form.setFields([
      { name: 'name', errors: [] },
      { name: 'code', errors: [] },
    ]);
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      const payload = projectPayload(values);
      const project = editingProject
        ? await api.updateProject(editingProject.slug, payload)
        : await api.createProject(payload);
      message.success(editingProject ? `项目 ${project.name} 已更新` : `项目 ${project.name} 已创建`);
      closeEditor();
      await load();
    } catch (nextError) {
      const nextMessage = errorText(nextError, editingProject ? '更新项目失败' : '创建项目失败');
      if (nextError instanceof ApiError) {
        if (nextError.code === 'NAME_REQUIRED') {
          form.setFields([{ name: 'name', errors: [nextMessage] }]);
        }
        if (nextError.code === 'PROJECT_CODE_INVALID' || nextError.code === 'PROJECT_CODE_EXISTS') {
          form.setFields([{ name: 'code', errors: [nextMessage] }]);
        }
      }
      message.error(nextMessage);
    } finally {
      setSaving(false);
    }
  }, [closeEditor, editingProject, form, load, message]);

  const deleteProject = (project: any) => {
    modal.confirm({
      title: `删除项目“${project.name}”？`,
      content: `项目及其 ${project.versionCount || 0} 个原型版本将移入项目回收站，可恢复。独立需求和迭代保留，需求池中的源项目不受影响，后续同步不会自动重建本地项目。`,
      okText: '删除项目', cancelText: '取消', okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await api.deleteProject(project.slug);
          message.success(`项目 ${project.name} 已移入回收站`);
          await load();
        } catch (error) { message.error(errorText(error, '删除项目失败')); throw error; }
      },
    });
  };

  const openTrash = async () => {
    try { setDeleted(await api.deletedProjects()); setTrashOpen(true); }
    catch (error) { message.error(errorText(error, '读取项目回收站失败')); }
  };

  const restoreProject = async (project: any) => {
    setRestoring(project.slug);
    try {
      await api.restoreProject(project.slug);
      message.success(`项目 ${project.name} 已恢复`);
      setDeleted(await api.deletedProjects());
      await load();
    } catch (error) { message.error(errorText(error, '恢复项目失败')); }
    finally { setRestoring(''); }
  };

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="fl-page">
      <PageHeader
        eyebrow="原型项目"
        title="选择项目，进入原型管理"
      />
      {writable && <Space style={{ marginBottom: 16 }}><Button onClick={() => void openTrash()} icon={<DeleteOutlined />}>项目回收站</Button>{!items.length && <Button type="primary" onClick={startCreate}>新建项目</Button>}</Space>}
      <State loading={loading} error={error} onRetry={load} empty={!items.length} emptyText="还没有项目">
        <div className="fl-section-stack">
          <div className="fl-project-filters fl-project-filters--actions">
            <Input.Search
              allowClear
              aria-label="搜索项目"
              placeholder="搜索项目名称或代码"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <Select
              aria-label="项目归档状态筛选"
              value={archiveFilter}
              options={[
                { value: 'all', label: '全部状态' },
                { value: 'active', label: '进行中' },
                { value: 'archived', label: '已归档' },
              ]}
              onChange={setArchiveFilter}
            />
            {writable ? <Button type="primary" icon={<PlusOutlined />} disabled={!writable} onClick={startCreate}>新建项目</Button> : undefined}
          </div>
          {filtered.length ? (
            <section className="fl-project-entry-grid" aria-label="原型项目列表">
              {filtered.map((item) => {
                const latest = item.latestVersion;
                return (
                  <article className="fl-project-entry-card" key={item.slug}>
                    <div className="fl-project-entry-main">
                      <span className="fl-project-entry-head">
                        <span className="fl-project-entry-identity">
                          <strong className="fl-project-entry-title">
                            <Link className="fl-project-card-link" to={`/projects/${encodeURIComponent(item.slug)}`} aria-label={`查看 ${item.name} 的全部版本`}>{item.name}</Link>
                          </strong>
                          <span className="fl-project-entry-code fl-mono">{textOf(item.code, item.slug)}</span>
                        </span>
                        <span className="fl-project-status">{item.archived ? '已归档' : '进行中'}</span>
                      </span>
                      {latest ? (
                        <span className="fl-project-version-panel">
                          <span className="fl-project-version-head">
                            <span>最新版本</span><strong className="fl-mono">{latest.versionNo}</strong>
                            <Tag color={latest.display?.color}>{latest.display?.short || latest.display?.label}</Tag>
                          </span>
                          <span className="fl-project-version-title">{textOf(latest.title, '未命名版本')}</span>
                          <span className="fl-project-version-time">更新于 {fmtTime(latest.updatedAt)}</span>
                        </span>
                      ) : (
                        <span className="fl-project-version-panel is-empty">
                          <strong>暂无可用原型版本</strong>
                          <span>进入项目后创建首个版本</span>
                        </span>
                      )}
                      <span className="fl-project-baseline-note">
                        {item.versionCount || 0} 个版本
                      </span>
                    </div>
                    <div className="fl-project-entry-actions">
                      <Button type="primary" onClick={() => navigate(browseFirst ? `/projects/${encodeURIComponent(item.slug)}` : projectContinueRoute(item))}>
                        {browseFirst ? '查看版本' : latest ? '继续处理' : '进入项目'} <ArrowRightOutlined />
                      </Button>
                      {!browseFirst ? <Button onClick={() => navigate(`/projects/${encodeURIComponent(item.slug)}`)}>全部版本</Button> : null}
                    </div>
                    <Dropdown
                      trigger={['click']}
                      menu={{
                        items: [{ key: 'edit', label: '编辑项目', icon: <EditOutlined /> }, { key: 'delete', label: '删除项目', icon: <DeleteOutlined />, danger: true }],
                        onClick: ({ key }) => key === 'delete' ? deleteProject(item) : startEdit(item),
                      }}
                    >
                      <Button
                        className="fl-project-entry-more"
                        type="text"
                        icon={<MoreOutlined />}
                        disabled={!writable}
                        aria-label={`更多项目操作：${item.name}`}
                      />
                    </Dropdown>
                  </article>
                );
              })}
            </section>
          ) : (
            <div className="fl-state fl-state-empty">
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有匹配的项目" />
            </div>
          )}
        </div>
      </State>

      <Modal title="项目回收站" open={trashOpen} onCancel={() => setTrashOpen(false)} footer={<Button onClick={() => setTrashOpen(false)}>关闭</Button>}>
        <CompatList dataSource={deleted} locale={{ emptyText: '暂无已删除项目' }} renderItem={(project: any) => <CompatList.Item actions={[<Button key="restore" icon={<UndoOutlined />} disabled={!writable || Boolean(restoring)} loading={restoring === project.slug} onClick={() => void restoreProject(project)}>恢复</Button>]}><CompatList.Item.Meta title={`${project.name} · ${project.code}`} description={`${project.versionCount} 个原型版本 · 删除于 ${fmtTime(project.deletedAt)}`} /></CompatList.Item>} />
      </Modal>
      <Modal
        title={editingProject ? '编辑项目' : '新建项目'}
        open={editorOpen}
        width={720}
        confirmLoading={saving}
        okButtonProps={{ disabled: !writable }}
        onOk={saveProject}
        onCancel={closeEditor}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="项目全名" rules={[{ required: true, whitespace: true, message: '请填写项目全名' }]}>
            <Input maxLength={60} placeholder="例如：华油中蓝" />
          </Form.Item>
          <Form.Item
            name="code"
            label="项目代码"
            extra="修改代码不会改变项目路径、历史版本或已有需求编号。"
            rules={[
              { required: true, whitespace: true, message: '请填写项目代码' },
              {
                validator: (_, value) => isProjectCodeAllowed(value, editingProject?.code)
                  ? Promise.resolve()
                  : Promise.reject(new Error('仅允许 1–40 位大写字母和数字')),
              },
            ]}
          >
            <Input className="fl-mono" maxLength={40} placeholder="HYZL" />
          </Form.Item>
          {editingProject ? (
            <Form.Item label="项目概览">
              <div className="fl-project-editor-overview">
                <span><strong>{editingProject.requirementCount || 0}</strong> 条需求</span>
                <span><strong>{editingProject.overdueCount || 0}</strong> 条逾期</span>
                <span><strong>{editingProject.versionCount || 0}</strong> 个版本</span>
              </div>
            </Form.Item>
          ) : null}
          <Form.Item name="description" label="项目描述">
            <Input.TextArea rows={4} maxLength={500} showCount placeholder="简要描述项目目标和范围" />
          </Form.Item>
          <Space align="start" size="large" wrap>
            <Form.Item name="priority" label="项目优先级">
              <Select allowClear className="fl-project-priority-select" placeholder="未设置" options={PROJECT_PRIORITIES.map((value) => ({ value, label: value }))} />
            </Form.Item>
            <Form.Item name="archived" valuePropName="checked" label="项目状态">
              <Checkbox>已归档</Checkbox>
            </Form.Item>
          </Space>
          <Divider titlePlacement="left">发版邮件</Divider>
          <Form.Item
            name={['releaseMail', 'enabled']}
            valuePropName="checked"
            label="企业微信发版邮件"
            extra="启用后，“正式发版”会依次设置基线、同步 Git，再通过企业微信发送邮件。"
          >
            <Switch checkedChildren="已启用" unCheckedChildren="未启用" />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(before, after) => before.releaseMail?.enabled !== after.releaseMail?.enabled}>
            {({ getFieldValue }) => getFieldValue(['releaseMail', 'enabled']) ? (
              <div className="fl-release-mail-settings">
                <Form.Item
                  name={['releaseMail', 'to']}
                  label="默认收件人"
                  extra="输入企业微信成员姓名并按回车；正式发版时会通过通讯录解析，同名成员必须再次选择。"
                  rules={[{ required: true, type: 'array', min: 1, message: '请至少填写一位默认收件人' }]}
                >
                  <Select mode="tags" tokenSeparators={[',', '，']} placeholder="例如：张三" aria-label="默认发版邮件收件人" />
                </Form.Item>
                <Form.Item
                  name={['releaseMail', 'cc']}
                  label="默认抄送人"
                  extra="可选；与收件人重复的姓名会自动从抄送中移除。"
                >
                  <Select mode="tags" tokenSeparators={[',', '，']} placeholder="例如：李四" aria-label="默认发版邮件抄送人" />
                </Form.Item>
                <Form.Item
                  name={['releaseMail', 'subjectTemplate']}
                  label="邮件主题模板"
                  rules={[{ required: true, whitespace: true, message: '请填写邮件主题模板' }]}
                >
                  <Input maxLength={500} placeholder="【发版】{{project}} {{version}}" />
                </Form.Item>
                <Form.Item
                  name={['releaseMail', 'bodyTemplate']}
                  label="Markdown 正文模板"
                  extra="变量：{{project}}、{{projectCode}}、{{version}}、{{title}}、{{previousBaseline}}、{{releasedAt}}、{{releasedBy}}、{{changes}}、{{requirements}}"
                  rules={[{ required: true, whitespace: true, message: '请填写 Markdown 正文模板' }]}
                >
                  <Input.TextArea rows={10} maxLength={50000} showCount className="fl-mono" />
                </Form.Item>
                <Alert
                  type="info"
                  showIcon
                  title="发件人使用当前 wecom-cli 授权身份"
                  description="Flowlark 不保存企业微信 Bot Secret；正式发版前会展示最终收件人、主题和正文。"
                />
              </div>
            ) : null}
          </Form.Item>
        </Form>
      </Modal>
    </main>
  );
}
