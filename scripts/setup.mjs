#!/usr/bin/env node
/**
 * One-time project setup: pick AI platform, init OpenSpec v2, generate skills, write runtime.
 *
 * Usage:
 *   npm run setup -- --tool cursor --clean
 *   npm run setup -- --detect --clean
 *   npm run setup -- --tool claude --scope project --language Russian
 */
import { existsSync, rmSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import readline from 'readline';
import {
  loadRegistry,
  resolveToolId,
  generatePlatformSkills,
  platformRootDir,
} from './generate-platform-skills.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const PROTECTED_DIRS = new Set(['.agents', '.project']);
const GENERATED_SKILLS = ['build-product', 'verify-product', 'investigate-feature'];

function requireValue(argv, idx, flag) {
  const next = argv[idx + 1];
  if (!next || next.startsWith('-')) {
    console.error(`Missing value for ${flag}`);
    process.exit(1);
  }
  return next;
}

function parseArgs(argv) {
  const args = {
    tool: null,
    detect: false,
    clean: false,
    skipOpenspec: false,
    scope: 'project',
    language: null,
    list: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--tool=')) args.tool = a.slice('--tool='.length);
    else if (a === '--tool') args.tool = requireValue(argv, i++, '--tool');
    else if (a.startsWith('--scope=')) args.scope = a.slice('--scope='.length);
    else if (a === '--scope') args.scope = requireValue(argv, i++, '--scope');
    else if (a.startsWith('--language=')) args.language = a.slice('--language='.length);
    else if (a === '--language') args.language = requireValue(argv, i++, '--language');
    else if (a === '--detect') args.detect = true;
    else if (a === '--clean') args.clean = true;
    else if (a === '--skip-openspec') args.skipOpenspec = true;
    else if (a === '--list') args.list = true;
    else if (a === '--help' || a === '-h') args.help = true;
    else {
      console.error(`Unknown argument: "${a}"`);
      console.error('Run: npm run setup -- --help');
      process.exit(1);
    }
  }
  if (args.scope === 'p') args.scope = 'project';
  else if (args.scope === 'g') args.scope = 'global';
  if (args.scope !== 'project' && args.scope !== 'global') {
    console.error(`Invalid --scope "${args.scope}" (expected "project" or "global")`);
    process.exit(1);
  }
  return args;
}

function printHelp() {
  console.log(`
decomposition-pattern setup (OpenSpec v2.4.2)

  npm run setup -- --tool <id>         Configure one AI platform
  npm run setup -- --detect            Guess platform from environment
  npm run setup -- --clean             Remove other platform folders
  npm run setup -- --scope <p|g>       OpenSpec skill scope: project (default) or global
  npm run setup -- --language <lang>   Language for OpenSpec generated artifacts
  npm run setup -- --skip-openspec     Skip "openspec init"
  npm run setup -- --list              List platform IDs

Examples:
  npm run setup -- --tool cursor --clean
  npm run setup -- --tool antigravity --scope project --clean
  npm run setup -- --detect --clean
`);
}

function findTool(registry, rawId) {
  const id = resolveToolId(registry, rawId);
  const tool = registry.tools.find((t) => t.id === id);
  if (!tool) {
    console.error(`Unknown platform: "${rawId}"`);
    console.error('Run: npm run setup -- --list');
    process.exit(1);
  }
  return tool;
}

function readRuntimePlatformId() {
  const path = join(root, '.project/runtime.json');
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')).platformId || null;
  } catch {
    return null;
  }
}

function detectPlatform(registry) {
  if (process.env.ANTIGRAVITY_AGENT || process.env.ANTIGRAVITY_CLI) return 'antigravity';
  if (process.env.CURSOR_AGENT || process.env.CURSOR_TRACE_ID) return 'cursor';
  if (process.env.CLAUDE_CODE || process.env.CLAUDECODE) return 'claude';
  if (process.env.DEVIN_SESSION || process.env.WINDSURF_SESSION) return 'devin';
  if (process.env.CODEX_HOME || process.env.CODEX_CI) return 'codex';
  if (process.env.GEMINI_CLI) return 'gemini';

  const fromRuntime = readRuntimePlatformId();
  if (fromRuntime) return fromRuntime;

  const existing = registry.tools.filter(
    (t) => t.skillsDir !== '.agents/skills' && existsSync(join(root, t.skillsDir, 'build-product', 'SKILL.md')),
  );
  if (existing.length === 1) return existing[0].id;
  if (existing.length > 1) {
    console.warn(`Multiple platform skills found: ${existing.map((t) => t.id).join(', ')}`);
    console.warn('Pass --tool explicitly or use --clean after choosing one.');
  }

  return null;
}

function sortedTools(registry) {
  return [...registry.tools].sort((a, b) => a.id.localeCompare(b.id));
}

function promptPlatform(registry) {
  const tools = sortedTools(registry);
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    console.log('\nSelect AI platform (OpenSpec v2 tool ID):\n');
    tools.forEach((t, i) => {
      console.log(`  ${String(i + 1).padStart(2)}. ${t.id.padEnd(16)} ${t.name}`);
    });
    console.log('');
    rl.question('Enter number or ID [cursor]: ', (answer) => {
      rl.close();
      const trimmed = (answer || 'cursor').trim();
      const num = parseInt(trimmed, 10);
      if (!Number.isNaN(num) && num >= 1 && num <= tools.length) {
        resolve(tools[num - 1].id);
        return;
      }
      resolve(trimmed);
    });
  });
}

