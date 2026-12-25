#!/usr/bin/env node
/**
 * Deterministic benchmark runner for scripts/validate-architecture.mjs.
 */
import { spawnSync } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const validator = join(root, 'scripts/validate-architecture.mjs');

const cases = [
  {
    name: 'valid-msa',
    expectedExit: 0,
    expectedRules: [],
  },
  {
    name: 'invalid-cycle',
    expectedExit: 1,
    expectedRules: ['DET-002'],
  },
  {
    name: 'invalid-dedup-and-missing-test',
    expectedExit: 1,
    expectedRules: ['DET-003', 'DET-004', 'DET-016'],
  },
  {
    name: 'invalid-shared-db-and-expired-exc',
    expectedExit: 1,
    expectedRules: ['DET-006', 'DET-010'],
  },
];

let failed = 0;

for (const c of cases) {
  const fixtureDir = join(__dirname, 'fixtures', c.name);
  const args = [validator, '--root', fixtureDir, '--require-maps', '--json', '--as-of', '2026-12-26'];
  const r1 = spawnSync(process.execPath, args, { encoding: 'utf8' });
  const r2 = spawnSync(process.execPath, args, { encoding: 'utf8' });

  if (r1.stdout !== r2.stdout || r1.status !== r2.status) {
    console.error(`FAIL [${c.name}]: non-deterministic output across runs`);
    failed++;
    continue;
  }

  if (r1.status !== c.expectedExit) {
    console.error(`FAIL [${c.name}]: expected exit ${c.expectedExit}, got ${r1.status}`);
    failed++;
    continue;
  }

  const parsed = JSON.parse(r1.stdout);
  const actualRules = [...new Set(
    parsed.findings
      .filter((f) => f.severity === 'BLOCK' && !f.suppressed)
      .map((f) => f.rule),
  )].sort();

  const expectedSorted = [...c.expectedRules].sort();
  if (JSON.stringify(actualRules) !== JSON.stringify(expectedSorted)) {
    console.error(`FAIL [${c.name}]: expected rules ${JSON.stringify(expectedSorted)}, got ${JSON.stringify(actualRules)}`);
    failed++;
    continue;
  }

  console.log(`PASS [${c.name}]: exit=${r1.status}, rules=${JSON.stringify(actualRules)}, deterministic=true`);
}

if (failed > 0) {
  console.error(`\n${failed} benchmark case(s) failed.`);
  process.exit(1);
}

console.log(`\nOK: all ${cases.length} architecture benchmark cases passed.`);
