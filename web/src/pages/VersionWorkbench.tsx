import WorkflowLinks, { SourceContext } from './WorkflowLinks';
import AssignIterationDialog from './AssignIterationDialog';
import { safeReturn } from './workflowModel.js';
import {
  ArrowLeftOutlined,
  BranchesOutlined,
  HistoryOutlined,
} from '@ant-design/icons';
import { Alert, App, Button, Popover, Segmented, Select, Spin, Tag } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, type HealthInfo } from '@/services/api';
import { useTeamAccess } from '@/runtime/TeamAccess';
import { fmtTime, textOf } from '@/utils/format';
import { VersionOnlineControl } from './workbench/VersionOnlineControl';
import { FeedbackDrawer } from './workbench/FeedbackDrawer';
import { PrototypeEditorDrawer } from './workbench/PrototypeEditorDrawer';
import { PrototypeStage } from './workbench/PrototypeStage';
import { BaselineModal, ReviewStatusControl } from './workbench/WorkbenchPrimitives';
import { WorkbenchDocuments } from './workbench/WorkbenchDocuments';
import { VersionHistoryDrawer } from './workbench/WorkbenchDrawers';
import {
  canEditStructure,
  decodeAnchor,
  encodeAnchor,
  previewUrl,
  prototypeEditorRoute,
} from './workbench/workbenchModel.js';
import styles from './workbench/VersionWorkbench.module.css';

const DEFAULT_SPLIT = 68;

function withRefresh(url: string, refresh: number) {
  if (!refresh) return url;
  return `${url}${url.includes('?') ? '&' : '?'}refresh=${refresh}`;
}

