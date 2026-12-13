import { Component } from '@angular/core';
import { MasterDataComponent } from 'src/app/common/master-data/master-data.component';
import { MasterDataConfig } from 'src/app/common/master-data/master-data.model';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';

@Component({
  selector: 'app-currencies',
  standalone: true,
  imports: [MasterDataComponent],
  template: `<div class="p-3"><app-master-data [config]="config" /></div>`,
})
export class CurrenciesComponent {
  readonly config: MasterDataConfig = {
    url: 'v1/currencies',
    title: 'Currencies',
    managePermission: PERMISSIONS.currenciesManage,
    fields: [
      { key: 'code', label: 'Code', required: true, maxLength: 20 },
      { key: 'nameAr', label: 'Arabic name', required: true, maxLength: 100 },
      { key: 'nameEn', label: 'English name', required: true, maxLength: 100 },
      { key: 'symbol', label: 'Symbol', maxLength: 10 },
      { key: 'decimalPlaces', label: 'Decimal places', type: 'number', required: true, default: 2 },
    ],
  };
}
