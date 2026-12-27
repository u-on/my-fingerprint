import { useMemo, useState } from "react"
import { Button, Input, Switch, Tag } from "antd"
import { DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons'
import { useTranslation } from "react-i18next"
import { useDebounceCallback } from "@/utils/hooks"
import { useStorageStore } from "../stores/storage"
import { useShallow } from "zustand/shallow"
import { Highlight } from '@/components/data/highlight'
import { getSiteDomains, isSiteRuleEffective, isValidRuleDomain, parseDomainList } from "@/utils/site-config"
import SiteConfigModal from "./site-config"

/** 解析多个域名输入, 返回合法域名列表与无法识别的原始片段 */
const parseValidHosts = (input: string): { hosts: string[]; invalid: string[] } => {
  const hosts: string[] = []
  const invalid: string[] = []
  for (const token of parseDomainList(input)) {
    let host = ''
    try { host = new URL(`http://${token}`).hostname } catch { host = '' }
    if (host && isValidRuleDomain(host)) hosts.push(host)
    else invalid.push(token)
  }
  return { hosts: [...new Set(hosts)], invalid }
}

/**
 * 自定义规则独立页面: 每条规则 = 一组域名 + 启用开关 + 共享的指纹覆盖配置
 * 生效语义:
 *  - 仅排除网站列表模式: 域名不在排除列表时规则生效
 *  - 仅注入网站列表模式: 规则一直生效
 */
export const SiteRulesView = ({ msgApi }: { msgApi?: import("antd/es/message/interface").MessageInstance }) => {
  const [t] = useTranslation()
  const [filterValue, setFilterValue] = useState('')
  const [addValue, setAddValue] = useState('')
  const [editRuleKey, setEditRuleKey] = useState<string>()
  const [editDomains, setEditDomains] = useState<string[]>([])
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
  const rules = useMemo(() => Object.keys(sites).map(key => ({
    key,
    site: sites[key],
    domains: getSiteDomains(sites[key], key),
  })).sort((a, b) => a.key.localeCompare(b.key)), [version, sites])

  const boundDomains = useMemo(() => rules.flatMap(r => r.domains), [rules])

  const filteredList = useMemo(() => {
    return rules.filter((item) => item.domains.some(d => d.includes(filterValue)))
  }, [version, rules, filterValue])

  /* 规则是否实际生效(已配置覆盖且未被列表模式排除) */
  const isEffective = (key: string) => policies ? isSiteRuleEffective(policies, key) : false

  const addItemHelper = () => {
    if (!policies) return;
    const { hosts, invalid } = parseValidHosts(addValue)
    if (invalid.length > 0 || hosts.length === 0) {
      msgApi?.error(`${t('tip.action.input-hostname')}${invalid.length ? ': ' + invalid.join(', ') : ''}`)
      return;
    }
    /* 过滤掉已被其他规则绑定的域名 */
    const fresh = hosts.filter(h => !boundDomains.includes(h))
    if (fresh.length === 0) {
      msgApi?.error(t('tip.domain.exist'))
      return;
    }
    setAddValue('')
    setEditRuleKey(undefined)
    setEditDomains(fresh)
    setModalOpen(true)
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

  const openEdit = (rule: { key: string; domains: string[] }) => {
    setEditRuleKey(rule.key)
    setEditDomains(rule.domains)
    setModalOpen(true)
  }

  /* 行内编辑整组域名(多个共享同一配置) */
  const [renameItem, setRenameItem] = useState<string>()
  const [renameValue, setRenameValue] = useState('')

  const startRename = (rule: { key: string; domains: string[] }) => {
    setRenameItem(rule.key)
    setRenameValue(rule.domains.join(', '))
  }

  const confirmRename = () => {
    if (!policies?.sites || !renameItem) return;
    const current = policies.sites[renameItem]
    if (!current) {
      setRenameItem(undefined)
      return;
    }
    const { hosts, invalid } = parseValidHosts(renameValue)
    if (invalid.length > 0 || hosts.length === 0) {
      msgApi?.error(`${t('tip.action.input-hostname')}${invalid.length ? ': ' + invalid.join(', ') : ''}`)
      return;
    }
    const nextKey = hosts[0]
    /* 不能与其他规则已绑定的域名(或 key)冲突 */
    const takenByOthers = new Set(Object.keys(policies.sites)
      .filter(k => k !== renameItem)
      .flatMap(k => getSiteDomains(policies.sites![k], k)))
    if (hosts.some(h => takenByOthers.has(h)) || (nextKey !== renameItem && policies.sites[nextKey])) {
      msgApi?.error(t('tip.domain.exist'))
      return;
    }
    const next = { ...policies.sites }
    delete next[renameItem]
    next[nextKey] = {
      ...current,
      domains: hosts.length > 1 ? hosts : undefined,
    }
    policies.sites = next
    savePolicies()
    setRenameItem(undefined)
  }

  return <section className="h-full flex flex-col gap-2">
    <div className="h-full flex flex-col rounded-lg bg-[--ant-color-bg-container]">
      <p className="px-2 pt-1 text-xs text-[--ant-color-text-tertiary]">{t('label.site-rules.match-hint')}</p>
      <p className="px-2 pb-1 text-xs text-[--ant-color-text-tertiary]">{t('label.site-rules.desc')}</p>
      <div className="flex flex-col">
        <div className="flex gap-1 p-1">
          <Input
            className="rounded-lg"
            suffix={<SearchOutlined />}
            placeholder="example.com"
            onInput={({ target }: any) => debounceSetFilterValue(target.value)} />
        </div>
        <div className="flex gap-1 px-1 pb-1">
          <Input value={addValue} placeholder="example.com, foo.org"
            onChange={({ target }) => setAddValue(target.value)}
            onKeyDown={({ key }) => key === 'Enter' && addItemHelper()} />
          <Button icon={<PlusOutlined />} disabled={!addValue} onClick={addItemHelper} />
        </div>
      </div>
      <section className="overflow-y-auto no-scrollbar grow flex flex-col">
        {filteredList.length === 0 && (
          <p className="p-4 text-center text-xs text-[--ant-color-text-tertiary]">{t('tip.data.empty')}</p>
        )}
        {filteredList.map((item) => {
          const site = item.site
          const effective = isEffective(item.key)
          const isRenaming = renameItem === item.key
          return <section key={item.key} className='px-2 py-1 h-6 flex justify-between items-center border-solid border-b'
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
                title={item.domains.join(', ')}
                onClick={() => openEdit(item)}>
                <Highlight
                  className='font-mono truncate block'
                  text={item.domains.join(', ')}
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
                onChange={(v) => switchEnable(item.key, v)}
                onClick={(_, e) => e.stopPropagation()} />
              <Button type='text' size='small' danger icon={<DeleteOutlined />} onClick={() => deleteItem(item.key)} />
            </div>
          </section>
        })}
      </section>
    </div>
    <SiteConfigModal
      ruleKey={editRuleKey}
      domains={editDomains}
      open={modalOpen}
      onClose={() => setModalOpen(false)} />
  </section>
}

export default SiteRulesView
