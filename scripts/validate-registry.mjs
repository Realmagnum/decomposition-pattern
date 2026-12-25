#!/usr/bin/env node
/**
 * Verify platforms/registry.json, .gitignore coverage, delegation files, and .agents/ links.
 */
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { loadRegistry, platformRootDir } from './generate-platform-skills.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const registry = loadRegistry(root);
const gitignore = readFileSync(join(root, '.gitignore'), 'utf8');

const errors = [];
const seenIds = new Set();

for (const tool of registry.tools) {
  if (seenIds.has(tool.id)) {
    errors.push(`Duplicate tool ID: ${tool.id}`);
  }
  seenIds.add(tool.id);

  if (tool.skillsDir === '.agents/skills') {
    if (!gitignore.includes('.agents/skills/')) {
      errors.push(`.agents/skills/ missing from .gitignore (${tool.id})`);
    }
  } else if (tool.skillsDir.startsWith('.github/')) {
    if (!gitignore.includes('.github/skills/')) {
      errors.push(`.github/skills/ missing from .gitignore (${tool.id})`);
    }
  } else {
    const dir = `${platformRootDir(tool.skillsDir)}/`;
    if (!gitignore.includes(dir)) {
      errors.push(`${dir} missing from .gitignore (${tool.id})`);
    }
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
  if (seenIds.has(retired.id)) {
    errors.push(`Retired tool "${retired.id}" must not be in tools[]`);
  }
}

for (const [alias, target] of Object.entries(registry.aliases || {})) {
  if (!seenIds.has(target)) {
    errors.push(`Alias "${alias}" points to unknown tool "${target}"`);
  }
}

if (errors.length > 0) {
  console.error('Registry validation failed:\n');
  errors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}

console.log(`OK: ${registry.tools.length} tools validated, .gitignore and delegation modes covered`);
