#!/usr/bin/env node
/**
 * Verify platforms/registry.json, .gitignore coverage, delegation files,
 * state.json.example validity, OpenSpec config/preset parity, and internal Markdown links.
 */
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, dirname, resolve, relative } from 'path';
import { fileURLToPath } from 'url';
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
    tool.delegation === 'skill-only' ? 'skill-only.md' :
    tool.delegation === 'slash-command' ? 'slash-command.md' : null;
  if (!delFile || !existsSync(join(root, 'platforms/delegation', delFile))) {
    errors.push(`Invalid delegation "${tool.delegation}" for ${tool.id}`);
  }
}

for (const retired of registry.retiredTools || []) {
  if (seenIds.has(retired.id)) errors.push(`Retired tool "${retired.id}" must not be in tools[]`);
}
for (const [alias, target] of Object.entries(registry.aliases || {})) {
  if (!seenIds.has(target)) errors.push(`Alias "${alias}" points to unknown tool "${target}"`);
}

const configDoc = parse(readFileSync(join(root, 'openspec/config.yaml'), 'utf8'));
const presetDoc = parse(readFileSync(join(root, 'openspec/presets/decomposition-pattern.yaml'), 'utf8'));
for (const section of ['schema', 'rules', 'operations', 'lifecycle']) {
  if (JSON.stringify(configDoc?.[section]) !== JSON.stringify(presetDoc?.[section])) {
    errors.push(`OpenSpec drift: openspec/config.yaml and openspec/presets/decomposition-pattern.yaml differ in "${section}"`);
  }
}

const exampleStateCheck = validateState({ root, statePath: '.project/state.json.example', requireState: true });
if (exampleStateCheck.blocked) {
  exampleStateCheck.findings.forEach((f) => errors.push(`State template error (${f.rule}): ${f.message}`));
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
    const rawTarget = m[2].split('#')[0].trim();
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

console.log(`OK: ${registry.tools.length} tools validated, .gitignore, delegation, state template, OpenSpec preset parity, and Markdown links covered`);
