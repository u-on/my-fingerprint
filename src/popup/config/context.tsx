import { createHookContext } from "@/utils/context";
import { useState } from "react";
import { useStorageStore } from "../stores/storage";
import { useShallow } from "zustand/shallow";
import { HookType } from "@/types/enum";

export const {
  Provider: HookModeProvider,
  useCtx: useHookMode,
} = createHookContext(({ obj, name, onSave, follow }: {
  obj: object
  name: HookFingerprintKey
  /** 修改时的保存回调, 缺省保存全局 config */
  onSave?: () => void
  /** 域名级规则模式: 选项含「跟随全局」且为默认值 */
  follow?: boolean
}) => {
  const [version, setVersion] = useState(0);
  const storeSaveConfig = useStorageStore(useShallow((s) => ({ saveConfig: s.saveConfig }))).saveConfig

  const update = () => {
    (onSave ?? storeSaveConfig)();
    setVersion(v => v + 1);
  }

  return {
    version,
    name,
    follow,
    mode: (obj as any)?.[name] as HookMode | undefined,
    value: (obj as any)?.[name]?.value,
    update,
    setMode: (v: HookMode) => {
      if (!obj) return;
      (obj as any)[name] = v;
      update();
    },
    setType: (v: HookType) => {
      if (!obj) return;
      (obj as any)[name] = { type: v, value: undefined };
      update();
    },
    setValue: (v: any) => {
      if (!obj) return;
      (obj as any)[name] = { type: HookType.value, value: v };
      update();
    }
  }
})
