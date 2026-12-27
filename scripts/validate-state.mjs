#!/usr/bin/env node
/**
 * Deterministic state & phase-gate validator for .project/state.json (+ .project/runtime.json).
 * Uses templates/project-state.schema.json as the single source of truth for schema/bounds (STATE-001),
 * plus 3 domain invariants: phase gates (STATE-002), honest reviewMode (STATE-003), profile routing (STATE-004).
 */
import { existsSync, readFileSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCHEMA = JSON.parse(readFileSync(join(__dirname, '../templates/project-state.schema.json'), 'utf8'));
export const PHASES = SCHEMA.properties.phase.enum;
const CONFORMANCE_KEYS = Object.keys(SCHEMA.properties.verification.properties.conformance.properties);

const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

function matchesType(val, type) {
  if (type === 'null') return val === null;
  if (type === 'array') return Array.isArray(val);
  if (type === 'object') return isPlainObject(val);
  if (type === 'integer') return Number.isInteger(val);
  if (type === 'number') return typeof val === 'number' && Number.isFinite(val);
  return typeof val === type;
}

function validateSchema(val, schema, path, onErr) {
  const label = path || 'root';
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => matchesType(val, t))) {
      onErr(`Invalid type at "${label}" (expected ${types.join('|')})`);
      return;
    }
  }
  if (val === null) return;
  if (schema.enum && !schema.enum.includes(val)) {
    onErr(`Invalid value "${val}" at "${label}" (expected ${schema.enum.filter((x) => x !== null).join('|')})`);
    return;
  }
  if (typeof val === 'string' && schema.minLength !== undefined && val.trim().length < schema.minLength) {
    onErr(`"${label}" must be a non-empty string`);
  }
  if (typeof val === 'number') {
    if (schema.minimum !== undefined && val < schema.minimum) onErr(`"${label}" (${val}) < minimum ${schema.minimum}`);
    if (schema.maximum !== undefined && val > schema.maximum) onErr(`"${label}" (${val}) > maximum ${schema.maximum}`);
  }
  if (Array.isArray(val)) {
    if (schema.items) val.forEach((item, i) => validateSchema(item, schema.items, `${label}[${i}]`, onErr));
    if (schema.uniqueItems) {
      const seen = new Set();
      for (const item of val) {
        const key = typeof item === 'string' ? item.trim() : JSON.stringify(item);
        if (seen.has(key)) onErr(`Duplicate entry "${key}" in "${label}"`);
        seen.add(key);
      }
    }
  }
  if (isPlainObject(val)) {
    for (const req of schema.required || []) {
      if (val[req] === undefined) onErr(`Missing required property "${path ? `${path}.${req}` : req}"`);
    }
    const props = schema.properties || {};
    for (const [k, v] of Object.entries(val)) {
      const childPath = path ? `${path}.${k}` : k;
      if (props[k]) validateSchema(v, props[k], childPath, onErr);
      else if (schema.additionalProperties === false) onErr(`Unknown property "${childPath}"`);
    }
  }
}

function parseArgs(argv) {
  const args = { root: process.cwd(), statePath: null, runtimePath: null, requireState: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root' && argv[i + 1]) args.root = argv[++i];
    else if (a.startsWith('--root=')) args.root = a.slice('--root='.length);
    else if (a === '--state' && argv[i + 1]) args.statePath = argv[++i];
    else if (a.startsWith('--state=')) args.statePath = a.slice('--state='.length);
    else if (a === '--runtime' && argv[i + 1]) args.runtimePath = argv[++i];
    else if (a.startsWith('--runtime=')) args.runtimePath = a.slice('--runtime='.length);
    else if (a === '--require-state') args.requireState = true;
    else if (a === '--json') args.json = true;
  }
  return args;
}

