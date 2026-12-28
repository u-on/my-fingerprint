/** UA-CH 规范枚举值(静态部分) */
export const UA_DATA_PLATFORMS = ['Windows', 'macOS', 'Linux', 'Chrome OS', 'Android']
export const ARCHS = ['x86', 'arm']
export const BITNESSES = ['32', '64']
export const FORM_FACTORS = ['Desktop', 'Mobile', 'Tablet', 'Automotive', 'XR', 'EInk', 'Watch']
export const NAVIGATOR_PLATFORMS = ['Win32', 'MacIntel', 'Linux x86_64', 'Linux armv8l', 'Linux aarch64', 'Android']

/**
 * platform 点选联动推荐值
 * ponytail: 静态推断表, platformVersion 为代表性初值, 用户可自行改
 */
export const PLATFORM_LINKAGE: Record<string, {
  arch: string
  bitness: string | null
  platformVersion: string
  formFactors: string
  navigatorPlatform: string
}> = {
  'Windows': { arch: 'x86', bitness: '64', platformVersion: '19.0.0', formFactors: 'Desktop', navigatorPlatform: 'Win32' },
  'macOS': { arch: 'x86', bitness: '64', platformVersion: '15.0.0', formFactors: 'Desktop', navigatorPlatform: 'MacIntel' },
  'Linux': { arch: 'x86', bitness: '64', platformVersion: '6.5.0', formFactors: 'Desktop', navigatorPlatform: 'Linux x86_64' },
  'Android': { arch: 'arm', bitness: null, platformVersion: '15.0.0', formFactors: 'Mobile', navigatorPlatform: 'Linux armv8l' },
  'Chrome OS': { arch: 'x86', bitness: '64', platformVersion: '16.0.0', formFactors: 'Desktop', navigatorPlatform: 'Linux x86_64' },
}

/** 静态表在前, 预设去重值追加, 整体去重 */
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
 * 联动填充: 仅覆盖"未改字段"(当前值 === raw 原始默认值 或为空)
 * 返回新对象, 不修改入参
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
