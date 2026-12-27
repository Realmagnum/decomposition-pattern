#!/usr/bin/env node
/**
 * Deterministic benchmark runner for scripts/validate-architecture.mjs,
 * scripts/validate-state.mjs, and scripts/render-architecture-map.mjs.
 */
import { spawnSync } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { findServiceMaps } from '../scripts/validate-architecture.mjs';
import { normalizeServiceMapsForRender, renderArchitectureHtml } from '../scripts/render-architecture-map.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const archValidator = join(root, 'scripts/validate-architecture.mjs');
const stateValidator = join(root, 'scripts/validate-state.mjs');

const archCases = [
  {
    name: 'arch:valid-msa',
    fixture: 'valid-msa',
    extraArgs: ['--require-maps'],
    expectedExit: 0,
    expectedRules: [],
  },
  {
    name: 'arch:valid-modular-monolith (modules/* + python pytest::anchor + postgres-schema)',
    fixture: 'valid-modular-monolith',
    extraArgs: [],
    expectedExit: 0,
    expectedRules: [],
  },
  {
    name: 'arch:valid-desktop-tauri (rust modules/* + ipc.yaml + sqlite)',
    fixture: 'valid-desktop-tauri',
    extraArgs: [],
    expectedExit: 0,
    expectedRules: [],
  },
  {
    name: 'arch:invalid-cycle',
    fixture: 'invalid-cycle',
    extraArgs: ['--require-maps'],
    expectedExit: 1,
    expectedRules: ['DET-002'],
  },
  {
    name: 'arch:invalid-dedup-and-missing-test (verify)',
    fixture: 'invalid-dedup-and-missing-test',
    extraArgs: ['--require-maps', '--phase', 'verify'],
    expectedExit: 1,
    expectedRules: ['DET-003', 'DET-004', 'DET-016'],
  },
  {
    name: 'arch:invalid-dedup-and-missing-test (design)',
    fixture: 'invalid-dedup-and-missing-test',
    extraArgs: ['--require-maps', '--phase', 'design'],
    expectedExit: 1,
    expectedRules: ['DET-004', 'DET-016'],
  },
  {
    name: 'arch:invalid-shared-db-and-expired-exc',
    fixture: 'invalid-shared-db-and-expired-exc',
    extraArgs: ['--require-maps'],
    expectedExit: 1,
    expectedRules: ['DET-006', 'DET-010'],
  },
  {
    name: 'arch:invalid-scoped-exc-and-bypasses',
    fixture: 'invalid-scoped-exc-and-bypasses',
    extraArgs: [],
    expectedExit: 1,
    expectedRules: ['DET-001', 'DET-002', 'DET-003', 'DET-005', 'DET-010'],
  },
  {
    name: 'arch:invalid-malformed-items (LLM YAML key typos)',
    fixture: 'invalid-malformed-items',
    extraArgs: ['--require-maps'],
    expectedExit: 1,
    expectedRules: ['DET-001'],
  },
];

const stateCases = [
  {
    name: 'state:valid-modular-monolith (brownfield + api-only + sequential subagent independent)',
    fixture: 'valid-modular-monolith',
    expectedExit: 0,
    expectedRules: [],
  },
  {
    name: 'state:valid-desktop-tauri (greenfield + desktop + baseUrl=null + UI/IPC tests passed)',
    fixture: 'valid-desktop-tauri',
    expectedExit: 0,
    expectedRules: [],
  },
  {
    name: 'state:invalid-state-bypasses (typo key + dup services + routines gate + dishonest reviewMode + E2E na)',
    fixture: 'invalid-state-bypasses',
    expectedExit: 1,
    expectedRules: ['STATE-001', 'STATE-002', 'STATE-003', 'STATE-004'],
  },
];

let failed = 0;

