#!/usr/bin/env node
/**
 * Deterministic generator for docs/architecture-map.html from docs/<unit>/, services/<service>/, and modules/<module>/service-map.yaml.
 * Eliminates manual LLM HTML maintenance, prevents topology drift, and escapes all HTML/Mermaid payloads safely.
 *
 * Usage:
 *   node scripts/render-architecture-map.mjs [--root <dir>] [--out <file>]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { parse } from 'yaml';
import { findServiceMaps } from './validate-architecture.mjs';

const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

function parseArgs(argv) {
  const args = { root: process.cwd(), out: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root' && argv[i + 1]) args.root = argv[++i];
    else if (a.startsWith('--root=')) args.root = a.slice('--root='.length);
    else if (a === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (a.startsWith('--out=')) args.out = a.slice('--out='.length);
  }
  return args;
}

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const mermaidLabel = (s) =>
  String(s ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/["`]/g, "'")
    .replace(/[\[\](){}]/g, ' ')
    .replace(/;/g, ',')
    .replace(/\s+/g, ' ')
    .trim();

export function normalizeServiceMapsForRender(mapPaths) {
  const seen = new Set();
  const list = [];
  for (const p of mapPaths) {
    let d;
    try {
      d = parse(readFileSync(p, 'utf8'));
    } catch {
      continue;
    }
    if (!isPlainObject(d) || !isPlainObject(d.service)) continue;
    const name = typeof d.service.name === 'string' ? d.service.name.trim() : '';
    if (!name || seen.has(name)) continue;
    seen.add(name);

    const aggregates = Array.isArray(d.service.owned_aggregates)
      ? d.service.owned_aggregates.filter((a) => typeof a === 'string' && a.trim()).map((a) => a.trim())
      : [];
    const transport = typeof d.api?.transport === 'string' && d.api.transport.trim() ? d.api.transport.trim().toLowerCase() : 'http';
    const endpoints = Array.isArray(d.api?.endpoints) ? d.api.endpoints.filter(isPlainObject) : [];
    const sync = (Array.isArray(d.dependencies?.sync) ? d.dependencies.sync : [])
      .map((x) =>
        typeof x === 'string' && x.trim()
          ? { target: x.trim(), external: false }
          : isPlainObject(x) && typeof x.service === 'string' && x.service.trim()
            ? { target: x.service.trim(), external: x.external === true }
            : null,
      )
      .filter(Boolean);
    const storage = (Array.isArray(d.dependencies?.storage) ? d.dependencies.storage : [])
      .filter((st) => isPlainObject(st) && typeof st.name === 'string' && st.name.trim())
      .map((st) => ({
        name: st.name.trim(),
        type: typeof st.type === 'string' && st.type.trim() ? st.type.trim() : 'db',
      }));
    const published = (Array.isArray(d.events?.published) ? d.events.published : [])
      .filter((ev) => isPlainObject(ev) && typeof ev.topic === 'string' && ev.topic.trim())
      .map((ev) => ({ topic: ev.topic.trim(), external: ev.external === true }));
    const consumed = (Array.isArray(d.events?.consumed) ? d.events.consumed : [])
      .filter((ev) => isPlainObject(ev) && typeof ev.topic === 'string' && ev.topic.trim())
      .map((ev) => ({
        topic: ev.topic.trim(),
        dedup_key: typeof ev.dedup_key === 'string' && ev.dedup_key.trim() ? ev.dedup_key.trim() : '?',
        external: ev.external === true,
      }));
    const edgeCases = Array.isArray(d.edge_cases) ? d.edge_cases.filter(isPlainObject) : [];

    list.push({
      name,
      domain: typeof d.service.domain === 'string' ? d.service.domain.trim() : '',
      transport,
      aggregates,
      endpoints,
      sync,
      storage,
      published,
      consumed,
      edgeCases,
    });
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export function renderArchitectureHtml(services) {
  const hasHttpEndpoints = services.some(
    (s) => s.transport !== 'ipc' && s.transport !== 'grpc' && s.name !== 'api-gateway' && Array.isArray(s.endpoints) && s.endpoints.length > 0,
  );
  const hasIpcEndpoints = services.some((s) => s.transport === 'ipc' && Array.isArray(s.endpoints) && s.endpoints.length > 0);
  const lines = ['flowchart LR'];
  if (hasHttpEndpoints) {
    lines.push('  GW["api-gateway / HTTP entry"]');
  }
  if (hasIpcEndpoints) {
    lines.push('  IPC["Desktop UI / IPC Bridge"]');
  }

  // Collision-free indexed Mermaid node IDs (svc-a vs svc_a never collide)
  const svcIds = new Map();
  const dbIds = new Map();
  const extSyncIds = new Map();
  const extEventIds = new Map();
  const pubOwners = new Map();

  services.forEach((s, idx) => {
    svcIds.set(s.name, `svc_${idx}`);
  });

  const getDbId = (dbName) => {
    if (!dbIds.has(dbName)) {
      const id = `db_${dbIds.size}`;
      dbIds.set(dbName, id);
      lines.push(`  ${id}[("${mermaidLabel(dbName)}")]`);
    }
    return dbIds.get(dbName);
  };

  const getExtSyncId = (target, isExt) => {
    if (svcIds.has(target)) return svcIds.get(target);
    if (!extSyncIds.has(target)) {
      const id = `ext_svc_${extSyncIds.size}`;
      extSyncIds.set(target, id);
      lines.push(`  ${id}["${mermaidLabel(target)}${isExt ? ' [ext]' : ''}"]`);
    }
    return extSyncIds.get(target);
  };

  const getExtEventId = (topic) => {
    if (!extEventIds.has(topic)) {
      const id = `ext_evt_${extEventIds.size}`;
      extEventIds.set(topic, id);
      lines.push(`  ${id}(["external event source"])`);
    }
    return extEventIds.get(topic);
  };

  for (const s of services) {
    const id = svcIds.get(s.name);
    lines.push(`  ${id}["${mermaidLabel(s.name)}"]`);
    if (Array.isArray(s.endpoints) && s.endpoints.length > 0) {
      if (s.transport === 'ipc') lines.push(`  IPC -->|ipc| ${id}`);
      else if (s.transport !== 'grpc' && s.name !== 'api-gateway') lines.push(`  GW --> ${id}`);
    }
    for (const db of s.storage || []) {
      if (!db?.name) continue;
      lines.push(`  ${id} --> ${getDbId(db.name)}`);
    }
    for (const dep of s.sync || []) {
      const target = typeof dep === 'string' ? dep : dep?.target;
      if (!target) continue;
      const tId = getExtSyncId(target, Boolean(dep?.external));
      lines.push(`  ${id} -->|sync| ${tId}`);
    }
    for (const p of s.published || []) {
      if (!p?.topic) continue;
      if (!pubOwners.has(p.topic)) pubOwners.set(p.topic, []);
      pubOwners.get(p.topic).push(s.name);
    }
  }

  for (const s of services) {
    const targetId = svcIds.get(s.name);
    for (const c of s.consumed || []) {
      if (!c?.topic) continue;
      const owners = pubOwners.get(c.topic) || [];
      if (owners.length > 0) {
        for (const pubSvc of owners) {
          lines.push(`  ${svcIds.get(pubSvc)} -. "${mermaidLabel(c.topic)}" .-> ${targetId}`);
        }
      } else if (c.external) {
        lines.push(`  ${getExtEventId(c.topic)} -. "${mermaidLabel(c.topic)} [ext]" .-> ${targetId}`);
      }
    }
  }

  const cards = services
    .map(
      (s) => `
      <section class="card">
        <h2>${esc(s.name)} <span class="badge">${esc(s.domain || 'domain')}</span></h2>
        <p><strong>Aggregates:</strong> ${(s.aggregates || []).filter(Boolean).map(esc).join(', ') || '—'}</p>
        <p><strong>Storage:</strong> ${(s.storage || []).filter((d) => d?.name).map((d) => `${esc(d.name)} (${esc(d.type || 'db')})`).join(', ') || '—'}</p>
        <p><strong>Sync deps:</strong> ${(s.sync || []).filter((d) => typeof d === 'string' || d?.target).map((d) => `${esc(typeof d === 'string' ? d : d.target)}${d?.external ? ' [ext]' : ''}`).join(', ') || '—'}</p>
        <p><strong>Publishes:</strong> ${(s.published || []).filter((p) => p?.topic).map((p) => `${esc(p.topic)}${p.external ? ' [ext]' : ''}`).join(', ') || '—'}</p>
        <p><strong>Consumes:</strong> ${(s.consumed || []).filter((c) => c?.topic).map((c) => `${esc(c.topic)}${c.external ? ' [ext]' : ''} (dedup: ${esc(c.dedup_key || '?')})`).join(', ') || '—'}</p>
        <p><strong>Edge cases:</strong> ${(s.edgeCases || []).filter(Boolean).length}</p>
      </section>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Architecture Map (${services.length} units)</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem; background: #0f172a; color: #e2e8f0; }
    h1 { margin-top: 0; }
    .diagram { background: #ffffff; color: #0f172a; padding: 1rem; border-radius: 0.75rem; margin-bottom: 1.5rem; overflow-x: auto; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 1rem; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 0.75rem; padding: 1rem; }
    .card h2 { margin-top: 0; font-size: 1.1rem; display: flex; justify-content: space-between; align-items: center; }
    .badge { font-size: 0.75rem; background: #334155; padding: 0.15rem 0.5rem; border-radius: 999px; }
    .card p { margin: 0.35rem 0; font-size: 0.9rem; color: #cbd5e1; }
  </style>
</head>
<body>
  <h1>Service &amp; Module Architecture Map</h1>
  <div class="diagram">
    <pre class="mermaid">
${esc(lines.join('\n'))}
    </pre>
  </div>
  <div class="grid">${cards}
  </div>
  <script type="module">
    const MERMAID_CDN = 'https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs';
    import(MERMAID_CDN)
      .then(({ default: mermaid }) => {
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
        return mermaid.run({ querySelector: '.mermaid' });
      })
      .catch(() => {
        const note = document.createElement('p');
        note.style.cssText = 'color:#94a3b8;font-size:0.85rem;margin-top:0.5rem;';
        note.textContent = 'Offline fallback: Mermaid CDN unreachable; raw diagram source shown above.';
        document.querySelector('.diagram')?.appendChild(note);
      });
  </script>
</body>
</html>
`;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const args = parseArgs(process.argv.slice(2));
  const mapPaths = findServiceMaps(args.root);
  if (mapPaths.length === 0) {
    console.log('OK (skipped): Found 0 service-map.yaml; architecture-map.html generation skipped');
    process.exit(0);
  }
  const services = normalizeServiceMapsForRender(mapPaths);
  const outPath = args.out ? resolve(args.out) : join(args.root, 'docs/architecture-map.html');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, renderArchitectureHtml(services));
  console.log(`Rendered ${outPath} from ${services.length} service-map(s).`);
}
