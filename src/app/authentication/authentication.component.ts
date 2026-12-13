// src\app\authentication\authentication.component.ts
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { finalize } from 'rxjs';
import ApiService from '../shared/services/api.service';
import { AuthService, LoggedInUser } from '../shared/services/auth.service';
import { PermissionService } from '../shared/auth/permission.service';
import { ApiResponse } from '../common/Models/api-response';
import { I18nService } from '../shared/i18n/i18n.service';
import { TranslatePipe } from '../shared/i18n/t.pipe';

interface LoginResponse {
  token: string;
  refreshToken: string;
  expires: string;
  user: LoggedInUser;
}

const REMEMBER_KEY = 'his_remember_username';

@Component({
  selector: 'app-authentication',
  standalone: true,
  templateUrl: './authentication.component.html',
  styleUrls: ['./authentication.component.scss'],
  imports: [CommonModule, ReactiveFormsModule, RouterLink, TranslatePipe],
})
export class AuthenticationComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly permissions = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly toastr = inject(ToastrService);
  readonly i18n = inject(I18nService);

  loginForm!: FormGroup;
  showPassword = false;
  loading = false;
  submitted = false;
  errorMessage = '';
  readonly year = new Date().getFullYear();

  readonly features = [
    { icon: 'ri-user-heart-line', title: 'Patients & EMR', text: 'Registration, medical records and history in one place' },
    { icon: 'ri-calendar-check-line', title: 'Appointments', text: 'Doctor schedules, time slots and bookings' },
    { icon: 'ri-stethoscope-line', title: 'Clinical encounters', text: 'Diagnoses, ICD-10 coding and prescriptions' },
    { icon: 'ri-shield-check-line', title: 'Secure access', text: 'Role-based accounts for every department' },
  ];

  ngOnInit(): void {
    document.body.classList.add('his-login-body');
    const remembered = localStorage.getItem(REMEMBER_KEY) ?? '';
    this.loginForm = this.fb.group({
      username: [remembered, [Validators.required, Validators.maxLength(50)]],
      password: ['', [Validators.required, Validators.maxLength(100)]],
      rememberMe: [!!remembered],
    });
  }

  ngOnDestroy(): void {
    document.body.classList.remove('his-login-body');
  }

  get f() {
    return this.loginForm.controls;
  }

  hasError(name: 'username' | 'password'): boolean {
    const c = this.loginForm.get(name);
    return !!c && c.invalid && (c.touched || this.submitted);
  }

  togglePassword(): void {
    this.showPassword = !this.showPassword;
  }

  clearError(): void {
    this.errorMessage = '';
  }

  login(): void {
    this.submitted = true;
    this.errorMessage = '';
    if (this.loginForm.invalid || this.loading) {
      this.loginForm.markAllAsTouched();
      return;
    }

    const { username, password, rememberMe } = this.loginForm.value;
    this.loading = true;

    this.api
      .post<ApiResponse<LoginResponse>>('Auth/login', {
        username: (username as string).trim(),
        password,
        rememberMe,
      })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          if (!res?.success || !res.data?.token) {
            this.errorMessage = res?.message || this.i18n.t('Sign in failed. Please try again.');
            return;
          }
          this.auth.setSession(res.data.token, res.data.refreshToken, res.data.expires);
          this.auth.setUser(res.data.user);
          this.permissions.reset();
          if (rememberMe) {
            localStorage.setItem(REMEMBER_KEY, (username as string).trim());
          } else {
            localStorage.removeItem(REMEMBER_KEY);
          }
          const name = res.data.user?.fullName || res.data.user?.username || '';
          this.toastr.success(`${this.i18n.t('Welcome back')}${name ? (this.i18n.isAr() ? '، ' : ', ') + name : ''}`, 'HisMed', {
            timeOut: 2500,
            positionClass: 'toast-top-right',
          });
          const target = this.targetAfterSignIn();
          void this.router.navigateByUrl(target, { replaceUrl: true }).then((navigated) => {
            if (!navigated) {
              window.location.assign('/dashboard');
            }
          }).catch(() => {
            window.location.assign('/dashboard');
          });
        },
        error: (err: HttpErrorResponse) => {
          this.errorMessage = this.describeError(err);
        },
      });
  }

  /** The page the session ended on; only pages of this app are accepted. */
  private targetAfterSignIn(): string {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? '';
    return /^\/(?![/\\]|login|$)/.test(returnUrl) ? returnUrl : '/dashboard';
  }

  private describeError(err: HttpErrorResponse): string {
    if (err.status === 0) {
      return this.i18n.t('Cannot reach the HIS server. Make sure the API is running.');
    }
    if (err.status === 401) {
      return err.error?.message || this.i18n.t('Invalid username or password.');
    }
    const body = err.error;
    if (body?.errors) {
      const list = Array.isArray(body.errors) ? body.errors : Object.values(body.errors).flat();
      if (list.length) return list.join(' ');
    }
    return body?.message || this.i18n.t('Something went wrong. Please try again.');
  }
}
