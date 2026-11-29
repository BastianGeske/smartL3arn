'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { writeReviewReport } = require('./ui-review-report.cjs')
function workspace(t, captures) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-report-test-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  fs.writeFileSync(path.join(dir, 'captures.jsonl'), captures.map(c => JSON.stringify(c)).join('\n'))
  return dir
}
test('a route captured on desktop does not hide missing phone coverage or a failed suite', t => {
  const output = workspace(t, [{route:'home',profile:'desktop',filename:'home.png',device:'Desktop'}])
  const report = writeReviewReport(output, {results:[{id:'views',passed:false}],routes:['home','study'],profiles:[{name:'desktop'},{name:'iphone-se-2022'}],mode:'quick'})
  assert.equal(report.passed, false)
  assert.deepEqual(report.missingRoutes, ['study'])
  assert.deepEqual(report.missingCases, [{profile:'desktop',route:'study'},{profile:'iphone-se-2022',route:'home'},{profile:'iphone-se-2022',route:'study'}])
  assert.equal(report.captures.length, 1, 'partial captures must remain reviewable')
  assert.match(fs.readFileSync(path.join(output,'index.html'),'utf8'), /views\/run.log/)
})
test('a successful process still fails review when screenshots have overflow or are blank', t => {
  const output = workspace(t, [{route:'home',profile:'phone',device:'<script>alert(1)</script>',filename:'home.png',pageOverflow:true},{route:'study',profile:'phone',filename:'study.png',blank:true}])
  const report = writeReviewReport(output, {results:[{id:'views',passed:true}],routes:['home','study'],profiles:[{name:'phone'}],mode:'standard'})
  assert.equal(report.passed, false)
  assert.equal(report.issues.length, 2)
  assert.deepEqual(report.missingRoutes, ['study'])
  assert.ok(!fs.readFileSync(path.join(output,'index.html'),'utf8').includes('<script>alert(1)</script>'), 'labels must not inject HTML')
})
test('complete route/device coverage with no findings passes', t => {
  const output = workspace(t, [{route:'home',profile:'phone',filename:'home.png',device:'Phone',width:375,height:667,theme:'light'}])
  assert.equal(writeReviewReport(output,{results:[{id:'views',passed:true}],routes:['home'],profiles:[{name:'phone'}],mode:'quick'}).passed,true)
})
