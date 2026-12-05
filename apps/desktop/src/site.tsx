import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import * as Accordion from '@radix-ui/react-accordion';
import * as Dialog from '@radix-ui/react-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import * as Toast from '@radix-ui/react-toast';
import { ArrowRight, Check, ChevronDown, Clock3, Copy, FolderOpen, Github, Image, KeyRound, Layers3, Linkedin, Loader2, Moon, Power, RefreshCw, ShieldCheck, Sun, Terminal, X, Zap } from 'lucide-react';
import App from './App';
import { t, getLocale, useT } from './i18n';

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
/** Served from a public site (Vercel) instead of the local DeckForge at 127.0.0.1:8765. */
export const isHosted = !LOCAL_HOSTS.has(window.location.hostname) && window.location.protocol !== 'tauri:';
const REPO = 'https://github.com/Vinishireis/ulanzi-d200h-linux';
const THEME_KEY = 'deckforge-theme';

type Probe = { state: 'checking' } | { state: 'offline' } | { state: 'outdated' } | { state: 'foreign' } | { state: 'blocked' | 'ready'; version: string };
const HELLO = 'http://127.0.0.1:8765/api/hello';

/** Ask the DeckForge on this computer whether it runs and allows this site. */
async function probeOnce(): Promise<Probe> {
  try {
    const response = await fetch(HELLO, { cache: 'no-store' });
    if (response.status === 404) return { state: 'outdated' };
    if (!response.ok) return { state: 'foreign' };
    const hello = await response.json();
    return { state: hello.online_editor ? 'ready' : 'blocked', version: hello.version };
  } catch {
    // A DeckForge that does not accept this site's address answers without CORS
    // headers, which fails like "nothing listening". An opaque no-cors request
    // tells the two apart without the API trusting this site.
    try { await fetch(HELLO, { mode: 'no-cors', cache: 'no-store' }); return { state: 'foreign' }; } catch { return { state: 'offline' }; }
  }
}

/** On the first visit the browser may still be asking for local-network access: retry briefly before giving up. */
async function probe(attempts = 1): Promise<Probe> {
  for (let attempt = 1; ; attempt++) {
    const result = await probeOnce();
    if (result.state !== 'offline' || attempt >= attempts) return result;
    await new Promise((resolve) => window.setTimeout(resolve, 800));
  }
}

function useTheme() {
  const [dark, setDarkState] = useState(() => {
    try { const saved = localStorage.getItem(THEME_KEY); return saved ? saved !== 'light' : !window.matchMedia('(prefers-color-scheme: light)').matches; } catch { return true; }
  });
  const setDark = (value: boolean) => { setDarkState(value); try { localStorage.setItem(THEME_KEY, value ? 'dark' : 'light'); } catch { /* private mode */ } };
  return [dark, setDark] as const;
}

/** Hosted entry point: the site until this computer's DeckForge is reachable and allowed, then the editor. */
export function SiteGate() {
  const [status, setStatus] = useState<Probe>({ state: 'checking' });
  const [entered, setEntered] = useState(false);
  const busy = useRef(false);
  const check = useCallback(async (attempts = 1) => {
    if (busy.current) return;  // the first-load retries take about as long as the polling interval
    busy.current = true;
    try { setStatus(await probe(attempts)); } finally { busy.current = false; }
  }, []);
  useEffect(() => {
    void check(5);
    const timer = window.setInterval(() => { if (!entered) void check(); }, 4000);
    return () => window.clearInterval(timer);
  }, [check, entered]);
  useEffect(() => { if (status.state === 'ready' && new URLSearchParams(window.location.search).has('editor')) setEntered(true); }, [status.state]);
  if (entered && status.state === 'ready') return <App />;
  return <Site status={status} onRetry={() => { setStatus({ state: 'checking' }); void check(3); }} onEnter={() => { setEntered(true); history.replaceState(null, '', '?editor'); }} />;
}

