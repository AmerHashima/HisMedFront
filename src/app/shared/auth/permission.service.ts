import { computed, inject, Injectable, signal } from '@angular/core';
import { map, Observable, of, tap } from 'rxjs';
import { ApiResponse } from 'src/app/common/Models/api-response';
import ApiService from '../services/api.service';
import { AuthService } from '../services/auth.service';

interface CurrentUserSecurity {
  userId: string;
  roleName: string | null;
  permissions: string[];
}

/** What the signed-in user may do. It only decides what the screens show; the API checks every request itself. */
@Injectable({ providedIn: 'root' })
export class PermissionService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly current = signal<CurrentUserSecurity | null>(null);

  readonly codes = computed<ReadonlySet<string>>(() => new Set(this.current()?.permissions ?? []));

  has(code: string | undefined): boolean {
    return !code || this.codes().has(code);
  }

  /** Reads the permissions once per signed-in user. */
  ensureLoaded(): Observable<void> {
    const loadedFor = this.current()?.userId;
    if (loadedFor && loadedFor === this.auth.getUser()?.oid) return of(undefined);
    return this.api.get<ApiResponse<CurrentUserSecurity>>('security/me/permissions').pipe(
      tap((response) => this.current.set(response.data)),
      map(() => undefined)
    );
  }

  /** Called at sign-in, so a role changed since the last session takes effect. */
  reset(): void {
    this.current.set(null);
  }
}
