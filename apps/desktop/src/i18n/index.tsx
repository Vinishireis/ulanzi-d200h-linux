import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import en from './en';
import es from './es';
import ptBR from './pt-BR';

export type Key = keyof typeof en;
type Dictionary = Record<Key, string>;
type Vars = Record<string, string | number>;

/** Registered languages. `label` is shown in the language selector, in its own language. */
export const LOCALES = {
  en: { label: 'English', dict: en as Dictionary },
  'pt-BR': { label: 'Português (Brasil)', dict: ptBR },
  es: { label: 'Español', dict: es },
} satisfies Record<string, { label: string; dict: Dictionary }>;
export type Locale = keyof typeof LOCALES;

const STORAGE_KEY = 'deckforge-locale';
const isLocale = (value: unknown): value is Locale => typeof value === 'string' && value in LOCALES;

/** Saved choice first, then the browser language (es* → es, pt* → pt-BR), else English. */
function detectLocale(): Locale {
  try { const saved = localStorage.getItem(STORAGE_KEY); if (isLocale(saved)) return saved; } catch { /* private mode */ }
  const lang = (typeof navigator !== 'undefined' ? navigator.language : '').toLowerCase();
  if (lang.startsWith('es')) return 'es';
  if (lang.startsWith('pt')) return 'pt-BR';
  return 'en';
}

// Module-level copy of the active locale, so helpers outside components (labels, toasts) can translate too.
let current: Locale = detectLocale();
if (typeof document !== 'undefined') document.documentElement.lang = current;

export const getLocale = (): Locale => current;

/** Translate `key`, replacing `{name}` placeholders with `vars.name`. Falls back to English, then to the key. */
export function t(key: Key, vars?: Vars): string {
  const template = LOCALES[current].dict[key] ?? en[key] ?? key;
  return vars ? template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match)) : template;
}

/** Like `t`, but placeholders may be React nodes (e.g. `<b>` or `<code>` inside a sentence). */
export function rich(key: Key, vars: Record<string, ReactNode>): ReactNode {
  const template = LOCALES[current].dict[key] ?? en[key] ?? key;
  return template.split(/(\{\w+\})/g).map((part, index) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    return <Fragment key={index}>{name && name in vars ? vars[name] : part}</Fragment>;
  });
}

type I18nContextValue = { locale: Locale; setLocale: (locale: Locale) => void };
const I18nContext = createContext<I18nContextValue>({ locale: current, setLocale: () => {} });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(current);
  const setLocale = useCallback((next: Locale) => {
    current = next;
    try { localStorage.setItem(STORAGE_KEY, next); } catch { /* private mode */ }
    setLocaleState(next);
  }, []);
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Subscribes the component to language changes; returns the translators plus the active locale and its setter. */
export function useT() {
  const { locale, setLocale } = useContext(I18nContext);
  return { t, rich, locale, setLocale };
}
