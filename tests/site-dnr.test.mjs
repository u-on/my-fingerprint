import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

let tmpDir;
let reRequestHeader;

const chromeMock = {
  sessionRules: [],
  updates: [],
  declarativeNetRequest: {
    ResourceType: { main_frame: 'main_frame', xmlhttprequest: 'xmlhttprequest' },
    getSessionRules: async () => chromeMock.sessionRules,
    updateSessionRules: async ({ addRules = [], removeRuleIds = [] }) => {
      chromeMock.updates.push({ addRules, removeRuleIds });
      chromeMock.sessionRules = chromeMock.sessionRules.filter(r => !removeRuleIds.includes(r.id));
      chromeMock.sessionRules.push(...addRules);
    },
  },
};

globalThis.chrome = chromeMock;

before(async () => {
  tmpDir = await mkdtemp(join(tmpdir(), 'myfp-dnr-'));
  const out = join(tmpDir, 'request.mjs');
  await build({
    entryPoints: ['src/background/request.ts'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: out,
    define: { __LOG_PREFIX_FILE_PATH__: '"test"' },
    plugins: [{
      name: 'stub-storage',
      setup(b) {
        b.onResolve({ filter: /^\.\/storage$/ }, () => ({ path: 'storage-stub', namespace: 'test' }));
        b.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
          contents: 'export const getLocalStorage = async () => globalThis.__testStorageCtx;',
        }));
      },
    }],
  });
  ({ reRequestHeader } = await import(pathToFileURL(out).href));
});

after(async () => {
  if (tmpDir) await rm(tmpDir, { recursive: true, force: true });
});

const baseConfig = () => ({
  enable: true,
  fp: {
    navigator: {
      clientHints: { type: 1, value: {
        ua: { userAgent: 'GlobalUA' },
        uaData: { versions: [{ brand: 'Chrome', version: '136' }], arch: 'x86', bitness: '64', platform: 'Windows', platformVersion: '10', mobile: false, model: '', formFactors: [], uaFullVersion: '136.0.0.0' },
      } },
      languages: { type: 1, value: ['en-US'] },
    },
  },
});

test('站点 clientHints 设 follow/default 时不泄漏真实 UA: follow 沿用全局, default 规则显式移除 UA 头', async () => {
  const config = baseConfig();
  // follow(8) 不应盖掉全局 clientHints
  globalThis.__testStorageCtx = {
    storage: {
      config,
      policies: { isBlacklistMode: false, whitelist: [], blacklist: [], sites: {
        'follow.com': { enable: true, fp: { navigator: { clientHints: { type: 8 }, languages: { type: 1, value: ['ja-JP'] } } } },
        'def.com': { enable: true, fp: { navigator: { clientHints: { type: 0 } } } },
      } },
    },
  };
  chromeMock.sessionRules = [];
  chromeMock.updates = [];
  await reRequestHeader({});

  const siteRules = chromeMock.sessionRules.filter(r => r.id >= 100);
  const followRule = siteRules.find(r => r.condition.initiatorDomains?.includes('follow.com'));
  const defRule = siteRules.find(r => r.condition.initiatorDomains?.includes('def.com'));

  assert.ok(followRule, 'follow.com 应有站点规则(语言覆盖继承全局)');
  const followUa = followRule.action.requestHeaders.find(h => h.header === 'User-Agent');
  assert.equal(followUa?.value, 'GlobalUA');

  assert.ok(defRule, 'def.com 显式 default 应有规则');
  const defUa = defRule.action.requestHeaders.find(h => h.header === 'User-Agent');
  assert.ok(defUa && (defUa.operation === 'remove' || !defUa.value || defUa.value !== 'GlobalUA'), 'def.com 不应沿用全局自定义 UA');
});
