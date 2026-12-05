import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { catalog } from '../server/monitor.ts'
import { districtNarration, recordingPath } from '../shared/narration.ts'

test('cada boletim simulado possui a gravação correspondente', () => {
  for (const district of catalog.bairros) {
    const path = recordingPath(district.id, districtNarration(district))
    const bytes = readFileSync(new URL('../public' + path, import.meta.url))
    assert.equal(bytes.toString('ascii', 0, 3), 'ID3', district.name)
    assert.ok(bytes.length > 1000, district.name)
  }
})
