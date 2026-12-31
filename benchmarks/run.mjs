#!/usr/bin/env node
/**
 * Deterministic benchmark runner for scripts/validate-architecture.mjs,
 * scripts/validate-state.mjs, scripts/render-architecture-map.mjs,
 * scripts/setup.mjs, and templates/scripts/post-deploy-smoke.sh.
 */
import http from 'http';
import { spawn, spawnSync } from 'child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { findServiceMaps, validate as validateArch } from '../scripts/validate-architecture.mjs';
import { validateState } from '../scripts/validate-state.mjs';
import { normalizeServiceMapsForRender, renderArchitectureHtml } from '../scripts/render-architecture-map.mjs';
import { scaffoldServiceMaps } from '../scripts/scaffold-service-maps.mjs';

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
let extraPassed = 0;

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

// Extra case 1: render-architecture-map (no orphan GW, [ext], ID non-collision, XSS & strict securityLevel)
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
  renderedDesktop.includes("securityLevel: 'strict'") &&
  renderedDesktop.includes('mermaid@11.4.1') &&
  !xssHtml.includes('<script>alert(1)</script>') &&
  xssHtml.includes('svc_0[') &&
  xssHtml.includes('svc_1[') &&
  xssHtml.includes('db_0[') &&
  xssHtml.includes('db_1[');

if (!renderOk) {
  console.error('FAIL [render:security-and-topology]: failed orphan-GW, [ext], ID collision, securityLevel, or XSS check');
  failed++;
} else {
  console.log('PASS [render:security-and-topology]: XSS escaped, strict mode, IDs collision-free, [ext] rendered, deterministic=true');
  extraPassed++;
}

