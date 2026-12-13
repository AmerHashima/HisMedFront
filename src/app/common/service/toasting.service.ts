// src\app\shared\Services\ToastingMessages\toasting-messages.service.ts
import { Injectable } from '@angular/core';
import { I18nService } from 'src/app/shared/i18n/i18n.service';
import { ToastrService } from 'ngx-toastr';
// import { TranslateService } from '@ngx-translate/core';
@Injectable({
  providedIn: 'root'
})
export class ToastingMessagesService {

  constructor(
    private _ToastrService: ToastrService,
    private i18n: I18nService,
    // private translateService: TranslateService
  ) { }

  showToast(toastMessage: string, type: 'success' | 'error' | 'info' | 'warning') {
    // const titleKey = `TOAST.${type.toUpperCase()}`;
    // const translatedTitle = this.translateService.instant(titleKey);
    const translatedTitle = this.i18n.t(type);

    // const message = this.translateService.instant(toastMessage);
    const message = this.i18n.t(toastMessage);

    this._ToastrService.clear();
    switch (type) {
      case 'success':
        this._ToastrService.success(message, translatedTitle);
        break;
      case 'error':
        this._ToastrService.error(message, translatedTitle);
        break;
      case 'info':
        this._ToastrService.info(message, translatedTitle);
        break;
      case 'warning':
        this._ToastrService.warning(message, translatedTitle);
        break;
    }
  }
}
