import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Hub } from '../src/core/service.js'
import { initRepo } from '../src/core/repo.js'
import * as store from '../src/core/store.js'

test('同一版本可保存 Web 与移动端原型，共用版本元数据', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'flowlark-platform-'))
  try {
    initRepo(root, { name: 'platform-test' })
    const hub = new Hub(root)
    const project = hub.createProject({ name: '订单', code: 'ORD' })
    hub.addVersion(project.slug, { versionNo: 'v1', title: '订单首页', html: '<html>web</html>' })
    hub.addVersion(project.slug, { versionNo: 'v1', platform: 'mobile', title: 'ignored', html: '<html>mobile</html>' })
    const version = hub.getVersion(project.slug, 'v1')
    assert.deepEqual(version.platforms, ['mobile', 'web'])
    assert.equal(store.readHtml(root, project.slug, 'v1').toString(), '<html>web</html>')
    assert.equal(store.readHtml(root, project.slug, 'v1', 'mobile').toString(), '<html>mobile</html>')
    assert.equal(version.title, '订单首页')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
