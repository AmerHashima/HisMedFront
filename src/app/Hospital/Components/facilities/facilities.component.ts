import { Component, inject, signal } from '@angular/core';
import { MasterDataOptionsService } from 'src/app/common/master-data/master-data-options.service';
import { MasterDataComponent } from 'src/app/common/master-data/master-data.component';
import { MasterDataConfig } from 'src/app/common/master-data/master-data.model';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';

@Component({
  selector: 'app-facilities',
  standalone: true,
  imports: [MasterDataComponent],
  template: `<div class="p-3"><app-master-data [config]="config" /></div>`,
})
export class FacilitiesComponent {
  private readonly options = inject(MasterDataOptionsService);

  readonly config: MasterDataConfig = {
    url: 'v1/facilities',
    title: 'Facilities',
    managePermission: PERMISSIONS.facilitiesManage,
    fields: [
      { key: 'code', label: 'Code', required: true, maxLength: 20 },
      { key: 'nameAr', label: 'Arabic name', required: true, maxLength: 200 },
      { key: 'nameEn', label: 'English name', required: true, maxLength: 200 },
      { key: 'countryCode', label: 'Country', type: 'select', required: true, options: this.options.signalOf('v1/countries', 'code') },
      { key: 'currencyCode', label: 'Currency', type: 'select', required: true, options: this.options.signalOf('v1/currencies', 'code') },
      {
        key: 'timeZoneId', label: 'Time zone', type: 'select', required: true, default: 'Africa/Cairo', formOnly: true,
        options: signal([
          { value: 'Africa/Cairo', en: 'Cairo', ar: 'القاهرة' },
          { value: 'Asia/Riyadh', en: 'Riyadh', ar: 'الرياض' },
        ]),
      },
      { key: 'taxNumber', label: 'Tax number', maxLength: 50 },
      { key: 'commercialRegistrationNumber', label: 'Commercial registration', maxLength: 50 },
      { key: 'healthLicenseNumber', label: 'Health licence number', maxLength: 50 },
    ],
  };
}
