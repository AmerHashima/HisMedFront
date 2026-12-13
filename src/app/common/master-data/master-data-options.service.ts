import { inject, Injectable, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, Observable, of } from 'rxjs';
import ApiService from 'src/app/shared/services/api.service';
import { ApiResponse, ApiSearchResponse } from '../Models/api-response';
import { MasterDataOption } from './master-data.model';

interface Named {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
}

interface UserBranches {
  branches: { branchId: string; name: string; nameAr: string | null; isDefault: boolean }[];
}

/** Choices for the selects of the setup screens. */
@Injectable({ providedIn: 'root' })
export class MasterDataOptionsService {
  private readonly api = inject(ApiService);

  list(url: string, valueOf: 'id' | 'code', params: Record<string, string> = {}): Observable<MasterDataOption[]> {
    return this.api.get<ApiSearchResponse<Named>>(url, { ...params, pageSize: 200 }).pipe(
      map(({ data }) => data.data.map((item) => ({ value: item[valueOf], en: item.nameEn, ar: item.nameAr }))),
      catchError(() => of([]))
    );
  }

  /** Call it while a component is being created. */
  signalOf(url: string, valueOf: 'id' | 'code'): Signal<MasterDataOption[]> {
    return toSignal(this.list(url, valueOf), { initialValue: [] });
  }

  /** The branches the signed-in user works in, default first. */
  myBranches(): Observable<MasterDataOption[]> {
    return this.api.get<ApiResponse<UserBranches>>('v1/me/branches').pipe(
      map(({ data }) => [...data.branches]
        .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
        .map((branch) => ({ value: branch.branchId, en: branch.name, ar: branch.nameAr }))),
      catchError(() => of([]))
    );
  }
}
