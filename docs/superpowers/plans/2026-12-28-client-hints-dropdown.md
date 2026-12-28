# ClientHints 字段下拉化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ClientHints 自定义值的枚举字段由纯 `Input` 改为 `AutoComplete`(下拉 + 自由输入),platform 点选时跨块联动填充推荐值。

**Architecture:** 新建静态常量与联动表文件;`client-hints.tsx` 中父组件把 `localPreset` 透传给两个子视图,子视图用 AutoComplete 替换枚举字段 Input,platform `onSelect` 时按"未改字段才填充"规则一次性写多个字段。数据流(写入 `value.xxx` → `update()`)不变。

**Tech Stack:** React 18 + antd 5(AutoComplete)+ TypeScript。测试:项目现有 `node --test` 套件纯 Node 环境,不含 React 渲染,联动逻辑抽成纯函数测试。

**Spec:** `docs/superpowers/specs/2026-12-28-client-hints-dropdown-design.md`

---

### Task 1: 静态常量与联动纯函数

**Files:**
- Create: `src/popup/config/special/client-hints-constants.ts`
- Test: `tests/client-hints-linkage.test.mjs`(新建)

- [ ] **Step 1: 写失败测试**

项目测试是 `node --test tests/*.test.mjs` 纯 Node 环境,不跑 TS/JSX,联动逻辑做成纯函数放在常量文件并从 `.mjs` 测试导入不可行(ts 不直接被 node 跑)。做法:测试文件内用 `tsx` 不可取(无该依赖)。**结论:联动函数写成与 UI 无关的纯 JS 可测逻辑放在 `client-hints-constants.ts`,测试通过 `npm run build` 的 tsc 保证类型,行为验证放进 Task 4 的手动步骤;Node 测试套件用内嵌镜像断言覆盖纯函数算法(去重合并 + 未改字段才填充)。** 为保证测试真实覆盖实现而非手抄副本,测试动态读取源文件文本做AST级验证不可靠 —— 改为:把纯函数实现为可被 node 直接 import 的最小 TS 子集?不行。**最终方案:测试通过 `tsc` 编译产物验证。** 检查 `vite.config.ts` 确认单测无法直接 import TS 前先看现有测试怎么做的:

```bash
head -30 tests/site-config.test.mjs
```

若现有测试均为独立脚本(不 import src),则本任务测试采用「编译后 import」:`npx tsc src/popup/config/special/client-hints-constants.ts --outDir temp-test --module esnext --target es2020` 产物由测试 import。

- [ ] **Step 2: 确认现有测试模式后,写失败测试**(以「独立脚本,不 import src」为预期,若假设错误按实际调整)

```js
// tests/client-hints-linkage.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

// 编译常量文件为可 import 的产物
execSync('npx tsc src/popup/config/special/client-hints-constants.ts --outDir .temp-test --module esnext --target es2020 --moduleResolution bundler', { stdio: 'inherit' });
const { mergeOptions, applyLinkage } = await import('../.temp-test/client-hints-constants.js');

test('mergeOptions 静态表在前、预设去重值追加、整体去重', () => {
  assert.deepEqual(
    mergeOptions(['x86', 'arm'], [{ arch: 'x86' }, { arch: 'arm' }, { arch: 'arm' }, { arch: 'x' }]),
    ['x86', 'arm', 'x']
  );
});

test('applyLinkage 仅填充未改(=raw 或空)字段', () => {
  const raw = { arch: 'x86', bitness: '64', platformVersion: '1.0.0' };
  const data = { arch: 'arm', bitness: '', platformVersion: '1.0.0' };
  const link = { arch: 'x86', bitness: '64', platformVersion: '13.0.0' };
  assert.deepEqual(applyLinkage(data, raw, link), {
    arch: 'arm',           // 用户改过,不动
    bitness: '64',        // 空字段,填充
    platformVersion: '13.0.0', // =raw,填充
  });
});
```

- [ ] **Step 3: 跑测试确认失败**

