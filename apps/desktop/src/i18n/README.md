# Translations

The UI text lives in one dictionary per language:

- `en.ts`: English, the source of truth for the keys.
- `pt-BR.ts`: Brazilian Portuguese.
- `es.ts`: Latin-American Spanish.

Components call `t('some.key', { name })` (plain text) or `rich('some.key', { cmd: <code>…</code> })` (when a placeholder is a React element). Placeholders are written `{name}` in the dictionaries. `useT()` also returns `locale` and `setLocale`; the language selector lives in Settings.

## Adding a language

1. Copy `en.ts` to `<locale>.ts` (for example `fr.ts`) and type it like the others:

   ```ts
   import type en from './en';

   const fr: Record<keyof typeof en, string> = { /* … */ };

   export default fr;
   ```

2. Translate every value. Keep the keys and the `{placeholders}` unchanged.
3. Register it in `index.tsx`: import the file and add an entry to `LOCALES` with the language's own name as `label`. To pick it automatically from the browser language, extend `detectLocale()`.
4. Run `npm --prefix apps/desktop run build`. TypeScript fails if the new dictionary misses a key or has an extra one.

## Adding a string

Add the key to `en.ts` first, then to every other dictionary (the build fails until you do), and use it with `t('your.key')`.
