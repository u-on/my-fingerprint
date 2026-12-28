import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

/**
 * 直接打包并测试真实源码模块(src/popup/config/special/client-hints-constants.ts), 不复制被测逻辑。
 * 输出到系统临时目录, 测试结束后清理。
 */
let tmpDir;
let mod;

before(async () => {
  tmpDir = await mkdtemp(join(tmpdir(), 'myfp-ch-linkage-'));
  const out = join(tmpDir, 'client-hints-constants.mjs');
  await build({
    entryPoints: [resolve('src/popup/config/special/client-hints-constants.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: out,
  });
  mod = await import(pathToFileURL(out).href);
});

after(async () => {
  await rm(tmpDir, { recursive: true, force: true });
});

test('mergeOptions 静态表在前、预设去重值追加、整体去重', () => {
  const presets = [
    { arch: 'x86' }, { arch: 'arm' }, { arch: 'arm' }, { arch: 'x' },
  ];
  assert.deepEqual(
    mod.mergeOptions(['x86', 'arm'], presets, (p) => p.arch),
    ['x86', 'arm', 'x']
  );
});

test('applyLinkage 仅填充未改(=raw 或空)字段, 不修改入参', () => {
  const raw = { arch: 'x86', bitness: '64', platformVersion: '1.0.0' };
  const data = { arch: 'arm', bitness: '', platformVersion: '1.0.0' };
  const link = { arch: 'x86', bitness: '64', platformVersion: '13.0.0' };
  const result = mod.applyLinkage(data, raw, link);
  assert.deepEqual(result, {
    arch: 'arm',            // 用户改过, 不动
    bitness: '64',           // 空字段, 填充
    platformVersion: '13.0.0', // =raw, 填充
  });
  // 不修改入参
  assert.equal(data.arch, 'arm');
  assert.equal(data.platformVersion, '1.0.0');
});

test('applyLinkage 跳过 link 中为 null 的推荐值', () => {
  const raw = { bitness: '64' };
  const data = { bitness: '64' };
  assert.deepEqual(
    mod.applyLinkage(data, raw, { bitness: null }),
    { bitness: '64' }
  );
});

test('PLATFORM_LINKAGE 覆盖全部 UA_DATA_PLATFORMS', () => {
  for (const p of mod.UA_DATA_PLATFORMS) {
    assert.ok(mod.PLATFORM_LINKAGE[p], `missing linkage for ${p}`);
    assert.ok(typeof mod.PLATFORM_LINKAGE[p].navigatorPlatform === 'string');
  }
});