function runDeterministicCase(script, args, c, filterActive) {
  const r1 = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  const r2 = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

  if (r1.stdout !== r2.stdout || r1.status !== r2.status) {
    console.error(`FAIL [${c.name}]: non-deterministic output across runs`);
    failed++;
    return;
  }

  if (r1.status !== c.expectedExit) {
    console.error(`FAIL [${c.name}]: expected exit ${c.expectedExit}, got ${r1.status}\n${r1.stdout}\n${r1.stderr}`);
    failed++;
    return;
  }

  const parsed = JSON.parse(r1.stdout);
  const actualRules = [...new Set(parsed.findings.filter(filterActive).map((f) => f.rule))].sort();
  const expectedSorted = [...c.expectedRules].sort();

  if (JSON.stringify(actualRules) !== JSON.stringify(expectedSorted)) {
    console.error(`FAIL [${c.name}]: expected rules ${JSON.stringify(expectedSorted)}, got ${JSON.stringify(actualRules)}`);
    failed++;
    return;
  }

  console.log(`PASS [${c.name}]: exit=${r1.status}, rules=${JSON.stringify(actualRules)}, deterministic=true`);
}

for (const c of archCases) {
  const fixtureDir = join(__dirname, 'fixtures', c.fixture);
  runDeterministicCase(
    archValidator,
    ['--root', fixtureDir, '--json', '--as-of', '2026-12-26', ...c.extraArgs],
    c,
    (f) => f.severity === 'BLOCK' && !f.suppressed,
  );
}

for (const c of stateCases) {
  const fixtureDir = join(__dirname, 'fixtures', c.fixture);
  runDeterministicCase(
    stateValidator,
    ['--root', fixtureDir, '--require-state', '--json'],
    c,
    (f) => f.severity === 'BLOCK',
  );
}

// Verify render-architecture-map: no orphan GW, [ext] sync & consumed event nodes, ID non-collision, and XSS escaping
const monoMaps = normalizeServiceMapsForRender(findServiceMaps(join(__dirname, 'fixtures', 'valid-modular-monolith')));
const renderedMono = renderArchitectureHtml(monoMaps);
const desktopMaps = normalizeServiceMapsForRender(findServiceMaps(join(__dirname, 'fixtures', 'valid-desktop-tauri')));
const renderedDesktop = renderArchitectureHtml(desktopMaps);
const xssHtml = renderArchitectureHtml([
  {
    name: 'svc-a',
    domain: 'd',
    aggregates: [],
    endpoints: [],
    sync: [{ target: 'svc_a', external: false }],
    storage: [{ name: 'db-1', type: 'postgres' }],
    published: [],
    consumed: [{ topic: '</pre><script>alert(1)</script>', dedup_key: 'id', external: true }],
    edgeCases: [],
  },
  {
    name: 'svc_a',
    domain: 'd',
    aggregates: [],
    endpoints: [],
    sync: [],
    storage: [{ name: 'db_1', type: 'postgres' }],
    published: [],
    consumed: [],
    edgeCases: [],
  },
]);
const renderOk =
  !renderedMono.includes('GW[') &&
  renderedMono.includes('stripe-api [ext]') &&
  renderedMono.includes('stripe.charge.succeeded.v1 [ext]') &&
  !renderedDesktop.includes('GW[') &&
  renderedDesktop.includes('IPC[&quot;Desktop UI / IPC Bridge&quot;]') &&
  renderedDesktop.includes('--&gt;|ipc|') &&
  !xssHtml.includes('<script>alert(1)</script>') &&
  xssHtml.includes('svc_0[') &&
  xssHtml.includes('svc_1[') &&
  xssHtml.includes('db_0[') &&
  xssHtml.includes('db_1[');

if (!renderOk) {
  console.error('FAIL [render:security-and-topology]: failed orphan-GW, [ext], ID collision, or XSS check');
  failed++;
} else {
  console.log('PASS [render:security-and-topology]: XSS escaped, IDs collision-free, [ext] sync/events rendered, deterministic=true');
}

if (failed > 0) {
  console.error(`\n${failed} benchmark case(s) failed.`);
  process.exit(1);
}

const total = archCases.length + stateCases.length + 1;
console.log(`\nOK: all ${total} deterministic benchmark cases passed.`);
