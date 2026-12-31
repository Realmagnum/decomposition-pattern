#!/usr/bin/env node
/**
 * Deterministic architecture validator for docs/<unit>/, services/<service>/, and modules/<module>/service-map.yaml.
 * Rules: DET-001..DET-007, DET-010, DET-016.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'path';
import { fileURLToPath } from 'url';
import { parse } from 'yaml';

const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isPlaceholder = (v) => typeof v === 'string' && /\b(TODO|TBD|FIXME)\b/i.test(v);

function parseArgs(argv) {
  const args = { root: process.cwd(), requireMaps: false, json: false, asOf: null, phase: 'verify' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root' && argv[i + 1]) args.root = argv[++i];
    else if (a.startsWith('--root=')) args.root = a.slice('--root='.length);
    else if (a === '--phase' && argv[i + 1]) args.phase = argv[++i];
    else if (a.startsWith('--phase=')) args.phase = a.slice('--phase='.length);
    else if (a === '--require-maps') args.requireMaps = true;
    else if (a === '--json') args.json = true;
    else if (a === '--as-of' && argv[i + 1]) args.asOf = argv[++i];
    else if (a.startsWith('--as-of=')) args.asOf = a.slice('--as-of='.length);
  }
  if (args.phase !== 'design' && args.phase !== 'verify') {
    console.error(`Invalid --phase "${args.phase}" (expected "design" or "verify")`);
    process.exit(2);
  }
  return args;
}

function isValidIsoDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function checkReferencedFile(root, rawRef) {
  const file = String(rawRef).split('::')[0].split('#')[0].trim();
  if (!file) return { ok: false, missing: false, reason: `Empty file path in "${rawRef}"` };
  if (isAbsolute(file)) return { ok: false, missing: false, reason: `Absolute path is not portable: ${file}` };
  const absRoot = resolve(root);
  const absTarget = resolve(absRoot, file);
  const rel = relative(absRoot, absTarget);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
    return { ok: false, missing: false, reason: `Path escapes project root: ${file}` };
  }
  const norm = rel.replace(/\\/g, '/');
  if (!existsSync(absTarget)) return { ok: false, missing: true, file: norm, reason: `Missing file: ${norm}` };
  const st = statSync(absTarget);
  if (!st.isFile()) return { ok: false, missing: false, file: norm, reason: `Expected file, found directory: ${norm}` };
  return { ok: true, file: norm };
}

function readStateInfo(root) {
  const statePath = join(root, '.project/state.json');
  if (!existsSync(statePath)) return { services: [], rawServices: [], topology: null, mode: null, error: null };
  try {
    const state = JSON.parse(readFileSync(statePath, 'utf8'));
    const topology = state?.profile?.topology || null;
    const mode = state?.profile?.mode || null;
    const rawServices = Array.isArray(state?.services)
      ? [...new Set(state.services.filter((s) => isNonEmptyStr(s)).map((s) => s.trim()))]
      : [];
    const services = rawServices.filter((s) => s !== 'api-gateway');
    return { services, rawServices, topology, mode, error: null };
  } catch (err) {
    return { services: [], rawServices: [], topology: null, mode: null, error: `Invalid JSON in .project/state.json: ${err.message}` };
  }
}

function unitDirExists(root, unitName) {
  if (!isNonEmptyStr(unitName) || unitName.includes('/') || unitName.includes('\\') || unitName === '.' || unitName === '..') {
    return false;
  }
  for (const base of ['services', 'modules', 'backend', 'docs']) {
    const candidate = join(root, base, unitName);
    if (existsSync(candidate) && statSync(candidate).isDirectory()) return true;
  }
  return false;
}

function countMultiUnitDirs(root) {
  let count = 0;
  for (const base of ['services', 'modules']) {
    const dir = join(root, base);
    if (!existsSync(dir)) continue;
    const subdirs = readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.'));
    count += subdirs.length;
  }
  return count;
}

const SOURCE_EXTS = new Set(['.go', '.ts', '.tsx', '.js', '.mjs', '.cjs', '.py', '.rs', '.java', '.kt', '.cs']);
function isTestSourcePath(relPath) {
  const norm = relPath.replace(/\\/g, '/').toLowerCase();
  const name = basename(norm);
  if (norm.includes('/tests/') || norm.includes('/__tests__/') || norm.startsWith('tests/')) return true;
  return (
    name.endsWith('_test.go') ||
    name.endsWith('_test.rs') ||
    name.endsWith('_test.py') ||
    name.startsWith('test_') ||
    /\.(test|spec)\.[a-z0-9]+$/.test(name)
  );
}

function collectUnitSourceFiles(unitDir, rootDir = unitDir) {
  const out = [];
  if (!existsSync(unitDir)) return out;
  for (const ent of readdirSync(unitDir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'dist' || ent.name === 'build' || ent.name === 'target') continue;
    const full = join(unitDir, ent.name);
    const rel = relative(rootDir, full).replace(/\\/g, '/');
    if (ent.isDirectory()) {
      out.push(...collectUnitSourceFiles(full, rootDir));
    } else if (ent.isFile()) {
      const dot = ent.name.lastIndexOf('.');
      const ext = dot >= 0 ? ent.name.slice(dot).toLowerCase() : '';
      if (SOURCE_EXTS.has(ext) && !isTestSourcePath(rel)) {
        out.push({ full, rel });
      }
    }
  }
  return out;
}

export function findServiceMaps(root) {
  const found = [];
  for (const base of ['docs', 'services', 'modules']) {
    const dir = join(root, base);
    if (!existsSync(dir)) continue;
    for (const ent of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!ent.isDirectory()) continue;
      const candidate = join(dir, ent.name, 'service-map.yaml');
      if (existsSync(candidate)) found.push(candidate);
    }
  }
  return found.sort();
}

function matchesException(exc, finding) {
  if (exc.rule !== finding.rule) return false;
  if (!exc.scope) return true;
  const meta = finding.meta || {};
  return Object.entries(exc.scope).every(([k, v]) => meta[k] === v);
}

export function validate(args) {
  const asOf = args.asOf || new Date().toISOString().slice(0, 10);
  const phase = args.phase || 'verify';
  const stateInfo = readStateInfo(args.root);
  const repoMultiUnits = countMultiUnitDirs(args.root) >= 2;
  const misplacedMaps = [];
  for (const relCandidate of ['service-map.yaml', 'docs/service-map.yaml']) {
    if (existsSync(join(args.root, relCandidate))) misplacedMaps.push(relCandidate);
  }
  const requireMaps =
    args.requireMaps ||
    stateInfo.services.length >= 2 ||
    stateInfo.topology === 'microservices' ||
    stateInfo.topology === 'modular-monolith' ||
    (stateInfo.topology !== 'single-service' && repoMultiUnits);
  const mapPaths = findServiceMaps(args.root);
  const findings = [];
  const add = (rule, severity, service, file, message, meta = null) => {
    findings.push({ rule, severity, service, file: file.replace(/\\/g, '/'), message, ...(meta ? { meta } : {}) });
  };

  if (stateInfo.error) add('DET-001', 'BLOCK', '_root', '.project/state.json', stateInfo.error);
  for (const misplaced of misplacedMaps) {
    add(
      'DET-001',
      'BLOCK',
      '_root',
      misplaced,
      `Misplaced "${misplaced}": place per-unit maps at docs/<unit>/service-map.yaml, services/<service>/service-map.yaml, or modules/<module>/service-map.yaml`,
    );
  }
  if (stateInfo.topology === 'single-service' && mapPaths.length >= 2) {
    add('DET-001', 'BLOCK', '_root', '.project/state.json', `topology="single-service" conflicts with ${mapPaths.length} service-map.yaml files`);
  }

  if (!requireMaps && mapPaths.length === 0 && misplacedMaps.length === 0 && !stateInfo.error) {
    return {
      skipped: true,
      phase,
      reason: 'Found 0 service-map.yaml; architecture validation skipped',
      mapsCount: 0,
      findings: [],
      blocked: false,
    };
  }
  if (mapPaths.length < 2 && requireMaps) {
    add('DET-001', 'BLOCK', '_root', '.', `Expected at least 2 service-map.yaml files, found ${mapPaths.length}`);
  }

  const maps = [];
  const seenNames = new Map();

  for (const fullPath of mapPaths) {
    const rel = relative(args.root, fullPath).replace(/\\/g, '/');
    const folderName = basename(dirname(fullPath));
    let doc;
    try {
      doc = parse(readFileSync(fullPath, 'utf8'));
    } catch (err) {
      add('DET-001', 'BLOCK', rel, rel, `Invalid YAML: ${err.message}`);
      continue;
    }
    if (!isPlainObject(doc) || !isPlainObject(doc.service) || !isNonEmptyStr(doc.service.name)) {
      add('DET-001', 'BLOCK', rel, rel, 'Missing required service.name');
      continue;
    }
    const svcName = doc.service.name.trim();
    if (svcName !== folderName) add('DET-001', 'BLOCK', svcName, rel, `service.name "${svcName}" != folder "${folderName}"`);
    if (seenNames.has(svcName)) {
      add('DET-001', 'BLOCK', svcName, rel, `Duplicate service.name "${svcName}"`);
      continue;
    }
    seenNames.set(svcName, rel);

    if (!Array.isArray(doc.service.owned_aggregates) || doc.service.owned_aggregates.some((a) => !isNonEmptyStr(a))) {
      add('DET-001', 'BLOCK', svcName, rel, 'service.owned_aggregates must be an array of non-empty strings');
    }
    if (!isPlainObject(doc.dependencies)) add('DET-001', 'BLOCK', svcName, rel, 'Missing required object: dependencies');
    if (!isPlainObject(doc.events)) add('DET-001', 'BLOCK', svcName, rel, 'Missing required object: events');
    if (doc.api !== undefined && !isPlainObject(doc.api)) {
      add('DET-001', 'BLOCK', svcName, rel, 'api must be an object');
    } else if (doc.api?.transport !== undefined) {
      const tr = typeof doc.api.transport === 'string' ? doc.api.transport.trim().toLowerCase() : '';
      if (tr !== 'http' && tr !== 'grpc' && tr !== 'ipc') {
        add('DET-001', 'BLOCK', svcName, rel, `Invalid api.transport "${doc.api.transport}" (expected "http", "grpc", or "ipc")`);
      }
    }
    for (const [arr, label] of [
      [doc.dependencies?.sync, 'dependencies.sync'],
      [doc.dependencies?.storage, 'dependencies.storage'],
      [doc.events?.published, 'events.published'],
      [doc.events?.consumed, 'events.consumed'],
      [doc.api?.endpoints, 'api.endpoints'],
      [doc.edge_cases, 'edge_cases'],
      [doc.exceptions, 'exceptions'],
    ]) {
      if (arr !== undefined && !Array.isArray(arr)) add('DET-001', 'BLOCK', svcName, rel, `${label} must be an array`);
    }
    maps.push({ svcName, rel, fullPath, doc });
  }

  // Anti-hollow-scaffold guard: reject all-empty scaffolded maps (must fill contracts for in-scope units)
  if (maps.length >= 2) {
    const totalDeclarations = maps.reduce((sum, { doc }) => {
      return (
        sum +
        (Array.isArray(doc.service?.owned_aggregates) ? doc.service.owned_aggregates.length : 0) +
        (Array.isArray(doc.api?.endpoints) ? doc.api.endpoints.length : 0) +
        (Array.isArray(doc.dependencies?.sync) ? doc.dependencies.sync.length : 0) +
        (Array.isArray(doc.dependencies?.storage) ? doc.dependencies.storage.length : 0) +
        (Array.isArray(doc.events?.published) ? doc.events.published.length : 0) +
        (Array.isArray(doc.events?.consumed) ? doc.events.consumed.length : 0) +
        (Array.isArray(doc.edge_cases) ? doc.edge_cases.length : 0)
      );
    }, 0);
    if (totalDeclarations === 0) {
      add(
        'DET-001',
        'BLOCK',
        '_root',
        '.',
        `All ${maps.length} service-map.yaml files are empty scaffolds (0 aggregates, dependencies, events, endpoints, or edge_cases); fill contracts for in-scope units`,
      );
    }
  }

  // Bidirectional parity with .project/state.json services[] (api-gateway map is optional unless provided)
  if (stateInfo.rawServices.length > 0 && (stateInfo.topology !== 'single-service' || mapPaths.length > 0)) {
    const requiredSet = new Set(stateInfo.services);
    const allowedSet = new Set(stateInfo.rawServices);
    for (const exp of [...requiredSet].sort()) {
      if (!seenNames.has(exp)) add('DET-001', 'BLOCK', exp, `docs/${exp}/service-map.yaml`, `Missing service-map.yaml for "${exp}" in state.json`);
    }
    for (const [svcName, rel] of seenNames.entries()) {
      if (!allowedSet.has(svcName)) add('DET-001', 'BLOCK', svcName, rel, `"${svcName}" is not listed in .project/state.json services[]`);
    }
  }

  // DET-010: exceptions
  const suppressed = new Map();
  for (const { svcName, rel, doc } of maps) {
    const active = [];
    for (const exc of Array.isArray(doc.exceptions) ? doc.exceptions : []) {
      const rule = exc?.rule;
      if (typeof rule !== 'string' || !/^DET-\d{3}$/.test(rule) || rule === 'DET-001' || rule === 'DET-010') {
        add('DET-010', 'BLOCK', svcName, rel, `Invalid exception rule "${rule}"`);
      } else if (exc.scope !== undefined && (!isPlainObject(exc.scope) || Object.keys(exc.scope).length === 0)) {
        add('DET-010', 'BLOCK', svcName, rel, `Exception for ${rule} has invalid scope`);
      } else if (!isNonEmptyStr(exc.reason) || !isNonEmptyStr(exc.approved_by)) {
        add('DET-010', 'BLOCK', svcName, rel, `Exception for ${rule} requires reason and approved_by`);
      } else if (!isValidIsoDate(exc.expires)) {
        add('DET-010', 'BLOCK', svcName, rel, `Exception for ${rule} has invalid YYYY-MM-DD date "${exc.expires}"`);
      } else if (exc.expires < asOf) {
        add('DET-010', 'BLOCK', svcName, rel, `Exception for ${rule} expired on ${exc.expires}`);
      } else {
        active.push({ rule, scope: exc.scope || null });
      }
    }
    suppressed.set(svcName, active);
  }

  const knownServices = new Set(maps.map((m) => m.svcName));
  const syncGraph = new Map();
  const aggregateOwners = new Map();
  const dbOwners = new Map();
  const publishers = new Map();
  const consumers = new Map();

  for (const { svcName, rel, doc } of maps) {
    if (isPlaceholder(svcName)) add('DET-016', 'BLOCK', svcName, rel, 'Placeholder in service.name', { field: 'service.name' });

    const seenAggs = new Set();
    for (const agg of Array.isArray(doc.service?.owned_aggregates) ? doc.service.owned_aggregates : []) {
      if (!isNonEmptyStr(agg)) continue;
      if (isPlaceholder(agg)) add('DET-016', 'BLOCK', svcName, rel, 'Placeholder in owned_aggregates', { field: 'service.owned_aggregates' });
      const key = agg.trim();
      if (seenAggs.has(key)) {
        add('DET-001', 'BLOCK', svcName, rel, `Duplicate owned_aggregate "${key}"`);
        continue;
      }
      seenAggs.add(key);
      if (!aggregateOwners.has(key)) aggregateOwners.set(key, []);
      aggregateOwners.get(key).push({ svcName, rel });
    }

    const seenStorage = new Set();
    for (const st of Array.isArray(doc.dependencies?.storage) ? doc.dependencies.storage : []) {
      if (!isPlainObject(st) || !isNonEmptyStr(st.name)) {
        add('DET-001', 'BLOCK', svcName, rel, 'Each dependencies.storage item requires non-empty "name"');
        continue;
      }
      const stName = st.name.trim();
      if (seenStorage.has(stName)) {
        add('DET-001', 'BLOCK', svcName, rel, `Duplicate storage "${stName}"`);
        continue;
      }
      seenStorage.add(stName);
      if (isPlaceholder(stName)) add('DET-016', 'BLOCK', svcName, rel, `Placeholder in storage "${stName}"`, { field: 'dependencies.storage.name' });
      if (st.owned_by && st.owned_by !== svcName) add('DET-006', 'BLOCK', svcName, rel, `Storage "${stName}" owned_by "${st.owned_by}" != "${svcName}"`, { storage: stName });
      if (!dbOwners.has(stName)) dbOwners.set(stName, []);
      dbOwners.get(stName).push({ svcName, rel });
    }

    const seenSync = new Set();
    const targets = [];
    for (const dep of Array.isArray(doc.dependencies?.sync) ? doc.dependencies.sync : []) {
      const target = typeof dep === 'string' ? dep.trim() : isPlainObject(dep) && isNonEmptyStr(dep.service) ? dep.service.trim() : '';
      const isExternal = isPlainObject(dep) && dep.external === true;
      if (!target) {
        add('DET-001', 'BLOCK', svcName, rel, 'Each dependencies.sync item must be a string or { service: "<name>" }');
        continue;
      }
      if (target === svcName) add('DET-002', 'BLOCK', svcName, rel, `Self-dependency: ${target}`, { target });
      if (seenSync.has(target)) add('DET-002', 'BLOCK', svcName, rel, `Duplicate sync dependency: ${target}`, { target });
      if (!isExternal && target !== svcName && !knownServices.has(target)) {
        if (stateInfo.mode === 'brownfield' && unitDirExists(args.root, target)) {
          add(
            'DET-002',
            'WARN',
            svcName,
            rel,
            `Unmapped brownfield sync target "${target}" (exists on disk; add service-map.yaml to include in cycle analysis)`,
            { target },
          );
        } else {
          add('DET-002', 'BLOCK', svcName, rel, `Unknown sync target "${target}"`, { target });
        }
      }
      seenSync.add(target);
      targets.push(target);
    }
    syncGraph.set(svcName, targets.sort());

    for (const ep of Array.isArray(doc.api?.endpoints) ? doc.api.endpoints : []) {
      if (!isPlainObject(ep)) {
        add('DET-001', 'BLOCK', svcName, rel, 'Each api.endpoints item must be an object');
        continue;
      }
      if (ep.name !== undefined && !isNonEmptyStr(ep.name)) {
        add('DET-001', 'BLOCK', svcName, rel, 'api.endpoints item "name" must be a non-empty string');
      }
      if (ep.contract !== undefined) {
        const epName = ep.name || 'unnamed';
        if (!isNonEmptyStr(ep.contract) || isPlaceholder(ep.contract)) {
          add('DET-016', 'BLOCK', svcName, rel, `Placeholder or empty contract (${epName})`, { endpoint: epName });
        } else {
          const chk = checkReferencedFile(args.root, ep.contract);
          if (!chk.ok) add('DET-003', 'BLOCK', svcName, rel, `Invalid contract (${epName}): ${chk.reason}`, { endpoint: epName, file: chk.file || String(ep.contract) });
        }
      }
    }

    for (const ec of Array.isArray(doc.edge_cases) ? doc.edge_cases : []) {
      const ecId = ec?.id || 'edge_case';
      if (!isNonEmptyStr(ec?.test) || isPlaceholder(ec.test)) {
        add('DET-016', 'BLOCK', svcName, rel, `Missing or placeholder test in ${ecId}`, { id: ecId });
      } else {
        const chk = checkReferencedFile(args.root, ec.test);
        if (!chk.ok && !(phase === 'design' && chk.missing)) {
          add('DET-003', 'BLOCK', svcName, rel, `Invalid test file for ${ecId}: ${chk.reason}`, { id: ecId, file: chk.file || ec.test });
        }
      }
    }

    for (const pub of Array.isArray(doc.events?.published) ? doc.events.published : []) {
      if (!isPlainObject(pub) || !isNonEmptyStr(pub.topic)) {
        add('DET-001', 'BLOCK', svcName, rel, 'Each events.published item requires non-empty "topic"');
        continue;
      }
      const topic = pub.topic.trim();
      if (isPlaceholder(topic) || isPlaceholder(pub.write_path)) add('DET-016', 'BLOCK', svcName, rel, `Placeholder in published event "${topic}"`, { topic });
      if (!publishers.has(topic)) publishers.set(topic, new Set());
      publishers.get(topic).add(svcName);
    }

    for (const con of Array.isArray(doc.events?.consumed) ? doc.events.consumed : []) {
      if (!isPlainObject(con) || !isNonEmptyStr(con.topic)) {
        add('DET-001', 'BLOCK', svcName, rel, 'Each events.consumed item requires non-empty "topic"');
        continue;
      }
      const topic = con.topic.trim();
      if (!isNonEmptyStr(con.dedup_key)) add('DET-004', 'BLOCK', svcName, rel, `Consumed event "${topic}" missing dedup_key`, { topic });
      else if (isPlaceholder(con.dedup_key)) add('DET-016', 'BLOCK', svcName, rel, `Placeholder in dedup_key for "${topic}"`, { topic });
      if (!consumers.has(topic)) consumers.set(topic, new Set());
      consumers.get(topic).add(svcName);
    }
  }

  for (const { svcName, rel, doc } of maps) {
    for (const con of Array.isArray(doc.events?.consumed) ? doc.events.consumed : []) {
      const topic = isNonEmptyStr(con?.topic) ? con.topic.trim() : '';
      if (topic && con.external !== true && !publishers.has(topic)) {
        add('DET-005', 'BLOCK', svcName, rel, `Consumed event "${topic}" has no publisher`, { topic, direction: 'consumed' });
      }
    }
    for (const pub of Array.isArray(doc.events?.published) ? doc.events.published : []) {
      const topic = isNonEmptyStr(pub?.topic) ? pub.topic.trim() : '';
      if (topic && pub.external !== true && !consumers.has(topic)) {
        add('DET-005', 'WARN', svcName, rel, `Published event "${topic}" has no declared consumer`, { topic, direction: 'published' });
      }
    }
  }

  // DET-002: all elementary sync cycles (Johnson's algorithm — prevents overlapping cycles from hiding behind a waived cycle)
  const nodes = [...syncGraph.keys()].sort();
  const nodeIndex = new Map(nodes.map((n, i) => [n, i]));
  const MAX_CYCLES = 500;
  let cycleCount = 0;

  for (let sIdx = 0; sIdx < nodes.length && cycleCount < MAX_CYCLES; sIdx++) {
    const start = nodes[sIdx];
    const allowed = (n) => nodeIndex.has(n) && nodeIndex.get(n) >= sIdx;

    // Forward reachability from start within subgraph {idx >= sIdx}
    const fwd = new Set([start]);
    const q = [start];
    while (q.length > 0) {
      const u = q.shift();
      for (const v of syncGraph.get(u) || []) {
        if (v !== u && allowed(v) && !fwd.has(v)) {
          fwd.add(v);
          q.push(v);
        }
      }
    }
    // Reverse reachability to start within fwd
    const revAdj = new Map();
    for (const u of fwd) {
      for (const v of syncGraph.get(u) || []) {
        if (v !== u && fwd.has(v)) {
          if (!revAdj.has(v)) revAdj.set(v, []);
          revAdj.get(v).push(u);
        }
      }
    }
    const scc = new Set([start]);
    const rq = [start];
    while (rq.length > 0) {
      const u = rq.shift();
      for (const p of revAdj.get(u) || []) {
        if (!scc.has(p)) {
          scc.add(p);
          rq.push(p);
        }
      }
    }
    if (scc.size < 2) continue;

    const blocked = new Set();
    const blockMap = new Map();
    const pathStack = [];

    function unblock(u) {
      blocked.delete(u);
      const deps = blockMap.get(u);
      if (deps) {
        blockMap.delete(u);
        for (const w of deps) {
          if (blocked.has(w)) unblock(w);
        }
      }
    }

    function circuit(v) {
      if (cycleCount >= MAX_CYCLES) return false;
      let found = false;
      pathStack.push(v);
      blocked.add(v);
      for (const w of syncGraph.get(v) || []) {
        if (w === v || !scc.has(w)) continue;
        if (w === start) {
          cycleCount++;
          const label = [...pathStack, start].join(' -> ');
          for (const member of pathStack) {
            const m = maps.find((x) => x.svcName === member);
            add('DET-002', 'BLOCK', member, m ? m.rel : '.', `Sync dependency cycle: ${label}`, { cycle: label });
          }
          found = true;
        } else if (!blocked.has(w)) {
          if (circuit(w)) found = true;
        }
      }
      if (found) {
        unblock(v);
      } else {
        for (const w of syncGraph.get(v) || []) {
          if (w === v || !scc.has(w)) continue;
          if (!blockMap.has(w)) blockMap.set(w, new Set());
          blockMap.get(w).add(v);
        }
      }
      pathStack.pop();
      return found;
    }

    circuit(start);
  }

  // DET-006: shared aggregate or DB/schema
  for (const [agg, owners] of [...aggregateOwners.entries()].sort()) {
    if (owners.length > 1) {
      const list = owners.map((x) => x.svcName).sort().join(', ');
      for (const o of owners) add('DET-006', 'BLOCK', o.svcName, o.rel, `Aggregate "${agg}" owned by multiple units: ${list}`, { aggregate: agg });
    }
  }
  for (const [db, owners] of [...dbOwners.entries()].sort()) {
    if (owners.length > 1) {
      const list = owners.map((x) => x.svcName).sort().join(', ');
      for (const o of owners) add('DET-006', 'BLOCK', o.svcName, o.rel, `Storage "${db}" shared by multiple units: ${list}`, { storage: db });
    }
  }

  // DET-007 (verify phase): code-to-map wiring & outbox integrity (including docs/<unit>/ maps paired with services|backend|modules/<unit>/)
  if (phase === 'verify') {
    const resolveUnitSourceDir = (rel, fullPath, svcName) => {
      if (rel.startsWith('services/') || rel.startsWith('modules/')) return dirname(fullPath);
      if (rel.startsWith('docs/')) {
        for (const base of ['services', 'backend', 'modules']) {
          const candidate = join(args.root, base, svcName);
          if (existsSync(candidate) && statSync(candidate).isDirectory()) return candidate;
        }
      }
      return null;
    };

    for (const { svcName, rel, fullPath, doc } of maps) {
      const unitDir = resolveUnitSourceDir(rel, fullPath, svcName);
      if (!unitDir) continue;
      const srcFiles = collectUnitSourceFiles(unitDir);
      if (srcFiles.length === 0) continue;

      const unitRel = relative(args.root, unitDir).replace(/\\/g, '/');
      const fileContents = srcFiles.map((f) => ({ rel: f.rel, text: readFileSync(f.full, 'utf8') }));
      const combinedSource = fileContents.map((f) => f.text).join('\n');

      for (const pub of Array.isArray(doc.events?.published) ? doc.events.published : []) {
        const topic = isNonEmptyStr(pub?.topic) ? pub.topic.trim() : '';
        if (topic && pub.external !== true && !combinedSource.includes(topic)) {
          add('DET-007', 'BLOCK', svcName, rel, `Published event topic "${topic}" not found in non-test source of "${svcName}"`, { topic, direction: 'published' });
        }
      }
      for (const con of Array.isArray(doc.events?.consumed) ? doc.events.consumed : []) {
        const topic = isNonEmptyStr(con?.topic) ? con.topic.trim() : '';
        if (topic && con.external !== true && !combinedSource.includes(topic)) {
          add('DET-007', 'BLOCK', svcName, rel, `Consumed event topic "${topic}" not found in non-test source of "${svcName}"`, { topic, direction: 'consumed' });
        }
      }

      const usesOutbox = (Array.isArray(doc.events?.published) ? doc.events.published : []).some(
        (pub) => typeof pub?.write_path === 'string' && pub.write_path.trim().toLowerCase() === 'outbox',
      );
      if (usesOutbox) {
        for (const f of fileContents) {
          const normRel = f.rel.toLowerCase();
          if (!normRel.startsWith('usecase/') && !normRel.startsWith('domain/')) continue;
          const codeWithoutComments = f.text
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/\/\/[^\r\n]*/g, '')
            .replace(/#[^\r\n]*/g, '');
          if (/\.\s*Publish\s*\(/.test(codeWithoutComments)) {
            add(
              'DET-007',
              'BLOCK',
              svcName,
              `${unitRel}/${f.rel}`,
              `Direct .Publish() call in ${f.rel} violates declared write_path: outbox`,
              { file: f.rel },
            );
          }
        }
      }
    }
  }

  const finalFindings = findings
    .map(({ meta, ...f }) => {
      const excs = suppressed.get(f.service) || [];
      const isSuppressed = f.rule !== 'DET-001' && f.rule !== 'DET-010' && excs.some((exc) => matchesException(exc, { ...f, meta }));
      return { ...f, suppressed: Boolean(isSuppressed) };
    })
    .sort((a, b) => a.rule.localeCompare(b.rule) || a.service.localeCompare(b.service) || a.message.localeCompare(b.message));

  return { skipped: false, phase, mapsCount: maps.length, findings: finalFindings, blocked: finalFindings.some((f) => f.severity === 'BLOCK' && !f.suppressed) };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const args = parseArgs(process.argv.slice(2));
  const result = validate(args);
  if (args.json) console.log(JSON.stringify(result, null, 2));
  else if (result.skipped) console.log(`OK (skipped): ${result.reason}`);
  else {
    for (const f of result.findings) console.log(`[${f.suppressed ? `${f.severity}/SUPPRESSED` : f.severity}] ${f.rule} (${f.service}): ${f.message}`);
    const active = result.findings.filter((f) => f.severity === 'BLOCK' && !f.suppressed).length;
    console.log(`\nValidated ${result.mapsCount} service-map(s) [phase=${result.phase}]: ${active} blocking finding(s).`);
  }
  process.exit(result.blocked ? 1 : 0);
}
