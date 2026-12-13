import { effect, inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { I18nService } from './i18n.service';

const DEFAULT_TITLE = 'HisMed - Hospital Information System';

/** Browser-tab titles ("HisMed - Dashboard") in the current language. */
@Injectable({ providedIn: 'root' })
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly i18n = inject(I18nService);
  private readonly routeTitle = signal(DEFAULT_TITLE);

  constructor() {
    super();
    effect(() => {
      this.title.setTitle(this.routeTitle().split(' - ').map(part => this.i18n.t(part)).join(' - '));
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.routeTitle.set(this.buildTitle(snapshot) ?? DEFAULT_TITLE);
  }
}
