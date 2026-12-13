import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, input, OnInit, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, debounceTime, EMPTY, Subject, switchMap } from 'rxjs';
import { PermissionService } from 'src/app/shared/auth/permission.service';
import { I18nService } from 'src/app/shared/i18n/i18n.service';
import { TranslatePipe } from 'src/app/shared/i18n/t.pipe';
import ApiService from 'src/app/shared/services/api.service';
import { ApiResponse, ApiSearchResponse } from '../Models/api-response';
import { ToastingMessagesService } from '../service/toasting.service';
import { MasterDataConfig, MasterDataField, MasterDataRow } from './master-data.model';

/** Table and form for the simple setup lists, described by a MasterDataConfig. */
@Component({
  selector: 'app-master-data',
  standalone: true,
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './master-data.component.html',
})
export class MasterDataComponent implements OnInit {
  readonly config = input.required<MasterDataConfig>();
  /** Fixed values sent with the list query and every save, such as the selected branch. */
  readonly scope = input<Record<string, string>>({});
  readonly saved = output<void>();

  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastingMessagesService);
  private readonly permissions = inject(PermissionService);
  private readonly destroyRef = inject(DestroyRef);
  readonly i18n = inject(I18nService);

  readonly pageSize = 20;
  readonly page = signal(1);
  readonly search = signal('');
  readonly includeInactive = signal(false);
  readonly rows = signal<MasterDataRow[]>([]);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly failed = signal(false);
  /** Undefined when the form is closed, null for a new record. */
  readonly editing = signal<MasterDataRow | null | undefined>(undefined);
  readonly formError = signal('');
  readonly fieldErrors = signal<Record<string, string>>({});

  readonly canManage = computed(() => this.permissions.has(this.config().managePermission));
  readonly columns = computed(() => this.config().fields.filter((field) => !field.formOnly));
  readonly inputs = computed(() => this.config().fields.filter((field) => !field.listOnly));
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));

  form = new FormGroup<Record<string, FormControl>>({});
  private readonly reload$ = new Subject<void>();

  constructor() {
    effect(() => {
      this.scope();
      untracked(() => {
        this.page.set(1);
        this.close();
        this.load();
      });
    });
  }

  ngOnInit(): void {
    this.reload$
      .pipe(
        debounceTime(200),
        switchMap(() => {
          this.loading.set(true);
          this.failed.set(false);
          return this.api
            .get<ApiSearchResponse<MasterDataRow>>(this.config().url, {
              ...this.scope(),
              page: this.page(),
              pageSize: this.pageSize,
              search: this.search().trim(),
              includeInactive: this.includeInactive(),
            })
            .pipe(
              catchError(() => {
                this.rows.set([]);
                this.loading.set(false);
                this.failed.set(true);
                return EMPTY;
              })
            );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ data }) => {
        this.rows.set(data.data);
        this.total.set(data.totalRecords);
        this.loading.set(false);
      });
    this.load();
  }

  load(): void {
    this.reload$.next();
  }

  onSearch(value: string): void {
    this.search.set(value);
    this.page.set(1);
    this.load();
  }

  toggleInactive(): void {
    this.includeInactive.update((value) => !value);
    this.page.set(1);
    this.load();
  }

  goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  open(row: MasterDataRow | null): void {
    const controls: Record<string, FormControl> = { isActive: new FormControl(row?.isActive ?? true) };
    for (const field of this.inputs()) {
      const validators = [];
      if (field.required) validators.push(Validators.required);
      if (field.maxLength) validators.push(Validators.maxLength(field.maxLength));
      controls[field.key] = new FormControl(
        { value: row ? row[field.key] : field.default ?? null, disabled: !!row && !!field.fixed },
        validators
      );
    }
    this.form = new FormGroup(controls);
    this.formError.set('');
    this.fieldErrors.set({});
    this.editing.set(row);
  }

  close(): void {
    this.editing.set(undefined);
  }

  save(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const body: Record<string, unknown> = { ...this.scope(), ...this.form.getRawValue() };
    for (const [key, value] of Object.entries(body)) {
      if (typeof value === 'string') body[key] = value.trim() || null;
    }
    const row = this.editing();
    const request = row
      ? this.api.put<ApiResponse<MasterDataRow>>(this.config().url, row.id, body)
      : this.api.post<ApiResponse<MasterDataRow>>(this.config().url, body);

    this.saving.set(true);
    this.formError.set('');
    this.fieldErrors.set({});
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.showToast('Saved successfully', 'success');
        this.close();
        this.load();
        this.saved.emit();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.showErrors(error);
      },
    });
  }

  errorOf(field: MasterDataField): string {
    const server = this.fieldErrors()[field.key];
    if (server) return server;
    const control = this.form.get(field.key);
    if (!control?.touched || !control.errors) return '';
    return this.i18n.t(control.errors['required'] ? 'This field is required' : 'This value is too long');
  }

  display(row: MasterDataRow, field: MasterDataField): string {
    const value = row[field.key];
    const option = field.options?.().find((item) => item.value === value);
    if (option) return this.i18n.pick(option.en, option.ar);
    if (value == null || value === '') return field.emptyLabel ? this.i18n.t(field.emptyLabel) : '—';
    return String(value);
  }

  private showErrors(error: HttpErrorResponse): void {
    const known = new Set(this.inputs().map((field) => field.key));
    const byField: Record<string, string> = {};
    const others: string[] = [];
    for (const [name, messages] of Object.entries<string | string[]>(error.error?.errors ?? {})) {
      const key = name.charAt(0).toLowerCase() + name.slice(1);
      const text = [messages].flat().join(' ');
      if (known.has(key)) byField[key] = text;
      else others.push(text);
    }
    this.fieldErrors.set(byField);
    if (others.length) this.formError.set(others.join(' '));
    else if (!Object.keys(byField).length) {
      this.formError.set(error.error?.message ?? this.i18n.t('Something went wrong. Please try again.'));
    }
  }
}
