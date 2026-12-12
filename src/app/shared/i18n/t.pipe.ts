import { inject, Pipe, PipeTransform } from '@angular/core';
import { I18nService } from './i18n.service';

/** `{{ 'Book appointment' | t }}` or `{{ '{n} free' | t: { n: count } }}` */
@Pipe({ name: 't', standalone: true, pure: false })
export class TranslatePipe implements PipeTransform {
  private i18n = inject(I18nService);
  private lastKey?: string;
  private lastParams?: string;
  private lastLang?: string;
  private lastValue = '';

  transform(key: string | null | undefined, params?: Record<string, unknown>): string {
    if (key == null) return '';
    const lang = this.i18n.lang();
    const p = params ? JSON.stringify(params) : '';
    if (key === this.lastKey && p === this.lastParams && lang === this.lastLang) return this.lastValue;
    this.lastKey = key;
    this.lastParams = p;
    this.lastLang = lang;
    this.lastValue = this.i18n.t(key, params);
    return this.lastValue;
  }
}
