import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import vm from 'node:vm';
import { build } from 'esbuild';

let tmpDir;
let coreFnText;

const FAKE_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0 Safari/537.36';
const FAKE_PLATFORM = 'Windows';

const baseStorage = () => ({
  config: {
    enable: true,
    seed: { browser: 123, global: 456 },
    fp: {
      navigator: {
        clientHints: { type: 1, value: {
          ua: { userAgent: FAKE_UA, appVersion: FAKE_UA, platform: 'Win32' },
          uaData: {
            arch: 'x86', bitness: '64', mobile: false, model: '', platform: FAKE_PLATFORM,
            platformVersion: '19.0.0', formFactors: ['Desktop'], uaFullVersion: '130.0.6723.99',
            versions: [{ brand: 'Chromium', version: '130.0.6723.99' }],
          },
        } },
        languages: { type: 0 }, hardwareConcurrency: { type: 0 }, deviceMemory: { type: 0 },
      },
      screen: { size: { type: 0 }, depth: { type: 0 } },
      normal: { gpuInfo: { type: 0 } },
      other: { timezone: { type: 0 }, canvas: { type: 0 }, audio: { type: 0 }, webgl: { type: 0 }, webrtc: { type: 0 }, font: { type: 0 }, webgpu: { type: 0 }, domRect: { type: 0 }, serviceWorker: { type: 0 } },
    },
    prefs: { logLevel: 'NONE' },
  },
  policies: { whitelist: [], blacklist: [], isBlacklistMode: false, sites: {} },
});

function makeNav() {
  const proto = {
    get userAgent() { return 'REAL_UA'; },
    get appVersion() { return 'REAL_UA'; },
    get platform() { return 'Win32'; },
    get userAgentData() {
      return {
        brands: [{ brand: 'Chromium', version: '140' }],
        mobile: false,
        platform: 'Linux',
        getHighEntropyValues: () => Promise.resolve({ platform: 'Linux', architecture: 'arm' }),
      };
    },
    get languages() { return ['en-US']; },
    get language() { return 'en-US'; },
    get hardwareConcurrency() { return 8; },
    get deviceMemory() { return 8; },
  };
  return { navigator: Object.create(proto), proto };
}

function makeMainSandbox(WorkerImpl) {
  const { navigator } = makeNav();
  const createdUrls = [];
  let nextId = 1;
  class FakeBlob {
    constructor(parts) { this.__parts = parts; }
    textSync() { return this.__parts.map(p => String(p)).join(''); }
  }
  const sandbox = {
    console,
    URL: Object.assign(function (u, b) { return new URL(u, b); }, {
      createObjectURL: (b) => {
        const u = `blob:https://example.com/${nextId++}`;
        createdUrls.push({ url: u, blob: b });
        return u;
      },
    }),
    Blob: FakeBlob,
    MutationObserver: class { observe() {} disconnect() {} },
    Node: function () {}, Element: function () {}, Document: function () {}, ShadowRoot: function () {},
    ServiceWorkerContainer: function () {},
    navigator,
    location: { href: 'https://example.com/page/index.html', hostname: 'example.com', origin: 'https://example.com' },
    document: {
      documentElement: {},
      baseURI: 'https://example.com/page/index.html',
      getElementsByTagName: () => [],
    },
    addEventListener() {}, removeEventListener() {}, postMessage() {}, setTimeout, clearTimeout,
    Worker: WorkerImpl, SharedWorker: WorkerImpl,
  };
  for (const k of ['Node', 'Element', 'Document', 'ShadowRoot']) {
    sandbox[k].prototype.appendChild = (n) => n;
  }
  sandbox.ServiceWorkerContainer.prototype.register = async () => ({});
  sandbox.top = sandbox.window = sandbox.self = sandbox.globalThis = sandbox;
  return { sandbox, createdUrls };
}

function runInMainWindow(WorkerImpl) {
  const { sandbox, createdUrls } = makeMainSandbox(WorkerImpl);
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`(${coreFnText})({ fun: ${coreFnText}, storage: ${JSON.stringify(baseStorage())} });`, ctx);
  return { ctx, sandbox, createdUrls };
}

function runBootstrapInWorker(code, workerBlobUrl) {
  const { navigator, proto } = makeNav();
  const loadedUrls = [];
  const sandbox = {
    console, URL, Blob, Promise, Symbol, Object, Reflect, Array, Number, Math, String, Boolean, JSON, Error, WeakSet, Map, Set,
    navigator,
    WorkerNavigator: { prototype: proto },
    importScripts: (...u) => { loadedUrls.push(...u); },
    postMessage() {},
    location: { href: workerBlobUrl },
    setTimeout,
  };
  sandbox.self = sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx);
  return { navigator, loadedUrls, run: (s) => vm.runInContext(s, ctx) };
}

before(async () => {
  tmpDir = await mkdtemp(join(tmpdir(), 'myfp-worker-'));
  const out = join(tmpDir, 'core.js');
  await build({
    entryPoints: [resolve('src/core/index.ts')],
    bundle: true,
    format: 'iife',
    globalName: '__coreBundle',
    platform: 'browser',
    outfile: out,
    define: { __LOG_PREFIX_FILE_PATH__: '"test"' },
  });
  const { readFile } = await import('node:fs/promises');
  const bundled = await readFile(out, 'utf8');
  coreFnText = `function coreInject(_args) {\n${bundled}\n;(${bundled} && void 0)}\n`;
  // src/core/index.ts 是立即执行的顶层脚本, 直接包成函数体即可
  coreFnText = `function coreInject(_args) {\n${bundled}\n}`;
});

after(async () => {
  if (tmpDir) await rm(tmpDir, { recursive: true, force: true });
});

test('普通路径 Worker (new Worker("./js/w.js")) 注入引导后, Worker 内读取伪装 ClientHints 且相对 importScripts 正常', () => {
  let constructedUrl;
  const { ctx, createdUrls } = runInMainWindow(function (url) { constructedUrl = url; });
  vm.runInContext(`new Worker('./js/w.js')`, ctx);

  assert.ok(constructedUrl.startsWith('blob:'), `应替换为 blob 引导脚本, 实际: ${constructedUrl}`);
  const code = createdUrls.find(c => c.url === constructedUrl).blob.textSync();
  assert.ok(code.includes('importScripts("https://example.com/page/js/w.js")'), '应按 document.baseURI 解析原脚本绝对地址');

  const w = runBootstrapInWorker(code, constructedUrl);
  assert.deepEqual(w.loadedUrls, ['https://example.com/page/js/w.js']);
  assert.equal(w.navigator.userAgent, FAKE_UA, 'Worker 内 navigator.userAgent 应为伪装值');
  assert.equal(w.navigator.userAgentData.platform, FAKE_PLATFORM, 'Worker 内 userAgentData.platform 应为伪装值');

  w.run(`importScripts('./sub.js')`);
  assert.equal(w.loadedUrls[1], 'https://example.com/page/js/sub.js', 'Worker 内相对 importScripts 应按原脚本 URL 解析');
});

test('Worker 构造被 CSP 拦截 blob: 时回退原始 URL 且不抛异常', () => {
  let fallbackUrl;
  const { ctx } = runInMainWindow(function (u) {
    if (String(u).startsWith('blob:')) throw new Error('Refused to create worker (CSP)');
    fallbackUrl = u;
  });
  assert.doesNotThrow(() => vm.runInContext(`new Worker('/js/w.js')`, ctx));
  assert.equal(fallbackUrl, '/js/w.js');
});
