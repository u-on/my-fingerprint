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

test('导航请求(main_frame/sub_frame)用 requestDomains 匹配, 覆盖无 initiator 首屏与外站跳转', async () => {
  // 注入/黑名单模式: 白名单里放别的站, 当前站走全局 requestDomains
  globalThis.__testStorageCtx = {
    storage: {
      config: baseConfig(),
      policies: { isBlacklistMode: true, whitelist: [], blacklist: ['target.com'], sites: {
        'custom.com': { enable: true, fp: { navigator: { clientHints: { type: 1, value: {
          ua: { userAgent: 'CustomUA' },
          uaData: { versions: [{ brand: 'Chrome', version: '136' }], arch: 'x86', bitness: '64', platform: 'Windows', platformVersion: '10', mobile: false, model: '', formFactors: [], uaFullVersion: '136.0.0.1' },
        } } } } },
      } },
    },
  };
  chromeMock.sessionRules = [];
  chromeMock.updates = [];
  await reRequestHeader({});

  const rules = chromeMock.sessionRules;
  const navTarget = rules.find(r => r.condition.requestDomains?.includes('target.com'));
  assert.ok(navTarget, '黑名单 target.com 应有 requestDomains 导航规则');
  assert.deepEqual(navTarget.condition.resourceTypes, ['main_frame', 'sub_frame']);
  assert.equal(navTarget.action.requestHeaders.find(h => h.header === 'User-Agent')?.value, 'GlobalUA');

  const navCustom = rules.find(r => r.priority === 2 && r.condition.requestDomains?.includes('custom.com'));
  assert.ok(navCustom, '站点 custom.com 应有 priority=2 的 requestDomains 导航规则');
  assert.equal(navCustom.action.requestHeaders.find(h => h.header === 'User-Agent')?.value, 'CustomUA');

  const subCustom = rules.find(r => r.priority === 2 && r.condition.initiatorDomains?.includes('custom.com'));
  assert.ok(subCustom && !subCustom.condition.resourceTypes?.includes('main_frame'), '子资源规则不应覆盖 main_frame');
});

test('高熵 Client Hints 头只 remove 不 set, 仅 set 低熵三件套与 UA', async () => {
  globalThis.__testStorageCtx = {
    storage: {
      config: baseConfig(),
      policies: { isBlacklistMode: false, whitelist: [], blacklist: [], sites: {} },
    },
  };
  chromeMock.sessionRules = [];
  await reRequestHeader({});

  const globalRule = chromeMock.sessionRules.find(r => r.id === 1);
  const headers = globalRule.action.requestHeaders;
  const byName = Object.fromEntries(headers.map(h => [h.header, h]));

  assert.equal(byName['User-Agent'].operation, 'set');
  assert.equal(byName['Sec-Ch-Ua'].value, '"Chrome";v="136"');
  assert.equal(byName['Sec-Ch-Ua-Mobile'].value, '?0');
  assert.equal(byName['Sec-Ch-Ua-Platform'].value, '"Windows"');

  for (const h of ['Sec-Ch-Ua-Arch', 'Sec-Ch-Ua-Bitness', 'Sec-Ch-Ua-Platform-Version', 'Sec-Ch-Ua-Model',
    'Sec-Ch-Ua-Form-Factors', 'Sec-Ch-Ua-Full-Version', 'Sec-Ch-Ua-Full-Version-List', 'Sec-Ch-Ua-WoW64']) {
    assert.equal(byName[h]?.operation, 'remove', `${h} 应显式 remove 而非 set`);
  }
});