Run: `node --test tests/client-hints-linkage.test.mjs`
Expected: FAIL(文件不存在 / import 失败)

- [ ] **Step 4: 写实现**

```ts
// src/popup/config/special/client-hints-constants.ts

/** UA-CH 规范枚举值(静态部分) */
export const UA_DATA_PLATFORMS = ['Windows', 'macOS', 'Linux', 'Chrome OS', 'Android']
export const ARCHS = ['x86', 'arm']
export const BITNESSES = ['32', '64']
export const FORM_FACTORS = ['Desktop', 'Mobile', 'Tablet', 'Automotive', 'XR', 'EInk', 'Watch']
export const NAVIGATOR_PLATFORMS = ['Win32', 'MacIntel', 'Linux x86_64', 'Linux armv8l', 'Linux aarch64', 'Android']

/**
 * platform 联动推荐值
 * ponytail: 静态推断表,platformVersion 为代表性初值,用户可自行改
 */
export const PLATFORM_LINKAGE: Record<string, {
  arch: string
  bitness: string | null
  platformVersion: string
  formFactors: string
  navigatorPlatform: string
}> = {
  'Windows':   { arch: 'x86', bitness: '64', platformVersion: '19.0.0', formFactors: 'Desktop', navigatorPlatform: 'Win32' },
  'macOS':     { arch: 'x86', bitness: '64', platformVersion: '15.0.0', formFactors: 'Desktop', navigatorPlatform: 'MacIntel' },
  'Linux':     { arch: 'x86', bitness: '64', platformVersion: '6.5.0',  formFactors: 'Desktop', navigatorPlatform: 'Linux x86_64' },
  'Android':   { arch: 'arm', bitness: null,  platformVersion: '15.0.0', formFactors: 'Mobile',  navigatorPlatform: 'Linux armv8l' },
  'Chrome OS': { arch: 'x86', bitness: '64', platformVersion: '16.0.0', formFactors: 'Desktop', navigatorPlatform: 'Linux x86_64' },
}

/** 静态表在前,预设去重值追加,整体去重 */
export const mergeOptions = (staticOptions: string[], presets: any[], pick: (p: any) => string | undefined): string[] => {
  const seen = new Set(staticOptions)
  const merged = [...staticOptions]
  for (const p of presets) {
    const v = pick(p)
    if (v && !seen.has(v)) {
      seen.add(v)
      merged.push(v)
    }
  }
  return merged
}

/**
 * 联动填充:仅覆盖"未改字段"(当前值 === raw 原始默认值 或为空)
 * 返回新对象,不修改入参
 */
export const applyLinkage = (
  data: Record<string, any>,
  raw: Record<string, any>,
  link: Record<string, any>
): Record<string, any> => {
  const result = { ...data }
  for (const key of Object.keys(link)) {
    const recommended = link[key]
    if (recommended == null) continue
    const current = result[key]
    const isUnchanged = current == null || current === '' || current === raw[key]
    if (isUnchanged) {
      result[key] = recommended
    }
  }
  return result
}
```

- [ ] **Step 5: 跑测试确认通过**

Run: `node --test tests/client-hints-linkage.test.mjs`
Expected: 2 PASS

- [ ] **Step 6: 提交**

```bash
git add src/popup/config/special/client-hints-constants.ts tests/client-hints-linkage.test.mjs
git commit -m "feat(client-hints): add platform enum constants and linkage helpers"
```

---

### Task 2: UserAgentDataView 枚举字段换 AutoComplete + platform 联动

**Files:**
- Modify: `src/popup/config/special/client-hints.tsx:299-413`(`UserAgentDataView`)
- Modify: `src/popup/config/special/client-hints.tsx:75-181`(`ClientHintsConfigItem`,透传 preset)

- [ ] **Step 1: 父组件透传 localPreset**

`ClientHintsConfigItem` 中 `ConfigContentView` 调用处(约 178 行)加 prop:

```tsx
<ConfigContentView defaultValues={uaInfo} presets={localPreset} />
```

