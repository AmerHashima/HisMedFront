import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MasterDataOptionsService } from 'src/app/common/master-data/master-data-options.service';
import { ApiResponse } from 'src/app/common/Models/api-response';
import { ToastingMessagesService } from 'src/app/common/service/toasting.service';
import { PermissionService } from 'src/app/shared/auth/permission.service';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';
import { I18nService } from 'src/app/shared/i18n/i18n.service';
import { TranslatePipe } from 'src/app/shared/i18n/t.pipe';
import ApiService from 'src/app/shared/services/api.service';

interface BranchSettings {
  facilityId: string | null;
  cashPaymentTiming: string;
  dischargeWithBalance: string;
}

/** The financial rules of one branch. */
@Component({
  selector: 'app-branch-settings',
  standalone: true,
  imports: [ReactiveFormsModule, TranslatePipe],
  template: `
    <form class="card custom-card mx-3" [formGroup]="form" (ngSubmit)="save()">
      <div class="card-header"><h5 class="card-title mb-0">{{ 'Branch settings' | t }}</h5></div>
      <div class="card-body row gy-3">
        <div class="col-lg-4">
          <label class="form-label" for="branch-facility">{{ 'Facility that issues the invoices' | t }}</label>
          <select id="branch-facility" class="form-select" formControlName="facilityId">
            <option [ngValue]="null">{{ 'Choose' | t }}</option>
            @for (facility of facilities(); track facility.value) {
              <option [ngValue]="facility.value">{{ i18n.pick(facility.en, facility.ar) }}</option>
            }
          </select>
        </div>
        <div class="col-lg-4">
          <label class="form-label" for="branch-payment">{{ 'Cash patients pay' | t }}</label>
          <select id="branch-payment" class="form-select" formControlName="cashPaymentTiming">
            <option value="BeforeVisit">{{ 'Before the visit' | t }}</option>
            <option value="AfterVisit">{{ 'After the visit' | t }}</option>
          </select>
        </div>
        <div class="col-lg-4">
          <label class="form-label" for="branch-discharge">{{ 'Discharge with an unpaid balance' | t }}</label>
          <select id="branch-discharge" class="form-select" formControlName="dischargeWithBalance">
            <option value="NotAllowed">{{ 'Not allowed' | t }}</option>
            <option value="WithApproval">{{ 'With approval and an undertaking' | t }}</option>
            <option value="Allowed">{{ 'Allowed' | t }}</option>
          </select>
        </div>
      </div>
      @if (canManage) {
        <div class="card-footer text-end">
          <button type="submit" class="btn btn-primary" [disabled]="saving() || !loaded()">{{ 'Save settings' | t }}</button>
        </div>
      }
    </form>
  `,
})
export class BranchSettingsComponent {
  readonly branchId = input.required<string>();

  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastingMessagesService);
  readonly i18n = inject(I18nService);
  readonly facilities = inject(MasterDataOptionsService).signalOf('v1/facilities', 'id');
  readonly canManage = inject(PermissionService).has(PERMISSIONS.branchesManage);
  readonly loaded = signal(false);
  readonly saving = signal(false);

  readonly form = inject(FormBuilder).group({
    facilityId: [null as string | null],
    cashPaymentTiming: ['BeforeVisit'],
    dischargeWithBalance: ['WithApproval'],
  });

  constructor() {
    if (!this.canManage) this.form.disable();
    effect((onCleanup) => {
      this.loaded.set(false);
      const request = this.api
        .get<ApiResponse<BranchSettings>>(`v1/branches/${this.branchId()}/settings`)
        .subscribe({
          next: ({ data }) => {
            this.form.patchValue(data);
            this.loaded.set(true);
          },
          error: () => this.toast.showToast('Could not load the data', 'error'),
        });
      onCleanup(() => request.unsubscribe());
    });
  }

  save(): void {
    this.saving.set(true);
    this.api.put(`v1/branches/${this.branchId()}`, 'settings', this.form.getRawValue()).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.showToast('Saved successfully', 'success');
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.toast.showToast(error.error?.message ?? 'Something went wrong. Please try again.', 'error');
      },
    });
  }
}
