import { useMemo, useState } from "react"
import { Button, Input, Popconfirm, Switch, Tag } from "antd"
import { DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons'
import { useTranslation } from "react-i18next"
import { useDebounceCallback } from "@/utils/hooks"
import { useStorageStore } from "../stores/storage"
import { useShallow } from "zustand/shallow"
import { Highlight } from '@/components/data/highlight'
import { existParentDomain, existChildDomain } from "@/utils/base"
import { isValidRuleDomain } from "@/utils/site-config"
import SiteConfigModal from "./site-config"

/**
 * 自定义规则独立页面: 每条规则 = 域名 + 启用开关 + 指纹覆盖配置
 * 生效语义:
 *  - 仅排除网站列表模式: 域名不在排除列表时规则生效
 *  - 仅注入网站列表模式: 规则一直生效
 */
export const SiteRulesView = ({ msgApi }: { msgApi?: import("antd/es/message/interface").MessageInstance }) => {
  const [t] = useTranslation()
  const [filterValue, setFilterValue] = useState('')
  const [addValue, setAddValue] = useState('')
  const [confirmContent, setConfirmContent] = useState<string>()
  const [editDomain, setEditDomain] = useState<string>()
  const [modalOpen, setModalOpen] = useState(false)

  const debounceSetFilterValue = useDebounceCallback((value: string) => {
    setFilterValue(value.trim())
  })

  const { version, policies, savePolicies, isBlacklistMode } = useStorageStore(useShallow((s) => ({
    version: s.version,
    policies: s.policies,
    savePolicies: s.savePolicies,
    isBlacklistMode: s.policies?.isBlacklistMode,
  })))

  const sites = policies?.sites ?? {}
  const domains = useMemo(() => Object.keys(sites).sort(), [version, sites])

  const filteredList = useMemo(() => {
    return domains.filter((item) => item.includes(filterValue))
  }, [version, domains, filterValue])

  /* 规则是否实际生效(已配置覆盖且未被列表模式排除) */
  const isEffective = (domain: string) => {
    const site = policies?.sites?.[domain]
    if (!site?.fp || Object.keys(site.fp).length === 0) return false;
    if (isBlacklistMode) return true;
    return !existParentDomain(policies!.whitelist, domain)
  }

  const addItemHelper = () => {
    if (!policies) return;
    try {
      const url = new URL(`http://${addValue}`)
      const host = url.hostname
      if (!isValidRuleDomain(host)) {
        msgApi?.error(t('tip.action.input-hostname'))
        return;
      }
      if (domains.includes(host)) {
        msgApi?.error(t('tip.domain.exist'))
      } else if (existParentDomain(domains, host)) {
        /* 规则同时存在父域规则, 直接添加 */
        addItem(host)
      } else if (existChildDomain(domains, host)) {
        setConfirmContent(host)
      } else {
        addItem(host)
      }
    } catch (err) {
      msgApi?.error(t('tip.action.input-hostname'))
    }
  }

  /* 先打开编辑弹窗, 保存时才真正写入 policies.sites(取消不残留空规则) */
  const addItem = (item: string) => {
    if (!policies || !isValidRuleDomain(item)) return;
    setAddValue('')
    openEdit(item)
  }

  const deleteItem = (item: string) => {
    if (!policies?.sites) return;
    delete policies.sites[item]
    savePolicies()
  }

  const switchEnable = (item: string, enable: boolean) => {
    if (!policies?.sites?.[item]) return;
    policies.sites[item].enable = enable
    savePolicies()
  }

  const openEdit = (domain: string) => {
    setEditDomain(domain)
    setModalOpen(true)
  }

  /* 域名原位重命名 */
  const [renameItem, setRenameItem] = useState<string>()
  const [renameValue, setRenameValue] = useState('')

  const startRename = (item: string) => {
    setRenameItem(item)
    setRenameValue(item)
  }

  const confirmRename = () => {
    if (!policies?.sites || !renameItem) return;
    try {
      const host = new URL(`http://${renameValue}`).hostname || renameValue.trim()
      if (!isValidRuleDomain(host)) throw new Error('invalid domain')
      if (!host || host === renameItem) {
        setRenameItem(undefined)
        return;
      }
      if (policies.sites[host]) {
        msgApi?.error(t('tip.domain.exist'))
        return;
      }
      /* 保留原条目(含 enable 与 fp), key 替换 */
      policies.sites[host] = policies.sites[renameItem]
      delete policies.sites[renameItem]
      savePolicies()
    } catch (err) {
      msgApi?.error(t('tip.action.input-hostname'))
      return;
    }
    setRenameItem(undefined)
  }

  return <section className="h-full flex flex-col gap-2">
    <div className="h-full flex flex-col rounded-lg bg-[--ant-color-bg-container]">
      <p className="px-2 pt-1 text-xs text-[--ant-color-text-tertiary]">{t('label.site-rules.match-hint')}</p>
      <p className="px-2 pb-1 text-xs text-[--ant-color-text-tertiary]">{t('label.site-rules.desc')}</p>
      <Space_Compact_Add
        debounceSetFilterValue={debounceSetFilterValue}
        addValue={addValue}
        setAddValue={setAddValue}
        onAdd={addItemHelper}
        confirmContent={confirmContent}
        setConfirmContent={setConfirmContent}
        onConfirmChild={() => {
          if (!confirmContent) return;
          addItem(confirmContent)
          setConfirmContent(undefined)
        }} />
      <section className="overflow-y-auto no-scrollbar grow flex flex-col">
        {filteredList.length === 0 && (
          <p className="p-4 text-center text-xs text-[--ant-color-text-tertiary]">{t('tip.data.empty')}</p>
        )}
        {filteredList.map((item) => {
          const site = sites[item]
          const effective = isEffective(item) && site.enable !== false
          const isRenaming = renameItem === item
          return <section key={item} className='px-2 py-1 h-6 flex justify-between items-center border-solid border-b'
            style={{ borderColor: 'var(--ant-color-border-secondary)' }}>
            {isRenaming ? (
              <Input
                size="small"
                className="flex-1 min-w-0 font-mono"
                autoFocus
                value={renameValue}
                onChange={({ target }) => setRenameValue(target.value)}
                onBlur={confirmRename}
                onKeyDown={({ key }) => {
                  if (key === 'Enter') confirmRename()
                  if (key === 'Escape') setRenameItem(undefined)
                }} />
            ) : (
              <div className="flex-1 min-w-0 flex items-center gap-1 cursor-pointer"
                onClick={() => openEdit(item)}>
                <Highlight
                  className='font-mono truncate block'
                  text={item}
                  keyword={filterValue}
                  ignoreCase
                />
                {!effective && <Tag className="ms-1" bordered={false}>{t('label.site-rules.paused')}</Tag>}
              </div>
            )}
            <div className="flex items-center gap-1 shrink-0">
              {!isRenaming && (
                <Button type='text' size='small'
                  title={t('label.site-rules.rename')}
                  icon={<EditOutlined />}
                  onClick={(e) => {
                    e.stopPropagation()
                    startRename(item)
                  }} />
              )}
              <Switch
                size="small"
                checked={site.enable !== false}
                onChange={(v) => switchEnable(item, v)}
                onClick={(_, e) => e.stopPropagation()} />
              <Button type='text' size='small' danger icon={<DeleteOutlined />} onClick={() => deleteItem(item)} />
            </div>
          </section>
        })}
      </section>
    </div>
    <SiteConfigModal
      domain={editDomain}
      open={modalOpen}
      onClose={() => setModalOpen(false)} />
  </section>
}

/* 搜索 + 添加行 */
const Space_Compact_Add = ({ debounceSetFilterValue, addValue, setAddValue, onAdd, confirmContent, setConfirmContent, onConfirmChild }: {
  debounceSetFilterValue: (v: string) => void
  addValue: string
  setAddValue: (v: string) => void
  onAdd: () => void
  confirmContent?: string
  setConfirmContent: (v?: string) => void
  onConfirmChild: () => void
}) => {
  const [t] = useTranslation()
  return <div className="flex flex-col">
    <div className="flex gap-1 p-1">
      <Input
        className="rounded-lg"
        suffix={<SearchOutlined />}
        placeholder="example.com"
        onInput={({ target }: any) => debounceSetFilterValue(target.value)} />
    </div>
    <div className="flex gap-1 px-1 pb-1">
      <Input value={addValue} placeholder="example.com"
        onChange={({ target }) => setAddValue(target.value)}
        onKeyDown={({ key }) => key === 'Enter' && onAdd()} />
      <Popconfirm
        disabled={!confirmContent}
        title={t('tip.domain.add-parent')}
        placement='topRight'
        open={!!confirmContent}
        onOpenChange={(open) => !open && setConfirmContent(undefined)}
        onConfirm={onConfirmChild}
        onCancel={() => setConfirmContent(undefined)}
        okText={t('g.confirm')}
        cancelText={t('g.cancel')}
        okType='danger' >
        <Button icon={<PlusOutlined />}
          disabled={!addValue} onClick={!confirmContent ? onAdd : undefined} />
      </Popconfirm>
    </div>
  </div>
}

export default SiteRulesView
