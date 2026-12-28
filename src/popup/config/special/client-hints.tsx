import { selectStatusDotStyles as dotStyles } from "../styles"
import { useTranslation } from "react-i18next"
import { AutoComplete, Button, Checkbox, Collapse, CollapseProps, Input, Select, Spin, Tooltip } from "antd"
import { LoadingOutlined, RedoOutlined } from '@ant-design/icons'
import { useI18n } from "@/utils/hooks"
import { useEffect, useMemo, useState } from "react"
import { HookType } from '@/types/enum'
import { sharedAsync } from "@/utils/timer"
import { ClientHintsOption, LocalApi } from "@/api/local"
import { HookModeCustom } from "../ui"
import { useHookMode } from "../context"
import {
  ARCHS, BITNESSES, FORM_FACTORS, NAVIGATOR_PLATFORMS, PLATFORM_LINKAGE, UA_DATA_PLATFORMS,
  applyLinkage, mergeOptions,
} from "./client-hints-constants"

const userAgentData: any = (navigator as any).userAgentData;

type OptionType = (string & {}) | HookType

type UserAgentInput = {
  ua: ClientHintsInfo['ua']
  uaData: Omit<ClientHintsInfo['uaData'], 'formFactors' | 'versions'> & {
    formFactors: string
    versions: string
  }
}

const versionsToArr = (v?: string) => {
  if (!v) return [];
  const arr = v.split(',').map(v => v.trim()).filter(Boolean)
  return arr.map(v => {
    const [brand, version] = v.split('=').map(v => v.trim())
    return {
      brand,
      version,
    }
  })
}

const versionsToStr = (v?: any[]) => {
  if (!v) return '';
  return v.map(v => `${v.brand}=${v.version ?? ''}`).join(',\n')
}

const formFactorsToArr = (v?: string) => {
  if (!v) return [];
  return v.split(',').map(v => v.trim()).filter(Boolean)
}

const formFactorsToStr = (v?: any[]) => {
  if (!v) return '';
  return v.join(', ')
}

const getUaData = async () => {
  if (userAgentData) {
    const data = await userAgentData.getHighEntropyValues([
      "architecture",
      "bitness",
      "formFactor",
      "model",
      "platform",
      "platformVersion",
      'formFactors',
      "uaFullVersion",
      "brands",
      "fullVersionList",
    ])
    return data;
  }
}

const fetchClientHints = sharedAsync(LocalApi.clientHints)

/**
 * 配置模块
 */
const ClientHintsConfigItem = ({ }: {}) => {
  const { t, i18n, asLang } = useI18n()
  const [isOpen, setIsOpen] = useState(false)
  const [localPreset, setLocalPreset] = useState<ClientHintsOption[]>([])
  const [uaInfo, setUaInfo] = useState<ClientHintsInfo>()

  const { mode, value: modeValue = {}, setType, setValue, follow } = useHookMode()

  useEffect(() => {
    getUaData().then(data => {
      if (!data) return;
      setUaInfo({
        ua: {
          userAgent: navigator.userAgent,
          appVersion: navigator.appVersion,
          platform: navigator.platform,
        },
        uaData: {
          arch: data.architecture,
          bitness: data.bitness,
          mobile: data.mobile,
          model: data.model,
          platform: data.platform,
          platformVersion: data.platformVersion,
          formFactors: data.formFactors,
          uaFullVersion: data.uaFullVersion,
          versions: data.fullVersionList,
        }
      })
    });
  }, [])

  useEffect(() => {
    if (!isOpen || localPreset.length != 0) return;
    fetchClientHints()
      .then((data) => {
        setLocalPreset(data)
      }).catch((e) => {
        console.warn(e)
      })
  }, [isOpen])

  const options = useMemo(() => {
    return [
      {
        label: <span>{t('g.special')}</span>,
        title: 'special',
        options: [
          follow && {
            value: HookType.follow,
            label: t('type.' + HookType[HookType.follow]),
          },
          {
            value: HookType.default,
            label: t('type.' + HookType[HookType.default]),
          },
          {
            value: HookType.value,
            label: t('type.' + HookType[HookType.value]),
          },
        ].filter(Boolean),
      },
      localPreset && {
        label: <span>{t('g.preset')}</span>,
        title: 'preset',
        options: localPreset.map((v) => ({
          value: v.key,
          label: asLang(v.title),
        })),
      },
    ].filter(v => !!v)
  }, [i18n.language, localPreset, follow])

  const onChange = (v: OptionType) => {
    if (v === HookType.follow) {
      setType(HookType.follow)
    } else if (v === HookType.default) {
      setType(HookType.default)
    } else if (v === HookType.value) {
      setValue({ ...uaInfo })
    } else {
      const preset = localPreset?.find(item => item.key === v);
      if (preset) {
        const { title, ...rest } = preset;
        setValue(rest)
      }
    }
  }

  if (!userAgentData) {
    return <></>
  }

  return uaInfo ? <>
    <Select<OptionType>
      open={isOpen}
      onOpenChange={setIsOpen}
      className={dotStyles.base}
      options={options}
      value={modeValue?.key || mode?.type}
      onChange={onChange}
    />
    <HookModeCustom>
      <ConfigContentView defaultValues={uaInfo} presets={localPreset} />
    </HookModeCustom>
  </> : <Spin indicator={<LoadingOutlined spin />} />
}

