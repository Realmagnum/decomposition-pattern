#!/usr/bin/env node
/**
 * Verify platforms/registry.json, OpenSpec v2 tool/skillsDir parity, .gitignore coverage,
 * delegation files, example configs & JSON schema validity, OpenSpec config/preset parity,
 * generated skill links, and internal Markdown links.
 */
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, dirname, resolve, relative, posix } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { parse } from 'yaml';
import { loadRegistry, platformRootDir } from './generate-platform-skills.mjs';
import { validateState } from './validate-state.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const registry = loadRegistry(root);
const gitignoreLines = new Set(
  readFileSync(join(root, '.gitignore'), 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#')),
);

const errors = [];
const seenIds = new Set();
const generatedSkillDirs = new Set();

// Load installed @fission-ai/openspec tool metadata when available to guarantee skillsDir parity
let openspecTools = null;
let resolveSkillLinkDir = null;
const osConfigPath = join(root, 'node_modules/@fission-ai/openspec/dist/core/config.js');
const osSkillPaths = join(root, 'node_modules/@fission-ai/openspec/dist/core/shared/skill-paths.js');
if (existsSync(osConfigPath) && existsSync(osSkillPaths)) {
  const osConfig = await import(pathToFileURL(osConfigPath).href);
  const osPaths = await import(pathToFileURL(osSkillPaths).href);
  openspecTools = new Map(osConfig.AI_TOOLS.map((t) => [t.value, t]));
  resolveSkillLinkDir = osPaths.resolveSkillLinkDir;
}

for (const tool of registry.tools) {
  if (seenIds.has(tool.id)) errors.push(`Duplicate tool ID: ${tool.id}`);
  seenIds.add(tool.id);
  generatedSkillDirs.add(tool.skillsDir.replace(/\\/g, '/'));

  const expectedIgnore =
    tool.skillsDir === '.agents/skills'
      ? '.agents/skills/'
      : tool.skillsDir.startsWith('.github/')
        ? '.github/skills/'
        : `${platformRootDir(tool.skillsDir)}/`;
  if (!gitignoreLines.has(expectedIgnore) && !gitignoreLines.has(`/${expectedIgnore}`)) {
    errors.push(`${expectedIgnore} missing from .gitignore (${tool.id})`);
  }

  const delFile =
    tool.delegation === 'task-tool' ? 'task-tool.md' :
    tool.delegation === 'subagent' ? 'subagent.md' :
    tool.delegation === 'skill-only' ? 'skill-only.md' : null;
  if (!delFile || !existsSync(join(root, 'platforms/delegation', delFile))) {
    errors.push(`Invalid or deprecated delegation "${tool.delegation}" for ${tool.id}`);
  }

  if (openspecTools && resolveSkillLinkDir) {
    const ost = openspecTools.get(tool.id);
    if (!ost) {
      errors.push(`Tool "${tool.id}" is not present in installed @fission-ai/openspec AI_TOOLS`);
    } else {
      const linkDir = resolveSkillLinkDir('.', ost);
      const expectedDir = linkDir ? linkDir.replace(/\\/g, '/') : '.agents/skills';
      if (tool.skillsDir !== expectedDir) {
        errors.push(`skillsDir mismatch for "${tool.id}": registry="${tool.skillsDir}", openspec="${expectedDir}"`);
      }
    }
  }
}

for (const retired of registry.retiredTools || []) {
  if (seenIds.has(retired.id)) errors.push(`Retired tool "${retired.id}" must not be in tools[]`);
}
for (const [alias, target] of Object.entries(registry.aliases || {})) {
  if (!seenIds.has(target)) errors.push(`Alias "${alias}" points to unknown tool "${target}"`);
}

// Verify relative targets used by generate-platform-skills.mjs exist for every unique skillsDir
const generatedSkillTargets = [
  'build-product/SKILL.core.md',
  'build-product/bootstrap.md',
  'build-product/references/agent-contract.md',
  'build-product/references/clarify-gate.md',
  'platforms/delegation/ensemble.md',
  '.agents/12-verifier.md',
  '.agents/13-checker.md',
  'playbooks/08-verification-and-routines.md',
  'playbooks/09-investigate-feature.md',
];
for (const skillsDir of generatedSkillDirs) {
  const skillDir = posix.join(skillsDir, 'skill-name');
  for (const target of generatedSkillTargets) {
    const relLink = posix.relative(skillDir, target);
    const resolved = resolve(root, skillDir, relLink);
    if (!existsSync(resolved)) {
      errors.push(`Generated skill link broken for "${skillsDir}": "${relLink}" -> missing ${target}`);
    }
  }
}

const configDoc = parse(readFileSync(join(root, 'openspec/config.yaml'), 'utf8'));
const presetDoc = parse(readFileSync(join(root, 'openspec/presets/decomposition-pattern.yaml'), 'utf8'));
for (const section of ['schema', 'rules', 'operations', 'lifecycle']) {
  if (JSON.stringify(configDoc?.[section]) !== JSON.stringify(presetDoc?.[section])) {
    errors.push(`OpenSpec drift: openspec/config.yaml and openspec/presets/decomposition-pattern.yaml differ in "${section}"`);
  }
}

const proposalTemplatePath = join(root, 'openspec/changes/_template/proposal.md');
if (existsSync(proposalTemplatePath)) {
  const proposalText = readFileSync(proposalTemplatePath, 'utf8');
  for (const heading of ['## Why', '## What Changes']) {
    if (!new RegExp(`^${heading}\\s*$`, 'm').test(proposalText)) {
      errors.push(`openspec/changes/_template/proposal.md missing required OpenSpec strict heading "${heading}"`);
    }
  }
}

const exampleStateCheck = validateState({ root, statePath: '.project/state.json.example', requireState: true });
if (exampleStateCheck.blocked) {
  exampleStateCheck.findings.forEach((f) => errors.push(`State template error (${f.rule}): ${f.message}`));
}

// Validate remaining JSON templates & schema syntax + core fields
for (const [relPath, reqKeys] of [
  ['templates/project-state.schema.json', ['$schema', 'type', 'properties', 'required']],
  ['.project/runtime.json.example', ['platformId', 'skillsDir', 'delegation', 'parallelAgents', 'maxParallelAgents']],
  ['.project/deploy.json.example', ['target', 'ssh', 'desktop', 'infra', 'ci']],
]) {
  try {
    const obj = JSON.parse(readFileSync(join(root, relPath), 'utf8'));
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      errors.push(`${relPath} must contain a JSON object`);
    } else {
      for (const k of reqKeys) {
        if (obj[k] === undefined) errors.push(`${relPath} missing required key "${k}"`);
      }
      if (relPath === '.project/runtime.json.example' && !seenIds.has(obj.platformId)) {
        errors.push(`${relPath} references unknown platformId "${obj.platformId}"`);
      }
    }
  } catch (err) {
    errors.push(`Invalid JSON in ${relPath}: ${err.message}`);
  }
}