// Extra cases 2-4: ephemeral temp-dir regression guards for arch, state, and setup
const tmpRoot = mkdtempSync(join(tmpdir(), 'dp-bench-'));
try {
  // Extra case 2: arch overlapping cycles + api.transport/endpoints/dup storage + single-service 1-map
  const ovDir = join(tmpRoot, 'arch-overlap');
  for (const svc of ['a', 'b', 'c']) mkdirSync(join(ovDir, 'docs', svc), { recursive: true });
  writeFileSync(
    join(ovDir, 'docs/a/service-map.yaml'),
    `service: { name: a, owned_aggregates: [A] }
dependencies: { sync: [b, c], storage: [] }
events: { published: [], consumed: [] }
exceptions:
  - { rule: DET-002, scope: { cycle: "a -> b -> a" }, reason: "waived", approved_by: "@dev", expires: "2030-01-01" }
`,
  );
  writeFileSync(
    join(ovDir, 'docs/b/service-map.yaml'),
    `service: { name: b, owned_aggregates: [B] }
dependencies: { sync: [a], storage: [] }
events: { published: [], consumed: [] }
exceptions:
  - { rule: DET-002, scope: { cycle: "a -> b -> a" }, reason: "waived", approved_by: "@dev", expires: "2030-01-01" }
`,
  );
  writeFileSync(
    join(ovDir, 'docs/c/service-map.yaml'),
    `service: { name: c, owned_aggregates: [C] }
api:
  transport: icp-typo
  endpoints: ["not-an-object"]
dependencies:
  sync: [b]
  storage:
    - { type: postgres, name: db_c, owned_by: c }
    - { type: postgres, name: db_c, owned_by: c }
events: { published: [], consumed: [] }
`,
  );
  const ovRes = validateArch({ root: ovDir, requireMaps: true, asOf: '2026-12-27' });
  const ovActiveRules = [...new Set(ovRes.findings.filter((f) => !f.suppressed).map((f) => f.rule))].sort();
  const ovHasSecondCycle = ovRes.findings.some((f) => f.rule === 'DET-002' && !f.suppressed && f.message.includes('a -> c -> b -> a'));

  const singleDir = join(tmpRoot, 'arch-single');
  mkdirSync(join(singleDir, '.project'), { recursive: true });
  mkdirSync(join(singleDir, 'docs/core'), { recursive: true });
  writeFileSync(join(singleDir, '.project/state.json'), JSON.stringify({ profile: { topology: 'single-service' }, services: ['core'] }));
  writeFileSync(
    join(singleDir, 'docs/core/service-map.yaml'),
    `service: { name: core, owned_aggregates: [TODO] }
dependencies: { sync: [], storage: [] }
events: { published: [], consumed: [] }
`,
  );
  const singleRes = validateArch({ root: singleDir, asOf: '2026-12-27' });
  const singleOk = !singleRes.skipped && singleRes.blocked && singleRes.findings.some((f) => f.rule === 'DET-016');

  if (JSON.stringify(ovActiveRules) === JSON.stringify(['DET-001', 'DET-002']) && ovHasSecondCycle && singleOk) {
    console.log('PASS [arch:overlapping-cycles-and-schema-guards]: overlapping cycle caught, api/dup-storage DET-001, single-service validated');
    extraPassed++;
  } else {
    console.error('FAIL [arch:overlapping-cycles-and-schema-guards]:', { ovActiveRules, ovHasSecondCycle, singleRes });
    failed++;
  }

  // Extra case 3: state strict guards (conformance na, findingsCount > 0, date-time format, early gates, blank baseUrl)
  const st1Dir = join(tmpRoot, 'state-strict-1');
  mkdirSync(join(st1Dir, '.project'), { recursive: true });
  writeFileSync(
    join(st1Dir, '.project/state.json'),
    JSON.stringify({
      phase: 'done',
      projectName: 'strict-check',
      profile: { mode: 'greenfield', topology: 'microservices', surface: 'fullstack', stackPreset: 'node-ts-react' },
      approvals: { requirements: true, techStack: true, pages: true, prototype: true, batchApprovals: true, architecture: true, apiSpecs: true },
      services: ['svc-a', 'svc-b'],
      baseUrl: 'not-a-url',
      tests: { backend: 'passed', frontend: 'passed' },
      e2eLastRun: { status: 'passed', baseUrl: 'not-a-url', at: 'yesterday' },
      verification: {
        status: 'passed',
        reviewMode: 'self-only',
        verifierRunAt: '2026-02-30T10:00:00Z',
        checkerStatus: 'passed',
        findingsCount: 3,
        conformance: { wiring: 'na', emission: 'na', threading: 'na', dedup: 'na', evidence: 'na' },
      },
    }),
  );
  const st1 = validateState({ root: st1Dir, requireState: true });
  const st1Msgs = st1.findings.map((f) => `${f.rule}:${f.message}`).join('\n');

  const st2Dir = join(tmpRoot, 'state-strict-2');
  mkdirSync(join(st2Dir, '.project'), { recursive: true });
  writeFileSync(
    join(st2Dir, '.project/state.json'),
    JSON.stringify({
      phase: 'prototype',
      projectName: 'early-gate',
      profile: { mode: 'greenfield', topology: 'microservices', surface: 'fullstack', stackPreset: 'node-ts-react' },
      approvals: { requirements: false, techStack: false, pages: false, prototype: false, batchApprovals: false, architecture: false, apiSpecs: false },
      tests: { backend: 'pending', frontend: 'pending' },
    }),
  );
  const st2 = validateState({ root: st2Dir, requireState: true });

  const st3Dir = join(tmpRoot, 'state-strict-3');
  mkdirSync(join(st3Dir, '.project'), { recursive: true });
  writeFileSync(
    join(st3Dir, '.project/state.json'),
    JSON.stringify({
      phase: 'verification',
      projectName: 'blank-url',
      profile: { mode: 'greenfield', topology: 'single-service', surface: 'api-only', stackPreset: 'node-ts-react' },
      approvals: { requirements: true, techStack: true, batchApprovals: true, architecture: true, apiSpecs: true },
      services: ['core'],
      baseUrl: '   ',
      tests: { backend: 'passed', frontend: 'na' },
    }),
  );
  const st3 = validateState({ root: st3Dir, requireState: true });

  const stateStrictOk =
    st1.blocked &&
    st1Msgs.includes('ISO 8601 date-time') &&
    st1Msgs.includes('findingsCount must be 0') &&
    st1Msgs.includes('conformance.evidence cannot be "na"') &&
    st1Msgs.includes('conformance.wiring cannot be "na"') &&
    st1Msgs.includes('valid http(s) URL') &&
    st2.blocked &&
    st2.findings.some((f) => f.message.includes('approvals.requirements=true')) &&
    st2.findings.some((f) => f.message.includes('approvals.pages=true')) &&
    st3.blocked &&
    st3.findings.some((f) => f.rule === 'STATE-001' && f.message.includes('baseUrl')) &&
    st3.findings.some((f) => f.rule === 'STATE-002' && f.message.includes('baseUrl'));

  if (stateStrictOk) {
    console.log('PASS [state:strict-guards]: date-time, findingsCount, mandatory conformance, early approvals, and URL checks enforced');
    extraPassed++;
  } else {
    console.error('FAIL [state:strict-guards]:', { st1: st1.findings, st2: st2.findings, st3: st3.findings });
    failed++;
  }

  // Extra case 4: setup.mjs CLI arg guards + qwen skillsDir + --clean pruning openspec-* dirs
  const setupSandbox = join(tmpRoot, 'setup-sandbox');
  cpSync(join(root, 'platforms'), join(setupSandbox, 'platforms'), { recursive: true });
  cpSync(join(root, 'scripts'), join(setupSandbox, 'scripts'), { recursive: true });
  const setupScript = join(setupSandbox, 'scripts/setup.mjs');

  const badFlag = spawnSync(process.execPath, [setupScript, '--unknown-flag'], { cwd: setupSandbox, encoding: 'utf8' });
  const missingVal = spawnSync(process.execPath, [setupScript, '--tool', '--clean'], { cwd: setupSandbox, encoding: 'utf8' });
  const qwenRun = spawnSync(process.execPath, [setupScript, '--tool', 'qwen', '--skip-openspec'], { cwd: setupSandbox, encoding: 'utf8' });
  // Simulate openspec-* skills installed under .qwen/skills before switching to cursor --clean
  mkdirSync(join(setupSandbox, '.qwen/skills/openspec-propose'), { recursive: true });
  writeFileSync(join(setupSandbox, '.qwen/skills/openspec-propose/SKILL.md'), '# test\n');
  const qwenHasBuild = existsSync(join(setupSandbox, '.qwen/skills/build-product/SKILL.md'));
  const cursorClean = spawnSync(process.execPath, [setupScript, '--tool', 'cursor', '--clean', '--skip-openspec'], {
    cwd: setupSandbox,
    encoding: 'utf8',
  });
  const qwenPruned = !existsSync(join(setupSandbox, '.qwen'));
  const cursorHasBuild = existsSync(join(setupSandbox, '.agents/skills/build-product/SKILL.md'));
  const runtimeJson = existsSync(join(setupSandbox, '.project/runtime.json'))
    ? JSON.parse(readFileSync(join(setupSandbox, '.project/runtime.json'), 'utf8'))
    : null;

  if (
    badFlag.status === 1 &&
    missingVal.status === 1 &&
    qwenRun.status === 0 &&
    qwenHasBuild &&
    cursorClean.status === 0 &&
    qwenPruned &&
    cursorHasBuild &&
    runtimeJson?.platformId === 'cursor'
  ) {
    console.log('PASS [setup:cli-and-clean-guards]: arg validation, qwen .qwen/skills parity, and --clean pruning openspec-* verified');
    extraPassed++;
  } else {
    console.error('FAIL [setup:cli-and-clean-guards]:', {
      badFlag: badFlag.status,
      missingVal: missingVal.status,
      qwenRun: qwenRun.status,
      qwenHasBuild,
      cursorClean: cursorClean.status,
      qwenPruned,
      cursorHasBuild,
      runtimeJson,
    });
    failed++;
  }

  // Extra case 5 (v2.3): grpc transport, api-gateway map parity, brownfield auto-WARN on existing dir, misplaced root map & 0-maps anti-bypass
  const v23Brown = join(tmpRoot, 'v23-brownfield');
  mkdirSync(join(v23Brown, '.project'), { recursive: true });
  for (const s of ['api-gateway', 'order-service', 'catalog-service', 'geo-neighbor']) {
    mkdirSync(join(v23Brown, 'services', s), { recursive: true });
  }
  writeFileSync(
    join(v23Brown, '.project/state.json'),
    JSON.stringify({
      phase: 'done',
      projectName: 'v23-brownfield',
      profile: { mode: 'brownfield', topology: 'microservices', surface: 'api-only', stackPreset: 'go' },
      approvals: { requirements: true, techStack: true, batchApprovals: true, architecture: true, apiSpecs: true },
      services: ['api-gateway', 'order-service', 'catalog-service'],
      deployTarget: null,
      baseUrl: null,
      tests: { backend: 'passed', frontend: 'na' },
      verification: {
        status: 'passed',
        reviewMode: 'self-only',
        checkerStatus: 'passed',
        findingsCount: 0,
        conformance: { wiring: 'passed', emission: 'passed', threading: 'passed', dedup: 'passed', evidence: 'passed' },
      },
    }),
  );
  writeFileSync(
    join(v23Brown, 'services/api-gateway/service-map.yaml'),
    `service: { name: api-gateway, owned_aggregates: [] }
api: { transport: http, endpoints: [{ name: CreateOrder }] }
dependencies: { sync: [order-service], storage: [] }
events: { published: [], consumed: [] }
`,
  );
  writeFileSync(
    join(v23Brown, 'services/order-service/service-map.yaml'),
    `service: { name: order-service, owned_aggregates: [Order] }
api: { transport: grpc, endpoints: [{ name: CreateOrder }] }
dependencies: { sync: [catalog-service, geo-neighbor], storage: [] }
events: { published: [], consumed: [] }
`,
  );
  writeFileSync(
    join(v23Brown, 'services/catalog-service/service-map.yaml'),
    `service: { name: catalog-service, owned_aggregates: [Item] }
api: { transport: grpc, endpoints: [] }
dependencies: { sync: [], storage: [] }
events: { published: [], consumed: [] }
`,
  );
  const v23ArchOk = validateArch({ root: v23Brown, asOf: '2026-12-29' });
  const v23StateOk = validateState({ root: v23Brown, requireState: true });
  const v23Render = renderArchitectureHtml(normalizeServiceMapsForRender(findServiceMaps(v23Brown)));

  // Misplaced root map & zero per-unit maps on multi-service repo MUST block (no silent skip)
  const v23RootBypass = join(tmpRoot, 'v23-root-bypass');
  mkdirSync(join(v23RootBypass, 'services/svc-1'), { recursive: true });
  mkdirSync(join(v23RootBypass, 'services/svc-2'), { recursive: true });
  writeFileSync(join(v23RootBypass, 'service-map.yaml'), 'services: { svc-1: {} }\n');
  const v23RootRes = validateArch({ root: v23RootBypass, asOf: '2026-12-29' });

  // Unmapped sync target in greenfield (even when dir exists) OR typo in brownfield MUST still block DET-002
  const v23GreenUnmapped = join(tmpRoot, 'v23-green-unmapped');
  mkdirSync(join(v23GreenUnmapped, '.project'), { recursive: true });
  mkdirSync(join(v23GreenUnmapped, 'services/a'), { recursive: true });
  mkdirSync(join(v23GreenUnmapped, 'services/b'), { recursive: true });
  mkdirSync(join(v23GreenUnmapped, 'services/c-on-disk'), { recursive: true });
  writeFileSync(
    join(v23GreenUnmapped, '.project/state.json'),
    JSON.stringify({ profile: { mode: 'greenfield', topology: 'microservices' }, services: ['a', 'b'] }),
  );
  writeFileSync(
    join(v23GreenUnmapped, 'services/a/service-map.yaml'),
    `service: { name: a, owned_aggregates: [A] }
dependencies: { sync: [b, c-on-disk], storage: [] }
events: { published: [], consumed: [] }
`,
  );
  writeFileSync(
    join(v23GreenUnmapped, 'services/b/service-map.yaml'),
    `service: { name: b, owned_aggregates: [B] }
dependencies: { sync: [], storage: [] }
events: { published: [], consumed: [] }
`,
  );
  const v23GreenUnmappedRes = validateArch({ root: v23GreenUnmapped, asOf: '2026-12-29' });

  const v23BrownTypo = join(tmpRoot, 'v23-brown-typo');
  mkdirSync(join(v23BrownTypo, '.project'), { recursive: true });
  mkdirSync(join(v23BrownTypo, 'services/a'), { recursive: true });
  mkdirSync(join(v23BrownTypo, 'services/b'), { recursive: true });
  writeFileSync(
    join(v23BrownTypo, '.project/state.json'),
    JSON.stringify({ profile: { mode: 'brownfield', topology: 'microservices' }, services: ['a', 'b'] }),
  );
  writeFileSync(
    join(v23BrownTypo, 'services/a/service-map.yaml'),
    `service: { name: a, owned_aggregates: [A] }
dependencies: { sync: [b, typo-nonexistent], storage: [] }
events: { published: [], consumed: [] }
`,
  );
  writeFileSync(
    join(v23BrownTypo, 'services/b/service-map.yaml'),
    `service: { name: b, owned_aggregates: [B] }
dependencies: { sync: [], storage: [] }
events: { published: [], consumed: [] }
`,
  );
  const v23BrownTypoRes = validateArch({ root: v23BrownTypo, asOf: '2026-12-29' });

  // api-only with deployTarget="local" and baseUrl=null MUST still block STATE-002
  const v23DeployNullUrl = join(tmpRoot, 'v23-deploy-null-url');
  mkdirSync(join(v23DeployNullUrl, '.project'), { recursive: true });
  writeFileSync(
    join(v23DeployNullUrl, '.project/state.json'),
    JSON.stringify({
      phase: 'done',
      projectName: 'v23-deploy',
      profile: { mode: 'brownfield', topology: 'single-service', surface: 'api-only', stackPreset: 'go' },
      approvals: { requirements: true, techStack: true, batchApprovals: true, architecture: true, apiSpecs: true },
      services: ['core'],
      deployTarget: 'local',
      baseUrl: null,
      tests: { backend: 'passed', frontend: 'na' },
      verification: {
        status: 'passed',
        reviewMode: 'self-only',
        checkerStatus: 'passed',
        findingsCount: 0,
        conformance: { wiring: 'passed', emission: 'na', threading: 'passed', dedup: 'na', evidence: 'passed' },
      },
    }),
  );
  const v23DeployRes = validateState({ root: v23DeployNullUrl, requireState: true });

  // scaffold:maps helper creates missing maps without overwriting existing ones
  const v23ScaffDir = join(tmpRoot, 'v23-scaffold');
  mkdirSync(join(v23ScaffDir, 'services/alpha'), { recursive: true });
  mkdirSync(join(v23ScaffDir, 'services/beta'), { recursive: true });
  writeFileSync(join(v23ScaffDir, 'services/alpha/main.go'), 'package main\n');
  writeFileSync(join(v23ScaffDir, 'services/beta/service-map.yaml'), 'existing: true\n');
  const scaffRes = scaffoldServiceMaps({ root: v23ScaffDir });
  const betaPreserved = readFileSync(join(v23ScaffDir, 'services/beta/service-map.yaml'), 'utf8').includes('existing: true');
  const alphaGrpc = readFileSync(join(v23ScaffDir, 'services/alpha/service-map.yaml'), 'utf8').includes('transport: grpc');

  const v23Ok =
    !v23ArchOk.blocked &&
    v23ArchOk.mapsCount === 3 &&
    v23ArchOk.findings.some((f) => f.rule === 'DET-002' && f.severity === 'WARN' && f.message.includes('geo-neighbor')) &&
    !v23StateOk.blocked &&
    v23Render.includes('ext_svc_0[&quot;geo-neighbor&quot;]') &&
    !v23Render.includes('GW[') &&
    v23RootRes.blocked &&
    !v23RootRes.skipped &&
    v23RootRes.findings.some((f) => f.message.includes('Misplaced')) &&
    v23GreenUnmappedRes.blocked &&
    v23GreenUnmappedRes.findings.some((f) => f.rule === 'DET-002' && f.severity === 'BLOCK' && f.message.includes('c-on-disk')) &&
    v23BrownTypoRes.blocked &&
    v23BrownTypoRes.findings.some((f) => f.rule === 'DET-002' && f.severity === 'BLOCK' && f.message.includes('typo-nonexistent')) &&
    v23DeployRes.blocked &&
    v23DeployRes.findings.some((f) => f.rule === 'STATE-002' && f.message.includes('baseUrl')) &&
    scaffRes.created.length === 1 &&
    scaffRes.skipped.length === 1 &&
    betaPreserved &&
    alphaGrpc;

  if (v23Ok) {
    console.log('PASS [v2.3:brownfield-grpc-gateway-antibypass-scaffold]: grpc, api-gateway parity, brownfield auto-WARN, root-map block, in-process api-only, and scaffold:maps verified');
    extraPassed++;
  } else {
    console.error('FAIL [v2.3:brownfield-grpc-gateway-antibypass-scaffold]:', {
      v23ArchOk,
      v23StateOk,
      v23RootRes,
      v23GreenUnmappedRes,
      v23BrownTypoRes,
      v23DeployRes,
      scaffRes,
      betaPreserved,
      alphaGrpc,
    });
    failed++;
  }

  // Extra case 6 (v2.4): anti-hollow-scaffold DET-001, DET-007 code-to-map topic/outbox wiring, and validate:state anti-skip
  const v24Hollow = join(tmpRoot, 'v24-hollow');
  mkdirSync(join(v24Hollow, 'services/svc-a'), { recursive: true });
  mkdirSync(join(v24Hollow, 'services/svc-b'), { recursive: true });
  scaffoldServiceMaps({ root: v24Hollow });
  const v24HollowRes = validateArch({ root: v24Hollow, asOf: '2026-12-29' });

  const v24Wire = join(tmpRoot, 'v24-wiring');
  mkdirSync(join(v24Wire, 'services/pub-svc/usecase'), { recursive: true });
  mkdirSync(join(v24Wire, 'services/pub-svc/domain'), { recursive: true });
  mkdirSync(join(v24Wire, 'services/sub-svc/infra'), { recursive: true });
  writeFileSync(
    join(v24Wire, 'services/pub-svc/service-map.yaml'),
    `service: { name: pub-svc, owned_aggregates: [Job] }
dependencies: { sync: [], storage: [] }
events:
  published:
    - { topic: job.created, write_path: outbox }
  consumed: []
`,
  );
  writeFileSync(
    join(v24Wire, 'services/pub-svc/usecase/job.go'),
    `package usecase
func Emit(pub interface{ Publish(string, []byte) error }) { _ = pub.Publish("job.created", nil) }
`,
  );
  writeFileSync(
    join(v24Wire, 'services/pub-svc/domain/comment_only.go'),
    `package domain
// Never call broker.Publish() directly here; use outbox repository.
const TopicJobCreated = "job.created"
`,
  );
  writeFileSync(
    join(v24Wire, 'services/sub-svc/service-map.yaml'),
    `service: { name: sub-svc, owned_aggregates: [Worker] }
dependencies: { sync: [], storage: [] }
events:
  published: []
  consumed:
    - { topic: job.created, dedup_key: job_id }
`,
  );
  writeFileSync(
    join(v24Wire, 'services/sub-svc/infra/subscriber.go'),
    `package infra
const subject = "wrong.topic"
`,
  );
  const v24WireRes = validateArch({ root: v24Wire, phase: 'verify', asOf: '2026-12-29' });
  const v24DesignRes = validateArch({ root: v24Wire, phase: 'design', asOf: '2026-12-29' });

  const v24NoState = join(tmpRoot, 'v24-nostate');
  mkdirSync(join(v24NoState, '.project'), { recursive: true });
  writeFileSync(join(v24NoState, '.project/runtime.json'), JSON.stringify({ platformId: 'antigravity' }));
  const v24StateRes = validateState({ root: v24NoState });

  const v24Ok =
    v24HollowRes.blocked &&
    v24HollowRes.findings.some((f) => f.rule === 'DET-001' && f.message.includes('empty scaffolds')) &&
    v24WireRes.blocked &&
    v24WireRes.findings.some((f) => f.rule === 'DET-007' && f.service === 'sub-svc' && f.message.includes('job.created')) &&
    v24WireRes.findings.some((f) => f.rule === 'DET-007' && f.service === 'pub-svc' && f.message.includes('write_path: outbox')) &&
    !v24WireRes.findings.some((f) => f.rule === 'DET-007' && f.file.includes('comment_only.go')) &&
    !v24DesignRes.blocked &&
    v24StateRes.blocked &&
    !v24StateRes.skipped &&
    v24StateRes.findings.some((f) => f.rule === 'STATE-001' && f.message.includes('initialized project'));

  if (v24Ok) {
    console.log('PASS [v2.4:anti-hollow-det007-and-state-antiskip]: empty scaffolds blocked, DET-007 topic & outbox wiring enforced, state anti-skip verified');
    extraPassed++;
  } else {
    console.error('FAIL [v2.4:anti-hollow-det007-and-state-antiskip]:', {
      v24HollowRes,
      v24WireRes,
      v24DesignRes,
      v24StateRes,
    });
    failed++;
  }

  // Extra case 7 (v2.4.1): docs/<svc>/service-map.yaml paired with services/<svc>/ for DET-007 + STATE-004 skip_specs & non-fullstack e2eLastRun
  const v24DocsWire = join(tmpRoot, 'v24-docs-wire');
  mkdirSync(join(v24DocsWire, 'docs/pub-svc'), { recursive: true });
  mkdirSync(join(v24DocsWire, 'docs/sub-svc'), { recursive: true });
  mkdirSync(join(v24DocsWire, 'services/pub-svc/usecase'), { recursive: true });
  mkdirSync(join(v24DocsWire, 'services/sub-svc/infra'), { recursive: true });
  mkdirSync(join(v24DocsWire, '.project'), { recursive: true });
  mkdirSync(join(v24DocsWire, 'openspec/changes/demo-change'), { recursive: true });
  writeFileSync(
    join(v24DocsWire, 'docs/pub-svc/service-map.yaml'),
    `service: { name: pub-svc, owned_aggregates: [Job] }
dependencies: { sync: [], storage: [] }
events:
  published:
    - { topic: job.created, write_path: outbox }
  consumed: []
`,
  );
  writeFileSync(
    join(v24DocsWire, 'services/pub-svc/usecase/job.go'),
    `package usecase
func Emit(p interface{ Publish(string, []byte) error }) { _ = p.Publish("job.created", nil) }
`,
  );
  writeFileSync(
    join(v24DocsWire, 'docs/sub-svc/service-map.yaml'),
    `service: { name: sub-svc, owned_aggregates: [Worker] }
dependencies: { sync: [], storage: [] }
events:
  published: []
  consumed:
    - { topic: job.created, dedup_key: job_id }
`,
  );
  writeFileSync(
    join(v24DocsWire, 'services/sub-svc/infra/subscriber.go'),
    `package infra
const subject = "unrelated.topic"
`,
  );
  writeFileSync(
    join(v24DocsWire, 'openspec/changes/demo-change/.openspec.yaml'),
    `schema: spec-driven
skip_specs: true
`,
  );
  writeFileSync(
    join(v24DocsWire, '.project/state.json'),
    JSON.stringify({
      phase: 'verification',
      projectName: 'docs-wire-check',
      profile: { mode: 'brownfield', topology: 'microservices', surface: 'api-only', stackPreset: 'go' },
      approvals: { requirements: true, techStack: true, batchApprovals: true, architecture: true, apiSpecs: true },
      services: ['pub-svc', 'sub-svc'],
      deployTarget: null,
      baseUrl: null,
      tests: { backend: 'passed', frontend: 'na' },
      e2eLastRun: { status: 'passed', baseUrl: 'http://localhost:8080', at: '2026-12-29T12:00:00Z' },
      verification: { status: 'passed', reviewMode: 'self-only', checkerStatus: 'passed', findingsCount: 0 },
    }),
  );
  const v24DocsArch = validateArch({ root: v24DocsWire, phase: 'verify', asOf: '2026-12-31' });
  const v24DocsState = validateState({ root: v24DocsWire, requireState: true });
  const v24DocsOk =
    v24DocsArch.blocked &&
    v24DocsArch.findings.some((f) => f.rule === 'DET-007' && f.service === 'sub-svc' && f.message.includes('job.created')) &&
    v24DocsArch.findings.some((f) => f.rule === 'DET-007' && f.service === 'pub-svc' && f.file === 'services/pub-svc/usecase/job.go') &&
    v24DocsState.blocked &&
    v24DocsState.findings.some((f) => f.rule === 'STATE-004' && f.message.includes('e2eLastRun')) &&
    v24DocsState.findings.some((f) => f.rule === 'STATE-004' && f.message.includes('skip_specs: true'));

  if (v24DocsOk) {
    console.log('PASS [v2.4.1:docs-map-det007-and-skip-specs-e2e-guards]: docs/<svc> paired with services/<svc> in DET-007; skip_specs:true and non-fullstack e2eLastRun blocked');
    extraPassed++;
  } else {
    console.error('FAIL [v2.4.1:docs-map-det007-and-skip-specs-e2e-guards]:', { v24DocsArch, v24DocsState });
    failed++;
  }
} finally {
  rmSync(tmpRoot, { recursive: true, force: true });
}

