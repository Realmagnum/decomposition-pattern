#!/usr/bin/env node
/**
 * Deterministic architecture validator for docs/<service>/service-map.yaml & services/<service>/service-map.yaml.
 * Rules: DET-001..DET-006, DET-010, DET-016.
 *
 * Usage:
 *   node scripts/validate-architecture.mjs [--root <dir>] [--require-maps] [--json] [--as-of YYYY-MM-DD]
 */
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';
import { parse } from 'yaml';

function parseArgs(argv) {
  const args = { root: process.cwd(), requireMaps: false, json: false, asOf: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root' && argv[i + 1]) args.root = argv[++i];
    else if (a.startsWith('--root=')) args.root = a.slice('--root='.length);
    else if (a === '--require-maps') args.requireMaps = true;
    else if (a === '--json') args.json = true;
    else if (a === '--as-of' && argv[i + 1]) args.asOf = argv[++i];
    else if (a.startsWith('--as-of=')) args.asOf = a.slice('--as-of='.length);
  }
  return args;
}

function findServiceMaps(root) {
  const found = [];
  for (const base of ['docs', 'services']) {
    const dir = join(root, base);
    if (!existsSync(dir)) continue;
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const candidate = join(dir, ent.name, 'service-map.yaml');
      if (existsSync(candidate)) {
        found.push(candidate);
      }
    }
  }
  return found.sort();
}

const TODO_RE = /\b(TODO|TBD|FIXME)\b/i;

function isPlaceholder(val) {
  return typeof val === 'string' && TODO_RE.test(val);
}

function stripTestSuffix(p) {
  return String(p).split('::')[0].split('#')[0];
}

