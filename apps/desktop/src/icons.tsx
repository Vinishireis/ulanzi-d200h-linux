import { useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { AppWindow, ChevronLeft, Image, Link2, Palette, Plus, Search, Trash2, Upload } from 'lucide-react';
import { api, ButtonConfig, iconImage, InstalledApp } from './api';
import { WIDE_KEY } from './editor';
import { t, rich, getLocale } from './i18n';

type Source = 'streamline' | 'logos-solid' | 'apps' | 'mine';
type Applied = { ref: string; name: string; key: string; iconColor?: string };
const PAGE = 120;
const allKeys = [...Array.from({ length: 13 }, (_, i) => `${Math.floor(i / 5)}_${i % 5}`), WIDE_KEY];
const keyName = (key: string) => (key === WIDE_KEY ? t('keyLabel.wide') : t('keyLabel.key', { n: String(allKeys.indexOf(key) + 1).padStart(2, '0'), key }));

function useDebounced<T>(value: T, ms = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => { const t = window.setTimeout(() => setDebounced(value), ms); return () => window.clearTimeout(t); }, [value, ms]);
  return debounced;
}

export function IconLibrary({ targetKey, onTargetChange, onApply, onDeck, buttons, apps, notify }: { targetKey: string; onTargetChange: (key: string) => void; onApply: (icon: Applied) => void; onDeck: () => void; buttons: Record<string, ButtonConfig>; apps: InstalledApp[]; notify: (message: string) => void }) {
  const qc = useQueryClient();
  const [source, setSource] = useState<Source>('streamline');
  const [setId, setSetId] = useState('');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [colorMode, setColorMode] = useState<'auto' | 'original' | 'custom'>('auto');
  const [customColor, setCustomColor] = useState('#c5f26b');
  const [url, setUrl] = useState('');
  const [dragging, setDragging] = useState(false);
  const [deletingIcon, setDeletingIcon] = useState<{ref:string;name:string}|null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const q = useDebounced(query.trim());
  const iconColor = colorMode === 'original' ? 'original' : colorMode === 'custom' ? customColor : undefined;
  const catalog = useQuery({ queryKey: ['icon-catalog'], queryFn: api.iconCatalog, staleTime: Infinity, refetchInterval: false });
  const packs = (catalog.data?.sets ?? []).filter((s) => s.id !== 'logos-solid');
  const activeSet = source === 'logos-solid' ? 'logos-solid' : setId;
  const setMeta = catalog.data?.sets.find((s) => s.id === activeSet);
  const results = useInfiniteQuery({
    queryKey: ['icon-search', source, activeSet, category, q],
    enabled: source === 'streamline' || source === 'logos-solid',
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.searchIcons({ q, set: activeSet || 'packs', category: activeSet ? category : undefined, offset: pageParam, limit: PAGE }),
    getNextPageParam: (last, pages) => (pages.length * PAGE < last.total ? pages.length * PAGE : undefined),
    refetchInterval: false, staleTime: 60_000,
  });
  const hits = (results.data?.pages ?? []).flatMap((p) => p.items);
  const total = results.data?.pages[0]?.total ?? 0;
  const userIcons = useQuery({ queryKey: ['user-icons'], queryFn: api.userIcons, refetchInterval: false, enabled: source === 'mine' });
  const filteredApps = useMemo(() => apps.filter((a) => a.icon && a.name.toLowerCase().includes(query.trim().toLowerCase())), [apps, query]);
  const afterUpload = (icon: { ref: string; name: string }) => { qc.invalidateQueries({ queryKey: ['user-icons'] }); notify(t('icons.added', { name: icon.name })); };
  const upload = useMutation({ mutationFn: async (files: File[]) => { let last; for (const file of files) last = await api.uploadIcon(file); return last!; }, onSuccess: afterUpload, onError: (e: Error) => notify(t('icons.uploadRejected', { error: e.message })) });
  const fromUrl = useMutation({ mutationFn: () => api.importIconUrl(url), onSuccess: (icon) => { setUrl(''); afterUpload(icon); }, onError: (e: Error) => notify(t('icons.importFailed', { error: e.message })) });
  const remove = useMutation({ mutationFn: api.deleteUserIcon, onSuccess: () => qc.invalidateQueries({ queryKey: ['user-icons'] }), onError: (e: Error) => notify(e.message) });
  const apply = (ref: string, name: string) => onApply({ ref, name, key: targetKey, iconColor });
  const tabs: [Source, string, number | undefined][] = [['streamline', 'Streamline', packs.reduce((n, s) => n + s.total, 0)], ['logos-solid', 'Logos Solid', catalog.data?.sets.find((s) => s.id === 'logos-solid')?.total], ['apps', t('icons.tab.apps'), apps.filter((a) => a.icon).length], ['mine', t('icons.tab.mine'), userIcons.data?.length]];
  const Tile = ({ refId, name, small }: { refId: string; name: string; small?: string }) => <button className="icon-library-item" onClick={() => apply(refId, name)} title={t('icons.applyTo', { name, key: keyName(targetKey) })}><span className="icon-art preview-art"><img src={iconImage(refId, iconColor, 64)} alt="" loading="lazy" /></span><b>{name}</b><small>{small}</small><span className="icon-apply"><Plus size={13} /> {t('icons.apply')}</span></button>;

  return <>
    <div className="page-heading compact"><div><div className="eyebrow"><span className="eyebrow-line" />{t('icons.eyebrow')}</div><h1>{t('nav.icons')}</h1><p>{t('icons.subtitle', { count: (catalog.data?.total ?? 0).toLocaleString(getLocale()) })}</p></div><button className="button secondary" onClick={onDeck}><ChevronLeft size={15} /> {t('icons.backToDeck')}</button></div>
    <div className="source-tabs">{tabs.map(([id, label, count]) => <button key={id} className={`chip ${source === id ? 'active' : ''}`} onClick={() => { setSource(id); setCategory(''); }}>{label}{count !== undefined && <small>{count.toLocaleString(getLocale())}</small>}</button>)}</div>
    <div className="icon-library-toolbar">
      <label className="icon-search"><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={source === 'apps' ? t('icons.searchApps') : source === 'mine' ? t('icons.yourUploads') : t('icons.searchPlaceholder')} disabled={source === 'mine'} /></label>
      {source === 'streamline' && <select className="input" value={setId} onChange={(e) => { setSetId(e.target.value); setCategory(''); }} aria-label={t('icons.style')}><option value="">{t('icons.allStyles')}</option>{packs.map((s) => <option key={s.id} value={s.id}>{s.name}{s.palette ? ` · ${t('icons.colored')}` : ''} ({s.total})</option>)}</select>}
      {(source === 'logos-solid' || (source === 'streamline' && setId)) && <select className="input" value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t('icons.category')}><option value="">{t('icons.allCategories')}</option>{(setMeta?.categories ?? []).map((c) => <option key={c.name} value={c.name}>{c.name} ({c.total})</option>)}</select>}
      <label className="icon-target"><span>{t('icons.applyIn')}</span><select className="input" value={targetKey} onChange={(e) => onTargetChange(e.target.value)}>{allKeys.map((key) => <option key={key} value={key}>{keyName(key)}{buttons[key]?.title ? ` · ${buttons[key].title}` : ''}</option>)}</select></label>
    </div>
    <div className="color-toolbar"><Palette size={15} /><span>{t('iconColor.label')}</span><div className="segmented">{([['auto', 'iconColor.auto'], ['original', 'iconColor.original'], ['custom', 'iconColor.custom']] as const).map(([mode, label]) => <button key={mode} className={colorMode === mode ? 'active' : ''} onClick={() => setColorMode(mode)}>{t(label)}</button>)}{colorMode === 'custom' && <input type="color" value={customColor} onChange={(e) => setCustomColor(e.target.value)} />}</div><small>{t('icons.colorNote')}</small></div>

    {(source === 'streamline' || source === 'logos-solid') && <>
      <div className="icon-library-count">{results.isLoading ? t('icons.searching') : q ? t('icons.countFor', { count: total.toLocaleString(getLocale()), q }) : t('icons.count', { count: total.toLocaleString(getLocale()) })}</div>
      <div className="icon-library-grid">{hits.map((hit) => <Tile key={hit.ref} refId={hit.ref} name={hit.name} small={source === 'streamline' ? `${catalog.data?.sets.find((s) => s.id === hit.set)?.name ?? hit.set}${hit.palette ? ` · ${t('icons.color')}` : ''}` : 'Logos Solid'} />)}</div>
      {!results.isLoading && !hits.length && <div className="empty-activity"><b>{t('icons.none')}</b><span>{t('icons.noneHint')}</span></div>}
      {results.hasNextPage && <div className="load-more"><button className="button secondary" disabled={results.isFetchingNextPage} onClick={() => results.fetchNextPage()}>{results.isFetchingNextPage ? t('icons.loading') : t('icons.loadMore', { shown: hits.length, total: total.toLocaleString(getLocale()) })}</button></div>}
      <div className="notice info icon-license"><Image size={16} /><span>{rich('icons.license', { streamline: <b>Streamline</b>, license: <b>CC BY 4.0</b> })} <a href="https://www.streamlinehq.com/" target="_blank" rel="noreferrer">Streamline</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">{t('icons.licenseLink')}</a>.</span></div>
    </>}

    {source === 'apps' && <><div className="icon-library-count">{t('icons.appsWithIcon', { count: filteredApps.length })}</div><div className="icon-library-grid">{filteredApps.map((app) => <Tile key={app.id} refId={app.icon!} name={app.name} small={app.argv[0].split('/').pop()} />)}</div><div className="notice info"><AppWindow size={16} /><span>{rich('icons.appsNote', { file: <code>.desktop</code> })}</span></div></>}

    {source === 'mine' && <>
      <div className={`drop-zone ${dragging ? 'dragging' : ''}`} onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(e) => { e.preventDefault(); setDragging(false); const files = Array.from(e.dataTransfer.files); if (files.length) upload.mutate(files); }}>
        <Upload size={22} /><b>{t('icons.drop')}</b><button className="button primary" disabled={upload.isPending} onClick={() => fileInput.current?.click()}>{upload.isPending ? t('icons.uploading') : t('icons.chooseFiles')}</button>
        <small>{t('icons.dropNote')}</small>
        <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/x-icon,image/svg+xml,.ico,.svg" multiple hidden onChange={(e) => { const files = Array.from(e.target.files ?? []); if (files.length) upload.mutate(files); e.target.value = ''; }} />
      </div>
      <form className="url-row" onSubmit={(e) => { e.preventDefault(); if (url.trim()) fromUrl.mutate(); }}><Link2 size={16} /><input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={t('icons.urlPlaceholder')} /><button className="button secondary" disabled={!url.trim() || fromUrl.isPending}>{fromUrl.isPending ? t('common.downloading') : t('icons.importUrl')}</button></form>
      <div className="icon-library-grid">{(userIcons.data ?? []).map((icon) => <div key={icon.ref} className="user-icon"><Tile refId={icon.ref} name={icon.name} small={t('icons.uploadedByYou')} /><button className="icon-btn user-icon-delete" title={t('common.delete')} onClick={() => setDeletingIcon({ref:icon.ref,name:icon.name})}><Trash2 size={13} /></button></div>)}</div>
      {!userIcons.data?.length && <div className="empty-activity"><b>{t('icons.noUploads')}</b><span>{t('icons.noUploadsHint')}</span></div>}
    </>}
    <AlertDialog.Root open={!!deletingIcon} onOpenChange={(open)=>{if(!open)setDeletingIcon(null)}}><AlertDialog.Portal><AlertDialog.Overlay className="dialog-overlay"/><AlertDialog.Content className="dialog-content"><AlertDialog.Title className="dialog-title">{t('icons.delete.title')}</AlertDialog.Title><AlertDialog.Description className="dialog-description">{t('icons.delete.confirm', { name: deletingIcon?.name ?? '' })}</AlertDialog.Description><div className="dialog-actions"><AlertDialog.Cancel asChild><button className="button secondary">{t('common.cancel')}</button></AlertDialog.Cancel><AlertDialog.Action asChild><button className="button danger" onClick={()=>{if(deletingIcon)remove.mutate(deletingIcon.ref);setDeletingIcon(null)}}>{t('icons.delete.button')}</button></AlertDialog.Action></div></AlertDialog.Content></AlertDialog.Portal></AlertDialog.Root>
  </>;
}
