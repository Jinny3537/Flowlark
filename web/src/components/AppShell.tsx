import { CompatList } from '@/components/CompatList';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import {
  AppstoreOutlined,
  CalendarOutlined,
  DoubleLeftOutlined,
  DoubleRightOutlined,
  FileTextOutlined,
  FolderOutlined,
  MenuOutlined,
  PlusOutlined,
  SearchOutlined,
  SendOutlined,
  SettingOutlined,
  BellOutlined,
  BranchesOutlined,
  DownOutlined,
  GlobalOutlined,
} from '@ant-design/icons';
import { App, Button, Drawer, Dropdown, Grid, Layout, Menu, Popover, Space, Tag, Tooltip } from 'antd';
import type { MenuProps } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '@/services/api';
import { errorText } from '@/services/requestModel.js';
import { useAppRuntime } from '@/runtime/AppRuntime';
import { roleLabels, useTeamAccess } from '@/runtime/TeamAccess';
import { parseSiderCollapsed } from './appShellModel.js';
import { GitDrawer } from './GitDrawer';
import { NewVersionDialog } from './NewVersionDialog';

const { Header, Sider, Content } = Layout;
const SIDER_COLLAPSED_KEY = 'flowlark:sider-collapsed';

const navigation: MenuProps['items'] = [
  { key: 'actions', icon: <AppstoreOutlined />, label: '工作台' },
  { key: 'projects', icon: <FolderOutlined />, label: '项目' },
  { key: 'requirements', icon: <FileTextOutlined />, label: '需求' },
  { key: 'milestones', icon: <CalendarOutlined />, label: '迭代' },
  { key: 'deliveries', icon: <SendOutlined />, label: '交付' },
  { type: 'divider' },
  { key: 'settings', icon: <SettingOutlined />, label: '设置' },
];