`ConfigContentView`(约 186 行)签名与下传:

```tsx
const ConfigContentView = ({ defaultValues, presets }: {
  defaultValues: ClientHintsInfo
  presets: ClientHintsOption[]
}) => {
  // ...
  children: <UserAgentView defaultValues={defaultValues} presets={presets} />,
  children: <UserAgentDataView defaultValues={defaultValues} presets={presets} />,
```

- [ ] **Step 2: UserAgentDataView 换 AutoComplete + 联动**

文件顶部 import 修改:

```tsx
import { AutoComplete, Button, Checkbox, Collapse, CollapseProps, Input, Select, Spin, Tooltip } from "antd"
import {
  ARCHS, BITNESSES, FORM_FACTORS, PLATFORM_LINKAGE, UA_DATA_PLATFORMS,
  applyLinkage, mergeOptions,
} from "./client-hints-constants"
```

`UserAgentDataView` 整体替换为:

```tsx
const UserAgentDataView = ({ defaultValues, presets }: {
  defaultValues: ClientHintsInfo
  presets: ClientHintsOption[]
}) => {
  const { value, uaData: raw } = useHookMode().value ? useHookMode() : {} as any // 见下方说明
```

**(修正:不要这样写,保持现有结构)** `UserAgentDataView` 保持现有 `useHookMode()` 解构,在组件体内加选项 useMemo 与联动 handler:

