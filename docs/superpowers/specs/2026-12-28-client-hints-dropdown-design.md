# ClientHints 字段下拉化设计

日期:2026-12-28
状态:已确认

## 目标

`src/popup/config/special/client-hints.tsx` 中 ClientHints 自定义值的枚举类字段由纯 `Input` 改为 antd `AutoComplete`(下拉选择规范值 + 自由输入),并在选择 platform 时跨块联动填充推荐值。

## 改动范围

- `src/popup/config/special/client-hints.tsx`(主要改动)
- 新建 `src/popup/config/special/client-hints-constants.ts`(静态规范常量与联动表)
- 不改:`client-hints.json`、`ClientHintsInfo` 数据结构、background / content 逻辑、现有测试断言(除非 UI 改动导致测试选择器失效)。

## 字段处理

### 换 AutoComplete(下拉 + 自由输入)

| 字段 | 所在块 | 选项来源 |
|---|---|---|
| `uaData.platform` | UserAgentData | 静态规范表 ∪ 预设去重 |
| `uaData.arch` | UserAgentData | 静态({x86, arm}) ∪ 预设去重 |
| `uaData.bitness` | UserAgentData | 静态({32, 64}) ∪ 预设去重 |
| `uaData.formFactors` | UserAgentData | 静态({Desktop, Mobile, Tablet, Automotive, XR, EInk, Watch}) ∪ 预设去重 |
| `uaData.platformVersion` | UserAgentData | 预设去重 |
| `uaData.uaFullVersion` | UserAgentData | 预设去重 |
| `ua.platform`(navigator.platform) | UserAgent | 静态({Win32, MacIntel, Linux x86_64, Linux armv8l, Linux aarch64, Android}) ∪ 预设去重 |

### 保留纯 Input

`ua.userAgent`、`ua.appVersion`、`uaData.model`、`versions`(TextArea)。

## 静态常量(client-hints-constants.ts)

- `UA_DATA_PLATFORMS = ['Windows', 'macOS', 'Linux', 'Chrome OS', 'Android']`
- `ARCHS = ['x86', 'arm']`
- `BITNESSES = ['32', '64']`
- `FORM_FACTORS = ['Desktop', 'Mobile', 'Tablet', 'Automotive', 'XR', 'EInk', 'Watch']`
- `NAVIGATOR_PLATFORMS = ['Win32', 'MacIntel', 'Linux x86_64', 'Linux armv8l', 'Linux aarch64', 'Android']`

预设去重:父组件已有 `localPreset`(13 个 Chrome 预设),透传到 `UserAgentView` / `UserAgentDataView`,各字段取预设中出现的非空值去重,与静态表合并(静态表在前,预set 去重值追加在后,再整体去重)。

## 跨块联动

静态联动表 `PLATFORM_LINKAGE`:

```
uaData.platform → {
  arch, bitness, platformVersion 推荐初值, formFactors, navigatorPlatform
}
```

例:

| platform | arch | bitness | platformVersion | formFactors | navigatorPlatform |
|---|---|---|---|---|---|
| Windows | x86 | 64 | 19.0.0 | Desktop | Win32 |
| macOS | x86 | 64 | 15.0.0 | Desktop | MacIntel |
| Linux | x86 | 64 | 6.5.0 | Desktop | Linux x86_64 |
| Android | arm | —(不动) | 15.0.0 | Mobile | Linux armv8l |
| Chrome OS | x86 | 64 | 16.0.0 | Desktop | Linux x86_64 |

规则:

1. **触发时机**:仅当用户在 `uaData.platform` 的 AutoComplete 中**点选了选项**时触发;自由键入不触发。
2. **覆盖规则**:仅填充"未改字段"——当前值等于原始默认值(raw)或为空的字段才写入推荐值;用户手动改过(值 ≠ raw 且非空)的字段不动。
3. **联动范围**:跨块——同时检查 UserAgent 块的 `ua.platform`。

## 数据流

现有不变:AutoComplete `onSelect`/`onChange` 写入 `value.uaData.xxx` → `value.key = undefined` → `update()` → `useHookMode` 上下文持久化。仅新增联动时对多个字段一次性赋值后再 `update()`(单次更新,避免中间态触发多次渲染持久化)。

## 错误处理

无新增错误路径。选项列表为空时 AutoComplete 退化为普通输入框行为。

## 验证

1. `tsc --noEmit`(或项目现有 typecheck 脚本)
2. 现有测试全部通过
3. 手动:弹窗中确认下拉出现、点选写入、自由输入生效、platform 点选后未改字段被填充、已改字段不动

## 非目标

- 不做 userAgent 字符串整体校验/生成器
- 不做 brands(versions)的格式化编辑器
- 不修改预置数据文件
