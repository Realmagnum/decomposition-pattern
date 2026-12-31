#!/usr/bin/env node
/**
 * Brownfield helper: scaffold minimal valid service-map.yaml files for existing units under services/ or modules/.
 * Never overwrites existing service-map.yaml files.
 *
 * Usage:
 *   npm run scaffold:maps -- [--root <dir>] [--only svc1,svc2] [--dry-run]
 */
import { existsSync, readdirSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';

function parseArgs(argv) {
  const args = { root: process.cwd(), only: null, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root' && argv[i + 1]) args.root = argv[++i];
    else if (a.startsWith('--root=')) args.root = a.slice('--root='.length);
    else if (a === '--only' && argv[i + 1]) args.only = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    else if (a.startsWith('--only=')) args.only = new Set(a.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean));
    else if (a === '--dry-run') args.dryRun = true;
  }
  return args;
}

function detectLanguage(unitDir) {
  if (existsSync(join(unitDir, 'go.mod')) || existsSync(join(unitDir, 'main.go'))) return 'go';
  if (existsSync(join(unitDir, 'Cargo.toml'))) return 'rust';
  if (existsSync(join(unitDir, 'pyproject.toml')) || existsSync(join(unitDir, 'requirements.txt'))) return 'python';
  return 'typescript';
}

function buildSkeleton(name, language) {
  const transport = name === 'api-gateway' ? 'http' : language === 'go' ? 'grpc' : 'http';
  return `service:
  name: ${name}
  domain: ${name.replace(/-service$/, '')}
  language: ${language}
  owned_aggregates: []
api:
  transport: ${transport}
  endpoints: []
dependencies:
  sync: []
  storage: []
events:
  published: []
  consumed: []
edge_cases: []
exceptions: []
`;
}

export function scaffoldServiceMaps({ root = process.cwd(), only = null, dryRun = false } = {}) {
  const created = [];
  const skipped = [];
  for (const base of ['services', 'modules']) {
    const dir = join(root, base);
    if (!existsSync(dir)) continue;
    for (const ent of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
      if (only && !only.has(ent.name)) continue;
      const unitDir = join(dir, ent.name);
      const mapPath = join(unitDir, 'service-map.yaml');
      const rel = `${base}/${ent.name}/service-map.yaml`;
      if (existsSync(mapPath)) {
        skipped.push(rel);
        continue;
      }
      if (!dryRun) {
        writeFileSync(mapPath, buildSkeleton(ent.name, detectLanguage(unitDir)));
      }
      created.push(rel);
    }
  }
  return { created, skipped };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const args = parseArgs(process.argv.slice(2));
  const res = scaffoldServiceMaps(args);
  for (const f of res.created) console.log(`${args.dryRun ? '[dry-run] ' : ''}created ${f}`);
  console.log(`Scaffolded ${res.created.length} service-map(s), skipped ${res.skipped.length} existing.`);
  if (res.created.length > 0) {
    console.log('Next: populate owned_aggregates, dependencies, events, and edge_cases[] for in-scope units (all-empty scaffolds are blocked by validate:arch).');
  }
}
