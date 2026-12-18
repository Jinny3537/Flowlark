import { lazy, StrictMode, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { App as AntApp, ConfigProvider, theme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import './styles/global.css';

import { AppShell } from './components/AppShell';
import { AppRuntimeProvider } from './runtime/AppRuntime';
import { TeamAccess, useTeamAccess } from './runtime/TeamAccess';

const ActionCenter = lazy(() => import('./pages/ActionCenter'));
const Compare = lazy(() => import('./pages/Compare'));
const Deliveries = lazy(() => import('./pages/Deliveries'));
const DeliveryDetail = lazy(() => import('./pages/DeliveryDetail'));
const Milestones = lazy(() => import('./pages/Milestones'));
const MilestoneDetail = lazy(() => import('./pages/MilestoneDetail'));
const NotFound = lazy(() => import('./pages/NotFound'));
const PrototypeEditor = lazy(() => import('./pages/PrototypeEditor'));
const ProjectVersions = lazy(() => import('./pages/ProjectVersions'));
const Projects = lazy(() => import('./pages/Projects'));
const RequirementDetail = lazy(() => import('./pages/RequirementDetail'));
const Requirements = lazy(() => import('./pages/Requirements'));
const Settings = lazy(() => import('./pages/Settings'));
const Search = lazy(() => import('./pages/Search'));
const VersionWorkbench = lazy(() => import('./pages/VersionWorkbench'));

const FL_THEME = {
  colors: {
    primary: '#328D61',
    info: '#3B82F6',
    success: '#328D61',
    warning: '#D99A22',
    error: '#D94A4A',
    text: '#1B211E',
    textSecondary: '#56615B',
    border: '#E0E5E2',
    layout: '#F7F8F7',
    surface: '#FFFFFF',
  },
  radius: {
    control: 6,
    card: 8,
    dialog: 12,
  },
  shadow: {
    card: '0 1px 2px rgba(27, 33, 30, 0.06)',
    overlay: '0 12px 28px rgba(27, 33, 30, 0.14)',
  },
} as const;

function LegacyTrashRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/settings/trash${search}`} replace />;
}

function AppRoutes() {
  const { session } = useTeamAccess();
  const remoteTeam = Boolean(session && !session.host);
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Navigate to="/actions" replace />} />
        <Route path="/actions" element={<ActionCenter />} />
        <Route path="/team" element={<Navigate to={remoteTeam ? '/projects' : '/settings/team'} replace />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/projects/:slug" element={<ProjectVersions />} />
        <Route path="/projects/:slug/compare" element={<Compare />} />
        <Route path="/projects/:slug/versions/:versionNo" element={<VersionWorkbench />} />
        <Route path="/search" element={<Search />} />
        <Route path="/requirements" element={<Requirements />} />
        <Route path="/requirements/:code" element={<RequirementDetail />} />
        <Route path="/milestones" element={<Milestones />} />
        <Route path="/milestones/:name" element={<MilestoneDetail />} />
        <Route path="/deliveries" element={<Deliveries />} />
        <Route path="/deliveries/:name" element={<DeliveryDetail />} />
        <Route path="/watch" element={<Navigate to="/projects" replace />} />
        <Route path="/trash" element={<LegacyTrashRedirect />} />
        <Route path="/settings" element={remoteTeam ? <Navigate to="/projects" replace /> : <Settings />} />
        <Route path="/settings/:section" element={remoteTeam ? <Navigate to="/projects" replace /> : <Settings />} />
        <Route path="/oplog" element={<Navigate to="/settings/oplog" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AppShell>
  );
}

function RootRoutes() {
  return (
    <Suspense fallback={<div className="fl-route-loading" aria-busy="true">正在打开页面…</div>}>
      <Routes>
        <Route path="/projects/:slug/versions/:versionNo/edit" element={<PrototypeEditor />} />
        <Route path="*" element={<AppRoutes />} />
      </Routes>
    </Suspense>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider
      locale={zhCN}
      theme={{
        algorithm: theme.defaultAlgorithm,
        cssVar: true,
        token: {
          colorPrimary: FL_THEME.colors.primary,
          colorInfo: FL_THEME.colors.info,
          colorSuccess: FL_THEME.colors.success,
          colorWarning: FL_THEME.colors.warning,
          colorError: FL_THEME.colors.error,
          colorText: FL_THEME.colors.text,
          colorTextSecondary: FL_THEME.colors.textSecondary,
          colorBorder: FL_THEME.colors.border,
          colorBgLayout: FL_THEME.colors.layout,
          colorBgContainer: FL_THEME.colors.surface,
          borderRadius: FL_THEME.radius.control,
          borderRadiusLG: FL_THEME.radius.card,
          controlHeight: 36,
          fontSize: 14,
          fontFamily: 'Inter, "PingFang SC", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif',
          boxShadow: FL_THEME.shadow.overlay,
          boxShadowSecondary: FL_THEME.shadow.card,
        },
        components: {
          Button: { primaryShadow: 'none', borderRadius: FL_THEME.radius.control },
          Card: { headerFontSize: 14, borderRadiusLG: FL_THEME.radius.card },
          Layout: { bodyBg: FL_THEME.colors.layout, headerBg: FL_THEME.colors.surface, siderBg: FL_THEME.colors.surface },
          Menu: { itemBorderRadius: FL_THEME.radius.control, itemHeight: 40, itemMarginInline: 12 },
          Modal: { borderRadiusLG: FL_THEME.radius.dialog },
          Table: { headerBg: FL_THEME.colors.layout, headerColor: FL_THEME.colors.textSecondary },
        },
      }}
    >
      <AntApp>
        <HashRouter>
          <AppRuntimeProvider>
            <TeamAccess><RootRoutes /></TeamAccess>
          </AppRuntimeProvider>
        </HashRouter>
      </AntApp>
    </ConfigProvider>
  </StrictMode>,
);