const steps = (): { id: string; title: string; note: string; commands: string[] }[] => [
  { id: 'install', title: t('site.step.install'), note: t('site.step.install.note'), commands: [
    `git clone ${REPO}.git`, 'cd ulanzi-d200h-linux', './scripts/install-user.sh'] },
  { id: 'usb', title: t('site.step.usb'), note: t('site.step.usb.note'), commands: [
    'sudo install -m 644 installers/udev/99-deckforge-d200h.rules /etc/udev/rules.d/', 'sudo udevadm control --reload-rules && sudo udevadm trigger', 'sudo ./scripts/setup-wayland-input.sh'] },
  { id: 'connect', title: t('site.step.connect'), note: t('site.step.connect.note'), commands: [
    './scripts/enable-autostart.sh', 'deckforge online on'] },
];

const features = () => [
  { icon: Layers3, title: t('site.feature.pages.title'), text: t('site.feature.pages.text') },
  { icon: Clock3, title: t('site.feature.clock.title'), text: t('site.feature.clock.text') },
  { icon: Zap, title: t('site.feature.actions.title'), text: t('site.feature.actions.text') },
  { icon: Image, title: t('site.feature.icons.title'), text: t('site.feature.icons.text') },
  { icon: Power, title: t('site.feature.autostart.title'), text: t('site.feature.autostart.text') },
  { icon: ShieldCheck, title: t('site.feature.local.title'), text: t('site.feature.local.text') },
];

const faq = () => [
  { q: t('site.faq.access.q'), a: t('site.faq.access.a') },
  { q: t('site.faq.network.q'), a: t('site.faq.network.a') },
  { q: t('site.faq.os.q'), a: t('site.faq.os.a') },
  { q: t('site.faq.stop.q'), a: t('site.faq.stop.a') },
  { q: t('site.faq.official.q'), a: t('site.faq.official.a') },
];

const STATE_COPY = (): Record<Probe['state'], { title: string; text: string }> => ({
  checking: { title: t('site.state.checking.title'), text: t('site.state.checking.text') },
  offline: { title: t('site.state.offline.title'), text: t('site.state.offline.text') },
  outdated: { title: t('site.state.outdated.title'), text: t('site.state.outdated.text') },
  foreign: { title: t('site.state.foreign.title'), text: t('site.state.foreign.text', { origin: window.location.origin }) },
  blocked: { title: t('site.state.blocked.title'), text: t('site.state.blocked.text') },
  ready: { title: t('site.state.ready.title'), text: t('site.state.ready.text') },
});