function removeGeneratedSkillsAt(skillsDir) {
  let removed = 0;
  const fullSkillsDir = join(root, skillsDir);
  if (!existsSync(fullSkillsDir)) return 0;

  const targets = new Set(GENERATED_SKILLS);
  try {
    for (const ent of readdirSync(fullSkillsDir)) {
      if (ent === 'openspec' || ent.startsWith('openspec-')) targets.add(ent);
    }
  } catch {
    // ignore unreadable directory
  }

  for (const name of targets) {
    const p = join(fullSkillsDir, name);
    if (!existsSync(p)) continue;
    rmSync(p, { recursive: true, force: true });
    console.log(`  removed ${skillsDir}/${name}/`);
    removed++;
  }
  return removed;
}

function pruneEmptyDir(relDir) {
  if (!relDir || relDir === '.' || PROTECTED_DIRS.has(relDir)) return;
  const full = join(root, relDir);
  if (!existsSync(full)) return;
  try {
    if (readdirSync(full).length === 0) {
      rmSync(full, { recursive: true, force: true });
      console.log(`  pruned empty ${relDir}/`);
    }
  } catch {
    // ignore non-empty or locked dirs
  }
}

function cleanOtherPlatforms(registry, activeTool) {
  let removed = 0;
  const checkedSkillDirs = new Set();

  for (const tool of registry.tools) {
    if (tool.skillsDir === activeTool.skillsDir) continue;
    if (checkedSkillDirs.has(tool.skillsDir)) continue;
    checkedSkillDirs.add(tool.skillsDir);

    removed += removeGeneratedSkillsAt(tool.skillsDir);
    pruneEmptyDir(tool.skillsDir);
    pruneEmptyDir(platformRootDir(tool.skillsDir));
  }
  return removed;
}

function writeRuntimeJson(tool, detected, scope) {
  mkdirSync(join(root, '.project'), { recursive: true });
  const runtime = {
    platformId: tool.id,
    platformName: tool.name,
    skillsDir: tool.skillsDir,
    delegation: tool.delegation,
    parallelAgents: tool.parallelAgents,
    maxParallelAgents: tool.parallelAgents ? 4 : 1,
    worktreeIsolation: Boolean(tool.worktreeIsolation),
    skillInvocation: tool.skillInvocation || '/openspec',
    openspecScope: scope,
    detected,
    configuredTools: [tool.id],
  };
  writeFileSync(
    join(root, '.project/runtime.json'),
    `${JSON.stringify(runtime, null, 2)}\n`,
  );
  console.log('  wrote .project/runtime.json');
}

function resolveOpenspecEntry() {
  const entry = join(root, 'node_modules', '@fission-ai', 'openspec', 'bin', 'openspec.js');
  return existsSync(entry) ? entry : null;
}

function runOpenspecInit(toolId, { scope, language }) {
  const entry = resolveOpenspecEntry();
  if (!entry) {
    console.warn('\n  openspec not found — run: npm install');
    console.warn('  Then re-run setup or: npm run openspec -- init --scope', scope, '--tools', toolId);
    console.warn('  Using docs/ fallback for now.');
    return false;
  }
  const configPath = join(root, 'openspec/config.yaml');
  const initArgs = [entry, 'init', '--scope', scope, '--tools', toolId];
  if (language) {
    if (!existsSync(configPath)) {
      initArgs.push('--language', language);
    } else {
      const cfg = readFileSync(configPath, 'utf8');
      const langLineRe = /^([ \t]+)Language:\s*.*$/m;
      if (langLineRe.test(cfg)) {
        writeFileSync(configPath, cfg.replace(langLineRe, (_, indent) => `${indent}Language: ${language}.`));
      } else if (/^context:\s*\|\r?\n/m.test(cfg)) {
        writeFileSync(configPath, cfg.replace(/^context:\s*\|\r?\n/m, (m) => `${m}  Language: ${language}.\n`));
      } else {
        console.warn('  openspec/config.yaml has no "context: |" block; skipping --language update');
      }
    }
  }
  const result = spawnSync(process.execPath, initArgs, {
    cwd: root,
    stdio: 'inherit',
  });
  if (result.error?.code === 'ENOENT') {
    console.warn('\n  openspec CLI not found — run: npm install');
    return false;
  }
  if (result.status !== 0) {
    console.warn('\n  openspec init failed — using docs/ fallback');
    return false;
  }
  return true;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    return;
  }

  const registry = loadRegistry(root);

  if (args.list) {
    sortedTools(registry).forEach((t) => console.log(`${t.id}\t${t.name}`));
    return;
  }

  let toolId = args.tool;
  let wasDetected = false;

  if (!toolId && args.detect) {
    toolId = detectPlatform(registry);
    if (toolId) {
      console.log(`Detected platform: ${toolId}`);
      wasDetected = true;
    }
  }

  if (!toolId && !process.stdin.isTTY) {
    console.error('Non-interactive mode: pass --tool <id> or --detect');
    console.error('Example: npm run setup -- --tool cursor --clean');
    process.exit(1);
  }

  if (!toolId) {
    toolId = await promptPlatform(registry);
  }

  const tool = findTool(registry, toolId);
  console.log(`\nSetup for: ${tool.name} (${tool.id})\n`);

  if (args.clean) {
    console.log('Cleaning other platform folders…');
    cleanOtherPlatforms(registry, tool);
  }

  if (!args.skipOpenspec) {
    console.log(`Running openspec init (--scope ${args.scope})…`);
    runOpenspecInit(tool.id, { scope: args.scope, language: args.language });
  }

  console.log('Generating build-product, investigate-feature & verify-product skills…');
  generatePlatformSkills(root, [tool.id]);

  writeRuntimeJson(tool, wasDetected, args.scope);

  console.log(`
Done. Next steps:
  1. Open this folder in ${tool.name}
  2. Build new product: /build-product <описание продукта>
  3. Investigate feature (read-only): /investigate-feature <описание фичи>
  4. Independent verification: /verify-product
`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
