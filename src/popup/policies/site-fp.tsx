import { useTranslation } from "react-i18next"
import { HookType } from '@/types/enum'
import TimeZoneConfigItem from "../config/special/timezone"
import ClientHintsConfigItem from "../config/special/client-hints"
import GPUInfoConfigItem from "../config/special/gpu-info"
import { HookModeProvider } from "../config/context"
import { HookModeCard, HookModeCustom, HookModeSelector } from "../config/ui"
import { Input, InputNumber, Form } from "antd"
import { getBrowserInfo } from "@/utils/browser"

const baseTypes = [HookType.default, HookType.page, HookType.browser, HookType.domain, HookType.global]
const baseValueTypes = [...baseTypes, HookType.value]
const valueTypes = [HookType.default, HookType.value]
const switchTypes = [HookType.default, HookType.enabled, HookType.disabled]
const disabledTypes = [HookType.default, HookType.disabled]

/** draft 不直接持久化, 由弹窗保存按钮统一写入 */
const noop = () => { }

export type SiteFpConfigGroupProps = {
  fp: HookFingerprint
}

/**
 * 域名级指纹覆盖配置项(弱+强), 复用全局配置组件
 * fp 是完整的 draft 对象(未覆盖项为 default), 组件直接 mutate
 */
export const SiteFpConfigGroup = ({ fp }: SiteFpConfigGroupProps) => {
  const [t] = useTranslation()
  const browserInfo = getBrowserInfo(navigator.userAgent)

  const defaultLanguageList = navigator.languages?.length ? navigator.languages : (navigator.language ? [navigator.language] : [])
  const defaultLanguages = defaultLanguageList.join(',')

  return <div>
    {/* timezone */}
    <HookModeProvider obj={fp.other} name='timezone' onSave={noop} follow>
      <HookModeCard color='success' isDescArray>
        <TimeZoneConfigItem />
      </HookModeCard>
    </HookModeProvider>

    {/* languages */}
    <HookModeProvider obj={fp.navigator} name='languages' onSave={noop} follow>
      <HookModeCard color='success' isDescArray>
        <HookModeSelector types={valueTypes} defaultValue={defaultLanguageList} />
        <HookModeCustom>{({ value, setValue }) => (
          <Input
            placeholder={defaultLanguages}
            value={value?.join?.(',') ?? defaultLanguages}
            onChange={({ target }) => {
              const list = target.value.split(',').map(v => v.trim()).filter((v) => !!v)
              setValue(list.length ? list : defaultLanguageList)
            }}
          />
        )}</HookModeCustom>
      </HookModeCard>
    </HookModeProvider>

    {/* clientHints */}
    {browserInfo.name !== 'firefox' && (
      <HookModeProvider obj={fp.navigator} name='clientHints' onSave={noop} follow>
        <HookModeCard color='warning' isDescArray>
          <ClientHintsConfigItem />
        </HookModeCard>
      </HookModeProvider>
    )}

    {/* gpuInfo */}
    <HookModeProvider obj={fp.normal} name='gpuInfo' onSave={noop} follow>
      <HookModeCard color='warning' isDescArray>
        <GPUInfoConfigItem />
      </HookModeCard>
    </HookModeProvider>

    {/* screen size */}
    <HookModeProvider obj={fp.screen} name='size' onSave={noop} follow>
      <HookModeCard color='warning'>
        <HookModeSelector types={baseValueTypes} defaultValue={{
          width: screen.width,
          height: screen.height,
        }} />
        <HookModeCustom>{({ value, setValue }) => <>
          <Form.Item label='width'>
            <Input
              value={value?.width ?? screen.width}
              onChange={({ target }) => setValue({
                ...value,
                width: target.value ? parseInt(target.value) : undefined,
              })}
            />
          </Form.Item>
          <Form.Item label='height'>
            <Input
              value={value?.height ?? screen.height}
              onChange={({ target }) => setValue({
                ...value,
                height: target.value ? parseInt(target.value) : undefined,
              })}
            />
          </Form.Item>
        </>}</HookModeCustom>
      </HookModeCard>
    </HookModeProvider>

    {/* hardwareConcurrency */}
    <HookModeProvider obj={fp.navigator} name='hardwareConcurrency' onSave={noop} follow>
      <HookModeCard color='warning'>
        <HookModeSelector types={valueTypes} defaultValue={navigator.hardwareConcurrency} />
        <HookModeCustom>{({ value, setValue }) => (
          <InputNumber
            min={0}
            placeholder={String(navigator.hardwareConcurrency)}
            value={value ?? navigator.hardwareConcurrency}
            onChange={(v) => setValue(v)}
          />
        )}</HookModeCustom>
      </HookModeCard>
    </HookModeProvider>

    {/* deviceMemory */}
    <HookModeProvider obj={fp.navigator} name='deviceMemory' onSave={noop} follow>
      <HookModeCard color='warning'>
        <HookModeSelector types={baseValueTypes} defaultValue={navigator.deviceMemory} />
        <HookModeCustom>{({ value, setValue }) => (
          <InputNumber
            min={0}
            step={0.5}
            placeholder={String(navigator.deviceMemory)}
            value={value ?? navigator.deviceMemory}
            onChange={(v) => setValue(v)}
          />
        )}</HookModeCustom>
      </HookModeCard>
    </HookModeProvider>

    {/* canvas */}
    <HookModeProvider obj={fp.other} name='canvas' onSave={noop} follow>
      <HookModeCard color='success'>
        <HookModeSelector types={baseTypes} />
      </HookModeCard>
    </HookModeProvider>

    {/* webgl */}
    <HookModeProvider obj={fp.other} name='webgl' onSave={noop} follow>
      <HookModeCard color='success'>
        <HookModeSelector types={baseTypes} />
      </HookModeCard>
    </HookModeProvider>

    {/* audio */}
    <HookModeProvider obj={fp.other} name='audio' onSave={noop} follow>
      <HookModeCard color='success'>
        <HookModeSelector types={baseTypes} />
      </HookModeCard>
    </HookModeProvider>

    {/* webrtc */}
    <HookModeProvider obj={fp.other} name='webrtc' onSave={noop} follow>
      <HookModeCard color='warning' isDescArray>
        <HookModeSelector types={switchTypes} />
      </HookModeCard>
    </HookModeProvider>

    {/* webgpu */}
    <HookModeProvider obj={fp.other} name='webgpu' onSave={noop} follow>
      <HookModeCard color='success'>
        <HookModeSelector types={baseTypes} />
      </HookModeCard>
    </HookModeProvider>

    {/* domRect */}
    <HookModeProvider obj={fp.other} name='domRect' onSave={noop} follow>
      <HookModeCard color='success'>
        <HookModeSelector types={baseTypes} />
      </HookModeCard>
    </HookModeProvider>

    {/* serviceWorker */}
    <HookModeProvider obj={fp.other} name='serviceWorker' onSave={noop} follow>
      <HookModeCard color='warning' isDescArray>
        <HookModeSelector types={disabledTypes} />
      </HookModeCard>
    </HookModeProvider>
  </div>
}

export default SiteFpConfigGroup
