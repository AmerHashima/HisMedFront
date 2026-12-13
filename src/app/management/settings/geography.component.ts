import { Component, inject, signal } from '@angular/core';
import { MasterDataOptionsService } from 'src/app/common/master-data/master-data-options.service';
import { MasterDataComponent } from 'src/app/common/master-data/master-data.component';
import { MasterDataConfig, MasterDataOption } from 'src/app/common/master-data/master-data.model';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';

@Component({
  selector: 'app-geography',
  standalone: true,
  imports: [MasterDataComponent],
  template: `
    <div class="p-3">
      <app-master-data [config]="countries" (saved)="loadCountries()" />
      <app-master-data [config]="cities" />
    </div>
  `,
})
export class GeographyComponent {
  private readonly options = inject(MasterDataOptionsService);
  private readonly countryOptions = signal<MasterDataOption[]>([]);

  readonly countries: MasterDataConfig = {
    url: 'v1/countries',
    title: 'Countries',
    managePermission: PERMISSIONS.geographyManage,
    fields: [
      { key: 'code', label: 'Code', required: true, maxLength: 20 },
      { key: 'nameAr', label: 'Arabic name', required: true, maxLength: 100 },
      { key: 'nameEn', label: 'English name', required: true, maxLength: 100 },
    ],
  };

  readonly cities: MasterDataConfig = {
    url: 'v1/cities',
    title: 'Cities',
    managePermission: PERMISSIONS.geographyManage,
    fields: [
      { key: 'countryId', label: 'Country', type: 'select', options: this.countryOptions, required: true },
      { key: 'code', label: 'Code', required: true, maxLength: 20 },
      { key: 'nameAr', label: 'Arabic name', required: true, maxLength: 100 },
      { key: 'nameEn', label: 'English name', required: true, maxLength: 100 },
    ],
  };

  constructor() {
    this.loadCountries();
  }

  loadCountries(): void {
    this.options.list('v1/countries', 'id').subscribe((items) => this.countryOptions.set(items));
  }
}