function walkMarkdown(dir) {
  const out = [];
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git') continue;
    const full = join(dir, ent.name);
    const rel = relative(root, full).replace(/\\/g, '/');
    if (ent.isDirectory()) {
      if (!generatedSkillDirs.has(rel)) out.push(...walkMarkdown(full));
    } else if (ent.name.endsWith('.md')) out.push(full);
  }
  return out;
}

const linkRe = /\[([^\]]+)\]\(([^)]+)\)/g;
for (const mdFile of walkMarkdown(root)) {
  const stripped = readFileSync(mdFile, 'utf8')
    .replace(/(`{3,})[\s\S]*?\1/g, '')
    .replace(/`[^`\r\n]+`/g, '');
  let m;
  while ((m = linkRe.exec(stripped)) !== null) {
    const rawHref = m[2].trim().replace(/^<|>$/g, '').split(/\s+/)[0];
    const rawTarget = rawHref.split('#')[0].trim();
    if (!rawTarget || /^[a-z][a-z0-9+.-]*:/i.test(rawTarget)) continue;
    if (!existsSync(resolve(dirname(mdFile), rawTarget))) {
      errors.push(`Broken link in ${relative(root, mdFile).replace(/\\/g, '/')}: "${m[2]}"`);
    }
  }
}

if (errors.length > 0) {
  console.error('Registry & consistency validation failed:\n');
  errors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}

console.log(`OK: ${registry.tools.length} tools validated, OpenSpec skillsDir parity, .gitignore, delegation, JSON templates, OpenSpec preset parity, and Markdown links covered`);
