import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clipBytes,
  drawingText,
  extOf,
  groupChanges,
  ipynbText,
  isDocument,
  isSkippedName,
  latestReviewName,
  parseStatLines,
  pptxText,
  projectOfRelative,
  roleSection,
  segmentEnd,
  utf8Bytes,
  xlsxText,
} from './workspaceText'

test('clipBytes：按 JSON 编码后的字节截断，末尾写「（以下截断）」；没超过时原样返回', () => {
  assert.equal(clipBytes('短文字', 100), '短文字')
  const long = '中'.repeat(10_000) + '\n"引号"'
  const clipped = clipBytes(long, 16_000)
  assert.ok(utf8Bytes(JSON.stringify(clipped)) <= 16_000)
  assert.ok(utf8Bytes(JSON.stringify(clipped)) > 15_900)
  assert.ok(clipped.endsWith('（以下截断）'))
  const escaped = clipBytes('\n'.repeat(5000), 1000)
  assert.ok(utf8Bytes(JSON.stringify(escaped)) <= 1000)
})

test('segmentEnd：连同开头一行不超过上限；从 start 起取', () => {
  const text = 'a'.repeat(100) + '中'.repeat(100)
  const end = segmentEnd(text, 90, 20, 60)
  assert.ok(utf8Bytes(JSON.stringify(text.slice(90, end))) <= 40)
  assert.equal(text.slice(90, end), 'aaaaaaaaaa' + '中'.repeat(9))
})

test('跳过的目录与文件；文档类扩展名', () => {
  assert.equal(isSkippedName('node_modules', true), true)
  assert.equal(isSkippedName('.claude', true), true)
  assert.equal(isSkippedName('src', true), false)
  assert.equal(isSkippedName('.DS_Store', false), true)
  assert.equal(isSkippedName('~$稿件.docx', false), true)
  assert.equal(isSkippedName('node_modules', false), false)
  assert.equal(extOf('a/b/稿件.DOCX'), 'docx')
  assert.equal(extOf('a/.gitignore'), '')
  assert.equal(extOf('Makefile'), '')
  assert.equal(isDocument('x/报告.pptx'), true)
  assert.equal(isDocument('x/main.ts'), false)
})

test('pptx：按页号排列，每页写「第 N 页」，有备注时写「备注」；页码字段不要，实体解码', () => {
  const slide = (texts: string[][]) =>
    `<p:sld>${texts.map((p) => `<a:p>${p.map((t) => `<a:r><a:t>${t}</a:t></a:r>`).join('')}</a:p>`).join('')}</p:sld>`
  const text = pptxText([
    { entry: 'ppt/slides/slide10.xml', xml: slide([['结论']]) },
    { entry: 'ppt/slides/slide2.xml', xml: slide([['方法', '与数据'], ['R&amp;D &lt;1&gt;']]) },
    {
      entry: 'ppt/notesSlides/notesSlide2.xml',
      xml: '<a:p><a:r><a:t>讲稿</a:t></a:r></a:p><a:p><a:fld type="slidenum"><a:t>2</a:t></a:fld></a:p>',
    },
    { entry: 'ppt/slides/_rels/slide2.xml.rels', xml: 'x' },
  ])
  assert.equal(text, '第 2 页\n方法与数据\nR&D <1>\n备注\n讲稿\n\n第 10 页\n结论')
  assert.equal(drawingText('<a:p></a:p>'), '')
})

test('xlsx：工作表名与共享字符串的前 N 个文本', () => {
  const text = xlsxText(
    '<sheets><sheet name="数据" sheetId="1"/><sheet name="汇总" sheetId="2"/></sheets>',
    '<sst><si><t>参与者</t></si><si><r><t>年</t></r><r><t>龄</t></r></si><si><t xml:space="preserve"> </t></si><si><t>第四</t></si></sst>',
    3,
  )
  assert.equal(text, '工作表：数据，汇总\n单元格文本（前 3 个）：\n参与者\n年龄')
})

test('ipynb：按顺序拼接单元；不是 JSON 时报错', () => {
  const nb = JSON.stringify({
    cells: [
      { cell_type: 'markdown', source: ['# 分析\n', '说明'] },
      { cell_type: 'code', source: 'print(1)', outputs: [{ text: '不读' }] },
    ],
  })
  assert.equal(ipynbText(nb), '[1 markdown]\n# 分析\n说明\n\n[2 code]\nprint(1)')
  assert.throws(() => ipynbText('{'), /不是有效的 JSON/)
})

test('stat 输出：秒转毫秒；路径里可以有制表符；格式不对时报错', () => {
  assert.deepEqual(parseStatLines('1764800000\t120\t/w/a b.md\n1764800001\t0\t/w/x\ty\n'), [
    { mtimeMs: 1764800000000, size: 120, path: '/w/a b.md' },
    { mtimeMs: 1764800001000, size: 0, path: '/w/x\ty' },
  ])
  assert.throws(() => parseStatLines('坏的一行'), /stat 的输出格式不对/)
})

test('改动按项目分组：achieved 下再分一层，根目录的文件单列，文档最近的在前，其他按扩展名计数', () => {
  assert.deepEqual(projectOfRelative('示例项目/docs/a.md'), {
    project: '示例项目',
    path: 'docs/a.md',
  })
  assert.deepEqual(projectOfRelative('achieved/旧项目/a.md'), {
    project: 'achieved/旧项目',
    path: 'a.md',
  })
  assert.equal(projectOfRelative('README.md'), null)
  const files = [
    { path: '示例项目/docs/a.md', mtimeMs: 1, size: 10 },
    { path: '示例项目/docs/b.pdf', mtimeMs: 3, size: 10 },
    { path: '示例项目/src/x.ts', mtimeMs: 2, size: 10 },
    { path: '示例项目/src/y.ts', mtimeMs: 2, size: 10 },
    { path: '示例项目/Makefile', mtimeMs: 2, size: 10 },
    { path: 'achieved/旧项目/c.docx', mtimeMs: 5, size: 10 },
    { path: 'README.md', mtimeMs: 4, size: 10 },
  ]
  const g = groupChanges(files, ['示例项目', '工具项目', 'achieved/旧项目'])
  assert.deepEqual(
    g.projects.map((p) => [p.name, p.changed]),
    [
      ['示例项目', 5],
      ['achieved/旧项目', 1],
    ],
  )
  assert.deepEqual(
    g.projects[0].docs.map((d) => d.path),
    ['docs/b.pdf', 'docs/a.md'],
  )
  assert.deepEqual(g.projects[0].others, [
    { ext: 'ts', count: 2 },
    { ext: '无扩展名', count: 1 },
  ])
  assert.deepEqual(
    g.rootFiles.map((f) => f.path),
    ['README.md'],
  )
  assert.deepEqual(g.unchanged, ['工具项目'])
})

test('roleSection 取「## 角色」到下一节之前，没有时为 null；latestReviewName 取日期最新的周报', () => {
  assert.equal(
    roleSection('# 项目\n\n## 角色\n\n1. 判断依据\n\n## 每周同步\n略'),
    '## 角色\n\n1. 判断依据',
  )
  assert.equal(roleSection('# 项目\n\n## 角色\n最后一节'), '## 角色\n最后一节')
  assert.equal(roleSection('# 没有角色'), null)
  assert.equal(latestReviewName(['2026-11-16.md', '2026-11-22.md', 'notes.md']), '2026-11-22.md')
  assert.equal(latestReviewName(['notes.md']), null)
})
