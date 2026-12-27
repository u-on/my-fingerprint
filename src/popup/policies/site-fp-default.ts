import { HookType } from '@/types/enum'

/**
 * 将 draft(部分覆盖) 补全为完整的 HookFingerprint 结构:
 * 未覆盖的项填 follow(跟随全局) 模式, 已覆盖的项保留原值
 */
export const genDefaultFp = (draft: DeepPartial<HookFingerprint>): HookFingerprint => {
  const F = () => ({ type: HookType.follow }) as FollowHookMode
  const src = draft ?? {}
  return {
    navigator: {
      clientHints: (src.navigator?.clientHints as any) ?? F(),
      languages: (src.navigator?.languages as any) ?? F(),
      hardwareConcurrency: (src.navigator?.hardwareConcurrency as any) ?? F(),
      deviceMemory: (src.navigator?.deviceMemory as any) ?? F(),
    },
    screen: {
      size: (src.screen?.size as any) ?? F(),
      depth: (src.screen?.depth as any) ?? F(),
    },
    normal: {
      gpuInfo: (src.normal?.gpuInfo as any) ?? F(),
    },
    other: {
      timezone: (src.other?.timezone as any) ?? F(),
      canvas: (src.other?.canvas as any) ?? F(),
      audio: (src.other?.audio as any) ?? F(),
      webgl: (src.other?.webgl as any) ?? F(),
      webrtc: (src.other?.webrtc as any) ?? F(),
      font: (src.other?.font as any) ?? F(),
      webgpu: (src.other?.webgpu as any) ?? F(),
      domRect: (src.other?.domRect as any) ?? F(),
      serviceWorker: (src.other?.serviceWorker as any) ?? F(),
    },
  }
}
