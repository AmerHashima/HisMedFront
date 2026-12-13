import { Component, computed, inject, signal } from '@angular/core';
import { MasterDataOptionsService } from 'src/app/common/master-data/master-data-options.service';
import { MasterDataComponent } from 'src/app/common/master-data/master-data.component';
import { MasterDataConfig, MasterDataOption } from 'src/app/common/master-data/master-data.model';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';
import { I18nService } from 'src/app/shared/i18n/i18n.service';
import { TranslatePipe } from 'src/app/shared/i18n/t.pipe';

@Component({
  selector: 'app-departments',
  standalone: true,
  imports: [MasterDataComponent, TranslatePipe],
  template: `
    <div class="p-3">
      @if (branchId()) {
        <div class="col-md-4 col-lg-3 mb-3">
          <label class="form-label" for="department-branch">{{ 'Branch' | t }}</label>
          <select id="department-branch" class="form-select" (change)="select($any($event.target).value)">
            @for (branch of branches(); track branch.value) {
              <option [value]="branch.value" [selected]="branch.value === branchId()">{{ i18n.pick(branch.en, branch.ar) }}</option>
            }
          </select>
        </div>
        <app-master-data [config]="config" [scope]="scope()" (saved)="loadParents()" />
      } @else if (loaded()) {
        <div class="alert alert-info">{{ 'No branches are assigned to you' | t }}</div>
      }
    </div>
  `,
})
export class DepartmentsComponent {
  private readonly options = inject(MasterDataOptionsService);
  readonly i18n = inject(I18nService);

  readonly branches = signal<MasterDataOption[]>([]);
  readonly loaded = signal(false);
  readonly branchId = signal('');
  readonly scope = computed(() => ({ branchId: this.branchId() }));
  private readonly parents = signal<MasterDataOption[]>([]);

  readonly config: MasterDataConfig = {
    url: 'v1/departments',
    title: 'Departments',
    managePermission: PERMISSIONS.departmentsManage,
    fields: [
      { key: 'code', label: 'Code', required: true, maxLength: 20 },
      { key: 'nameAr', label: 'Arabic name', required: true, maxLength: 100 },
      { key: 'nameEn', label: 'English name', required: true, maxLength: 100 },
      {
        key: 'kind', label: 'Department type', type: 'select', required: true, default: 'Outpatient',
        options: signal([
          { value: 'Outpatient', en: 'Outpatient clinic', ar: 'عيادات خارجية' },
          { value: 'Inpatient', en: 'Inpatient', ar: 'تنويم' },
          { value: 'Emergency', en: 'Emergency', ar: 'طوارئ' },
          { value: 'Operating', en: 'Operating theatre', ar: 'عمليات' },
          { value: 'Laboratory', en: 'Laboratory', ar: 'معمل' },
          { value: 'Radiology', en: 'Radiology', ar: 'أشعة' },
          { value: 'Pharmacy', en: 'Pharmacy', ar: 'صيدلية' },
          { value: 'Administrative', en: 'Administrative', ar: 'إداري' },
        ]),
      },
      { key: 'parentDepartmentId', label: 'Parent department', type: 'select', options: this.parents, emptyLabel: 'None' },
    ],
  };

  constructor() {
    this.options.myBranches().subscribe((branches) => {
      this.branches.set(branches);
      this.loaded.set(true);
      if (branches.length) this.select(branches[0].value);
    });
  }

  select(branchId: string): void {
    this.branchId.set(branchId);
    this.loadParents();
  }

  loadParents(): void {
    const branchId = this.branchId();
    this.options.list('v1/departments', 'id', { branchId }).subscribe((items) => {
      if (branchId === this.branchId()) this.parents.set(items);
    });
  }
}