export default function VersionWorkbench() {
  const { slug = '', versionNo = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session } = useTeamAccess();
  const requestedTab = searchParams.get('tab');
  const openPanel = (tab: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    next.delete('kind');
    setSearchParams(next);
    setDocsCollapsed(false);
    setMobileMode('documents');
  };
  const anchorQuery = searchParams.get('anchor');
  const { message } = App.useApp();

  const [assignOpen, setAssignOpen] = useState(false);
  const [linksRefresh, setLinksRefresh] = useState(0);
  const [project, setProject] = useState<any>(null);
  const [version, setVersion] = useState<any>(null);
  const [siblings, setSiblings] = useState<any[]>([]);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [commits, setCommits] = useState<any[]>([]);
  const [specCommits, setSpecCommits] = useState<any[]>([]);
  const [allTags, setAllTags] = useState<any[]>([]);
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [supplementaryError, setSupplementaryError] = useState('');

  const [activeTab, setActiveTab] = useState('spec');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [baselineOpen, setBaselineOpen] = useState(false);
  const [htmlEditorOpen, setHtmlEditorOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [useOffline, setUseOffline] = useState(false);
  const [platform, setPlatform] = useState(() => searchParams.get('platform') || 'web');
  const [annotationMode, setAnnotationMode] = useState(false);
  const [docsCollapsed, setDocsCollapsed] = useState(
    () => localStorage.getItem('flowlark.docsCollapsed') === '1',
  );
  const [mobileMode, setMobileMode] = useState<string>('preview');
  const [selectedAnchor, setSelectedAnchor] = useState<any>(null);
  const [captureRect, setCaptureRect] = useState<DOMRect | null>(null);
  const [buildingOffline, setBuildingOffline] = useState(false);
  const [previewRefresh, setPreviewRefresh] = useState(0);
  const [leftPct, setLeftPct] = useState(
    () => Number(localStorage.getItem('flowlark.split')) || DEFAULT_SPLIT,
  );
  const [dragging, setDragging] = useState(false);

  const requestIdRef = useRef(0);
  const supplementaryRequestRef = useRef(0);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const routeKey = `${slug}\u0000${versionNo}`;
  const routeKeyRef = useRef(routeKey);
  routeKeyRef.current = routeKey;
  const invalidRoute = slug === 'undefined' || versionNo === 'undefined';

  const canWrite = health?.canWrite !== false;
  const editable = canEditStructure({
    canWrite,
    version,
  });
  const currentBaselineNo = useMemo(
    () => siblings.find((item) => item.isBaseline)?.versionNo || project?.baselineVersionNo || null,
    [project?.baselineVersionNo, siblings],
  );

  const previewBase = useMemo(() => previewUrl({
    protocol: window.location.protocol,
    hostname: window.location.hostname,
    previewPort: health?.previewPort || 7789,
    slug,
    versionNo,
    platform,
    offline: useOffline && platform === 'web',
  }), [health?.previewPort, slug, useOffline, versionNo, platform]);
  const previewSrc = useMemo(
    () => withRefresh(previewBase, previewRefresh),
    [previewBase, previewRefresh],
  );
  const refreshVersion = useCallback(async (nextVersion?: any) => {
    const expectedRoute = routeKey;
    if (routeKeyRef.current !== expectedRoute) return;
    if (nextVersion?.versionNo) {
      if (String(nextVersion.versionNo) !== versionNo) return;
      setVersion(nextVersion);
      return;
    }
    if (!slug || !versionNo) return;
    const loadedVersion = await api.getVersion(slug, versionNo);
    if (routeKeyRef.current === expectedRoute) setVersion(loadedVersion);
  }, [routeKey, slug, versionNo]);

  const refreshSpecHistory = useCallback(async () => {
    if (!slug || !versionNo) return;
    const expectedRoute = routeKey;
    try {
      const items = await api.specHistory(slug, versionNo) as any[];
      if (routeKeyRef.current === expectedRoute) setSpecCommits(items);
    } catch {
      if (routeKeyRef.current === expectedRoute) setSupplementaryError('规格历史刷新失败，可重试附加数据加载。');
    }
  }, [routeKey, slug, versionNo]);

  const refreshTags = useCallback(async () => {
    const expectedRoute = routeKey;
    try {
      const items = await api.allTags() as any[];
      if (routeKeyRef.current === expectedRoute) setAllTags(items);
    } catch {
      if (routeKeyRef.current === expectedRoute) setSupplementaryError('标签选项刷新失败，可重试附加数据加载。');
    }
  }, [routeKey]);

  const refreshFeedback = useCallback(async () => {
    const expectedRoute = routeKey;
    try {
      const items = await api.listFeedbackDrafts() as any[];
      if (routeKeyRef.current === expectedRoute) setFeedbacks(items);
    } catch {
      if (routeKeyRef.current === expectedRoute) setSupplementaryError('反馈草稿刷新失败，可重试附加数据加载。');
    }
  }, [routeKey]);

  const reloadSupplementary = useCallback(async (expectedRoute = routeKey) => {
    const requestId = ++supplementaryRequestRef.current;
    setHistoryLoading(true);
    const results = await Promise.allSettled([
      api.versionHistory(slug, versionNo),
      api.specHistory(slug, versionNo),
      api.allTags(),
      api.listFeedbackDrafts(),
    ]);
    if (requestId !== supplementaryRequestRef.current || routeKeyRef.current !== expectedRoute) return;
    const [nextHistory, nextSpecHistory, nextTags, nextFeedback] = results;
    if (nextHistory.status === 'fulfilled') setCommits(nextHistory.value as any[]);
    if (nextSpecHistory.status === 'fulfilled') setSpecCommits(nextSpecHistory.value as any[]);
    if (nextTags.status === 'fulfilled') setAllTags(nextTags.value as any[]);
    if (nextFeedback.status === 'fulfilled') setFeedbacks(nextFeedback.value as any[]);
    const failed = ['版本历史', '规格历史', '标签', '反馈']
      .filter((_, index) => results[index].status === 'rejected');
    setSupplementaryError(failed.length ? `${failed.join('、')}加载失败，其他工作台功能仍可使用。` : '');
    setHistoryLoading(false);
  }, [routeKey, slug, versionNo]);

  const load = useCallback(async () => {
    if (!slug || !versionNo) return;
    if (invalidRoute) {
      setError('版本地址不完整，请从项目版本列表重新进入。');
      setLoading(false);
      return;
    }
    const expectedRoute = routeKey;
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError('');
    try {
      const [nextProject, nextVersion, nextSiblings, nextHealth] = await Promise.all([
        api.getProject(slug),
        api.getVersion(slug, versionNo),
        api.listVersions(slug, { includeDraft: true, includeVoid: true }),
        api.health(),
      ]);
      if (requestId !== requestIdRef.current || routeKeyRef.current !== expectedRoute) return;
      setProject(nextProject);
      setVersion(nextVersion);
      setSiblings(nextSiblings);
      setHealth(nextHealth);
      setPlatform((current) => nextVersion.platforms?.includes(current) ? current : (nextVersion.platforms?.[0] || 'web'));
      setUseOffline(Boolean(nextVersion.hasOffline));

      void reloadSupplementary(expectedRoute);
    } catch (nextError) {
      if (requestId !== requestIdRef.current || routeKeyRef.current !== expectedRoute) return;
      setError(nextError instanceof Error ? nextError.message : '无法读取版本工作台');
    } finally {
      if (requestId === requestIdRef.current && routeKeyRef.current === expectedRoute) setLoading(false);
    }
  }, [invalidRoute, reloadSupplementary, routeKey, slug, versionNo]);

  useEffect(() => {
    setVersion(null);
    setSupplementaryError('');
    setHistoryOpen(false);
    setBaselineOpen(false);
    setHtmlEditorOpen(false);
    setFeedbackOpen(false);
    setAnnotationMode(false);
    setSelectedAnchor(decodeAnchor(anchorQuery));
    setCaptureRect(null);
    setPreviewRefresh(0);
    void load();
    return () => {
      requestIdRef.current += 1;
    };
  }, [anchorQuery, load]);

  useEffect(() => {
    const tab = ['spec', 'changes', 'team', 'reqs', 'files', 'info', 'feedback'].includes(requestedTab || '') ? requestedTab! : 'spec';
    setActiveTab(tab);
    if (requestedTab) { setDocsCollapsed(false); setMobileMode('documents'); }
    else setMobileMode('preview');
  }, [requestedTab, slug, versionNo]);

  useEffect(() => {
    localStorage.setItem('flowlark.docsCollapsed', docsCollapsed ? '1' : '0');
  }, [docsCollapsed]);

  const clampSplit = (value: number, width: number) => {
    const max = Math.max(30, Math.min(88, (width - 347) / width * 100));
    return Math.max(30, Math.min(max, value));
  };

  useEffect(() => {
    const stage = workspaceRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setLeftPct(value => clampSplit(value, entry.contentRect.width));
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [loading, docsCollapsed]);

  const moveSplit = useCallback((clientX: number) => {
    const rect = workspaceRef.current?.getBoundingClientRect();
    if (!rect) return;
    setLeftPct(clampSplit(((clientX - rect.left) / rect.width) * 100, rect.width));
  }, []);

  useEffect(() => {
    if (!dragging) return undefined;
    const onMove = (event: PointerEvent) => moveSplit(event.clientX);
    const onUp = () => {
      setDragging(false);
      setLeftPct((value) => {
        localStorage.setItem('flowlark.split', String(Math.round(value)));
        return value;
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
    };
  }, [dragging, moveSplit]);

  const resetSplit = () => {
    setLeftPct(DEFAULT_SPLIT);
    localStorage.setItem('flowlark.split', String(DEFAULT_SPLIT));
  };

  const goCompare = () => {
    const other = siblings.find((item) => item.versionNo !== versionNo);
    const query = new URLSearchParams({ a: versionNo });
    if (other?.versionNo) query.set('b', other.versionNo);
    navigate(`/projects/${encodeURIComponent(slug)}/compare?${query}`);
  };

  const copyPreviewLink = async () => {
    try {
      await navigator.clipboard.writeText(previewBase);
      message.success('预览直链已复制');
    } catch {
      message.error('复制失败，可在版本信息中手动复制');
    }
  };

  const toggleAnnotation = () => {
    setAnnotationMode((value) => !value);
    setSelectedAnchor(null);
  };

  const openPrototypeEditor = () => {
    if (!editable) {
      message.info('当前版本不可在线编辑，请检查写入权限或先恢复废弃版本');
      return;
    }
    setAnnotationMode(false);
    setUseOffline(false);
    navigate(`${prototypeEditorRoute(slug, versionNo)}?platform=${encodeURIComponent(platform)}`);
  };

  const buildOffline = async () => {
    if (!canWrite) {
      message.info('当前是只读模式，不能生成离线版本');
      return;
    }
    const expectedRoute = routeKey;
    setBuildingOffline(true);
    try {
      const result: any = await api.buildOffline(slug, versionNo);
      if (routeKeyRef.current !== expectedRoute) return;
      if (result.failed?.length) {
        message.warning(`已生成，但 ${result.failed.length} 个资源抓取失败`);
      } else {
        message.success(`离线版已生成，内联 ${result.inlined}/${result.total} 个资源`);
      }
      await refreshVersion();
      setUseOffline(true);
    } catch (offlineError) {
      message.error(offlineError instanceof Error ? offlineError.message : '离线版生成失败');
    } finally {
      setBuildingOffline(false);
    }
  };

  const selectAnchor = (anchor: any, rect: DOMRect) => {
    setSelectedAnchor(anchor);
    setCaptureRect(rect);
    setAnnotationMode(false);
    setFeedbackOpen(true);
  };

  const feedbackContext = useMemo(() => ({
    project: slug,
    version: versionNo,
    baseline: currentBaselineNo,
    requirements: (version?.requirements || []).map((item: any) => item.code),
    changes: version?.changes || [],
    anchor: selectedAnchor || { x: 0, y: 0, width: 1, height: 1 },
    url: `${window.location.origin}${window.location.pathname}#/projects/${encodeURIComponent(slug)}`
      + `/versions/${encodeURIComponent(versionNo)}?anchor=${encodeURIComponent(encodeAnchor(
        selectedAnchor || { x: 0, y: 0, width: 1, height: 1 },
      ))}`,
  }), [currentBaselineNo, selectedAnchor, slug, version, versionNo]);

  const onPrototypeSaved = async (nextVersion: any) => {
    if (routeKeyRef.current !== routeKey || String(nextVersion?.versionNo || '') !== versionNo) return;
    setVersion(nextVersion);
    setUseOffline(false);
    setPreviewRefresh((value) => value + 1);
  };

  return (
    <main className={styles.page}>
      <header className={styles.toolbar}>
        <div className={styles.toolbarIdentity}>
          <Button
            type="text"
            icon={<ArrowLeftOutlined />}
            aria-label={invalidRoute ? '返回项目列表' : safeReturn(searchParams.get("returnTo")) ? "返回来源" : `返回 ${textOf(project?.name, slug)} 的版本列表`}
            onClick={() => navigate(invalidRoute ? '/projects' : safeReturn(searchParams.get("returnTo")) || `/projects/${encodeURIComponent(slug)}`)}
          >
            {invalidRoute ? '返回项目列表' : safeReturn(searchParams.get("returnTo")) ? "返回来源" : "返回版本列表"}
          </Button>
          <div className={styles.contextCopy}>
            <div className={styles.contextPath}>
              <span>{invalidRoute ? '项目' : textOf(project?.name, slug)}</span>
              <span aria-hidden>/</span>
              <strong className="fl-mono">{invalidRoute ? '版本地址无效' : versionNo}</strong>
              <span aria-hidden>/</span>
              <span>原型</span>
            </div>
            <span className={styles.contextMeta}>
              {invalidRoute ? '请返回项目列表重新选择版本' : (
                <>{textOf(version?.title, '未命名版本')} · 更新于 {fmtTime(version?.updatedAt || version?.createdAt)}</>
              )}
            </span>
          </div>
        </div>
        {!invalidRoute ? (
          <Select
            aria-label="切换原型版本"
            className={styles.versionSelect}
            value={versionNo}
            options={siblings.map((item) => ({
              value: item.versionNo,
              label: `${item.versionNo} · ${textOf(item.title, '未命名版本')}`,
            }))}
            onChange={(next) => navigate(`/projects/${encodeURIComponent(slug)}/versions/${encodeURIComponent(next)}`)}
          />
        ) : null}
        {version ? <Tag color={version.display?.color}>{textOf(version.display?.label, '未知状态')}</Tag> : null}
        {version ? (
          <ReviewStatusControl
            slug={slug}
            versionNo={versionNo}
            status={version.reviewStatus}
            disabled={!canWrite}
            onChanged={refreshVersion}
          />
        ) : null}
        {version && <VersionOnlineControl key={`${slug}/${versionNo}`} slug={slug} version={version}
          disabled={!canWrite || !session?.host || version.status === 'VOID'} onChanged={refreshVersion} />}
        <div className={styles.toolbarActions}>
          {!invalidRoute ? <>
            <Button icon={<HistoryOutlined />} onClick={() => setHistoryOpen(true)}>修改历史</Button>
            <Button icon={<BranchesOutlined />} onClick={goCompare}>并排对比</Button>
          </> : null}
          {version?.isBaseline ? (
            <Button disabled>当前基线</Button>
          ) : canWrite && version ? (
            <Button type="primary" disabled={!canWrite} onClick={() => setBaselineOpen(true)}>
              {version.display?.key === 'HISTORY' ? '回滚为基线' : '设为当前基线'}
            </Button>
          ) : null}
        </div>
      </header>

      <SourceContext />
      {version && !error && <WorkflowLinks query={{ project: slug, version: versionNo }} refresh={`${version.updatedAt}:${linksRefresh}:${JSON.stringify(version.requirements)}`} actions={
        version.requirements?.length ? <Button size="small" disabled={!canWrite || !session?.host || version.status === 'VOID'} onClick={() => setAssignOpen(true)}>加入迭代</Button>
          : <Button size="small" onClick={() => openPanel('reqs')}>关联需求</Button>
      } />}
      <AssignIterationDialog open={assignOpen} onClose={() => setAssignOpen(false)} source={{ project: slug, version: versionNo }} writable={canWrite && !!session?.host} onChanged={() => setLinksRefresh(n => n + 1)} />
      {error ? (
        <Alert
          className={styles.coreError}
          type="error"
          showIcon
          title="版本工作台加载失败"
          description={error}
          action={<Button onClick={() => void load()}>重试</Button>}
        />
      ) : null}
      {supplementaryError && !loading ? (
        <Alert
          className={`${styles.coreError} ${styles.compactNotice}`}
          type="warning"
          showIcon
          title={(
            <div className={styles.noticeRow}>
              <span>部分附加数据未加载</span>
              <Popover trigger="click" content={<div className={styles.noticeDetails}>{supplementaryError}</div>}>
                <Button size="small" type="link">详情</Button>
              </Popover>
              <Button size="small" type="link" onClick={() => void reloadSupplementary()}>重试</Button>
            </div>
          )}
          closable
          onClose={() => setSupplementaryError('')}
        />
      ) : null}

      {loading && !version ? (
        <div className={styles.loadingStage}><Spin size="large" /></div>
      ) : version && !error ? (
        <>
          <div className={styles.mobileMode}>
            <Segmented
              block
              value={mobileMode}
              options={[
                { label: '原型预览', value: 'preview' },
                { label: '版本文档', value: 'documents' },
              ]}
              onChange={(value) => setMobileMode(String(value))}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px' }}>
            <span>原型平台</span>
            <Segmented
              value={platform}
              options={(version.platforms || ['web']).map((item: string) => ({ label: item === 'web' ? 'Web 端' : item === 'mobile' ? '移动端' : item, value: item }))}
              onChange={(value) => { const next = String(value); setPlatform(next); setUseOffline(false); setPreviewRefresh((count) => count + 1); const query = new URLSearchParams(searchParams); query.set('platform', next); setSearchParams(query); }}
            />
            {editable && !(version.platforms || []).includes('mobile') ? (
              <Button size="small" onClick={() => { setPlatform('mobile'); const query = new URLSearchParams(searchParams); query.set('platform', 'mobile'); setSearchParams(query); setHtmlEditorOpen(true); }}>添加移动端原型</Button>
            ) : null}
          </div>
          <div className={`${styles.stage} ${dragging ? styles.stageDragging : ''}`} ref={workspaceRef}>
            <section
              className={`${styles.previewPane} ${docsCollapsed ? styles.previewPaneFull : ''}`
                + ` ${mobileMode !== 'preview' ? styles.mobileHidden : ''}`}
              style={{ width: docsCollapsed ? undefined : `${leftPct}%` }}
              aria-label="原型预览区域"
            >
              <PrototypeStage
                version={version}
                previewSrc={previewSrc}
                editable={editable}
                docsCollapsed={docsCollapsed}
                useOffline={useOffline && platform === 'web'}
                annotationMode={annotationMode}
                selectedAnchor={selectedAnchor}
                buildingOffline={buildingOffline}
                onOfflineChange={setUseOffline}
                onToggleAnnotation={toggleAnnotation}
                onOpenPrototypeEditor={openPrototypeEditor}
                onOpenHtmlEditor={() => setHtmlEditorOpen(true)}
                onCopyPreviewLink={() => void copyPreviewLink()}
                onOpenPreview={() => window.open(previewBase, '_blank', 'noopener,noreferrer')}
                onDownloadPrototype={() => window.open(
                  api.downloadUrl(slug, versionNo, platform),
                  '_blank',
                  'noopener,noreferrer',
                )}
                onToggleDocs={() => setDocsCollapsed((value) => !value)}
                onBuildOffline={() => void buildOffline()}
                onSelectAnchor={selectAnchor}
                onCancelAnnotation={() => setAnnotationMode(false)}
              />
            </section>
            {!docsCollapsed ? (
              <button
                className={`${styles.splitter} ${dragging ? styles.splitterDragging : ''}`}
                type="button"
                aria-label="拖动调整原型与文档宽度，双击恢复默认"
                role="separator"
                aria-orientation="vertical"
                aria-valuemin={30}
                aria-valuemax={88}
                aria-valuenow={Math.round(leftPct)}
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setDragging(true);
                }}
                onLostPointerCapture={() => setDragging(false)}
                onKeyDown={(event) => {
                  if (event.key === 'Home') { event.preventDefault(); resetSplit(); return; }
                  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                  event.preventDefault();
                  const width = workspaceRef.current?.getBoundingClientRect().width || 1;
                  const value = clampSplit(leftPct + (event.key === 'ArrowLeft' ? -2 : 2), width);
                  setLeftPct(value);
                  localStorage.setItem('flowlark.split', String(value));
                }}
                onDoubleClick={resetSplit}
              />
            ) : null}
            <section
              className={`${styles.documentPane} ${docsCollapsed ? styles.documentPaneCollapsed : ''}`
                + ` ${mobileMode !== 'documents' ? styles.mobileHidden : ''}`}
              aria-label="版本文档区域"
            >
              <WorkbenchDocuments
                activeTab={activeTab}
                onTabChange={(tab) => openPanel(tab)}
                slug={slug}
                versionNo={versionNo}
                version={version}
                  canWrite={canWrite}
                maxFileBytes={health?.maxFileBytes || 10 * 1024 * 1024}
                requirementUrlTemplate={health?.requirementUrlTemplate || ''}
                allTags={allTags}
                specCommits={specCommits}
                feedbacks={feedbacks}
                previewUrl={previewBase}
                onVersionChanged={refreshVersion}
                onSpecHistoryChanged={refreshSpecHistory}
                onTagsChanged={refreshTags}
                onFeedbackChanged={refreshFeedback}
              />
            </section>
          </div>
        </>
      ) : null}

      <PrototypeEditorDrawer
        open={htmlEditorOpen}
        slug={slug}
        versionNo={versionNo}
        platform={platform}
        editable={editable}
        hasOffline={Boolean(version?.hasOffline)}
        maxFileBytes={health?.maxFileBytes || 10 * 1024 * 1024}
        onClose={() => setHtmlEditorOpen(false)}
        onSaved={onPrototypeSaved}
      />
      <BaselineModal
        open={baselineOpen}
        slug={slug}
        target={version}
        current={currentBaselineNo}
        onClose={() => setBaselineOpen(false)}
        onDone={async () => {
          setBaselineOpen(false);
          await load();
        }}
      />
      <FeedbackDrawer
        open={feedbackOpen}
        context={feedbackContext}
        captureRect={captureRect}
        onClose={() => setFeedbackOpen(false)}
        onSubmitted={refreshFeedback}
      />
      <VersionHistoryDrawer
        open={historyOpen}
        commits={commits}
        loading={historyLoading}
        onClose={() => setHistoryOpen(false)}
      />
    </main>
  );
}
