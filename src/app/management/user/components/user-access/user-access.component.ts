import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse } from 'src/app/common/Models/api-response';
import { ToastingMessagesService } from 'src/app/common/service/toasting.service';
import { APIHospitalBranch } from 'src/app/Hospital/models/branch';
import { HospitalBranchService } from 'src/app/Hospital/Services/hospital-branch.service';
import { PermissionService } from 'src/app/shared/auth/permission.service';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';
import { I18nService } from 'src/app/shared/i18n/i18n.service';
import { TranslatePipe } from 'src/app/shared/i18n/t.pipe';
import ApiService from 'src/app/shared/services/api.service';

interface UserBranches {
  allBranches: boolean;
  branches: { branchId: string; isDefault: boolean }[];
}

/** Branches, password and open sessions of an existing user. */
@Component({
  selector: 'app-user-access',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './user-access.component.html',
})
export class UserAccessComponent {
  readonly userId = input.required<string>();

  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastingMessagesService);
  private readonly permissions = inject(PermissionService);
  readonly i18n = inject(I18nService);

  readonly canSetBranches = this.permissions.has(PERMISSIONS.userBranchesManage);
  readonly canResetPassword = this.permissions.has(PERMISSIONS.usersResetPassword);
  readonly canSignOut = this.permissions.has(PERMISSIONS.usersManageSessions);

  readonly branches = signal<APIHospitalBranch[]>([]);
  readonly allBranches = signal(false);
  readonly assigned = signal<ReadonlySet<string>>(new Set());
  readonly defaultBranch = signal<string | null>(null);
  readonly loaded = signal(false);
  readonly saving = signal(false);
  readonly passwordError = signal('');
  readonly assignedBranches = computed(() => this.branches().filter((branch) => this.assigned().has(branch.oid)));

  constructor() {
    if (!this.canSetBranches) return;
    inject(HospitalBranchService).getBranches().subscribe({
      next: (branches) => this.branches.set(branches),
      error: () => this.toast.showToast('Could not load the data', 'error'),
    });
    effect((onCleanup) => {
      this.loaded.set(false);
      const request = this.api.get<ApiResponse<UserBranches>>(`v1/users/${this.userId()}/branches`).subscribe({
        next: ({ data }) => {
          this.allBranches.set(data.allBranches);
          this.assigned.set(new Set(data.branches.map((branch) => branch.branchId)));
          this.defaultBranch.set(data.branches.find((branch) => branch.isDefault)?.branchId ?? null);
          this.loaded.set(true);
        },
        error: () => this.toast.showToast('Could not load the data', 'error'),
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  toggle(branchId: string, assigned: boolean): void {
    const next = new Set(this.assigned());
    if (assigned) next.add(branchId);
    else next.delete(branchId);
    this.assigned.set(next);

    const current = this.defaultBranch();
    if (!current || !next.has(current)) this.defaultBranch.set([...next][0] ?? null);
  }

  saveBranches(): void {
    const body = { branchIds: [...this.assigned()], defaultBranchId: this.defaultBranch() };
    this.send(this.api.put(`v1/users/${this.userId()}`, 'branches', body), 'Saved successfully');
  }

  resetPassword(input: HTMLInputElement): void {
    this.passwordError.set('');
    if (!input.value) return;
    this.send(
      this.api.post(`SystemUser/${this.userId()}/reset-password`, { newPassword: input.value }),
      'The password was changed and the user was signed out',
      () => (input.value = ''),
      (message) => this.passwordError.set(message)
    );
  }

  signOut(): void {
    this.send(
      this.api.post(`SystemUser/${this.userId()}/sessions/revoke`, null),
      'The user was signed out from all devices'
    );
  }

  private send(
    request: Observable<unknown>,
    success: string,
    done?: () => void,
    failed: (message: string) => void = (message) => this.toast.showToast(message, 'error')
  ): void {
    if (this.saving()) return;
    this.saving.set(true);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.showToast(success, 'success');
        done?.();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        const details = Object.values(error.error?.errors ?? {}).flat().join(' ');
        failed(details || error.error?.message || this.i18n.t('Something went wrong. Please try again.'));
      },
    });
  }
}
