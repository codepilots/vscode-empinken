#!/usr/bin/env node
// Builds the VSIX and publishes it as a GitHub release tagged v<version>.
// Usage: npm run release [-- --dry-run]
const { execFileSync, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dryRun = process.argv.includes('--dry-run');
const { name, version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const tag = `v${version}`;
const vsix = path.join('dist', `${name}-${version}.vsix`);

function output(command, args) {
  return execFileSync(command, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function succeeds(command, args) {
  try {
    output(command, args);
    return true;
  } catch {
    return false;
  }
}

function fail(message) {
  console.error(`Release aborted: ${message}`);
  process.exit(1);
}

if (!succeeds('gh', ['auth', 'status'])) {
  fail('GitHub CLI is not installed or not signed in. Run "gh auth login".');
}
if (output('git', ['status', '--porcelain'])) {
  fail('commit or stash your changes first.');
}
const branch = output('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
if (branch !== 'main') {
  fail(`releases must be made from main (current branch: ${branch}).`);
}
output('git', ['fetch', '--quiet', '--tags', 'origin']);
const head = output('git', ['rev-parse', 'HEAD']);
if (head !== output('git', ['rev-parse', 'origin/main'])) {
  fail('local main must match origin/main. Pull or push first.');
}
if (succeeds('git', ['rev-parse', '--verify', '--quiet', `refs/tags/${tag}`]) || succeeds('gh', ['release', 'view', tag])) {
  fail(`${tag} already exists. Update "version" in package.json.`);
}

execSync('npm run test:unit', { cwd: root, stdio: 'inherit' });
execSync('npm run package', { cwd: root, stdio: 'inherit' });
if (!fs.existsSync(path.join(root, vsix))) {
  fail(`${vsix} was not created.`);
}

if (dryRun) {
  console.log(`Dry run: would create GitHub release ${tag} at ${head.slice(0, 7)} with ${vsix}.`);
} else {
  execFileSync('gh', [
    'release', 'create', tag, vsix,
    '--target', head,
    '--title', `Empinken ${tag}`,
    '--generate-notes'
  ], { cwd: root, stdio: 'inherit' });
  output('git', ['fetch', '--quiet', '--tags', 'origin']);
  console.log(`Released ${tag}.`);
}
