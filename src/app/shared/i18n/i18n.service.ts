// Runtime language switching (English / Arabic) for the whole app.
// Keys are the English UI text itself: English needs no dictionary and any string that is
// not translated yet falls back to readable English instead of showing a key.
import { computed, inject, Injectable, signal } from '@angular/core';
import { AppStateService } from '../services/app-state.service';
import AR from './ar.json';
import EN from './en.json';
import SYSTEM_AR from './ar.system.json';

export type Lang = 'en' | 'ar';
const STORAGE_KEY = 'his_lang';
const DICTIONARIES: Record<Lang, Record<string, string>> = { ar: { ...SYSTEM_AR, ...AR }, en: EN };

/** Locale used by date/number helpers that live outside Angular DI (e.g. booking.utils). */
let currentLocale = 'en-GB';
export const formatLocale = () => currentLocale;

@Injectable({ providedIn: 'root' })
export class I18nService {
  private appState = inject(AppStateService);
  private observer?: MutationObserver;
  private translating = false;
  private translationQueued = false;
  private readonly originalText = new WeakMap<Text, string>();
  private readonly renderedText = new WeakMap<Text, string>();
  private readonly originalAttributes = new WeakMap<Element, Map<string, string>>();
  private readonly renderedAttributes = new WeakMap<Element, Map<string, string>>();

  readonly lang = signal<Lang>(this.readStored());
  readonly isAr = computed(() => this.lang() === 'ar');
  readonly dir = computed(() => (this.isAr() ? 'rtl' : 'ltr'));
  /** Arabic text with Latin digits and the Gregorian calendar — what clinics here read on schedules. */
  readonly locale = computed(() => (this.isAr() ? 'ar-EG-u-nu-latn-ca-gregory' : 'en-GB'));

  constructor() {
    this.apply(this.lang());
  }

  setLang(lang: Lang) {
    if (lang === this.lang()) return;
    this.lang.set(lang);
    localStorage.setItem(STORAGE_KEY, lang);
    this.apply(lang);
    // Translating continuously via MutationObserver can starve Angular while a
    // large routed layout is being created. Translation is refreshed explicitly
    // after navigation instead.
    this.observer?.disconnect();
    this.observer = undefined;
    this.translationQueued = false;
  }

  toggle() {
    this.setLang(this.isAr() ? 'en' : 'ar');
  }

  /** Re-apply direction/lang to <html> (e.g. after the switcher's "reset" put everything back to LTR). */
  reapply() {
    this.apply(this.lang());
  }

  /** Translate hard-coded legacy template text after a routed view is rendered. */
  refreshDocument() {
    queueMicrotask(() => this.translateDocument());
  }

  /** Translate English UI text. `{name}` placeholders are filled from params. */
  t(key: string, params?: Record<string, unknown>): string {
    if (key == null) return '';
    let s = DICTIONARIES[this.lang()][key] ?? key;
    if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v ?? ''));
    return s;
  }

  /** Pick the Arabic or English variant of a data field (names, lookups), falling back to whichever exists. */
  pick(en?: string | null, ar?: string | null): string {
    return (this.isAr() ? ar || en : en || ar) ?? '';
  }

  date(value: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
    if (!value) return '';
    // Date-only strings are calendar days: parse them as local midnight, not UTC.
    const d = typeof value === 'string' ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value) : value;
    return isNaN(d.getTime()) ? '' : d.toLocaleString(this.locale(), opts);
  }

  private apply(lang: Lang) {
    currentLocale = lang === 'ar' ? 'ar-EG-u-nu-latn-ca-gregory' : 'en-GB';
    const html = document.documentElement;
    html.setAttribute('lang', lang);
    html.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    document.body.classList.toggle('rtl', lang === 'ar');
    this.appState.updateState({ direction: lang === 'ar' ? 'rtl' : 'ltr' });
    queueMicrotask(() => this.translateDocument());
  }

  private startDocumentTranslation() {
    if (typeof document === 'undefined') return;
    queueMicrotask(() => this.translateDocument());
    this.observer = new MutationObserver(() => {
      if (this.translating || this.translationQueued) return;
      this.translationQueued = true;
      setTimeout(() => {
        this.translationQueued = false;
        this.translateDocument();
      });
    });
    this.observeDocument();
  }

  private translateDocument() {
    if (this.translating || typeof document === 'undefined') return;
    this.translating = true;
    // Text/attribute changes made below must not schedule another full document pass.
    // MutationObserver callbacks run asynchronously, after `translating` is reset.
    this.observer?.disconnect();
    try {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const textNode = node as Text;
        const parent = textNode.parentElement;
        // mat-icon text is a font ligature name ("edit", "delete"); translating it breaks the icon.
        if (!parent || parent.closest('script, style, code, pre, mat-icon, [translate="no"]')) continue;
        const lastRendered = this.renderedText.get(textNode);
        if (!this.originalText.has(textNode) || (lastRendered !== undefined && textNode.data !== lastRendered)) {
          this.originalText.set(textNode, textNode.data);
        }
        const original = this.originalText.get(textNode)!;
        const trimmed = original.trim();
        if (!trimmed) continue;
        const translated = this.t(trimmed);
        const rendered = original.replace(trimmed, translated);
        if (textNode.data !== rendered) textNode.data = rendered;
        this.renderedText.set(textNode, rendered);
      }

      for (const element of Array.from(document.querySelectorAll('[placeholder], [title], [aria-label]'))) {
        let originals = this.originalAttributes.get(element);
        if (!originals) {
          originals = new Map<string, string>();
          this.originalAttributes.set(element, originals);
          this.renderedAttributes.set(element, new Map<string, string>());
        }
        const renderedValues = this.renderedAttributes.get(element)!;
        for (const attribute of ['placeholder', 'title', 'aria-label']) {
          const current = element.getAttribute(attribute);
          if (current == null) continue;
          // A value we did not write ourselves came from Angular: treat it as the new source text.
          if (!originals.has(attribute) || current !== renderedValues.get(attribute)) originals.set(attribute, current);
          const translated = this.t(originals.get(attribute)!);
          renderedValues.set(attribute, translated);
          if (current !== translated) element.setAttribute(attribute, translated);
        }
      }
    } finally {
      this.translating = false;
      this.observeDocument();
    }
  }

  private observeDocument() {
    this.observer?.observe(document.documentElement, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }

  private readStored(): Lang {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'ar' ? 'ar' : 'en';
    } catch {
      return 'en';
    }
  }
}