export function validateState(opts = {}) {
  const root = resolve(opts.root || process.cwd());
  const stateFile = opts.statePath ? resolve(root, opts.statePath) : join(root, '.project/state.json');
  const runtimeFile = opts.runtimePath ? resolve(root, opts.runtimePath) : join(root, '.project/runtime.json');
  const relState = relative(root, stateFile).replace(/\\/g, '/') || '.project/state.json';
  const relRuntime = relative(root, runtimeFile).replace(/\\/g, '/') || '.project/runtime.json';

  if (!existsSync(stateFile)) {
    if (!opts.statePath && !opts.requireState) {
      return { skipped: true, reason: `No ${relState} found (not initialized yet)`, findings: [], blocked: false };
    }
    return {
      skipped: false,
      findings: [{ rule: 'STATE-001', severity: 'BLOCK', file: relState, message: `Missing state file: ${relState}` }],
      blocked: true,
    };
  }

  const findings = [];
  const add = (rule, file, message) => findings.push({ rule, severity: 'BLOCK', file, message });

  let state;
  try {
    state = JSON.parse(readFileSync(stateFile, 'utf8'));
  } catch (err) {
    add('STATE-001', relState, `Invalid JSON: ${err.message}`);
    return { skipped: false, findings, blocked: true };
  }
  if (!isPlainObject(state)) {
    add('STATE-001', relState, 'Root of state.json must be an object');
    return { skipped: false, findings, blocked: true };
  }

  validateSchema(state, SCHEMA, '', (msg) => add('STATE-001', relState, msg));

  let runtime = null;
  if (existsSync(runtimeFile)) {
    try {
      const parsed = JSON.parse(readFileSync(runtimeFile, 'utf8'));
      if (isPlainObject(parsed)) runtime = parsed;
      else add('STATE-001', relRuntime, 'Root of runtime.json must be an object');
    } catch (err) {
      add('STATE-001', relRuntime, `Invalid JSON: ${err.message}`);
    }
  }

  const phaseIdx = PHASES.indexOf(state.phase);
  const mode = ['greenfield', 'brownfield'].includes(state.profile?.mode) ? state.profile.mode : 'greenfield';
  const topology = ['microservices', 'modular-monolith', 'single-service'].includes(state.profile?.topology)
    ? state.profile.topology
    : 'microservices';
  const surface = ['fullstack', 'desktop', 'api-only', 'cli-worker'].includes(state.profile?.surface)
    ? state.profile.surface
    : 'fullstack';
  const hasUi = surface === 'fullstack' || surface === 'desktop';
  const hasHttpOrigin = surface === 'fullstack' || surface === 'api-only';
  const units = Array.isArray(state.services)
    ? [...new Set(state.services.filter((s) => typeof s === 'string' && s.trim() && s.trim() !== 'api-gateway').map((s) => s.trim()))]
    : [];

  // STATE-003: honest reviewMode vs runtime delegation
  if (state.verification?.reviewMode === 'independent') {
    if (!runtime) {
      add('STATE-003', relState, 'reviewMode="independent" requires .project/runtime.json');
    } else if (!['subagent', 'task-tool'].includes(runtime.delegation)) {
      add('STATE-003', relState, `reviewMode="independent" is forbidden for single-session delegation "${runtime.delegation}"`);
    }
  }

  // STATE-004: profile & anti-bypass rules
  if (state.tests?.frontend === 'na' && hasUi) {
    add('STATE-004', relState, `tests.frontend="na" is forbidden when profile.surface="${surface}"`);
  }
  if (!hasUi && ['pages', 'prototype', 'prototype_review', 'frontend', 'frontend_tests'].includes(state.phase)) {
    add('STATE-004', relState, `UI phase "${state.phase}" does not apply when surface="${surface}"`);
  }
  if ((surface === 'cli-worker' || surface === 'desktop' || topology === 'single-service') && state.phase === 'gateway') {
    add('STATE-004', relState, `Phase "gateway" does not apply when surface="${surface}" or topology="${topology}"`);
  }
  if (phaseIdx >= PHASES.indexOf('api_design')) {
    if ((topology === 'microservices' || topology === 'modular-monolith') && units.length < 2) {
      add('STATE-004', relState, `topology="${topology}" requires >= 2 unique units in services[] at phase "${state.phase}"`);
    } else if (topology === 'single-service' && units.length !== 1) {
      add('STATE-004', relState, `topology="single-service" requires exactly 1 service in services[] at phase "${state.phase}"`);
    }
  }

  // STATE-002: progressive phase-gate invariants
  if (phaseIdx >= PHASES.indexOf('discovery') && (typeof state.projectName !== 'string' || !state.projectName.trim())) {
    add('STATE-002', relState, `projectName must be non-empty at phase "${state.phase}"`);
  }
  if (phaseIdx >= PHASES.indexOf('architecture') && isPlainObject(state.approvals)) {
    const gates = ['requirements', 'techStack', 'batchApprovals'];
    if (mode === 'greenfield') {
      if (surface === 'fullstack') gates.push('pages', 'prototype');
      else if (surface === 'desktop') gates.push('pages');
    }
    for (const g of gates) {
      if (state.approvals[g] !== true) add('STATE-002', relState, `Gate approvals.${g}=true required before "${state.phase}"`);
    }
  }
  if (phaseIdx >= PHASES.indexOf('backend') && isPlainObject(state.approvals)) {
    for (const g of ['architecture', 'apiSpecs']) {
      if (state.approvals[g] !== true) add('STATE-002', relState, `Auto-gate approvals.${g}=true required before "${state.phase}"`);
    }
  }
  if (phaseIdx >= PHASES.indexOf('frontend') && state.tests?.backend !== 'passed') {
    add('STATE-002', relState, `tests.backend="passed" required before "${state.phase}"`);
  }
  if (phaseIdx >= PHASES.indexOf('frontend_tests') && hasHttpOrigin && (!state.baseUrl || typeof state.baseUrl !== 'string')) {
    add('STATE-002', relState, `baseUrl must be set after deploy at phase "${state.phase}"`);
  }
  if (phaseIdx >= PHASES.indexOf('verification')) {
    if (surface === 'fullstack') {
      if (state.tests?.frontend !== 'passed') add('STATE-002', relState, `tests.frontend="passed" required at "${state.phase}"`);
      if (state.e2eLastRun?.status !== 'passed' || state.e2eLastRun?.baseUrl !== state.baseUrl) {
        add('STATE-002', relState, `e2eLastRun must pass against state.baseUrl at "${state.phase}"`);
      }
    } else if (surface === 'desktop') {
      if (state.tests?.frontend !== 'passed') {
        add('STATE-002', relState, `tests.frontend="passed" (UI/IPC tests) required at "${state.phase}" when surface="desktop"`);
      }
    } else if (state.tests?.frontend !== 'na') {
      add('STATE-002', relState, `tests.frontend="na" required at "${state.phase}" when surface="${surface}"`);
    }
  }
  if (phaseIdx >= PHASES.indexOf('routines')) {
    const ver = state.verification || {};
    if (ver.status !== 'passed') add('STATE-002', relState, `verification.status="passed" required at "${state.phase}"`);
    if (ver.checkerStatus !== 'passed') add('STATE-002', relState, `verification.checkerStatus="passed" required at "${state.phase}"`);
    if (ver.reviewMode !== 'independent' && ver.reviewMode !== 'self-only') {
      add('STATE-002', relState, `verification.reviewMode must be set at "${state.phase}"`);
    }
    for (const ck of CONFORMANCE_KEYS) {
      if (!['passed', 'na'].includes(ver.conformance?.[ck])) {
        add('STATE-002', relState, `verification.conformance.${ck} must be passed|na at "${state.phase}"`);
      }
    }
  }

  findings.sort((a, b) => a.rule.localeCompare(b.rule) || a.file.localeCompare(b.file) || a.message.localeCompare(b.message));
  return { skipped: false, phase: state.phase, profile: { mode, topology, surface }, findings, blocked: findings.length > 0 };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const args = parseArgs(process.argv.slice(2));
  const result = validateState(args);
  if (args.json) console.log(JSON.stringify(result, null, 2));
  else if (result.skipped) console.log(`OK (skipped): ${result.reason}`);
  else {
    for (const f of result.findings) console.log(`[${f.severity}] ${f.rule} (${f.file}): ${f.message}`);
    console.log(`\nValidated state [phase=${result.phase || 'unknown'}]: ${result.findings.length} blocking finding(s).`);
  }
  process.exit(result.blocked ? 1 : 0);
}
