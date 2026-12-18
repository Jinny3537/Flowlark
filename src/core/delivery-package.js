const valueOf = (value, fallback = '') => {
  const text = String(value ?? '').trim()
  return text || fallback
}

function md(value, fallback = '未填写') {
  return valueOf(value, fallback)
}

function checklist(value) {
  const lines = String(value || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (!lines.length) return '- [ ] 待补充验收条件'
  return lines.map((line) => /^- \[[ xX]\]/.test(line) ? line.replace(/\[x\]/i, '[ ]') : `- [ ] ${line.replace(/^[-*]\s*/, '')}`).join('\n')
}

function requirementSection(item) {
  const fields = [
    ['业务价值', item.businessValue],
    ['需求描述', item.description || item.rawDescription],
    ['业务规则', item.businessRule],
    ['验收标准', item.acceptanceCriteria],
    ['影响范围', item.impactScope],
    ['负责人', item.owner],
  ]
  return `## ${item.code} · ${md(item.title)}\n\n${fields.map(([label, text]) => `### ${label}\n${md(text)}\n`).join('\n')}`
}

function versionSection(item) {
  const changes = Array.isArray(item.changes) && item.changes.length
    ? item.changes.map((change) => `- ${md(change.type, '变更')} · ${md(change.location, '未指定位置')}：${md(change.content)}`).join('\n')
    : '- 本次没有登记变更项'
  return `## ${item.project} / ${item.version}\n\n**${md(item.title)}**\n\n### 技术规格\n${md(item.spec)}\n\n### 变更\n${changes}\n\n### 原型\n交付包中的 ${String.fromCharCode(96)}versions/${item.project}/${item.version}/prototype.html${String.fromCharCode(96)}\n`
}

function scopeTable(items) {
  if (!items.length) return '暂无范围项。'
  return [
    '| 需求 | 项目 | 原型版本 | 标题 |',
    '| --- | --- | --- | --- |',
    ...items.map((item) => `| ${md(item.requirement, '未关联')} | ${item.project} | ${item.version} | ${md(item.title)} |`),
  ].join('\n')
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
}

function portalList(items, empty = '暂无') {
  return items?.length ? `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : `<p class="muted">${empty}</p>`
}

function buildPortal({ snapshot, requirements, versions, diff }) {
  const links = [
    ['研发上下文', 'delivery/implementation-context.md'],
    ['需求说明', 'delivery/requirement.md'],
    ['研发规格', 'delivery/specification.md'],
    ['验收清单', 'delivery/acceptance.md'],
    ['变更日志', 'delivery/change-log.md'],
    ['版本差异', 'delivery/diff.md'],
    ['机器上下文', 'delivery/flowlark-context.json'],
  ]
  const rows = snapshot.items.map((item) => `<tr><td>${escapeHtml(item.requirement || '未关联')}</td><td>${escapeHtml(item.project)}</td><td>${escapeHtml(item.version)}</td><td>${escapeHtml(item.title || '')}</td></tr>`).join('')
  const versionLinks = versions.map((item) => `<li><a href="versions/${encodeURIComponent(item.project)}/${encodeURIComponent(item.version)}/prototype.html">${escapeHtml(item.project)} / ${escapeHtml(item.version)} · ${escapeHtml(item.title || '')}</a></li>`).join('')
  const diffSummary = diff?.hasPrevious
    ? `<p>相对 <strong>${escapeHtml(diff.from)}</strong>：新增 ${diff.summary.added} 项，移除 ${diff.summary.removed} 项，变更 ${diff.summary.changed} 项。</p>`
    : '<p class="muted">这是首个交付包，暂无上一个版本可比较。</p>'
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(snapshot.title)} · Flowlark 研发交付包</title>
<style>body{margin:0;background:#f5f7fb;color:#172033;font:15px/1.6 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}main{max-width:1120px;margin:0 auto;padding:40px 24px 64px}header{background:#172033;color:#fff;border-radius:20px;padding:32px;margin-bottom:24px}h1{margin:0 0 8px;font-size:32px}h2{margin:0 0 14px;font-size:21px}h3{margin:18px 0 6px;font-size:16px}.meta,.muted{color:#657087}.hero-meta{color:#c8d0df}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px}.card{background:#fff;border:1px solid #e3e8f0;border-radius:14px;padding:20px;box-shadow:0 4px 12px #1720330a;margin-bottom:16px}.links{display:flex;flex-wrap:wrap;gap:10px}.links a{background:#e9efff;color:#2345a1;padding:8px 12px;border-radius:8px;text-decoration:none}.links a:hover{background:#dbe5ff}table{width:100%;border-collapse:collapse}th,td{text-align:left;border-bottom:1px solid #edf0f5;padding:9px 8px;vertical-align:top}th{color:#657087;font-weight:600}a{color:#2958c8}li{margin:5px 0}.badge{display:inline-block;background:#dce7ff;color:#2345a1;border-radius:999px;padding:3px 9px;font-size:12px;margin-left:6px}</style></head>
<body><main><header><div class="hero-meta">Flowlark · 研发交付包 <span class="badge">${escapeHtml(snapshot.purpose || 'development')}</span></div><h1>${escapeHtml(snapshot.title)}</h1><div class="hero-meta">交付标识：${escapeHtml(snapshot.name)} · 创建于 ${escapeHtml(snapshot.createdAt)}</div><p>${escapeHtml(snapshot.summary || '未填写交付说明')}</p></header>
<section class="card"><h2>研发入口</h2><div class="links">${links.map(([label, href]) => `<a href="${href}">${label}</a>`).join('')}</div></section>
<section class="grid"><div class="card"><h2>目标与边界</h2><h3>非目标</h3><p>${escapeHtml(snapshot.nonGoals || '未填写')}</p><h3>实施约束</h3><p>${escapeHtml(snapshot.constraints || '未填写')}</p><h3>待确认问题</h3><p>${escapeHtml(snapshot.openQuestions || '未填写')}</p></div><div class="card"><h2>验收口径</h2><p>${escapeHtml(snapshot.acceptance || '未填写，请与产品确认')}</p><h3>风险与依赖</h3><p>${escapeHtml(snapshot.risks || '未填写')}</p></div></section>
<section class="card"><h2>冻结范围</h2><table><thead><tr><th>需求</th><th>项目</th><th>版本</th><th>标题</th></tr></thead><tbody>${rows || '<tr><td colspan="4">暂无范围项</td></tr>'}</tbody></table></section>
<section class="grid"><div class="card"><h2>原型入口</h2><ul>${versionLinks || '<li>暂无原型版本</li>'}</ul></div><div class="card"><h2>版本差异</h2>${diffSummary}<p><a href="delivery/diff.md">查看完整差异说明 →</a></p></div></section>
<section class="card"><h2>研发协作</h2><p>研发反馈、验收结果和处理状态保存在 Flowlark 工作台，与本交付包标识 ${escapeHtml(snapshot.name)} 关联。</p><p class="muted">离线打开本门户可浏览冻结材料；需要提交反馈或更新验收结果时，请回到工作台。</p></section>
</main></body></html>`
}

export function buildDeliveryDocuments({ snapshot, requirements = [], versions = [], diff = null }) {
  const packageInfo = {
    schemaVersion: 1,
    kind: 'flowlark-delivery-context',
    package: {
      name: snapshot.name,
      title: snapshot.title,
      purpose: snapshot.purpose,
      createdAt: snapshot.createdAt,
      createdBy: snapshot.createdBy,
      supersedes: snapshot.supersedes || null,
    },
    scope: snapshot.items.map((item) => ({
      requirement: item.requirement || null,
      project: item.project,
      version: item.version,
      title: item.title || '',
    })),
    rules: {
      summary: snapshot.summary || '',
      nonGoals: snapshot.nonGoals || '',
      constraints: snapshot.constraints || '',
      risks: snapshot.risks || '',
      openQuestions: snapshot.openQuestions || '',
    },
    acceptance: {
      criteria: snapshot.acceptance || '',
      items: requirements.map((item) => ({ code: item.code, title: item.title, criteria: item.acceptanceCriteria || '' })),
    },
    diff: diff || null,
    artifacts: [
      'delivery/requirement.md',
      'delivery/specification.md',
      'delivery/acceptance.md',
      'delivery/change-log.md',
      'delivery/implementation-context.md',
      'delivery/flowlark-context.json',
      'delivery/diff.md',
      'index.html',
    ],
  }

  const requirement = [
    '# 需求说明',
    '',
    `交付包：${snapshot.title}（${snapshot.name}）`,
    '',
    requirements.length ? requirements.map(requirementSection).join('\n') : '本次交付未冻结需求正文。',
    '',
    '## 本次范围',
    '',
    scopeTable(snapshot.items),
    '',
    '## 非目标',
    md(snapshot.nonGoals),
  ].join('\n')

  const specification = [
    '# 研发规格说明',
    '',
    '本文档汇总本次交付中每个原型版本的技术规格、原型入口和变更范围。',
    '',
    versions.length ? versions.map(versionSection).join('\n') : '本次交付没有可用的版本规格。',
    '',
    '## 实施约束',
    md(snapshot.constraints),
    '',
    '## 风险与依赖',
    md(snapshot.risks),
    '',
    '## 待确认问题',
    md(snapshot.openQuestions),
  ].join('\n')

  const acceptance = [
    '# 验收清单',
    '',
    '完成开发后，请逐项勾选并附上测试或截图证据。',
    '',
    '## 交付级验收',
    checklist(snapshot.acceptance),
    '',
    '## 需求级验收',
    requirements.length
      ? requirements.map((item) => `### ${item.code} · ${md(item.title)}\n${checklist(item.acceptanceCriteria)}`).join('\n\n')
      : '- [ ] 待补充需求验收条件',
  ].join('\n')

  const changes = [
    '# 变更日志',
    '',
    '以下内容来自冻结时的版本变更记录，后续修改请创建新的交付包。',
    '',
    versions.length
      ? versions.map((item) => {
        const entries = Array.isArray(item.changes) && item.changes.length
          ? item.changes.map((change) => `- ${md(change.type, '变更')} · ${md(change.location, '未指定位置')}：${md(change.content)}`).join('\n')
          : '- 本次没有登记变更项'
        return `## ${item.project} / ${item.version} · ${md(item.title)}\n\n${entries}`
      }).join('\n\n')
      : '本次交付没有登记变更项。',
  ].join('\n')

  const context = [
    '# Flowlark Implementation Context',
    '',
    '> 本文件供研发人员和 AI 编程工具使用。未决问题不得自行假设，超出本次范围的修改需要回到产品确认。',
    '',
    `- 交付包：${snapshot.title}（${snapshot.name}）`,
    `- 用途：${snapshot.purpose}`,
    `- 创建时间：${snapshot.createdAt}`,
    `- 交付对象：${md(snapshot.audience)}`,
    '',
    '## 目标与范围',
    md(snapshot.summary),
    '',
    '## 非目标',
    md(snapshot.nonGoals),
    '',
    '## 实施约束',
    md(snapshot.constraints),
    '',
    '## 待确认问题',
    md(snapshot.openQuestions),
    '',
    '## 风险与依赖',
    md(snapshot.risks),
    '',
    '## 交付范围',
    scopeTable(snapshot.items),
    '',
    '## 验收入口',
    '- 详细清单：`delivery/acceptance.md`',
    '- 需求说明：`delivery/requirement.md`',
    '- 研发规格：`delivery/specification.md`',
    '- 机器上下文：`delivery/flowlark-context.json`',
    '',
    '## AI 编程约束',
    '1. 开始修改前先列出将覆盖的验收项。',
    '2. 只修改本交付范围内的代码和资源，超出范围先提出问题。',
    '3. 不要猜测 `openQuestions`，把假设写回产品确认。',
    '4. 完成后返回修改文件、测试命令和每条验收项的验证结果。',
  ].join('\n')

  const diffMarkdown = diff?.hasPrevious
    ? `# 交付包版本差异\n\n当前交付包：${snapshot.name}\n对比交付包：${diff.from}\n\n## 摘要\n\n- 新增：${diff.summary.added}\n- 移除：${diff.summary.removed}\n- 变更：${diff.summary.changed}\n\n## 新增范围\n${diff.scope.added.map((item) => `- ${item}`).join('\n') || '- 无'}\n\n## 移除范围\n${diff.scope.removed.map((item) => `- ${item}`).join('\n') || '- 无'}\n\n## 新增需求\n${diff.requirements.added.map((item) => `- ${item}`).join('\n') || '- 无'}\n\n## 移除需求\n${diff.requirements.removed.map((item) => `- ${item}`).join('\n') || '- 无'}\n\n## 变更需求\n${diff.requirements.changed.map((item) => `- ${item}`).join('\n') || '- 无'}\n\n## 新增版本\n${diff.versions.added.map((item) => `- ${item}`).join('\n') || '- 无'}\n\n## 移除版本\n${diff.versions.removed.map((item) => `- ${item}`).join('\n') || '- 无'}\n\n## 变更版本\n${diff.versions.changed.map((item) => `- ${item}`).join('\n') || '- 无'}\n`
    : '# 交付包版本差异\n\n这是首个交付包，暂无可比较的上一个版本。\n'

  return {
    context: packageInfo,
    files: [
      { path: 'delivery/requirement.md', content: requirement },
      { path: 'delivery/specification.md', content: specification },
      { path: 'delivery/acceptance.md', content: acceptance },
      { path: 'delivery/change-log.md', content: changes },
      { path: 'delivery/implementation-context.md', content: context },
      { path: 'delivery/flowlark-context.json', content: `${JSON.stringify(packageInfo, null, 2)}\n` },
      { path: 'delivery/diff.md', content: diffMarkdown },
      { path: 'index.html', content: buildPortal({ snapshot, requirements, versions, diff }) },
    ],
  }
}
