import { HookType } from '@/types/enum'

/**
 * 所有参数是否是默认模式(含 follow 跟随全局)
 * @example !isDefault([...]) // 至少一个元素是非默认值
 */
export const isDefaultMode = (mode?: HookMode | HookMode[]) => {
  if (!mode) return true
  const isDefaultOne = (m: HookMode) => m.type === HookType.default || (m.type as number) === HookType.follow
  if (Array.isArray(mode)) {
    return mode.every(isDefaultOne)
  } else {
    return isDefaultOne(mode)
  }
}