test('client-hints 预设: brand/GREASE/平台字段与 UA 一致且符合规范', async () => {
  const { readFile } = await import('node:fs/promises');
  const data = JSON.parse(await readFile('public/settings/client-hints.json', 'utf8'));
  const GREASE_CHARS = [" ", "(", ":", "-", ".", "/", ")", ";", "=", "?", "_"];
  const GREASE_VERSIONS = ['8', '99', '24'];
  const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];

  for (const p of data.chromium) {
    const { ua, uaData } = p;
    const isEdge = ua.userAgent.includes('Edg/');
    assert.ok(isEdge || uaData.versions.some(v => v.brand === 'Google Chrome'), `${p.key}: UA 无 Edg 则 brands 不应出现 Edge`);

    // 用 fullVersionList 的版本和主版本号验证 GREASE 与顺序
    const major = Number(ua.userAgent.match(/Chrome\/(\d+)\./)?.[1]);
    const full = uaData.uaFullVersion;
    assert.equal(full.split('.')[0], String(major), `${p.key}: uaFullVersion 主版本应与 UA Chrome/ 一致`);
    for (const v of uaData.versions) {
      if (v.brand !== 'Chromium' && v.brand !== 'Google Chrome') {
        assert.equal(v.version, `${GREASE_VERSIONS[major % 3]}.0.0.0`, `${p.key}: GREASE 完整版本错误`);
      }
    }
    const expectedGrease = `Not${GREASE_CHARS[major % GREASE_CHARS.length]}A${GREASE_CHARS[(major + 1) % GREASE_CHARS.length]}Brand`;
    const gEntry = uaData.versions.find(v => v.brand === expectedGrease);
    assert.ok(gEntry, `${p.key}: 应包含按主版本 ${major} 派生的 GREASE 品牌 ${expectedGrease}`);
    assert.equal(gEntry.version, `${GREASE_VERSIONS[major % 3]}.0.0.0`, `${p.key}: GREASE 版本应按主版本派生`);
    // 品牌列表顺序应与 ShuffleBrandList(major) 一致
    const expectedOrder = [
      { brand: expectedGrease, version: `${GREASE_VERSIONS[major % 3]}.0.0.0` },
      { brand: 'Chromium', version: full },
      { brand: 'Google Chrome', version: full },
    ];
    const perm = ORDERS[major % 6];
    const shuffled = new Array(3);
    expectedOrder.forEach((item, i) => { shuffled[perm[i]] = item; });
    assert.deepEqual(uaData.versions, shuffled, `${p.key}: 品牌顺序应与 Chromium ShuffleBrandList 一致`);

    if (uaData.platform === 'Linux') assert.equal(uaData.platformVersion, '', `${p.key}: Linux platformVersion 必须为空`);
    if (uaData.platform === 'Android') {
      assert.equal(uaData.arch, '', `${p.key}: Android 手机 arch 应为空串`);
      assert.equal(uaData.bitness, '', `${p.key}: Android 手机 bitness 应为空串`);
      assert.equal(uaData.mobile, true);
      assert.match(uaData.platformVersion, /^\d+\.\d+\.\d+$/, `${p.key}: Android platformVersion 应为三段`);
    }
  }
});

test('多域名共用一条规则: DNR initiatorDomains/requestDomains 使用域名数组', async () => {
  globalThis.__testStorageCtx = {
    storage: {
      config: baseConfig(),
      policies: { isBlacklistMode: false, whitelist: [], blacklist: [], sites: {
        'a.com': { enable: true, domains: ['a.com', 'b.org'], fp: { navigator: {
          clientHints: { type: 1, value: {
            ua: { userAgent: 'GroupUA' },
            uaData: { versions: [{ brand: 'Chrome', version: '136' }], arch: 'x86', bitness: '64', platform: 'Windows', platformVersion: '19.0.0', mobile: false, model: '', formFactors: [], uaFullVersion: 'public-ip-test' },
          } },
          languages: { type: 1, value: ['ja-JP'] },
        } } },
      } },
    },
  };
  chromeMock.sessionRules = [];
  await reRequestHeader({});

  const siteRules = chromeMock.sessionRules.filter(r => r.priority === 2);
  assert.equal(siteRules.length, 2, '一组多域名规则只生成 1 条子资源 + 1 条导航规则');
  assert.deepEqual(siteRules[0].condition.initiatorDomains, ['a.com', 'b.org']);
  assert.deepEqual(siteRules[1].condition.requestDomains, ['a.com', 'b.org']);
  assert.equal(siteRules[1].action.requestHeaders.find(h => h.header === 'User-Agent')?.value, 'GroupUA');

  const globalNav = chromeMock.sessionRules.find(r => r.id === 2);
  assert.deepEqual(globalNav.condition.excludedRequestDomains.sort(), ['a.com', 'b.org']);
});