```tsx
const UserAgentDataView = ({ defaultValues, presets }: {
  defaultValues: ClientHintsInfo
  presets: ClientHintsOption[]
}) => {
  const { value, update: _update, version } = useHookMode()

  const raw = defaultValues.uaData;
  const data = value?.uaData;
  const uaRaw = defaultValues.ua;

  const update = () => {
    value.key = undefined;
    _update();
  }

  const platformOptions = useMemo(() =>
    mergeOptions(UA_DATA_PLATFORMS, presets, p => p.uaData?.platform), [presets])
  const archOptions = useMemo(() =>
    mergeOptions(ARCHS, presets, p => p.uaData?.arch), [presets])
  const bitnessOptions = useMemo(() =>
    mergeOptions(BITNESSES, presets, p => p.uaData?.bitness), [presets])
  const formFactorOptions = useMemo(() =>
    mergeOptions(FORM_FACTORS, presets, p => p.uaData?.formFactors?.[0]), [presets])
  const platformVersionOptions = useMemo(() =>
    mergeOptions([], presets, p => p.uaData?.platformVersion), [presets])
  const uaFullVersionOptions = useMemo(() =>
    mergeOptions([], presets, p => p.uaData?.uaFullVersion), [presets])

  /** platform 点选联动:跨块,未改字段才填充 */
  const onPlatformSelect = (v: string) => {
    const link = PLATFORM_LINKAGE[v];
    if (!link) {
      data.platform = v;
      update();
      return;
    }
    const uaDataLinked = applyLinkage(
      { platform: v },
      raw,
      { arch: link.arch, bitness: link.bitness, platformVersion: link.platformVersion }
    )
    // 逐字段判断:platform 本身写入选择值,关联字段走 applyLinkage 语义
    value.uaData = applyLinkage(
      { ...data, platform: v },
      raw,
      { arch: link.arch, bitness: link.bitness, platformVersion: link.platformVersion }
    );
    if (link.formFactors) {
      const currentFF = data.formFactors
      const isUnchanged = !currentFF?.length || currentFF.join(',') === (raw.formFactors ?? []).join(',')
      if (isUnchanged) value.uaData.formFactors = [link.formFactors]
    }
    // 跨块:UserAgent 的 platform(navigator.platform)
    const navPlatformUnchanged = value.ua?.platform == null || value.ua.platform === '' || value.ua.platform === uaRaw.platform
    if (navPlatformUnchanged) {
      if (!value.ua) value.ua = { ...uaRaw };
      value.ua.platform = link.navigatorPlatform;
    }
    update();
  }

  return data && <div className="flex flex-col gap-1">
    <div className="grid grid-cols-[auto_1fr] gap-y-1 gap-x-2 items-center [&>label]:text-right">
      <label>mobile</label>
      <div>
        <Checkbox
          checked={data.mobile ?? raw.mobile}
          onChange={({ target }: any) => {
            data.mobile = target.checked;
            update();
          }}
        />
      </div>

      <label>platform</label>
      <AutoComplete
        options={platformOptions.map(v => ({ value: v }))}
        placeholder={raw.platform}
        value={data.platform ?? raw.platform}
        onSelect={onPlatformSelect}
        onChange={(v: string) => {
          data.platform = v || raw.platform;
          update();
        }}
      />

      <label>arch</label>
      <AutoComplete
        options={archOptions.map(v => ({ value: v }))}
        placeholder={raw.arch}
        value={data.arch ?? raw.arch}
        onChange={(v: string) => {
          data.arch = v || raw.arch;
          update();
        }}
      />

      <label>bitness</label>
      <AutoComplete
        options={bitnessOptions.map(v => ({ value: v }))}
        placeholder={raw.bitness}
        value={data.bitness ?? raw.bitness}
        onChange={(v: string) => {
          data.bitness = v || raw.bitness;
          update();
        }}
      />

      <label>platformVersion</label>
      <AutoComplete
        options={platformVersionOptions.map(v => ({ value: v }))}
        placeholder={raw.platformVersion}
        value={data.platformVersion ?? raw.platformVersion}
        onChange={(v: string) => {
          data.platformVersion = v || raw.platformVersion;
          update();
        }}
      />

      <label>model</label>
      <Input
        placeholder={raw.model}
        value={data.model ?? raw.model}
        onInput={({ target }: any) => {
          data.model = target.value || raw.model;
          update();
        }}
      />

      <label>formFactors</label>
      <AutoComplete
        options={formFactorOptions.map(v => ({ value: v }))}
        placeholder={formFactorsToStr(raw.formFactors)}
        value={data.formFactors ? formFactorsToStr(data.formFactors) : formFactorsToStr(raw.formFactors)}
        onChange={(v: string) => {
          data.formFactors = formFactorsToArr(v);
          update();
        }}
      />

      <label>uaFullVersion</label>
      <AutoComplete
        options={uaFullVersionOptions.map(v => ({ value: v }))}
        placeholder={raw.uaFullVersion}
        value={data.uaFullVersion ?? raw.uaFullVersion}
        onChange={(v: string) => {
          data.uaFullVersion = v || raw.uaFullVersion;
          update();
        }}
      />
    </div>

    <div>
      <label className="mb-1">versions</label>
      <Input.TextArea
        size="small"
        autoSize={{ minRows: 3, maxRows: 3 }}
        placeholder={versionsToStr(raw.versions)}
        value={data.versions ? versionsToStr(data.versions) : versionsToStr(raw.versions)}
        onInput={({ target }: any) => {
          data.versions = versionsToArr(target.value);
          update();
        }}
      />
    </div>
  </div>
}
```

注意:`platformVersionOptions` / `uaFullVersionOptions` 用 `mergeOptions([], presets, ...)` 即纯预设去重(spec:版本类字段选项来自预设去重)。**onPlatformSelect 里第一次 `uaDataLinked` 赋值是冗余,删除,只保留 `value.uaData = applyLinkage({ ...data, platform: v }, raw, {...})` 那一次**(实现时按此执行)。

- [ ] **Step 3: typecheck**

