#!/usr/bin/env node
// Checks that an app using the built @nanostores/angular package works with
// different Angular and nanostores versions.
//
// For each target it creates a fresh app outside the repo, installs exactly
// the versions below plus the packed library, builds it with the Angular CLI,
// renders it in headless Chrome and compares the rendered text.
//
// Indirect dependencies are resolved fresh on every run, so installs skip
// install scripts and only use versions published at least a day ago.
//
//   node compat/run.mjs                 # all targets
//   node compat/run.mjs angular-17      # only targets whose name contains this
//   KEEP=1 node compat/run.mjs          # keep the temporary apps
//   CHROME_BIN=/path/to/chrome node compat/run.mjs

import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

// One app setup to check. `angular` is the version of the framework packages,
// `cli` the version of @angular/cli and of the package with the build tools.
// `zoneless` needs Angular 20 or newer (provideZonelessChangeDetection).
function target({
  angular,
  cli,
  typescript,
  zoneJs,
  nanostores,
  rxjs = '7.8.2',
  tslib = '2.9.1',
  zoneless = false,
  buildPackage = '@angular/build',
}) {
  const major = angular.split('.')[0];
  return {
    name: `angular-${major}-nanostores-${nanostores}${zoneless ? '-zoneless' : ''}`,
    zoneless,
    builder: `${buildPackage}:application`,
    dependencies: {
      '@angular/common': angular,
      '@angular/compiler': angular,
      '@angular/core': angular,
      '@angular/platform-browser': angular,
      nanostores,
      rxjs,
      tslib,
      ...(zoneless ? {} : { 'zone.js': zoneJs }),
    },
    devDependencies: {
      [buildPackage]: cli,
      '@angular/cli': cli,
      '@angular/compiler-cli': angular,
      typescript,
    },
  };
}

const TARGETS = [
  // Lowest versions the library's peerDependencies allow.
  target({
    angular: '17.0.0',
    cli: '17.0.0',
    buildPackage: '@angular-devkit/build-angular',
    typescript: '5.2.2',
    zoneJs: '0.14.2',
    nanostores: '1.0.1',
    rxjs: '7.8.1',
    tslib: '2.6.2',
  }),
  // Latest release of each later major, with zone.js as their `ng new` creates.
  target({ angular: '18.2.14', cli: '18.2.21', typescript: '5.5.4', zoneJs: '0.14.10', nanostores: '1.5.5' }),
  target({ angular: '19.2.25', cli: '19.2.27', typescript: '5.8.3', zoneJs: '0.15.1', nanostores: '1.5.5' }),
  target({ angular: '20.3.36', cli: '20.3.43', typescript: '5.9.3', zoneJs: '0.15.1', nanostores: '1.5.5' }),
  // From Angular 21, `ng new` creates zoneless apps; zone.js apps are still common.
  ...[false, true].map(zoneless =>
    target({ angular: '21.2.27', cli: '21.2.32', typescript: '5.9.3', zoneJs: '0.16.3', nanostores: '1.5.5', zoneless }),
  ),
  ...[false, true].map(zoneless =>
    target({ angular: '22.3.2', cli: '22.3.0', typescript: '6.0.3', zoneJs: '0.16.3', nanostores: '1.5.5', zoneless }),
  ),
];

// Text every element with an id must have once the app has settled.
// null means the element must not be in the page.
const EXPECTED = {
  counter: '2',
  doubled: '4',
  user: 'Updated',
  post: '2: Post 2',
  signal: 'User name is Updated',
  temp: null,
  'temp-unmounted': 'true',
  error: null,
};

// Releases younger than this are not installed, like pnpm's minimumReleaseAge.
const MINIMUM_RELEASE_AGE_MS = 24 * 60 * 60 * 1000;

const root = resolve(fileURLToPath(import.meta.url), '../..');
const appSource = join(root, 'compat/app');

function run(command, args, cwd) {
  execFileSync(command, args, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, NG_CLI_ANALYTICS: 'false' },
    maxBuffer: 64 * 1024 * 1024,
  });
}

