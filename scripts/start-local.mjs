// Local demo stack. This file must run before any npm packages are installed.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const env = process.env;
const flags = new Set(process.argv.slice(2));
const children = new Set();
const log = message => console.log('[audit] ' + message);

function run(command, args, { quiet = false } = {}) {
  const result = spawnSync(command, args, { stdio: quiet ? 'ignore' : 'inherit' });
  if (result.error) {
    if (result.error.code === 'ENOENT') throw new Error('Install ' + command + ' and check your PATH.');
    throw result.error;
  }
  if (result.status !== 0 && !quiet) throw new Error(args.join(' ') + ' failed.');
  return result.status === 0;
}

const compose = (...args) => run('docker', ['compose', ...args]);
const npm = (...args) => run(process.execPath, [env.npm_execpath, ...args]);

async function checkPort(port) {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', () => reject(new Error('Port ' + port + ' is unavailable. Stop the existing process first.')));
    server.listen(port, () => server.close(resolve));
  });
}

function install() {
  const hash = createHash('sha256').update(process.version + process.platform + process.arch);
  for (const file of ['package-lock.json', 'package.json', 'apps/api/package.json', 'apps/web/package.json']) {
    hash.update(readFileSync(file));
  }
  const key = hash.digest('hex');
  const stamp = 'node_modules/.audit-local-install';
  if (!flags.has('--reinstall') && existsSync(stamp) && readFileSync(stamp, 'utf8') === key) return;
  log('Installing locked dependencies…');
  npm('ci', '--include=dev', '--no-audit', '--no-fund');
  writeFileSync(stamp, key);
}

async function prepareDatabase() {
  npm('run', 'db:generate');
  npm('run', 'db:migrate');
  const apiRequire = createRequire(join(root, 'apps/api/package.json'));
  const { PrismaClient } = apiRequire('@prisma/client');
  const db = new PrismaClient();
  let existing;
  try {
    existing = await db.organization.findFirst({ select: { id: true } });
  } finally {
    await db.$disconnect();
  }
  if (existing) log('Existing organization found. Skipping demo seed.');
  else npm('run', 'db:seed');
}

function prepareModels() {
  if (flags.has('--skip-models')) return;
  const exec = ['exec', '-T', 'ollama', 'ollama'];
  for (const model of new Set([env.OLLAMA_EMBED_MODEL, env.OLLAMA_CHAT_MODEL])) {
    if (!model || model.startsWith('-')) throw new Error('Check the model names in .env.');
    if (run('docker', ['compose', ...exec, 'show', model], { quiet: true })) continue;
    log('Downloading ' + model + '…');
    compose(...exec, 'pull', model);
  }
}

async function waitFor(url, healthy = response => response.ok) {
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (await healthy(response)) return;
    } catch { /* The service may still be starting. */ }
    await sleep(1000);
  }
  throw new Error('Timed out waiting for ' + url);
}

function stop(code) {
  if (process.exitCode !== undefined) return;
  process.exitCode = code;
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => {
    for (const child of children) child.kill('SIGKILL');
    process.exit(code);
  }, 6000).unref();
  if (children.size) log('Stopping the API and web app. To stop infrastructure, run npm run infra:down.');
  if (!children.size) process.exit(code);
}

function launch(name, cwd, args) {
  const child = spawn(process.execPath, args, { cwd, stdio: 'inherit' });
  children.add(child);
  child.once('error', error => console.error(error.message));
  child.once('close', (code, signal) => {
    children.delete(child);
    if (process.exitCode === undefined) {
      log(name + ' stopped (' + (signal ?? code) + ').');
      stop(signal === 'SIGINT' ? 0 : 1);
    }
    if (!children.size) process.exit(process.exitCode);
  });
}

async function main() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 12)) {
    throw new Error(`Node.js 22.12 or later is required. Found ${process.version}. With nvm, run "nvm install 22" and "nvm use 22", then retry npm start.`);
  }
  process.chdir(root);
  if (!env.npm_execpath || [...flags].some(flag => !['--skip-models', '--reinstall'].includes(flag))) {
    throw new Error('Usage: npm start [-- --skip-models --reinstall]');
  }
  if (!existsSync('.env')) {
    copyFileSync('.env.example', '.env', constants.COPYFILE_EXCL);
    log('Created .env from the local example.');
  }
  process.loadEnvFile('.env');
  const db = new URL(env.DATABASE_URL);
  if (env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(db.hostname)
      || (db.port || '5432') !== '5432' || db.pathname !== '/' + env.POSTGRES_DB
      || [...db.searchParams.keys()].some(key => key !== 'schema') || (db.searchParams.get('schema') || 'public') !== 'public') {
    throw new Error('Use the local Compose database and development settings from .env.example.');
  }
  if (env.API_PORT !== '3000' || env.WEB_ORIGIN !== 'http://localhost:5173') {
    throw new Error('The local web proxy and demo login require API_PORT=3000 and WEB_ORIGIN=http://localhost:5173.');
  }
  await Promise.all([checkPort(3000), checkPort(5173)]);
  run('docker', ['compose', 'version']);
  if (!run('docker', ['info'], { quiet: true })) throw new Error('Start Docker Desktop or the Docker daemon first.');
  install();
  log('Starting infrastructure. The first run may take several minutes.');
  try {
    compose('up', '-d', '--wait', '--wait-timeout', '360');
  } catch (error) {
    log('Inspect docker compose ps and docker compose logs --tail=80 for unhealthy services.');
    throw error;
  }
  await waitFor(env.KEYCLOAK_URL + '/realms/' + env.KEYCLOAK_REALM + '/.well-known/openid-configuration');
  await prepareDatabase();
  prepareModels();
  npm('run', 'build', '--workspace=apps/api');
  const webRequire = createRequire(join(root, 'apps/web/package.json'));
  const vite = join(dirname(webRequire.resolve('vite/package.json')), 'bin/vite.js');
  process.once('SIGINT', () => stop(0));
  process.once('SIGTERM', () => stop(0));
  launch('API', 'apps/api', ['dist/main.js']);
  await waitFor('http://localhost:3000/api/v1/ready', async response => {
    if (!response.ok) return false;
    const { status, dependencies } = await response.json();
    if (status !== 'ready') return false;
    const missing = Object.keys(dependencies).filter(key => !dependencies[key]);
    if (missing.length) log('Unavailable integrations: ' + missing.join(', '));
    return true;
  });
  launch('Web', 'apps/web', [vite, '--host', 'localhost', '--port', '5173', '--strictPort']);
  await waitFor('http://localhost:5173');
  log('Open http://localhost:5173   |   API docs http://localhost:3000/api/docs');
  log('Press Ctrl+C to stop the API and web app.');
}

main().catch(error => {
  console.error('[audit] ' + error.message);
  stop(1);
});
