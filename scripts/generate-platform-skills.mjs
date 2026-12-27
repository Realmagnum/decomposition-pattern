#!/usr/bin/env node
/**
 * Generate build-product and verify-product SKILL.md for selected OpenSpec platforms.
 * Usage: node scripts/generate-platform-skills.mjs [--tools cursor,claude]
 *        node scripts/generate-platform-skills.mjs  (reads .project/runtime.json)
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'fs';
import { join, dirname, posix, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export function loadRegistry(projectRoot) {
  return JSON.parse(
    readFileSync(join(projectRoot, 'platforms/registry.json'), 'utf8'),
  );
}

export function resolveToolId(registry, rawId) {
  const retired = (registry.retiredTools || []).find((t) => t.id === rawId);
  if (retired) {
    console.error(`Platform "${rawId}" is retired: ${retired.reason}.`);
    console.error(`Use "${retired.successor}" instead: npm run setup -- --tool ${retired.successor}`);
    process.exit(1);
  }
  const alias = registry.aliases?.[rawId];
  if (alias) {
    console.log(`Note: "${rawId}" is an alias for "${alias}".`);
    return alias;
  }
  return rawId;
}

const delegationFile = {
  'task-tool': 'task-tool.md',
  subagent: 'subagent.md',
  'slash-command': 'slash-command.md',
  'skill-only': 'skill-only.md',
};

function relFromSkill(skillsDir, targetPath) {
  const skillDir = posix.join(skillsDir, 'skill-name');
  return posix.relative(skillDir, targetPath);
}

function buildProductSkillBody(tool) {
  const del = delegationFile[tool.delegation] || 'inline-role.md';
  const r = (p) => relFromSkill(tool.skillsDir, p);
  return `---
name: build-product
description: >-
  Orchestrates adaptive product development (greenfield or brownfield; microservices, modular-monolith, or single-service; fullstack, desktop, api-only, or cli-worker).
  Platform: ${tool.name} (${tool.id}). Runs 15-agent ensemble via OpenSpec v2.
  Use when user invokes /build-product or asks to build or evolve a product.
disable-model-invocation: true
---

# Build Product — ${tool.name}

**Platform ID:** \`${tool.id}\`  
**Delegation:** \`${tool.delegation}\`  
**Parallel agents:** ${tool.parallelAgents} (worktree isolation: ${Boolean(tool.worktreeIsolation)})  
**OpenSpec invocation:** \`${tool.skillInvocation || '/openspec'}\`

## Instructions

1. Load [build-product/SKILL.core.md](${r('build-product/SKILL.core.md')})
2. Load [build-product/bootstrap.md](${r('build-product/bootstrap.md')}) if \`.project/runtime.json\` is missing
3. Load [platforms/delegation/${del}](${r(`platforms/delegation/${del}`)}) and [platforms/delegation/ensemble.md](${r('platforms/delegation/ensemble.md')})
4. Verify \`.project/runtime.json\` → \`platformId: "${tool.id}"\`

All paths relative to repository root.
`;
}

function verifyProductSkillBody(tool) {
  const r = (p) => relFromSkill(tool.skillsDir, p);
  return `---
name: verify-product
description: >-
  Independent fresh-context verification and policy check for OpenSpec specs, APIs, UI,
  5 Conformance Passes, security boundaries, and measurable SLO targets.
  Use when user invokes /verify-product or after implementation phases.
---

# Verify Product — ${tool.name}

Run independent verification in a **fresh context** (do not carry implementer assumptions; set \`reviewMode: "self-only"\` if single-session).

## Instructions

1. Load [.agents/12-verifier.md](${r('.agents/12-verifier.md')}) — 5 Conformance Passes & measurable target loop
2. Load [.agents/13-checker.md](${r('.agents/13-checker.md')}) — policy & reasoning audit against \`PRODUCT.md\`, \`DESIGN.md\`, \`SECURITY.md\`
3. Load [playbooks/08-verification-and-routines.md](${r('playbooks/08-verification-and-routines.md')})
4. Run \`npm run validate:state\`, \`npm run validate:arch\`, and \`npm run openspec:validate\`, then record \`VERIFY\` / \`CHECK\` entries in \`.project/board.md\`.
`;
}

function investigateFeatureSkillBody(tool) {
  const r = (p) => relFromSkill(tool.skillsDir, p);
  return `---
name: investigate-feature
description: >-
  Read-only pre-code feature investigation for existing multi-service projects:
  9-dimension clarify-gate, event/dedup tracing, sequence diagram, and edge_cases[] plan.
  Use when user invokes /investigate-feature or asks to plan a cross-service feature.
---

# Investigate Feature — ${tool.name}

Strictly **read-only** on application code and contracts. Follow [build-product/references/agent-contract.md](${r('build-product/references/agent-contract.md')}).

## Instructions

1. Load [playbooks/09-investigate-feature.md](${r('playbooks/09-investigate-feature.md')})
2. Load [build-product/references/clarify-gate.md](${r('build-product/references/clarify-gate.md')})
3. Read \`service-map.yaml\` (\`docs/*/\`, \`services/*/\`, or \`modules/*/\`), \`PRODUCT.md\`, and \`SECURITY.md\`, then produce the reviewed plan with \`edge_cases[]\` test bindings.
`;
}