const pageNames: Record<string, string> = {
  actions: '工作台',
  projects: '项目',
  requirements: '需求',
  milestones: '迭代',
  deliveries: '交付',
  settings: '设置',
};

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = App.useApp();
  const { health, git, notifications, reload } = useAppRuntime();
  const { session, refresh } = useTeamAccess();
  const remoteTeam = Boolean(session && !session.host);
  const screens = Grid.useBreakpoint();
  const mobile = !screens.md;
  const [siderCollapsed, setSiderCollapsed] = useState(() => {
    try {
      return parseSiderCollapsed(window.localStorage.getItem(SIDER_COLLAPSED_KEY));
    } catch {
      return false;
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [gitOpen, setGitOpen] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false);
  const [projects, setProjects] = useState<any[]>([]);
  const [flushingNotifications, setFlushingNotifications] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState<any>(null);
  const selected = location.pathname.split('/')[1] || 'actions';
  const pageName = pageNames[selected] || '工作台';
  const canWrite = health?.canWrite !== false;
  const pendingNotifications = notifications.filter((item) => item.status === 'pending');
  const gitBadge = git?.conflicts?.length || git?.files?.length || 0;
  const gitTooltip = !git?.tracked
    ? '未纳入 Git'
    : git?.conflicts?.length
      ? `${git.conflicts.length} 个冲突待解决`
      : `${git.clean ? '工作区干净' : `${git.files?.length || 0} 处未提交改动`}（${git.cached ? '缓存状态，后台会刷新' : git.fast ? '快速状态，仅统计 Flowlark 文件' : '完整状态'}）`;

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        navigate('/search');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate]);

  useEffect(() => {
    let cancelled = false;
    if (!health?.updateManifestUrl) {
      setUpdateAvailable(null);
      return () => { cancelled = true; };
    }
    void api.checkUpdate(health.version || '0.0.0', health.updateManifestUrl)
      .then((result: any) => {
        if (!cancelled) setUpdateAvailable(result.available ? result.manifest : null);
      })
      .catch(() => {
        if (!cancelled) setUpdateAvailable(null);
      });
    return () => { cancelled = true; };
  }, [health?.updateManifestUrl, health?.version]);

  const toggleSider = () => {
    const nextCollapsed = !siderCollapsed;
    setSiderCollapsed(nextCollapsed);
    try {
      window.localStorage.setItem(SIDER_COLLAPSED_KEY, String(nextCollapsed));
    } catch {
      // The current-session UI state still works when storage is unavailable.
    }
  };

  const menu = useMemo(() => (
    <Menu
      className="fl-app-menu"
      mode="inline"
      inlineCollapsed={!mobile && siderCollapsed}
      selectedKeys={[selected]}
      items={remoteTeam ? navigation?.filter((item) => item && 'key' in item && item.key !== 'settings') : navigation}
      onClick={({ key }) => navigate(`/${key}`)}
    />
  ), [mobile, navigate, selected, siderCollapsed, remoteTeam]);

  const quickItems: MenuProps['items'] = [
    { key: 'version', icon: <FileTextOutlined />, label: '导入原型' },
    { key: 'requirement', icon: <FileTextOutlined />, label: '新建需求' },
    { key: 'milestone', icon: <CalendarOutlined />, label: '新建迭代' },
    { key: 'delivery', icon: <SendOutlined />, label: '创建交付快照' },
  ];

  const handleQuickCreate: MenuProps['onClick'] = async ({ key }) => {
    if (!canWrite) {
      message.info('当前是只读模式，不能创建内容');
      return;
    }
    if (key === 'version') {
      setVersionOpen(true);
      try {
        setProjects(await api.listProjects());
      } catch {
        setProjects([]);
      }
      return;
    }
    if (key === 'requirement') navigate('/requirements');
    if (key === 'milestone') navigate('/milestones');
    if (key === 'delivery') navigate('/deliveries');
  };

  const flushNotifications = async () => {
    setFlushingNotifications(true);
    try {
      await api.flushNotifications();
      message.success('通知队列已处理');
      await reload();
    } catch (nextError) {
      message.error(errorText(nextError, '通知重试失败'));
    } finally {
      setFlushingNotifications(false);
    }
  };

  const brand = (
    <button
      className="fl-brand"
      type="button"
      onClick={() => navigate('/actions')}
      aria-label="回到工作台"
    >
      <span className="fl-brand-mark" aria-hidden="true">
        <img src="/logo.svg" alt="" />
      </span>
      <span className="fl-brand-copy">
        <strong>Flowlark</strong>
        <small>{health?.repoName || '本地原型工作区'}</small>
      </span>
    </button>
  );

  const notificationContent = (
    <div className="fl-notification-popover">
      <CompatList
        size="small"
        dataSource={pendingNotifications.slice(0, 4)}
        locale={{ emptyText: '暂无待重试通知' }}
        renderItem={(item: any) => (
          <CompatList.Item extra={<Tag color="warning">待重试</Tag>}>
            <CompatList.Item.Meta
              title={item.event?.event || '交付通知'}
              description={`${item.event?.project || '未知项目'} ${item.event?.version || item.event?.snapshot || ''}`.trim()}
            />
          </CompatList.Item>
        )}
      />
      <Space className="fl-drawer-actions" wrap>
        <Button size="small" onClick={() => navigate('/deliveries')}>查看交付</Button>
        <Button
          size="small"
          type="primary"
          loading={flushingNotifications}
          disabled={!pendingNotifications.length}
          onClick={() => void flushNotifications()}
        >
          立即重试
        </Button>
      </Space>
    </div>
  );

  const runtimeStatus = (
    <div className="fl-runtime-summary">
      <span className="fl-runtime-connection">
        <span className={`fl-status-dot ${health ? 'is-online' : ''}`} aria-hidden="true" />
        {health ? '已连接' : '离线'}
      </span>
      {(session?.enabled || session?.user) ? (
        <>
        <span className="fl-runtime-role" aria-label={`当前角色：${roleLabels[session.role || '']}`}>
          {session.user ? `${session.user.name} · ` : ''}{roleLabels[session.role || '']}{session.host ? <span className="fl-runtime-host">主机</span> : null}
        </span>
        {(session.enabled || session.user) && !session.host ? <Button size="small" onClick={async () => {
          try { await api.logoutTeam(); await refresh(true); } catch (e) { message.error(errorText(e)); }
        }}>{session.user ? '退出登录' : '切换访问方式'}</Button> : null}
        </>
      ) : health?.canWrite === false ? <span className="fl-runtime-role" aria-label="当前角色：游客">游客</span> : null}
      {health?.lan ? <span className="fl-runtime-network"><GlobalOutlined />局域网已开放</span> : null}
      {health?.version ? <code className="fl-runtime-version">v{health.version}</code> : null}
      {updateAvailable?.version ? <Tag color="cyan">可更新至 {updateAvailable.version}</Tag> : null}
    </div>
  );

  return (
    <Layout className="fl-app-shell">
      <a className="fl-skip-link" href="#main-content">跳到主要内容</a>
      {!mobile ? (
        <Sider
          width={240}
          collapsedWidth={72}
          collapsed={siderCollapsed}
          trigger={null}
          theme="light"
          className={`fl-app-sider ${siderCollapsed ? 'is-collapsed' : ''}`}
        >
          <div className="fl-sider-inner">
            <Tooltip title={siderCollapsed ? 'Flowlark · 回到工作台' : undefined} placement="right">
              {brand}
            </Tooltip>
            <nav id="fl-primary-navigation" className="fl-primary-nav" aria-label="主要导航">{menu}</nav>
            <Tooltip title={siderCollapsed ? (health ? '本地服务运行中' : '本地服务未连接') : undefined} placement="right">
              <div className="fl-sider-status">
                <span className={`fl-status-dot ${health ? 'is-online' : ''}`} aria-hidden="true" />
                {!siderCollapsed ? <span>{health ? '本地服务运行中' : '本地服务未连接'}</span> : null}
              </div>
            </Tooltip>
          </div>
        </Sider>
      ) : null}

      <Layout className="fl-app-main">
        <Header className="fl-app-header">
          <div className="fl-header-leading">
            {mobile ? (
              <Tooltip title="打开导航">
                <Button
                  className="fl-header-icon"
                  type="text"
                  icon={<MenuOutlined />}
                  aria-label="打开导航"
                  onClick={() => setDrawerOpen(true)}
                />
              </Tooltip>
            ) : null}
            {!mobile ? (
              <Tooltip title={siderCollapsed ? '展开菜单' : '折叠菜单'}>
                <Button
                  className="fl-header-icon fl-sider-toggle"
                  type="text"
                  icon={siderCollapsed ? <DoubleRightOutlined /> : <DoubleLeftOutlined />}
                  aria-label={siderCollapsed ? '展开菜单' : '折叠菜单'}
                  aria-controls="fl-primary-navigation"
                  aria-expanded={!siderCollapsed}
                  onClick={toggleSider}
                />
              </Tooltip>
            ) : null}
            {mobile ? brand : null}
            {!mobile ? (
              <div className="fl-header-context">
                <span>工作区</span>
                <strong>{pageName}</strong>
              </div>
            ) : null}
          </div>
          <div className="fl-header-actions">
            <Tooltip title="全局搜索">
              <Button
                className="fl-header-search"
                aria-label="全局搜索"
                icon={<SearchOutlined />}
                onClick={() => navigate('/search')}
              >
                {!mobile ? '搜索' : null}
              </Button>
            </Tooltip>
            {!remoteTeam ? <Dropdown menu={{ items: quickItems, onClick: handleQuickCreate }} trigger={['click']}>
              <Button className="fl-header-create" type="primary" aria-label="快速创建" icon={<PlusOutlined />} disabled={!canWrite}>
                {!mobile ? '快速创建' : null}
              </Button>
            </Dropdown> : null}
            {!remoteTeam ? <Popover content={notificationContent} title="待办与通知" trigger="click" placement="bottomRight">
              <Button
                className="fl-header-icon fl-header-count-button"
                type="text"
                icon={<BellOutlined />}
                aria-label={`待办与通知${pendingNotifications.length ? `，${pendingNotifications.length} 条待处理` : ''}`}
              >
                {pendingNotifications.length ? <span className="fl-header-count">{pendingNotifications.length}</span> : null}
              </Button>
            </Popover> : null}
            {!remoteTeam ? <Tooltip title={gitTooltip}>
              <Button
                className="fl-header-icon fl-header-count-button"
                type="text"
                icon={<BranchesOutlined />}
                aria-label={`Git 状态${gitBadge ? `，${gitBadge} 项待处理` : ''}`}
                onClick={() => setGitOpen(true)}
              >
                {gitBadge ? <span className="fl-header-count">{gitBadge}</span> : null}
              </Button>
            </Tooltip> : null}
          </div>
          <div className="fl-header-status" aria-label="运行状态">
            {screens.xl ? runtimeStatus : (
              <Popover content={runtimeStatus} title="运行状态" trigger="click" placement="bottomRight">
                <Button className="fl-runtime-trigger" type="text" aria-label="查看运行状态">
                  <span className={`fl-status-dot ${health ? 'is-online' : ''}`} aria-hidden="true" />
                  {!mobile ? (health ? '已连接' : '离线') : null}
                  <DownOutlined />
                </Button>
              </Popover>
            )}
          </div>
        </Header>

        <Content id="main-content" className="fl-app-content">
          <div className="fl-route-transition" key={`${location.pathname}${location.search}`}>
            {children}
          </div>
        </Content>
      </Layout>

      <Drawer
        className="fl-mobile-nav"
        placement="left"
        size="min(86vw, 320px)"
        open={drawerOpen}
        title={brand}
        onClose={() => setDrawerOpen(false)}
      >
        <nav aria-label="移动端主要导航">{menu}</nav>
        <div className="fl-sider-status">
          <span className={`fl-status-dot ${health ? 'is-online' : ''}`} aria-hidden="true" />
          <span>{health ? '本地服务运行中' : '本地服务未连接'}</span>
        </div>
      </Drawer>
      <GitDrawer open={gitOpen} onClose={() => setGitOpen(false)} onChanged={reload} />
      <NewVersionDialog
        open={versionOpen}
        projects={projects}
        maxFileBytes={health?.maxFileBytes || 10 * 1024 * 1024}
        onClose={() => setVersionOpen(false)}
        onCreated={(project, versionNo) => {
          setVersionOpen(false);
          navigate(`/projects/${encodeURIComponent(project)}/versions/${encodeURIComponent(versionNo)}`);
        }}
      />
    </Layout>
  );
}
