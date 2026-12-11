'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { assertCapacitorVersion } = require('../scripts/check-release.cjs')
const resolved = version => ({ pins: [{ identity: 'capacitor-swift-pm', state: { version, revision: 'e2c1be47d0dfe249c2f1659a54c9dc0875beaf64' } }] })
test('release validation detects stale iOS manifests and native locks despite updated npm packages', () => {
  assert.throws(() => assertCapacitorVersion('8.6.3', 'exact: "8.3.4"', resolved('8.3.4')), /iOS Capacitor version differs/)
  assert.throws(() => assertCapacitorVersion('8.6.3', 'exact: "8.6.3"', resolved('8.3.4')), /iOS Capacitor version differs/)
  assert.throws(() => assertCapacitorVersion('8.6.3', 'exact: "8.6.3"', { pins: [] }), /iOS Capacitor version differs/)
  assert.doesNotThrow(() => assertCapacitorVersion('8.6.3', 'exact: "8.6.3"', resolved('8.6.3')))
})