/** @returns {string[]} paths written */
export function generatePlatformSkills(projectRoot, toolIds) {
  const registry = loadRegistry(projectRoot);
  const resolvedIds = toolIds.map((id) => resolveToolId(registry, id));
  const selected = new Set(resolvedIds);
  const written = [];
  const unknown = resolvedIds.filter((id) => !registry.tools.some((t) => t.id === id));

  if (unknown.length > 0) {
    console.error(`Unknown platform ID(s): ${unknown.join(', ')}`);
    console.error('Run: npm run setup -- --list');
    process.exit(1);
  }

  for (const tool of registry.tools) {
    if (!selected.has(tool.id)) continue;

    const buildDir = join(projectRoot, tool.skillsDir, 'build-product');
    mkdirSync(buildDir, { recursive: true });
    const buildPath = join(buildDir, 'SKILL.md');
    writeFileSync(buildPath, buildProductSkillBody(tool));
    written.push(buildPath);
    console.log(`  ${tool.skillsDir}/build-product/SKILL.md`);

    const verifyDir = join(projectRoot, tool.skillsDir, 'verify-product');
    mkdirSync(verifyDir, { recursive: true });
    const verifyPath = join(verifyDir, 'SKILL.md');
    writeFileSync(verifyPath, verifyProductSkillBody(tool));
    written.push(verifyPath);
    console.log(`  ${tool.skillsDir}/verify-product/SKILL.md`);

    const invDir = join(projectRoot, tool.skillsDir, 'investigate-feature');
    mkdirSync(invDir, { recursive: true });
    const invPath = join(invDir, 'SKILL.md');
    writeFileSync(invPath, investigateFeatureSkillBody(tool));
    written.push(invPath);
    console.log(`  ${tool.skillsDir}/investigate-feature/SKILL.md`);
  }

  if (written.length === 0) {
    console.error('No platform skills generated — check tool IDs.');
    process.exit(1);
  }

  return written;
}

export function platformRootDir(skillsDir) {
  return skillsDir.split('/')[0];
}

/** Unique top-level dirs for each tool (.cursor, .claude, …) */
export function allPlatformRoots(registry) {
  return [...new Set(registry.tools.map((t) => platformRootDir(t.skillsDir)))];
}

function readRuntimePlatformId(projectRoot) {
  const path = join(projectRoot, '.project/runtime.json');
  if (!existsSync(path)) return null;
  try {
    const runtime = JSON.parse(readFileSync(path, 'utf8'));
    return runtime.platformId || null;
  } catch {
    return null;
  }
}

function parseToolsArg(args, projectRoot) {
  const idx = args.indexOf('--tools');
  if (idx !== -1 && args[idx + 1]) {
    const raw = args[idx + 1];
    if (raw === 'all') {
      return loadRegistry(projectRoot).tools.map((t) => t.id);
    }
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
  }

  const fromRuntime = readRuntimePlatformId(projectRoot);
  if (fromRuntime) {
    console.log(`Using platform from .project/runtime.json: ${fromRuntime}`);
    return [fromRuntime];
  }

  console.error('No --tools specified and .project/runtime.json not found.');
  console.error('Run: npm run setup -- --tool cursor --clean');
  console.error('Or:  node scripts/generate-platform-skills.mjs --tools cursor');
  process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const root = join(__dirname, '..');
  const toolIds = parseToolsArg(process.argv.slice(2), root);
  const n = generatePlatformSkills(root, toolIds);
  console.log(`\nGenerated ${n.length} platform skill file(s).`);
}
