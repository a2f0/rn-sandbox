import assert from 'node:assert/strict';
import {
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function managedSkillNames() {
  const manifest = JSON.parse(
    readFileSync(join(repoRoot, '.agent-tool-skills.json'), 'utf8'),
  );
  return new Set(
    Object.keys(manifest.files)
      .map((file) => file.match(/^\.(?:agents|claude)\/skills\/([^/]+)\//)?.[1])
      .filter(Boolean),
  );
}

function repoOwnedSkillNames(rootDir, managed) {
  return readdirSync(rootDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !managed.has(entry.name))
    .map((entry) => entry.name)
    .sort();
}

function collectSkillFiles(dir, baseDir = dir, excludeTopLevel = new Set()) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (dir === baseDir && excludeTopLevel.has(entry.name)) {
      continue;
    }
    const fullPath = join(dir, entry.name);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      files.push(...collectSkillFiles(fullPath, baseDir, excludeTopLevel));
    } else {
      assert.ok(stats.isFile(), `Expected regular file at ${fullPath}`);
      files.push(relative(baseDir, fullPath).split('\\').join('/'));
    }
  }
  return files.sort();
}

test('repo-owned skills match byte-for-byte across .agents and .claude', () => {
  const managed = managedSkillNames();
  const agentsSkillsRoot = join(repoRoot, '.agents/skills');
  const claudeSkillsRoot = join(repoRoot, '.claude/skills');

  const agentsOwned = repoOwnedSkillNames(agentsSkillsRoot, managed);
  const claudeOwned = repoOwnedSkillNames(claudeSkillsRoot, managed);
  assert.deepEqual(claudeOwned, agentsOwned);
  assert.ok(agentsOwned.includes('rn-upgrade-executor'));

  for (const skill of agentsOwned) {
    const agentsDir = join(agentsSkillsRoot, skill);
    const claudeDir = join(claudeSkillsRoot, skill);

    // agents/openai.yaml is Codex metadata under .agents/skills only.
    const agentsFiles = collectSkillFiles(
      agentsDir,
      agentsDir,
      new Set(['agents']),
    );
    const claudeFiles = collectSkillFiles(claudeDir);
    assert.deepEqual(
      claudeFiles,
      agentsFiles,
      `File list mismatch for repo-owned skill ${skill}`,
    );
    assert.ok(agentsFiles.includes('SKILL.md'));
    if (skill === 'rn-upgrade-executor') {
      assert.ok(
        agentsFiles.some((file) => file.startsWith('references/')),
        `Expected references/ files for ${skill}`,
      );
    }

    for (const relPath of agentsFiles) {
      const agentsFile = join(agentsDir, relPath);
      const claudeFile = join(claudeDir, relPath);
      if (lstatSync(claudeFile).isSymbolicLink()) {
        assert.equal(
          realpathSync(claudeFile),
          realpathSync(agentsFile),
          `Symlink ${claudeFile} must resolve to ${agentsFile}`,
        );
      }
      assert.equal(
        Buffer.compare(readFileSync(agentsFile), readFileSync(claudeFile)),
        0,
        `Content mismatch for ${skill}/${relPath}`,
      );
    }
  }
});
