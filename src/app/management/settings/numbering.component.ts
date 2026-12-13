import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MasterDataOptionsService } from 'src/app/common/master-data/master-data-options.service';
import { MasterDataComponent } from 'src/app/common/master-data/master-data.component';
import { MasterDataConfig } from 'src/app/common/master-data/master-data.model';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';

@Component({
  selector: 'app-numbering',
  standalone: true,
  imports: [MasterDataComponent],
  template: `<div class="p-3"><app-master-data [config]="config" /></div>`,
})
export class NumberingComponent {
  readonly config: MasterDataConfig = {
    url: 'v1/number-sequences',
    title: 'Document numbering',
    managePermission: PERMISSIONS.numberSequencesManage,
    fields: [
      {
        key: 'documentType', label: 'Document', type: 'select', required: true, fixed: true,
        options: signal([
          { value: 'PATIENT_FILE', en: 'Patient file', ar: 'ملف المريض' },
          { value: 'VISIT', en: 'Visit', ar: 'الزيارة' },
          { value: 'ADMISSION', en: 'Admission', ar: 'التنويم' },
          { value: 'INVOICE', en: 'Invoice', ar: 'الفاتورة' },
          { value: 'CREDIT_NOTE', en: 'Credit note', ar: 'إشعار دائن' },
          { value: 'RECEIPT', en: 'Receipt', ar: 'سند قبض' },
          { value: 'REFUND', en: 'Refund', ar: 'سند رد' },
        ]),
      },
      {
        key: 'branchId', label: 'Branch', type: 'select', fixed: true, emptyLabel: 'All branches',
        options: toSignal(inject(MasterDataOptionsService).myBranches(), { initialValue: [] }),
      },
      { key: 'prefix', label: 'Prefix', maxLength: 20 },
      { key: 'nextNumber', label: 'Next number', type: 'number', required: true, default: 1 },
      { key: 'padding', label: 'Number of digits', type: 'number', required: true, default: 7, formOnly: true },
      { key: 'example', label: 'Next document', listOnly: true },
    ],
  };
}