function Site({ status, onRetry, onEnter }: { status: Probe; onRetry: () => void; onEnter: () => void }) {
  useT();
  const [dark, setDark] = useTheme();
  // The message outlives `open`, so the toast keeps its text while it animates out.
  const [toast, setToast] = useState({ message: '', open: false }); const [toastNonce, setToastNonce] = useState(0);
  const notify = (message: string) => { setToast({ message, open: true }); setToastNonce((n) => n + 1); };
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); notify(t('site.copied')); } catch { notify(t('site.copyFailed')); }
  };
  useEffect(() => { if (status.state === 'ready') notify(t('site.found')); }, [status.state]);
  useEffect(() => { document.documentElement.classList.toggle('light', !dark); }, [dark]);
  const copyText = STATE_COPY()[status.state];
  return <Toast.Provider swipeDirection="right" duration={4000}>
    <div className={`site ${dark ? '' : 'light'}`}>
      <header className="site-top">
        <a className="site-brand" href="#inicio" aria-label={t('site.homeAria')}><img src="/favicon.svg" alt="" width={30} height={30} /><span>DeckForge<small>{t('site.brandSub')}</small></span></a>
        <nav className="site-nav" aria-label={t('site.nav')}><a href="#recursos">{t('site.nav.features')}</a><a href="#instalar">{t('site.step.install')}</a><a href="#perguntas">{t('site.nav.faq')}</a></nav>
        <div className="site-actions">
          <button className="site-icon-btn" onClick={() => setDark(!dark)} aria-label={dark ? t('site.useLight') : t('site.useDark')} title={dark ? t('site.lightMode') : t('site.darkMode')}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
          <a className="site-icon-btn" href={REPO} target="_blank" rel="noreferrer" aria-label={t('site.source')} title={t('site.source')}><Github size={17} /></a>
        </div>
      </header>

      <main>
        <section className="site-hero" id="inicio">
          <div className="site-hero-copy">
            <span className="site-eyebrow"><i />{t('site.hero.eyebrow')}</span>
            <h1>{t('site.hero.title1')} <em>{t('site.hero.title2')}</em></h1>
            <p>{t('site.hero.text')}</p>
            <div className={`site-status ${status.state}`} role="status" aria-live="polite">
              <span className="site-status-icon">{status.state === 'checking' ? <Loader2 size={18} className="spin" /> : status.state === 'ready' ? <Check size={18} /> : status.state === 'blocked' || status.state === 'foreign' ? <KeyRound size={18} /> : <Power size={18} />}</span>
              <div><b>{copyText.title}</b><span>{copyText.text}</span>
                {status.state === 'blocked' && <button className="site-command inline" onClick={() => copy('deckforge online on')}><code>deckforge online on</code><Copy size={14} /></button>}
              </div>
            </div>
            <div className="site-cta">
              {status.state === 'ready'
                ? <button className="site-button primary" onClick={onEnter}>{t('site.openEditor')} <ArrowRight size={16} /></button>
                : <a className="site-button primary" href="#instalar">{t('site.installCta')} <ArrowRight size={16} /></a>}
              <button className="site-button" onClick={onRetry}><RefreshCw size={15} /> {t('site.checkAgain')}</button>
              <SecurityDialog />
            </div>
          </div>
          <DeviceMock />
        </section>

        <section className="site-section" id="recursos">
          <span className="site-eyebrow"><i />{t('site.features.eyebrow')}</span>
          <h2>{t('site.features.title')}</h2>
          <div className="site-features">{features().map(({ icon: Icon, title, text }) => <article key={title} className="site-card"><span className="site-card-icon"><Icon size={18} /></span><h3>{title}</h3><p>{text}</p></article>)}</div>
        </section>

        <section className="site-section" id="instalar">
          <span className="site-eyebrow"><i />{t('site.install.eyebrow')}</span>
          <h2>{t('site.install.title')}</h2>
          <Tabs.Root className="site-tabs" defaultValue="install">
            <Tabs.List className="site-tab-list" aria-label={t('site.install.aria')}>{steps().map((step, index) => <Tabs.Trigger key={step.id} value={step.id} className="site-tab"><span>{index + 1}</span>{step.title}</Tabs.Trigger>)}</Tabs.List>
            {steps().map((step) => <Tabs.Content key={step.id} value={step.id} className="site-tab-panel">
              <p>{step.note}</p>
              <div className="site-terminal">{step.commands.map((command) => <button key={command} className="site-command" onClick={() => copy(command)} title={t('site.copy')}><span>$</span><code>{command}</code><Copy size={14} /></button>)}</div>
              <button className="site-copy-all" onClick={() => copy(step.commands.join('\n'))}><Copy size={13} /> {t('site.copyAll')}</button>
            </Tabs.Content>)}
          </Tabs.Root>
        </section>

        <section className="site-section" id="perguntas">
          <span className="site-eyebrow"><i />{t('site.faq.eyebrow')}</span>
          <h2>{t('site.faq.title')}</h2>
          <Accordion.Root type="single" collapsible className="site-faq">{faq().map(({ q, a }, index) => <Accordion.Item key={q} value={`q${index}`} className="site-faq-item">
            <Accordion.Header><Accordion.Trigger className="site-faq-trigger">{q}<ChevronDown size={17} /></Accordion.Trigger></Accordion.Header>
            <Accordion.Content className="site-faq-content"><p>{a}</p></Accordion.Content>
          </Accordion.Item>)}</Accordion.Root>
        </section>
      </main>

      <footer className="site-footer">
        <span>{t('site.footer.license')}</span>
        <span>{t('site.footer.madeBy')} <a href="https://www.vinishireis.dev.br" target="_blank" rel="noreferrer">Vinícius Nishimura Reis</a>
          <a className="site-icon-btn small" href="https://github.com/Vinishireis" target="_blank" rel="noreferrer" aria-label={t('site.footer.github')}><Github size={15} /></a>
          <a className="site-icon-btn small" href="https://www.linkedin.com/in/vinicius-nishimura-reis/" target="_blank" rel="noreferrer" aria-label={t('site.footer.linkedin')}><Linkedin size={15} /></a></span>
      </footer>
    </div>
    <Toast.Root key={toastNonce} className="toast" open={toast.open} onOpenChange={(open) => setToast((current) => ({ ...current, open }))}>
      <span className="toast-icon"><Check size={16} /></span><Toast.Description className="toast-description">{toast.message}</Toast.Description>
      <Toast.Close className="toast-close" aria-label={t('toast.close')}><X size={14} /></Toast.Close>
    </Toast.Root>
    <Toast.Viewport className="toast-viewport" label={t('toast.region')} />
  </Toast.Provider>;
}

