import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

/**
 * 直接打包并测试真实源码模块(src/utils/site-config.ts), 不复制被测逻辑。
 * 输出到系统临时目录, 测试结束后清理。
 */
let tmpDir;
let mod;

before(async () => {
  tmpDir = await mkdtemp(join(tmpdir(), 'myfp-site-config-'));
  const out = join(tmpDir, 'site-config.mjs');
  await build({
    entryPoints: [resolve('src/utils/site-config.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: out,
    define: { __LOG_PREFIX_FILE_PATH__: '"test"' },
  });
  mod = await import(pathToFileURL(out).href);
});

after(async () => {
  if (tmpDir) await rm(tmpDir, { recursive: true, force: true });
});

test('matchSiteDomain: 精确匹配、最长父域与子域边界', async () => {
  const { matchSiteDomain } = mod;
  const sites = { 'example.com': { enable: true }, 'a.example.com': { enable: true }, 'other.org': { enable: true } };
  assert.equal(matchSiteDomain(sites, 'example.com'), 'example.com');
  assert.equal(matchSiteDomain(sites, 'a.example.com'), 'a.example.com');
  assert.equal(matchSiteDomain(sites, 'b.a.example.com'), 'a.example.com');
  assert.equal(matchSiteDomain(sites, 'sub.example.com'), 'example.com');
  assert.equal(matchSiteDomain(sites, 'notexample.com'), undefined);
  assert.equal(matchSiteDomain(sites, 'example.org'), undefined);
});

test('isValidRuleDomain: 拒绝原型污染键与非法域名', async () => {
  const { isValidRuleDomain } = mod;
  assert.equal(isValidRuleDomain('__proto__'), false);
  assert.equal(isValidRuleDomain('constructor'), false);
  assert.equal(isValidRuleDomain('prototype'), false);
  assert.equal(isValidRuleDomain(''), false);
  assert.equal(isValidRuleDomain('example.com'), true);
  assert.equal(isValidRuleDomain('sub.example.com'), true);
});

test('mergeSiteFp: HookMode 整体替换, follow 不覆盖, 不修改原对象', async () => {
  const { mergeSiteFp } = mod;
  const globalFp = {
    navigator: { clientHints: { type: 1, value: { ua: 'global' } }, languages: { type: 5 } },
    other: { timezone: { type: 1, value: { zone: 'UTC' } }, canvas: { type: 2 } },
  };
  const siteFp = {
    navigator: { clientHints: { type: 8 } }, // follow -> 保留全局 value
  };
  const merged = mergeSiteFp(globalFp, siteFp);
  assert.deepEqual(merged.navigator.clientHints, { type: 1, value: { ua: 'global' } });
  assert.deepEqual(merged.navigator.languages, { type: 5 });
  assert.deepEqual(merged.other.canvas, { type: 2 });
  assert.deepEqual(globalFp.navigator.clientHints, { type: 1, value: { ua: 'global' } });
});

test('mergeSiteFp: default(系统值) 显式覆盖全局 value', async () => {
  const { mergeSiteFp } = mod;
  const globalFp = { navigator: { clientHints: { type: 1, value: { ua: 'global' } } } };
  const merged = mergeSiteFp(globalFp, { navigator: { clientHints: { type: 0 } } });
  assert.deepEqual(merged.navigator.clientHints, { type: 0 });
});

test('mergeSiteFp: 忽略 __proto__/constructor/prototype 键, 不污染原型', async () => {
  const { mergeSiteFp } = mod;
  const malicious = JSON.parse('{"__proto__": {"polluted": true}, "constructor": {"x": 1}, "navigator": {"languages": {"type": 1, "value": ["en"]}}}');
  const merged = mergeSiteFp({}, malicious);
  assert.equal({}.polluted, undefined);
  assert.equal(({}).x, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(merged, '__proto__'), false);
  assert.deepEqual(merged.navigator.languages, { type: 1, value: ['en'] });
});

test('stripSiteFollow: 剔除 follow 与空组, 保留 default', async () => {
  const { stripSiteFollow } = mod;
  const cleaned = stripSiteFollow({
    navigator: { languages: { type: 1, value: ['ja-JP'] }, hardwareConcurrency: { type: 8 } },
    other: { timezone: { type: 0 }, canvas: { type: 4 } },
    screen: { size: { type: 8 }, depth: { type: 8 } },
  });
  assert.deepEqual(cleaned, {
    navigator: { languages: { type: 1, value: ['ja-JP'] } },
    other: { timezone: { type: 0 }, canvas: { type: 4 } },
  });
  assert.deepEqual(stripSiteFollow({ navigator: { languages: { type: 8 } } }), {});
});

test('isSiteOverride: 黑名单一直生效, 白名单仅在目标 host 未被排除时生效, 空 fp/禁用不生效', async () => {
  const { isSiteOverride, shouldHookHost } = mod;
  const ps = {
    isBlacklistMode: false,
    whitelist: ['excluded.com'],
    blacklist: [],
    sites: {
      'sub.excluded.com': { enable: true, fp: { other: { canvas: { type: 1 } } } },
      'open.com': { enable: true, fp: { other: { canvas: { type: 1 } } } },
      'off.com': { enable: false, fp: { other: { canvas: { type: 1 } } } },
      'empty.com': { enable: true },
    },
  };
  assert.equal(isSiteOverride(ps, 'sub.excluded.com'), false);
  assert.equal(isSiteOverride(ps, 'open.com'), true);
  assert.equal(isSiteOverride(ps, 'off.com'), false);
  assert.equal(isSiteOverride(ps, 'empty.com'), false);

  // shouldHookHost 用 frame 自身的 host: 跨源 iframe 不被顶层域名规则误命中
  assert.equal(shouldHookHost(ps, 'sub.excluded.com'), false);
  assert.equal(shouldHookHost(ps, 'sub.open.com'), true);

  const bps = { isBlacklistMode: true, whitelist: [], blacklist: ['listed.com'], sites: ps.sites };
  assert.equal(isSiteOverride(bps, 'sub.open.com'), true);
  assert.equal(shouldHookHost(bps, 'sub.open.com'), true);   // 名单外但命中生效的自定义规则
  assert.equal(shouldHookHost(bps, 'listed.com'), true);
  assert.equal(shouldHookHost(bps, 'unrelated.net'), false);
});

test('sanitizeSites: 过滤非法域名/非法 fp 并剥离 __proto__, 保留合法 enable/fp', async () => {
  const { sanitizeSites } = mod;
  const input = JSON.parse('{"__proto__": {"x": 1}, "ok.com": {"enable": true, "fp": {"other": {"canvas": {"type": 1}}}}, "bad.com": {"enable": true, "fp": "nope"}}');
  const res = sanitizeSites(input);
  assert.deepEqual(Object.keys(res), ['ok.com']);
  assert.equal(res['ok.com'].enable, true);
  assert.deepEqual(res['ok.com'].fp, { other: { canvas: { type: 1 } } });
});

test('parseDomainList & getSiteDomains: 多分隔符解析、去重与旧数据兼容', async () => {
  const { parseDomainList, getSiteDomains } = mod;
  assert.deepEqual(parseDomainList('a.com, b.org；c.net\nd.io、e.com'), ['a.com', 'b.org', 'c.net', 'd.io', 'e.com']);
  assert.deepEqual(parseDomainList(' a.com , a.com，'), ['a.com']);
  assert.deepEqual(getSiteDomains({ enable: true }, 'old.com'), ['old.com']);
  assert.deepEqual(getSiteDomains({ enable: true, domains: ['x.com', 'y.com'] }, 'x.com'), ['x.com', 'y.com']);
});

test('matchSiteDomain: 多域名规则命中与最长后缀优先', async () => {
  const { matchSiteDomain } = mod;
  const sites = {
    'a.com': { enable: true, domains: ['a.com', 'b.org'] },
    'sub.b.org': { enable: true },
  };
  assert.equal(matchSiteDomain(sites, 'b.org'), 'a.com');
  assert.equal(matchSiteDomain(sites, 'cdn.b.org'), 'a.com');
  assert.equal(matchSiteDomain(sites, 'sub.b.org'), 'sub.b.org');
  assert.equal(matchSiteDomain(sites, 'deep.sub.b.org'), 'sub.b.org');
  assert.equal(matchSiteDomain(sites, 'notb.org'), undefined);
});

test('sanitizeSites: 保留合法的 domains 数组并去重剔除非法项', async () => {
  const { sanitizeSites } = mod;
  const res = sanitizeSites({
    'a.com': { enable: true, domains: ['b.org', 'b.org', '__proto__', 'a.com'], fp: { other: { canvas: { type: 1 } } } },
    'old.com': { enable: true },
  });
  assert.deepEqual(res['a.com'].domains, ['b.org', 'a.com']);
  assert.equal(res['old.com'].domains, undefined);
});