/**
 * 配置组
 */
const ConfigContentView = ({ defaultValues, presets }: {
  defaultValues: ClientHintsInfo
  presets: ClientHintsOption[]
}) => {
  const { value: modeValue = {}, setValue, version } = useHookMode()

  const resetUserAgent = () => {
    setValue({
      key: undefined,
      ua: { ...defaultValues.ua },
      uaData: modeValue.uaData,
    })
  }

  const resetUserAgentData = () => {
    setValue({
      key: undefined,
      ua: modeValue.ua,
      uaData: { ...defaultValues.uaData },
    })
  }

  const items = useMemo<CollapseProps['items']>(() => [
    {
      key: '1',
      label: 'UserAgent',
      children: <UserAgentView defaultValues={defaultValues} presets={presets} />,
      extra: <ResetButton onPress={resetUserAgent} />,
    },
    {
      key: '2',
      label: 'UserAgentData',
      children: <UserAgentDataView defaultValues={defaultValues} presets={presets} />,
      extra: <ResetButton onPress={resetUserAgentData} />,
    },
  ].map((v) => ({
    ...v,
    className: 'mb-2 last:mb-0 bg-default-100 !border-none !rounded [&_.ant-collapse-content]:bg-default-100',
  })), [version]);

  return <div>
    <Collapse
      bordered={false}
      accordion
      size="small"
      className="bg-default-50 overflow-auto no-scrollbar border-none"
      items={items}
    />
  </div>
}

const ResetButton = ({ onPress }: {
  onPress?: () => void
}) => {
  const { t } = useTranslation()
  return <Tooltip title={t('g.reset')}>
    <Button
      size="small"
      className="group size-[22px]"
      icon={<RedoOutlined className="group-hover:rotate-180 duration-200" />}
      onClick={(e) => {
        e.stopPropagation()
        onPress?.()
      }}
    />
  </Tooltip>
}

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

const UserAgentDataView = ({ defaultValues, presets }: {
  defaultValues: ClientHintsInfo
  presets: ClientHintsOption[]
}) => {
  const { value, update: _update } = useHookMode()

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

  /** platform 点选联动: 跨块, 未改字段才填充 */
  const onPlatformSelect = (v: string) => {
    const link = PLATFORM_LINKAGE[v];
    if (!link) {
      data.platform = v;
      update();
      return;
    }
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
    // 跨块: UserAgent 的 platform(navigator.platform)
    const navUnchanged = value.ua?.platform == null || value.ua.platform === '' || value.ua.platform === uaRaw.platform
    if (navUnchanged) {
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
        autoSize={{
          minRows: 3,
          maxRows: 3,
        }}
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

export default ClientHintsConfigItem