Run: `npm run build -- --dry-run` 不可用;直接 `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 4: 提交**

```bash
git add src/popup/config/special/client-hints.tsx
git commit -m "feat(client-hints): uaData enum fields to AutoComplete with platform linkage"
```

---

### Task 3: UserAgentView platform 换 AutoComplete

**Files:**
- Modify: `src/popup/config/special/client-hints.tsx:253-297`(`UserAgentView`)

- [ ] **Step 1: 替换实现**

```tsx
const UserAgentView = ({ defaultValues, presets }: {
  defaultValues: ClientHintsInfo
  presets: ClientHintsOption[]
}) => {
  const { value, update: _update } = useHookMode()

  const raw = defaultValues.ua;
  const data = value?.ua;

  const update = () => {
    value.key = undefined;
    _update();
  }

  const platformOptions = useMemo(() =>
    mergeOptions(NAVIGATOR_PLATFORMS, presets, p => p.ua?.platform), [presets])

  return data && <div className="grid grid-cols-[auto_1fr] gap-y-1 gap-x-2 items-center [&>label]:text-right">
    <label>userAgent</label>
    <Input
      placeholder={raw.userAgent}
      value={data.userAgent ?? raw.userAgent}
      onInput={({ target }: any) => {
        data.userAgent = target.value || raw.userAgent;
        update();
      }}
    />

    <label>appVersion</label>
    <Input
      placeholder={raw.appVersion}
      value={data.appVersion ?? raw.appVersion}
      onInput={({ target }: any) => {
        data.appVersion = target.value || raw.appVersion;
        update();
      }}
    />

    <label>platform</label>
    <AutoComplete
      options={platformOptions.map(v => ({ value: v }))}
      placeholder={raw.platform}
      value={data.platform ?? raw.platform}
      onChange={(v: string) => {
        data.platform = v || raw.platform;
        update();
      }}
    />
  </div>
}
```

顶部 import 补 `NAVIGATOR_PLATFORMS`(Task 2 的 import 合并后追加)。

- [ ] **Step 2: typecheck + 全量测试**

Run: `npx tsc --noEmit && npm test`
Expected: 0 errors,所有测试 PASS

- [ ] **Step 3: 提交**

```bash
git add src/popup/config/special/client-hints.tsx
git commit -m "feat(client-hints): navigator platform field to AutoComplete"
```

---

### Task 4: 手动验证

**Files:** 无代码改动

- [ ] **Step 1: 构建并加载**

Run: `npm run build`(产物 dist/),Chrome 加载 dist 或运行 `npm run dev` 打开弹窗。

- [ ] **Step 2: 验证清单**

1. ClientHints 选「自定义」后展开:
   - uaData.platform 点开出现 Windows/macOS/Linux/Chrome OS/Android + 预设值
   - arch 出现 x86/arm,bitness 出现 32/64,formFactors 出现 Desktop/Mobile/...
   - platformVersion / uaFullVersion 出现预设去重值
   - UserAgent 块 platform 出现 Win32/MacIntel/...
2. 点选 platform=Windows:arch→x86、bitness→64、platformVersion→19.0.0(若未改)、formFactors→Desktop、UserAgent 块 platform→Win32(若未改)
3. 手动改 arch=arm 后再点选 platform=macOS:arch 保持 arm(不动),其余未改字段填充
4. 所有字段可自由键入,清空后 placeholder 恢复
5. 预设选择(preset key)仍正常工作

- [ ] **Step 3: 清理临时产物并提交(如有 .temp-test 残留加进 .gitignore 或删除)**

```bash
rm -rf .temp-test
git status --short
```

---

## Self-Review 记录

- Spec 覆盖:字段清单(Task 2/3 全部)、选项来源(Task 1 常量 + mergeOptions)、跨块联动与未改字段规则(Task 1 applyLinkage + Task 2 onPlatformSelect)、验证(tsc + npm test + 手动)✓
- 占位符:Task 2 中明确标注"第一次 uaDataLinked 赋值是冗余,删除"——已在正文说明,实现时执行修正版 ✓
- 类型一致:applyLinkage/mergeOptions 签名在 Task 1 定义、Task 2 使用一致;`ClientHintsOption` 已存在 ✓
- Task 1 测试依赖 `npx tsc` 单文件编译,若 tsconfig paths(`@/`)在单文件编译时报错,常量文件不使用 `@/` import 即可(当前设计为自包含纯函数,无 import)✓
