import { Component, inject, signal } from '@angular/core';
import { MasterDataOptionsService } from 'src/app/common/master-data/master-data-options.service';
import { MasterDataComponent } from 'src/app/common/master-data/master-data.component';
import { MasterDataConfig } from 'src/app/common/master-data/master-data.model';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';

@Component({
  selector: 'app-tax-codes',
  standalone: true,
  imports: [MasterDataComponent],
  template: `<div class="p-3"><app-master-data [config]="config" /></div>`,
})
export class TaxCodesComponent {
  readonly config: MasterDataConfig = {
    url: 'v1/tax-codes',
    title: 'Tax codes',
    managePermission: PERMISSIONS.taxCodesManage,
    fields: [
      {
        key: 'countryId', label: 'Country', type: 'select', required: true,
        options: inject(MasterDataOptionsService).signalOf('v1/countries', 'id'),
      },
      { key: 'code', label: 'Code', required: true, maxLength: 20 },
      { key: 'nameAr', label: 'Arabic name', required: true, maxLength: 100 },
      { key: 'nameEn', label: 'English name', required: true, maxLength: 100 },
      {
        key: 'treatment', label: 'Tax treatment', type: 'select', required: true, default: 'Standard',
        options: signal([
          { value: 'Standard', en: 'Standard rate', ar: 'خاضع للضريبة' },
          { value: 'ZeroRated', en: 'Zero rated', ar: 'خاضع بنسبة صفر' },
          { value: 'Exempt', en: 'Exempt', ar: 'معفى' },
        ]),
      },
      { key: 'percentage', label: 'Rate %', type: 'number', required: true, default: 0 },
      { key: 'exemptionReasonCode', label: 'Exemption reason code', maxLength: 50 },
    ],
  };
}
