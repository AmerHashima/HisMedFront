import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import { ApiResponse } from 'src/app/common/Models/api-response';
import { APIRole } from 'src/app/common/Models/role';
import { RoleService } from 'src/app/common/service/role.service';
import { ToastingMessagesService } from 'src/app/common/service/toasting.service';
import { PermissionService } from 'src/app/shared/auth/permission.service';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';
import { I18nService } from 'src/app/shared/i18n/i18n.service';
import { TranslatePipe } from 'src/app/shared/i18n/t.pipe';
import ApiService from 'src/app/shared/services/api.service';

interface PermissionItem {
  code: string;
  moduleCode: string;
  nameEn: string;
  nameAr: string;
}

interface RolePermissions {
  roleId: string;
  isAdministrator: boolean;
  permissions: string[];
}

const MODULE_NAMES: Record<string, string> = {
  Patients: 'Patients',
  Scheduling: 'Appointments',
  Clinical: 'Clinical',
  Practitioners: 'Doctors',
  Organization: 'Facilities & branches',
  ReferenceData: 'Lookups',
  Core: 'General settings',
  Identity: 'Users',
  Security: 'Roles & permissions',
};

@Component({
  selector: 'app-roles',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './roles.component.html',
})
export class RolesComponent {
  private readonly api = inject(ApiService);
  private readonly roleService = inject(RoleService);
  private readonly toast = inject(ToastingMessagesService);
  private readonly permissions = inject(PermissionService);
  readonly i18n = inject(I18nService);

  readonly roles = signal<APIRole[]>([]);
  readonly selected = signal<APIRole | null>(null);
  readonly isAdministrator = signal(false);
  readonly granted = signal<ReadonlySet<string>>(new Set());
  readonly loaded = signal(false);
  readonly saving = signal(false);
  readonly canCreate = this.permissions.has(PERMISSIONS.rolesCreate);
  readonly canAssign = this.permissions.has(PERMISSIONS.rolesAssignPermissions);

  private readonly catalog = toSignal(
    this.api.get<ApiResponse<PermissionItem[]>>('security/permissions').pipe(
      map((response) => response.data),
      catchError(() => of([] as PermissionItem[]))
    ),
    { initialValue: [] as PermissionItem[] }
  );
  readonly groups = computed(() => {
    const groups = new Map<string, PermissionItem[]>();
    for (const item of this.catalog()) groups.set(item.moduleCode, [...(groups.get(item.moduleCode) ?? []), item]);
    return [...groups].map(([module, items]) => ({
      module,
      title: MODULE_NAMES[module] ?? module,
      items,
      codes: items.map((item) => item.code),
    }));
  });

  constructor() {
    this.loadRoles();
  }

  select(role: APIRole): void {
    this.selected.set(role);
    this.loaded.set(false);
    this.api.get<ApiResponse<RolePermissions>>(`security/roles/${role.oid}/permissions`).subscribe({
      next: ({ data }) => {
        if (this.selected()?.oid !== role.oid) return;
        this.isAdministrator.set(data.isAdministrator);
        this.granted.set(new Set(data.permissions));
        this.loaded.set(true);
      },
      error: () => this.toast.showToast('Could not load the data', 'error'),
    });
  }

  toggle(codes: string[], allowed: boolean): void {
    this.granted.update((current) => {
      const next = new Set(current);
      for (const code of codes) {
        if (allowed) next.add(code);
        else next.delete(code);
      }
      return next;
    });
  }

  grantedIn(codes: string[]): number {
    return codes.filter((code) => this.granted().has(code)).length;
  }

  save(): void {
    const role = this.selected();
    if (!role || this.saving()) return;
    this.saving.set(true);
    this.api.put(`security/roles/${role.oid}`, 'permissions', { permissions: [...this.granted()] }).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.showToast('Saved successfully', 'success');
      },
      error: (error: HttpErrorResponse) => this.fail(error),
    });
  }

  create(input: HTMLInputElement): void {
    const name = input.value.trim();
    if (!name || this.saving()) return;
    this.saving.set(true);
    this.roleService.createRole({ name, description: '' }).subscribe({
      next: (role) => {
        this.saving.set(false);
        input.value = '';
        this.loadRoles(role.oid);
      },
      error: (error: HttpErrorResponse) => this.fail(error),
    });
  }

  private loadRoles(selectId?: string): void {
    this.roleService.getRoles().subscribe({
      next: (roles) => {
        this.roles.set(roles);
        const role = roles.find((item) => item.oid === selectId) ?? roles[0];
        if (role) this.select(role);
      },
      error: () => this.toast.showToast('Could not load the data', 'error'),
    });
  }

  private fail(error: HttpErrorResponse): void {
    this.saving.set(false);
    this.toast.showToast(error.error?.message ?? 'Something went wrong. Please try again.', 'error');
  }
}