function findChrome() {
  const candidates = [
    process.env.CHROME_BIN,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  const chrome = candidates.find(path => path && existsSync(path));
  if (!chrome) throw new Error('Chrome not found. Set CHROME_BIN to its path.');
  return chrome;
}

async function packLibrary(workDir) {
  run(join(root, 'node_modules/.bin/ng'), ['build', '@nanostores-angular'], root);
  run('npm', ['pack', join(root, 'dist/@nanostores/angular'), '--pack-destination', workDir], root);
  const tarball = (await readdir(workDir)).find(file => file.endsWith('.tgz'));
  return join(workDir, tarball);
}

async function createApp(target, tarball, appDir) {
  await cp(appSource, appDir, { recursive: true });
  const pkg = {
    name: `compat-${target.name}`,
    private: true,
    dependencies: { ...target.dependencies, '@nanostores/angular': `file:${tarball}` },
    devDependencies: target.devDependencies,
  };
  const angularJson = {
    version: 1,
    cli: { analytics: false },
    projects: {
      app: {
        projectType: 'application',
        root: '',
        sourceRoot: 'src',
        architect: {
          build: {
            builder: target.builder,
            options: {
              outputPath: 'dist',
              index: 'src/index.html',
              browser: 'src/main.ts',
              polyfills: target.zoneless ? [] : ['zone.js'],
              tsConfig: 'tsconfig.json',
            },
            configurations: {
              production: { optimization: true, outputHashing: 'none' },
            },
          },
        },
      },
    },
  };
  const tsconfig = {
    compilerOptions: {
      strict: true,
      target: 'ES2022',
      module: 'ES2022',
      moduleResolution: 'bundler',
      lib: ['ES2022', 'dom'],
      skipLibCheck: true,
    },
    files: ['src/main.ts'],
    angularCompilerOptions: { strictTemplates: true },
  };
  await writeFile(join(appDir, 'package.json'), JSON.stringify(pkg, null, 2));
  await writeFile(join(appDir, 'angular.json'), JSON.stringify(angularJson, null, 2));
  await writeFile(join(appDir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2));
  if (target.zoneless) {
    await writeFile(
      join(appDir, 'src/change-detection.ts'),
      "import { provideZonelessChangeDetection } from '@angular/core';\n\n" +
        'export const changeDetectionProviders = [provideZonelessChangeDetection()];\n',
    );
  }
}

async function serve(dir) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = join(dir, path === '/' ? 'index.html' : path);
    try {
      const body = await readFile(file.startsWith(dir) ? file : join(dir, 'index.html'));
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return server;
}

function renderPage(chrome, url) {
  const args = ['--headless=new', '--disable-gpu', '--virtual-time-budget=5000', '--dump-dom', url];
  if (process.env.CI) args.unshift('--no-sandbox');
  return new Promise((done, fail) => {
    const child = spawn(chrome, args, { stdio: ['ignore', 'pipe', 'ignore'] });
    let html = '';
    child.stdout.on('data', chunk => (html += chunk));
    child.on('error', fail);
    child.on('close', () => done(html));
  });
}

function checkPage(html) {
  const found = {};
  for (const [, id, text] of html.matchAll(/<\w+ id="([\w-]+)"[^>]*>([^<]*)</g)) {
    found[id] = text.trim();
  }
  if (!html.includes('<app-root')) return ['app-root is missing from the page'];
  return Object.entries(EXPECTED).flatMap(([id, expected]) => {
    const actual = found[id] ?? null;
    if (actual === expected) return [];
    return [`#${id}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`];
  });
}

async function checkTarget(target, tarball, chrome, workDir) {
  const appDir = join(workDir, target.name);
  await createApp(target, tarball, appDir);
  const before = new Date(Date.now() - MINIMUM_RELEASE_AGE_MS).toISOString();
  run(
    'npm',
    ['install', '--no-audit', '--no-fund', '--no-package-lock', '--ignore-scripts', `--before=${before}`],
    appDir,
  );
  const installed = name =>
    JSON.parse(execFileSync('node', ['-p', `JSON.stringify(require('${name}/package.json').version)`], { cwd: appDir }));
  const versions = `Angular ${installed('@angular/core')}, nanostores ${installed('nanostores')}`;
  run(join(appDir, 'node_modules/.bin/ng'), ['build', '--configuration', 'production'], appDir);
  const browserDir = join(appDir, 'dist/browser');
  const server = await serve(existsSync(browserDir) ? browserDir : join(appDir, 'dist'));
  try {
    const html = await renderPage(chrome, `http://127.0.0.1:${server.address().port}/`);
    return { versions, problems: checkPage(html) };
  } finally {
    server.close();
  }
}

const filter = process.argv[2] ?? '';
const targets = TARGETS.filter(target => target.name.includes(filter));
if (targets.length === 0) {
  console.error(`No target matches "${filter}". Targets: ${TARGETS.map(t => t.name).join(', ')}`);
  process.exit(1);
}

const chrome = findChrome();
const workDir = await mkdtemp(join(tmpdir(), 'nanostores-angular-compat-'));
let failed = false;
try {
  console.log('Building and packing @nanostores/angular');
  const tarball = await packLibrary(workDir);
  for (const target of targets) {
    process.stdout.write(`${target.name}: `);
    try {
      const { versions, problems } = await checkTarget(target, tarball, chrome, workDir);
      if (problems.length === 0) {
        console.log(`ok (${versions})`);
      } else {
        failed = true;
        console.log(`FAILED (${versions})`);
        for (const problem of problems) console.log(`  ${problem}`);
      }
    } catch (error) {
      failed = true;
      console.log('FAILED');
      const output = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim() || error.stack;
      console.log(output.split('\n').slice(-40).map(line => `  ${line}`).join('\n'));
    }
  }
} finally {
  if (process.env.KEEP || failed) {
    console.log(`Apps kept in ${workDir}`);
  } else {
    await rm(workDir, { recursive: true, force: true });
  }
}
process.exit(failed ? 1 : 0);