// Extra case 5: templates/scripts/post-deploy-smoke.sh must reject 404/500 and pass 200/401
function findRealBash() {
  if (process.platform !== 'win32') return 'bash';
  for (const candidate of ['C:/Program Files/Git/bin/bash.exe', 'C:/Program Files/Git/usr/bin/bash.exe']) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

const bashBin = findRealBash();
if (bashBin) {
  const srv = http.createServer((req, res) => {
    if (req.url === '/health') { res.writeHead(200); res.end('ok'); }
    else if (req.url === '/api/auth/me') { res.writeHead(401); res.end('unauth'); }
    else if (req.url === '/api/missing') { res.writeHead(404); res.end('not found'); }
    else { res.writeHead(500); res.end('error'); }
  });
  await new Promise((resolveListen) => srv.listen(0, '127.0.0.1', resolveListen));
  const port = srv.address().port;
  const runSmoke = (paths) =>
    new Promise((resolveRun) => {
      const child = spawn(bashBin, [join(root, 'templates/scripts/post-deploy-smoke.sh'), `http://127.0.0.1:${port}`, ...paths], {
        encoding: 'utf8',
      });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (d) => { stdout += d; });
      child.stderr.on('data', (d) => { stderr += d; });
      child.on('close', (status) => resolveRun({ status, stdout, stderr }));
    });
  try {
    const okRun = await runSmoke(['/api/auth/me']);
    const fail404 = await runSmoke(['/api/missing']);
    const fail500 = await runSmoke(['/api/err']);
    if (
      okRun.status === 0 &&
      okRun.stdout.includes('OK (401') &&
      fail404.status === 1 &&
      fail404.stdout.includes('FAIL (404') &&
      fail500.status === 1 &&
      fail500.stdout.includes('FAIL (HTTP 500')
    ) {
      console.log('PASS [smoke:post-deploy-smoke.sh]: 401 passes (exit=0), 404 and 500 block (exit=1)');
      extraPassed++;
    } else {
      console.error('FAIL [smoke:post-deploy-smoke.sh]:', { okRun, fail404, fail500 });
      failed++;
    }
  } finally {
    await new Promise((resolveClose) => srv.close(resolveClose));
  }
} else {
  console.log('SKIP [smoke:post-deploy-smoke.sh]: Git Bash not installed on this Windows host');
}

if (failed > 0) {
  console.error(`\n${failed} benchmark case(s) failed.`);
  process.exit(1);
}

const total = archCases.length + stateCases.length + extraPassed;
console.log(`\nOK: all ${total} deterministic benchmark cases passed.`);