function validate(args) {
  const asOf = args.asOf || new Date().toISOString().slice(0, 10);
  const mapPaths = findServiceMaps(args.root);
  const findings = [];

  const add = (rule, severity, service, file, message) => {
    findings.push({ rule, severity, service, file: file.replace(/\\/g, '/'), message });
  };

  if (mapPaths.length < 2) {
    if (args.requireMaps) {
      add('DET-001', 'BLOCK', '_root', '.', `Expected at least 2 service-map.yaml files, found ${mapPaths.length}`);
    } else {
      return {
        skipped: true,
        reason: `Found ${mapPaths.length} service-map.yaml (< 2); multi-service validation skipped`,
        mapsCount: mapPaths.length,
        findings: [],
        blocked: false,
      };
    }
  }

  const maps = [];
  for (const fullPath of mapPaths) {
    const rel = relative(args.root, fullPath).replace(/\\/g, '/');
    let doc;
    try {
      doc = parse(readFileSync(fullPath, 'utf8'));
    } catch (err) {
      add('DET-001', 'BLOCK', rel, rel, `Invalid YAML: ${err.message}`);
      continue;
    }
    if (!doc || typeof doc !== 'object') {
      add('DET-001', 'BLOCK', rel, rel, 'Empty or non-object YAML');
      continue;
    }
    const svcName = doc?.service?.name;
    if (typeof svcName !== 'string' || !svcName.trim()) {
      add('DET-001', 'BLOCK', rel, rel, 'Missing required string: service.name');
      continue;
    }
    if (!Array.isArray(doc?.service?.owned_aggregates)) {
      add('DET-001', 'BLOCK', svcName, rel, 'Missing required array: service.owned_aggregates');
    }
    if (!doc?.dependencies || typeof doc.dependencies !== 'object') {
      add('DET-001', 'BLOCK', svcName, rel, 'Missing required object: dependencies');
    }
    if (!doc?.events || typeof doc.events !== 'object') {
      add('DET-001', 'BLOCK', svcName, rel, 'Missing required object: events');
    }
    maps.push({ svcName, rel, doc });
  }

  // Validate exceptions (DET-010) and collect active suppressions
  const suppressed = new Map(); // svcName -> Set<rule>
  for (const { svcName, rel, doc } of maps) {
    const excs = Array.isArray(doc.exceptions) ? doc.exceptions : [];
    const active = new Set();
    for (const exc of excs) {
      const rule = exc?.rule;
      if (typeof rule !== 'string' || !/^DET-\d{3}$/.test(rule) || rule === 'DET-001') {
        add('DET-010', 'BLOCK', svcName, rel, `Invalid exception rule "${rule}" (must be DET-xxx, never DET-001)`);
        continue;
      }
      if (typeof exc?.reason !== 'string' || !exc.reason.trim()) {
        add('DET-010', 'BLOCK', svcName, rel, `Exception for ${rule} missing non-empty reason`);
        continue;
      }
      if (typeof exc?.approved_by !== 'string' || !exc.approved_by.trim()) {
        add('DET-010', 'BLOCK', svcName, rel, `Exception for ${rule} missing approved_by`);
        continue;
      }
      if (typeof exc?.expires !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(exc.expires)) {
        add('DET-010', 'BLOCK', svcName, rel, `Exception for ${rule} missing YYYY-MM-DD expires`);
        continue;
      }
      if (exc.expires < asOf) {
        add('DET-010', 'BLOCK', svcName, rel, `Exception for ${rule} expired on ${exc.expires} (as-of ${asOf})`);
        continue;
      }
      active.add(rule);
    }
    suppressed.set(svcName, active);
  }

  // Cross-service indices
  const syncGraph = new Map();
  const aggregateOwners = new Map();
  const dbOwners = new Map();
  const publishers = new Map(); // topic -> Set<svcName>
  const consumers = new Map();  // topic -> Set<svcName>

  for (const { svcName, rel, doc } of maps) {
    // DET-016: placeholders in required concrete fields
    if (isPlaceholder(svcName)) add('DET-016', 'BLOCK', svcName, rel, 'Placeholder TODO/TBD/FIXME in service.name');
    for (const agg of doc?.service?.owned_aggregates || []) {
      if (isPlaceholder(agg)) add('DET-016', 'BLOCK', svcName, rel, 'Placeholder in service.owned_aggregates');
      if (typeof agg === 'string' && agg.trim()) {
        if (!aggregateOwners.has(agg)) aggregateOwners.set(agg, []);
        aggregateOwners.get(agg).push({ svcName, rel });
      }
    }

    for (const st of doc?.dependencies?.storage || []) {
      if (st?.name) {
        if (!dbOwners.has(st.name)) dbOwners.set(st.name, []);
        dbOwners.get(st.name).push({ svcName, rel });
      }
    }

    // DET-002: self-loop & duplicate sync dependencies
    const syncDeps = Array.isArray(doc?.dependencies?.sync) ? doc.dependencies.sync : [];
    const seenSync = new Set();
    const targets = [];
    for (const dep of syncDeps) {
      const target = typeof dep === 'string' ? dep : dep?.service;
      if (!target) continue;
      if (target === svcName) {
        add('DET-002', 'BLOCK', svcName, rel, `Self-dependency in dependencies.sync: ${target}`);
      }
      if (seenSync.has(target)) {
        add('DET-002', 'BLOCK', svcName, rel, `Duplicate sync dependency: ${target}`);
      }
      seenSync.add(target);
      targets.push(target);
    }
    syncGraph.set(svcName, targets.sort());

    // DET-003 & DET-016: contracts & edge_cases tests
    for (const ep of doc?.api?.endpoints || []) {
      if (ep?.contract) {
        if (isPlaceholder(ep.contract)) {
          add('DET-016', 'BLOCK', svcName, rel, `Placeholder in endpoint contract (${ep.name || 'unnamed'})`);
        } else {
          const file = stripTestSuffix(ep.contract);
          if (!existsSync(join(args.root, file))) {
            add('DET-003', 'BLOCK', svcName, rel, `Missing contract file: ${file}`);
          }
        }
      }
    }
    for (const ec of doc?.edge_cases || []) {
      if (!ec?.test || isPlaceholder(ec.test)) {
        add('DET-016', 'BLOCK', svcName, rel, `Missing or placeholder test in edge_case ${ec?.id || '?'}`);
      } else {
        const file = stripTestSuffix(ec.test);
        if (!existsSync(join(args.root, file))) {
          add('DET-003', 'BLOCK', svcName, rel, `Missing test file for ${ec.id || 'edge_case'}: ${file}`);
        }
      }
    }

    // DET-004, DET-005, DET-016: events
    for (const pub of doc?.events?.published || []) {
      if (!pub?.topic) continue;
      if (isPlaceholder(pub.write_path)) {
        add('DET-016', 'BLOCK', svcName, rel, `Placeholder in write_path for ${pub.topic}`);
      }
      if (!publishers.has(pub.topic)) publishers.set(pub.topic, new Set());
      publishers.get(pub.topic).add(svcName);
    }
    for (const con of doc?.events?.consumed || []) {
      if (!con?.topic) continue;
      if (typeof con.dedup_key !== 'string' || !con.dedup_key.trim()) {
        add('DET-004', 'BLOCK', svcName, rel, `Consumed event "${con.topic}" missing dedup_key`);
      } else if (isPlaceholder(con.dedup_key)) {
        add('DET-016', 'BLOCK', svcName, rel, `Placeholder in dedup_key for "${con.topic}"`);
      }
      if (!consumers.has(con.topic)) consumers.set(con.topic, new Set());
      consumers.get(con.topic).add(svcName);
      if (!con.external && !maps.some((m) => (m.doc?.events?.published || []).some((p) => p?.topic === con.topic))) {
        add('DET-005', 'BLOCK', svcName, rel, `Consumed event "${con.topic}" has no publisher in any service-map.yaml`);
      }
    }
  }

  // DET-002: cross-service sync cycles (DFS)
  const color = new Map(); // 0/undef=unvisited, 1=visiting, 2=done
  const stack = [];
  const reportedCycles = new Set();
  function dfs(node) {
    color.set(node, 1);
    stack.push(node);
    for (const next of syncGraph.get(node) || []) {
      if (color.get(next) === 1) {
        const idx = stack.indexOf(next);
        const cycle = [...stack.slice(idx), next].join(' -> ');
        if (!reportedCycles.has(cycle)) {
          reportedCycles.add(cycle);
          const m = maps.find((x) => x.svcName === node);
          add('DET-002', 'BLOCK', node, m ? m.rel : '.', `Sync dependency cycle: ${cycle}`);
        }
      } else if (!color.get(next) && syncGraph.has(next)) {
        dfs(next);
      }
    }
    stack.pop();
    color.set(node, 2);
  }
  for (const svc of [...syncGraph.keys()].sort()) {
    if (!color.get(svc)) dfs(svc);
  }

  // DET-006: duplicate aggregate or DB ownership
  for (const [agg, owners] of [...aggregateOwners.entries()].sort()) {
    if (owners.length > 1) {
      for (const o of owners) {
        add('DET-006', 'BLOCK', o.svcName, o.rel, `Aggregate "${agg}" owned by multiple services: ${owners.map((x) => x.svcName).sort().join(', ')}`);
      }
    }
  }
  for (const [db, owners] of [...dbOwners.entries()].sort()) {
    if (owners.length > 1) {
      for (const o of owners) {
        add('DET-006', 'BLOCK', o.svcName, o.rel, `Database "${db}" shared by multiple services: ${owners.map((x) => x.svcName).sort().join(', ')}`);
      }
    }
  }

  // DET-005 WARN: published events with no consumers
  for (const { svcName, rel, doc } of maps) {
    for (const pub of doc?.events?.published || []) {
      if (pub?.topic && !pub.external && !consumers.has(pub.topic)) {
        add('DET-005', 'WARN', svcName, rel, `Published event "${pub.topic}" has no declared consumer`);
      }
    }
  }

  // Apply valid suppressions (never suppress DET-001 or DET-010)
  const finalFindings = findings
    .map((f) => {
      const isSuppressed = f.rule !== 'DET-001' && f.rule !== 'DET-010' && suppressed.get(f.service)?.has(f.rule);
      return { ...f, suppressed: Boolean(isSuppressed) };
    })
    .sort((a, b) =>
      a.rule.localeCompare(b.rule) ||
      a.service.localeCompare(b.service) ||
      a.message.localeCompare(b.message),
    );

  const blocked = finalFindings.some((f) => f.severity === 'BLOCK' && !f.suppressed);
  return {
    skipped: false,
    mapsCount: maps.length,
    findings: finalFindings,
    blocked,
  };
}

const args = parseArgs(process.argv.slice(2));
const result = validate(args);

if (args.json) {
  console.log(JSON.stringify(result, null, 2));
} else if (result.skipped) {
  console.log(`OK (skipped): ${result.reason}`);
} else {
  for (const f of result.findings) {
    const tag = f.suppressed ? `${f.severity}/SUPPRESSED` : f.severity;
    console.log(`[${tag}] ${f.rule} (${f.service}): ${f.message}`);
  }
  const activeBlocks = result.findings.filter((f) => f.severity === 'BLOCK' && !f.suppressed).length;
  console.log(`\nValidated ${result.mapsCount} service-map(s): ${activeBlocks} blocking finding(s).`);
}

process.exit(result.blocked ? 1 : 0);