function SecurityDialog() {
  return <Dialog.Root>
    <Dialog.Trigger asChild><button className="site-button ghost"><ShieldCheck size={15} /> {t('site.security.button')}</button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay" /><Dialog.Content className="dialog-content site-dialog">
      <Dialog.Title className="dialog-title">{t('site.security.title')}</Dialog.Title>
      <Dialog.Description className="dialog-description">{t('site.security.desc')}</Dialog.Description>
      <ol className="site-dialog-steps">
        <li><Terminal size={16} /><span>{t('site.security.1')}</span></li>
        <li><KeyRound size={16} /><span>{t('site.security.2')}</span></li>
        <li><FolderOpen size={16} /><span>{t('site.security.3')}</span></li>
        <li><ShieldCheck size={16} /><span>{t('site.security.4')}</span></li>
      </ol>
      <div className="dialog-actions"><Dialog.Close asChild><button className="button primary">{t('site.security.ok')}</button></Dialog.Close></div>
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}

const codeLines = () => ['git commit -m "feat: deck"', 'npm run dev', 'deckforge online on', t('site.mock.loop')];

/** D200H front with the animated developer clock, as the LCD shows it. */
function DeviceMock() {
  const [line, setLine] = useState(0);
  const [time, setTime] = useState(() => new Date());
  useEffect(() => {
    const typing = window.setInterval(() => setLine((n) => (n + 1) % codeLines().length), 3600);
    const clock = window.setInterval(() => setTime(new Date()), 10000);
    return () => { window.clearInterval(typing); window.clearInterval(clock); };
  }, []);
  const keys = ['GitHub', 'VS Code', 'Spotify', 'YouTube', 'Terminal', t('site.mock.media'), t('site.copy'), t('site.mock.paste'), t('site.mock.capture'), t('site.mock.files'), t('site.mock.back'), t('site.mock.undo'), t('site.mock.save')];
  return <div className="site-device" aria-hidden="true">
    <div className="site-device-screen">
      {keys.map((label, index) => <span key={label} className={`site-key k${index}`}>{label}</span>)}
      <div className="site-wide">
        <div className="site-wide-bar"><i /><i /><i /><span>clock.ts</span></div>
        <div className="site-wide-code"><span className="kw">const</span> <span className="nm">now</span> =</div>
        <div className="site-wide-time">{time.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' })}</div>
        {(() => { const CODE_LINES = codeLines(); return <div className="site-wide-term"><span>$</span><code key={line} style={{ '--chars': CODE_LINES[line].length } as CSSProperties}>{CODE_LINES[line]}</code></div>; })()}
      </div>
    </div>
    <div className="site-device-label">ULANZI D200H <small>· DECKFORGE</small></div>
  </div>;
}
