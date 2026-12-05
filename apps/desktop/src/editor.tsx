import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Clock3, FolderPlus, Image, Keyboard, Link2, Play, Plus, Trash2, Upload, X } from 'lucide-react';
import { api, ButtonConfig, iconImage, InstalledApp, Page, Step, StepAction } from './api';
import { t, getLocale, type Key } from './i18n';

export const WIDE_KEY = '2_3';
export const MEDIA_KEYS: [string, Key][] = [['playpause', 'media.playpause'], ['next', 'media.next'], ['previous', 'media.previous'], ['stop', 'media.stop'], ['volumeup', 'media.volumeup'], ['volumedown', 'media.volumedown'], ['mute', 'media.mute']];
type UiType = ButtonConfig['type'] | 'media';
const actionOptions: [UiType, Key][] = [['keys', 'action.keys'], ['media', 'action.media'], ['app', 'action.app'], ['command', 'action.command'], ['text', 'action.text'], ['page', 'action.page'], ['profile', 'action.profile'], ['multi', 'action.multi'], ['none', 'action.none']];
const keyMap: Record<string, string> = { ' ': 'space', Enter: 'return', Escape: 'escape', Backspace: 'backspace', Delete: 'delete', Tab: 'tab', Home: 'home', End: 'end', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', PageUp: 'pageup', PageDown: 'pagedown', Insert: 'insert', PrintScreen: 'print', ContextMenu: 'menu', MediaPlayPause: 'playpause', MediaTrackNext: 'next', MediaTrackPrevious: 'previous', AudioVolumeUp: 'volumeup', AudioVolumeDown: 'volumedown', AudioVolumeMute: 'mute' };

/** Navigation targets of a page key besides a specific page. */
export const PAGE_TARGETS: [string, Key][] = [['back', 'pageTarget.back'], ['home', 'pageTarget.home'], ['next', 'pageTarget.next'], ['previous', 'pageTarget.previous']];

/** What a double tap on the wide display does; the next page when not configured. */
export function doubleTapLabel(config: ButtonConfig | undefined, pages: Page[] = []) {
  const tap = config?.double_tap ?? { type: 'page' as const, page: 'next' };
  if (tap.type === 'none') return t('doubleTap.nothing');
  if (tap.type !== 'page') return t('doubleTap.custom');
  const target = PAGE_TARGETS.find(([id]) => id === tap.page);
  return target ? t(target[1]).toLowerCase() : t('doubleTap.openPage', { name: pages.find((p) => p.id === tap.page)?.name ?? t('pages.deletedLower') });
}

export function uiTypeOf(config: ButtonConfig): UiType {
  return config.type === 'keys' && config.keys?.length === 1 && MEDIA_KEYS.some(([k]) => k === config.keys![0]) ? 'media' : config.type;
}

const basename = (path: string) => path.split('/').pop() ?? path;
/** Installed application whose executable matches an argv (for automatic icons). */
export function matchApp(argv: string[] | undefined, apps: InstalledApp[]) {
  if (!argv?.length) return undefined;
  const joined = JSON.stringify(argv);
  return apps.find((app) => JSON.stringify(app.argv) === joined) ?? apps.find((app) => app.icon && basename(app.argv[0]) === basename(argv[0]) && basename(argv[0]) !== 'xdg-open');
}

export function iconLabel(ref?: string, apps: InstalledApp[] = []) {
  if (!ref) return t('icon.none');
  if (ref.startsWith('app:')) return apps.find((a) => a.id === ref.slice(4))?.name ?? t('icon.app');
  if (ref.startsWith('user:')) return t('icon.uploaded');
  if (ref.startsWith('pack:')) { const [, set, name] = ref.split(':'); return `${name.replace(/-/g, ' ')} · ${set.replace('streamline-', '').replace(/-/g, ' ') || 'core'}`; }
  return basename(ref).replace(/\.svg$/, '').replace(/-/g, ' ');
}

function ShortcutRecorder({ keys, onChange }: { keys: string[]; onChange: (keys: string[]) => void }) {
  const [recording, setRecording] = useState(false);
  return <div className="recorder-row">
    <input className="input" value={keys.join(', ')} onChange={(e) => onChange(e.target.value.split(',').map((v) => v.trim()).filter(Boolean))} placeholder="ctrl, shift, t" />
    <button type="button" className={`button ${recording ? 'primary' : 'secondary'}`} onBlur={() => setRecording(false)} onClick={() => setRecording(true)}
      onKeyDown={(e) => {
        if (!recording) return;
        e.preventDefault();
        if (['Control', 'Shift', 'Alt', 'Meta', 'OS'].includes(e.key)) return;
        const key = keyMap[e.key] ?? (/^F\d{1,2}$/.test(e.key) ? e.key.toLowerCase() : e.key.length === 1 ? e.key.toLowerCase() : '');
        if (!key) return;
        onChange([...(e.ctrlKey ? ['ctrl'] : []), ...(e.altKey ? ['alt'] : []), ...(e.shiftKey ? ['shift'] : []), ...(e.metaKey ? ['super'] : []), key].slice(0, 4));
        setRecording(false);
      }}><Keyboard size={14} /> {recording ? t('recorder.press') : t('recorder.record')}</button>
  </div>;
}

function StepsEditor({ steps, onChange }: { steps: Step[]; onChange: (steps: Step[]) => void }) {
  const update = (index: number, patch: Partial<Step> | { action: StepAction }) => onChange(steps.map((step, i) => (i === index ? { ...step, ...patch } : step)));
  const move = (index: number, delta: number) => { const next = [...steps]; const [item] = next.splice(index, 1); next.splice(index + delta, 0, item); onChange(next); };
  const value = (a: StepAction) => (a.type === 'keys' ? (a.keys ?? []).join(', ') : a.type === 'text' ? a.text ?? '' : (a.argv ?? []).join(', '));
  const withValue = (a: StepAction, v: string): StepAction => (a.type === 'keys' ? { type: 'keys', keys: v.split(',').map((x) => x.trim()).filter(Boolean) } : a.type === 'text' ? { type: 'text', text: v } : { type: a.type, argv: v.split(',').map((x) => x.trim()).filter(Boolean) });
  return <div className="steps">
    {steps.map((step, index) => <div className="step-row" key={index}>
      <span className="step-number">{index + 1}</span>
      <select className="input" value={step.action.type} onChange={(e) => update(index, { action: withValue({ type: e.target.value as StepAction['type'] }, '') })}><option value="keys">{t('step.shortcut')}</option><option value="app">{t('step.app')}</option><option value="command">{t('step.command')}</option><option value="text">{t('step.text')}</option></select>
      <input className="input" value={value(step.action)} placeholder={step.action.type === 'keys' ? 'ctrl, c' : step.action.type === 'text' ? t('editor.textToType') : 'xdg-open, https://…'} onChange={(e) => update(index, { action: withValue(step.action, e.target.value) })} />
      <label className="delay-input" title={t('step.delay')}><input className="input" type="number" min={0} max={10000} step={100} value={step.delay_ms} onChange={(e) => update(index, { delay_ms: Math.max(0, Math.min(10000, Number(e.target.value) || 0)) })} /><span>ms</span></label>
      <div className="step-tools"><button type="button" className="icon-btn" disabled={index === 0} onClick={() => move(index, -1)} title={t('step.up')}><ArrowUp size={13} /></button><button type="button" className="icon-btn" disabled={index === steps.length - 1} onClick={() => move(index, 1)} title={t('step.down')}><ArrowDown size={13} /></button><button type="button" className="icon-btn" onClick={() => onChange(steps.filter((_, i) => i !== index))} title={t('common.remove')}><Trash2 size={13} /></button></div>
    </div>)}
    {steps.length < 10 && <button type="button" className="button secondary small" onClick={() => onChange([...steps, { action: { type: 'keys', keys: [] }, delay_ms: steps.length ? 200 : 0 }])}><Plus size={13} /> {t('step.add')}</button>}
  </div>;
}

/** Upload from this computer or import from a pasted link; returns the stored image reference. */
export function UploadOrLink({ kind, onDone }: { kind: 'icon' | 'background'; onDone: (ref: string, name: string) => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const run = async (task: () => Promise<{ ref: string; name: string }>) => {
    setBusy(true); setMessage('');
    try { const result = await task(); onDone(result.ref, result.name); setUrl(''); setLinkOpen(false); setMessage(t('upload.applied', { name: result.name })); }
    catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  };
  return <div className="upload-or-link">
    <div className="upload-buttons">
      <button type="button" className="button secondary small" disabled={busy} onClick={() => fileInput.current?.click()}><Upload size={13} /> {t('upload.fromComputer')}</button>
      <button type="button" className={`button small ${linkOpen ? 'primary' : 'secondary'}`} disabled={busy} onClick={() => setLinkOpen(!linkOpen)}><Link2 size={13} /> {t('upload.pasteLink')}</button>
      <input ref={fileInput} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/x-icon,image/svg+xml,.ico,.svg" onChange={(e) => { const file = e.target.files?.[0]; if (file) run(() => api.uploadIcon(file, kind)); e.target.value = ''; }} />
    </div>
    {linkOpen && <form className="link-row" onSubmit={(e) => { e.preventDefault(); if (url.trim()) run(() => api.importIconUrl(url.trim(), kind)); }}>
      <input className="input" autoFocus value={url} onChange={(e) => setUrl(e.target.value)} onPaste={(e) => { const pasted = e.clipboardData.getData('text').trim(); if (/^https?:\/\//i.test(pasted)) { e.preventDefault(); setUrl(pasted); run(() => api.importIconUrl(pasted, kind)); } }} placeholder={t('upload.linkPlaceholder')} />
      <button className="button secondary small" disabled={busy || !url.trim()}>{busy ? t('common.downloading') : t('common.import')}</button>
    </form>}
    {(busy || message) && <small className="upload-message">{busy ? t('upload.processing') : message}</small>}
  </div>;
}

export function LcdPreview({ keyId, config }: { keyId: string; config: ButtonConfig }) {
  const [src, setSrc] = useState<string>();
  const [error, setError] = useState('');
  const payload = JSON.stringify(config);
  useEffect(() => {
    let cancelled = false; let url: string | undefined;
    const timer = window.setTimeout(async () => {
      try { url = await api.renderTile(keyId, config); if (!cancelled) { setSrc(url); setError(''); } } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : String(e)); }
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); if (url) window.setTimeout(() => URL.revokeObjectURL(url!), 2000); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyId, payload]);
  return <div className="lcd-preview"><div className={`lcd-frame ${keyId === WIDE_KEY ? 'wide' : ''}`}>{src ? <img src={src} alt={t('preview.alt')} /> : <span>{t('preview.rendering')}</span>}</div><small>{error ? t('preview.unavailable', { error }) : t('preview.note')}</small></div>;
}

type EditorProps = {
  keyId: string; hardwareInput?: string; editor: ButtonConfig; setEditor: (config: ButtonConfig) => void; saved?: ButtonConfig;
  apps: InstalledApp[]; profiles: { id: string; name: string; active: number }[]; backend?: string | null;
  pages: Page[]; activePageId?: string; onCreatePage: (name: string) => Promise<string>;
  onSave: () => void; onClear: () => void; onTest: () => void; onClose: () => void; onChooseIcon: () => void; saving: boolean; testing: boolean;
};

export function KeyEditor({ keyId, hardwareInput, editor, setEditor, saved, apps, profiles, backend, pages, activePageId, onCreatePage, onSave, onClear, onTest, onClose, onChooseIcon, saving, testing }: EditorProps) {
  const wide = keyId === WIDE_KEY;
  const uiType = uiTypeOf(editor);
  const [autoIcon, setAutoIcon] = useState('');
  const [creatingPage, setCreatingPage] = useState(false);
  const createPageForKey = async () => {
    setCreatingPage(true);
    try { set({ type: 'page', page: await onCreatePage(editor.title.trim() || t('pages.new')) }); } catch { /* onCreatePage already showed the error */ } finally { setCreatingPage(false); }
  };
  const set = (patch: Partial<ButtonConfig>) => setEditor({ ...editor, ...patch });
  const appMatch = useMemo(() => (editor.type === 'app' || editor.type === 'command') ? matchApp(editor.argv, apps) : undefined, [editor.type, editor.argv, apps]);
  const lastArgv = useRef('');
  useEffect(() => {
    // Installed programs bring their own icon automatically when the key has none.
    const argv = JSON.stringify(editor.argv ?? []);
    if (argv === lastArgv.current) return;
    lastArgv.current = argv;
    if (appMatch?.icon && !editor.icon) { setEditor({ ...editor, icon: appMatch.icon, icon_color: editor.icon_color }); setAutoIcon(appMatch.name); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appMatch]);
  const chooseType = (value: UiType) => {
    if (value === 'media') return set({ type: 'keys', keys: ['playpause'], title: editor.title || t('media.playpause') });
    const defaults: Partial<ButtonConfig> = value === 'keys' ? { keys: editor.keys?.length ? editor.keys : ['ctrl', 'c'] } : value === 'app' || value === 'command' ? { argv: editor.argv ?? [] } : value === 'text' ? { text: editor.text ?? '' } : value === 'profile' ? { profile: editor.profile ?? 'next' } : value === 'page' ? { page: editor.page ?? 'back' } : value === 'multi' ? { steps: editor.steps?.length ? editor.steps : [{ action: { type: 'keys', keys: ['ctrl', 'c'] }, delay_ms: 0 }] } : {};
    set({ type: value, ...defaults });
  };
  const iconColorMode = editor.icon_color === 'original' ? 'original' : editor.icon_color ? 'custom' : 'auto';
  const displayMode = editor.display?.mode ?? 'clock';
  const renderer = editor.display?.renderer ?? 'deckforge';
  const setDisplay = (patch: Partial<NonNullable<ButtonConfig['display']>>) => set({ display: { mode: displayMode, clock_format: editor.display?.clock_format ?? '24h', renderer, show_date: editor.display?.show_date ?? true, style: editor.display?.style ?? 'classic', ...patch } });
  const hostDrawn = !wide || displayMode === 'image' || renderer === 'deckforge';
  const titleMode = editor.title_position ?? 'auto';
  return <div className="card editor-card">
    <div className="card-head"><div><div className="eyebrow">{wide ? t('editor.wide.eyebrow') : t('editor.button.eyebrow')}</div><h3>{wide ? t('editor.wide.title') : t('editor.position', { pos: keyId.replace('_', ' · ') })}</h3></div><button className="icon-btn" onClick={onClose}><X size={17} /></button></div>
    <div className="selected-key-summary"><span className="summary-position">{wide ? <Clock3 size={15} /> : keyId}</span><span><b>{t('editor.input')}</b><small>{hardwareInput ?? t('editor.inputUnknown')}</small></span></div>
    {!hostDrawn
      ? <div className="lcd-preview"><div className="firmware-display">{displayMode === 'stats' ? <><div className="stats"><span>CPU</span><span>RAM</span><span>GPU</span></div><small>{t('editor.fw.stats')}</small></> : <><span>{new Date().toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit', hour12: editor.display?.clock_format === '12h' })}</span><small>{t('editor.fw.clock')}</small></>}</div><small>{t('editor.fw.note')}</small></div>
      : <LcdPreview keyId={keyId} config={editor} />}

    {wide && <>
      <label className="field-label">{t('editor.wide.shows')}</label>
      <select className="input" value={displayMode} onChange={(e) => setDisplay({ mode: e.target.value as 'clock' | 'stats' | 'image' })}>
        <option value="clock">{t('display.clock')}</option><option value="stats">{t('display.stats')}</option><option value="image">{t('display.image')}</option>
      </select>
      {displayMode !== 'image' && <><label className="field-label">{t('display.renderer')}</label><div className="segmented"><button type="button" className={renderer === 'deckforge' ? 'active' : ''} onClick={() => setDisplay({ renderer: 'deckforge' })}>{t('display.renderer.deckforge')}</button><button type="button" className={renderer === 'firmware' ? 'active' : ''} onClick={() => setDisplay({ renderer: 'firmware' })}>{t('display.renderer.firmware')}</button></div></>}
      {displayMode === 'clock' && renderer === 'deckforge' && <><label className="field-label">{t('display.clockStyle')}</label><div className="segmented">{([['classic', 'display.style.classic'], ['dev', 'display.style.dev']] as const).map(([style, label]) => <button key={style} type="button" className={(editor.display?.style ?? 'classic') === style ? 'active' : ''} onClick={() => setDisplay({ style })}>{t(label)}</button>)}</div>{editor.display?.style === 'dev' && <div className="field-note">{t('display.devNote')}</div>}</>}
      {displayMode === 'clock' && <><label className="field-label">{t('display.timeFormat')}</label><div className="segmented">{(['24h', '12h'] as const).map((f) => <button key={f} type="button" className={(editor.display?.clock_format ?? '24h') === f ? 'active' : ''} onClick={() => setDisplay({ clock_format: f })}>{f === '24h' ? t('display.24h') : t('display.12h')}</button>)}{renderer === 'deckforge' && <button type="button" className={editor.display?.show_date !== false ? 'active' : ''} onClick={() => setDisplay({ show_date: editor.display?.show_date === false })}>{t('display.showDate')}</button>}</div></>}
      <div className="field-note">{displayMode === 'image' ? t('display.note.image') : displayMode === 'stats' && renderer === 'deckforge' ? t('display.note.stats') : renderer === 'deckforge' ? t('display.note.deckforge') : t('display.note.firmware')}</div>
      <label className="field-label">{t('doubleTap.label')}</label>
      <select className="input" value={editor.double_tap?.type === 'none' ? 'none' : editor.double_tap?.type === 'page' ? editor.double_tap.page ?? 'next' : editor.double_tap ? 'custom' : 'next'} onChange={(e) => set({ double_tap: e.target.value === 'none' ? { type: 'none' } : { type: 'page', page: e.target.value } })}>
        {PAGE_TARGETS.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
        <optgroup label={t('doubleTap.openAPage')}>{pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
        {editor.double_tap && editor.double_tap.type !== 'page' && editor.double_tap.type !== 'none' && <option value="custom" disabled>{t('doubleTap.customOption')}</option>}
        <option value="none">{t('doubleTap.none')}</option>
      </select>
      <div className="field-note">{t('doubleTap.note')}</div>
    </>}

    <label className="field-label">{wide ? t('editor.name') : t('editor.nameOnKey')}</label>
    <input className="input" value={editor.title} maxLength={48} onChange={(e) => set({ title: e.target.value })} placeholder={t('editor.name.placeholder')} />

    <label className="field-label">{wide ? t('editor.wideAction') : t('editor.linuxAction')}</label>
    <select className="input" value={uiType} onChange={(e) => chooseType(e.target.value as UiType)}>{actionOptions.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select>

    {uiType === 'keys' && <><label className="field-label">{t('editor.keys')} <span>{t('editor.keys.hint')}</span></label><ShortcutRecorder keys={editor.keys ?? []} onChange={(keys) => set({ keys })} /><div className="field-note">{t('editor.keys.note')}</div></>}
    {uiType === 'media' && <><label className="field-label">{t('action.media')}</label><div className="chip-grid">{MEDIA_KEYS.map(([key, label]) => <button type="button" key={key} className={`chip ${editor.keys?.[0] === key ? 'active' : ''}`} onClick={() => set({ keys: [key], title: !editor.title || MEDIA_KEYS.some(([, l]) => t(l) === editor.title) ? t(label) : editor.title })}>{t(label)}</button>)}</div><div className="field-note">{t('editor.media.note')}</div></>}
    {(uiType === 'app' || uiType === 'command') && <>
      {uiType === 'app' && <><label className="field-label">{t('editor.installedApp')} <span>{t('common.optional')}</span></label><select className="input app-picker" value={apps.find((app) => JSON.stringify(app.argv) === JSON.stringify(editor.argv))?.id ?? ''} onChange={(e) => { const selected = apps.find((app) => app.id === e.target.value); if (selected) { setEditor({ ...editor, type: 'app', title: editor.title || selected.name.slice(0, 48), argv: [...selected.argv], icon: selected.icon ?? editor.icon }); setAutoIcon(selected.icon ? selected.name : ''); } }}><option value="">{t('editor.pickApp')}</option>{apps.map((app) => <option key={app.id} value={app.id}>{app.name}</option>)}</select></>}
      <label className="field-label">{uiType === 'app' ? t('editor.exeOrSite') : t('editor.exeAndArgs')} <span>{t('editor.commaSeparated')}</span></label>
      <input className="input" value={(editor.argv ?? []).join(', ')} onChange={(e) => set({ argv: e.target.value.split(',').map((v) => v.trim()).filter(Boolean) })} placeholder={uiType === 'app' ? t('editor.argv.placeholderApp') : 'firefox, --private-window'} />
      <div className="field-note">{t('editor.argv.note')}{autoIcon && <> <b>{t('editor.autoIcon', { name: autoIcon })}</b></>}</div>
    </>}
    {uiType === 'text' && <><label className="field-label">{t('editor.textToType')} <span>{(editor.text ?? '').length}/1000</span></label><textarea className="input textarea" maxLength={1000} value={editor.text ?? ''} onChange={(e) => set({ text: e.target.value })} placeholder={t('editor.text.placeholder')} /><div className="field-note">{t('editor.text.note')}{backend === 'ydotool' && ' ' + t('editor.text.ydotool')}</div></>}
    {uiType === 'profile' && <><label className="field-label">{t('editor.targetProfile')}</label><select className="input" value={editor.profile ?? 'next'} onChange={(e) => set({ profile: e.target.value })}><option value="next">{t('editor.profile.next')}</option><option value="previous">{t('editor.profile.previous')}</option>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}{p.active ? ` (${t('common.activeLower')})` : ''}</option>)}</select><div className="field-note">{t('editor.profile.note')}</div></>}
    {uiType === 'page' && <><label className="field-label">{t('editor.targetPage')}</label><select className="input" value={editor.page ?? 'back'} onChange={(e) => set({ page: e.target.value })}>{PAGE_TARGETS.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}<optgroup label={t('editor.pagesInProfile')}>{pages.map((p) => <option key={p.id} value={p.id} disabled={p.id === activePageId}>{p.name}{p.id === activePageId ? ` (${t('editor.thisPage')})` : ''}</option>)}{editor.page && !PAGE_TARGETS.some(([t]) => t === editor.page) && !pages.some((p) => p.id === editor.page) && <option value={editor.page}>{t('editor.deletedPage')}</option>}</optgroup></select>
      <button type="button" className="button secondary page-create" disabled={creatingPage} onClick={createPageForKey}><FolderPlus size={14} /> {creatingPage ? t('editor.creatingPage') : t('editor.createPageForKey', { name: editor.title.trim() || t('pages.new') })}</button>
      <div className="field-note">{t('editor.page.note')}</div></>}
    {uiType === 'multi' && <><label className="field-label">{t('editor.steps')} <span>{t('editor.steps.hint')}</span></label><StepsEditor steps={editor.steps ?? []} onChange={(steps) => set({ steps })} /></>}
    {uiType === 'none' && <div className="field-note">{t('editor.none.note')}</div>}

    {hostDrawn && <>
      <div className="editor-section-title">{wide && displayMode === 'image' ? t('display.customImage') : t('editor.appearance')}</div>
      <label className="field-label">{t('editor.background')} <span>{wide ? '392×196' : '196×196'}; {t('editor.background.hint')}</span></label>
      <div className="icon-selection">{editor.background ? <img className="background-thumb" src={iconImage(editor.background, 'original', 128)} alt={t('editor.background')} /> : <span className="icon-selection-empty"><Image size={16} /></span>}<span className="icon-selection-info"><b>{editor.background ? t('editor.background.applied') : t('editor.background.none')}</b><small>{t('editor.background.sources')}</small></span>{editor.background && <button className="icon-btn" title={t('editor.background.remove')} onClick={() => set({ background: undefined, background_fit: undefined })}><X size={15} /></button>}</div>
      <UploadOrLink kind="background" onDone={(ref) => set({ background: ref })} />
      {editor.background && <div className="segmented fit-choice">{([['cover', 'editor.fit.cover'], ['contain', 'editor.fit.contain']] as const).map(([fit, label]) => <button key={fit} type="button" className={(editor.background_fit ?? 'cover') === fit ? 'active' : ''} onClick={() => set({ background_fit: fit === 'cover' ? undefined : fit })}>{t(label)}</button>)}</div>}
      <label className="field-label">{t('editor.bgColor')}</label>
      <div className="color-row"><input type="color" value={editor.color ?? '#252936'} onChange={(e) => set({ color: e.target.value })} /><span>{editor.color ?? '#252936'}</span><div className="swatches">{['#252936', '#101116', '#4c68ff', '#9a6bff', '#19ae87', '#ef8747', '#e5484d', '#f5c542'].map((c) => <button key={c} style={{ background: c }} onClick={() => set({ color: c })} />)}</div></div>
      <label className="field-label">{t('editor.icon')}</label>
      <div className="icon-selection">{editor.icon ? <img src={iconImage(editor.icon, editor.icon_color, 64)} alt={t('editor.icon.selectedAlt')} /> : <span className="icon-selection-empty"><Image size={16} /></span>}<span className="icon-selection-info"><b>{iconLabel(editor.icon, apps)}</b><small>{t('editor.icon.sources')}</small></span><button className="button secondary" onClick={onChooseIcon}>{t('common.library')}</button>{editor.icon && <button className="icon-btn" title={t('editor.icon.remove')} onClick={() => set({ icon: undefined })}><X size={15} /></button>}</div>
      <UploadOrLink kind="icon" onDone={(ref) => set({ icon: ref, icon_color: undefined })} />
      {editor.icon && <><label className="field-label">{t('iconColor.label')}</label><div className="segmented">{([['auto', 'iconColor.auto'], ['original', 'iconColor.original'], ['custom', 'iconColor.custom']] as const).map(([mode, label]) => <button key={mode} type="button" className={iconColorMode === mode ? 'active' : ''} onClick={() => set({ icon_color: mode === 'auto' ? undefined : mode === 'original' ? 'original' : (editor.icon_color && editor.icon_color !== 'original' ? editor.icon_color : '#ffffff') })}>{t(label)}</button>)}{iconColorMode === 'custom' && <input type="color" value={editor.icon_color} onChange={(e) => set({ icon_color: e.target.value })} />}</div><div className="field-note">{t('iconColor.note')}</div></>}
      <label className="field-label">{t('editor.titleOnLcd')}</label>
      <div className="segmented">{([['auto', 'titlePos.auto'], ['none', 'titlePos.none'], ['top', 'titlePos.top'], ['middle', 'titlePos.middle'], ['bottom', 'titlePos.bottom']] as const).map(([mode, label]) => <button key={mode} type="button" className={titleMode === mode ? 'active' : ''} onClick={() => set({ title_position: mode === 'auto' ? undefined : mode })}>{t(label)}</button>)}<input type="color" title={t('editor.titleColor')} value={editor.title_color ?? '#ffffff'} onChange={(e) => set({ title_color: e.target.value })} /></div>
      <div className="field-note">{t('editor.title.note')}</div>
    </>}

    <div className="editor-actions"><button className="button subtle" onClick={onClear}>{t('common.clear')}</button><button className="button secondary" disabled={!saved || testing} title={saved?.type === 'keys' || saved?.type === 'text' ? t('editor.test.delayed') : t('editor.test.now')} onClick={onTest}><Play size={14} /> {t('common.test')}</button><button className="button primary" onClick={onSave} disabled={saving}>{saving ? t('common.saving') : <><Check size={15} /> {t('common.save')}</>}</button></div>
  </div>;
}
