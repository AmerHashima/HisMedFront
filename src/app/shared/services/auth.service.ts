// src\app\shared\services\auth.service.ts
import { HttpClient } from '@angular/common/http';
import { inject, Injectable, NgZone } from '@angular/core';
import { AngularFireModule } from '@angular/fire/compat';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AngularFirestoreDocument } from '@angular/fire/compat/firestore';
import { catchError, finalize, map, Observable, of, shareReplay, throwError, timer } from 'rxjs';
export interface User {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  emailVerified: boolean;
}
export interface LoggedInUser {
  oid: string;
  username: string;
  fullName: string;
  email?: string | null;
  roleId?: string;
  roleName?: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  authState: any;
  afAuth: any;
  afs: any;
  public showLoader: boolean = false;

  constructor(private afu: AngularFireAuth, private router: Router, public ngZone: NgZone) {
    this.afu.authState.subscribe((auth: any) => {
      this.authState = auth;
    });

  }

  // all firebase getdata functions

  get isUserAnonymousLoggedIn(): boolean {
    return this.authState !== null ? this.authState.isAnonymous : false;
  }

  get currentUserId(): string {
    return this.authState !== null ? this.authState.uid : '';
  }

  get currentUserName(): string {
    return this.authState['email'];
  }

  get currentUser(): any {
    return this.authState !== null ? this.authState : null;
  }

  get isUserEmailLoggedIn(): boolean {
    if (this.authState !== null && !this.isUserAnonymousLoggedIn) {
      return true;
    } else {
      return false;
    }
  }

  registerWithEmail(email: string, password: string) {
    return this.afu
      .createUserWithEmailAndPassword(email, password)
      .then((user: any) => {
        this.authState = user;
      })
      .catch((_error: any) => {
        throw _error;
      });
  }

  // loginWithEmail(email: string, password: string) {
  //   return this.afu
  //     .signInWithEmailAndPassword(email, password)
  //     .then((user: any) => {
  //       this.authState = user;
  //     })
  //     .catch((_error: any) => {
  //       console.log(_error);
  //       throw _error;
  //     });
  // }
  loginWithEmail(email: string, password: string) {
    return this.afu
      .signInWithEmailAndPassword(email, password)
      .then((credential) => {
        this.authState = credential;
        return credential; // ✅ RETURN IT
      })
      .catch((error) => {
        console.error(error);
        throw error; // keep rejection
      });
  }
  singout(): void {
    this.afu.signOut();
    this.router.navigate(['/login']);
  }


  // Sign up with email/password
  SignUp(email: any, password: any) {
    return this.afAuth.createUserWithEmailAndPassword(email, password)
      .then((result: any) => {
        /* Call the SendVerificaitonMail() function when new user sign
        up and returns promise */
        this.SendVerificationMail();
        this.SetUserData(result.user);
      }).catch((error: any) => {
        window.alert(error.message)
      })
  }


  // main verification function
  SendVerificationMail() {
    return this.afAuth.currentUser.then((u: any) => u.sendEmailVerification()).then(() => {
      this.router.navigate(['/dashboard/sales']);
    })
  }
  // Set user
  SetUserData(user: any) {
    const userRef: AngularFirestoreDocument<any> = this.afs.doc(`users/${user.uid}`);
    const userData: User = {
      email: user.email,
      displayName: user.displayName,
      uid: user.uid,
      photoURL: user.photoURL || 'src/favicon.ico',
      emailVerified: user.emailVerified
    };
    userRef.delete().then(function () { })
      .catch(function (error: any) { });
    return userRef.set(userData, {
      merge: true
    });
  }
  // sign in function
  SignIn(email: any, password: any) {
    return this.afAuth.signInWithEmailAndPassword(email, password)
      .then((result: any) => {
        if (result.user.emailVerified !== true) {
          this.SetUserData(result.user);
          this.SendVerificationMail();
          this.showLoader = true;
        } else {
          this.showLoader = false;
          this.ngZone.run(() => {
            this.router.navigate(['/auth/login']);
          });
        }
      }).catch((error: any) => {
        throw error;
      })
  }
  ForgotPassword(passwordResetEmail: any) {
    return this.afAuth.sendPasswordResetEmail(passwordResetEmail)
      .then(() => {
        window.alert('Password reset email sent, check your inbox.');
      }).catch((error: any) => {
        window.alert(error);
      });
  }

  private readonly http = inject(HttpClient);
  private renewal?: Observable<string | null>;
  private TOKEN_KEY = 'auth_token';
  private REFRESH_TOKEN_KEY = 'auth_refresh_token';
  private TOKEN_EXPIRES_KEY = 'auth_token_expires';
  private USER_KEY = 'auth_user';

  setToken(token: string): void {
    localStorage.setItem(this.TOKEN_KEY, token);
  }

  getToken(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
  }

  hasToken(): boolean {
    return !!this.getToken();
  }

  removeToken(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.REFRESH_TOKEN_KEY);
    localStorage.removeItem(this.TOKEN_EXPIRES_KEY);
  }

  setSession(token: string, refreshToken: string, expires: string): void {
    localStorage.setItem(this.TOKEN_KEY, token);
    localStorage.setItem(this.REFRESH_TOKEN_KEY, refreshToken);
    localStorage.setItem(this.TOKEN_EXPIRES_KEY, expires);
  }

  /** Logged-in HIS user (from api/Auth/login → data.user). */
  setUser(user: LoggedInUser | null | undefined): void {
    if (user) {
      localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(this.USER_KEY);
    }
  }

  getUser(): LoggedInUser | null {
    const raw = localStorage.getItem(this.USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as LoggedInUser;
    } catch {
      return null;
    }
  }

  /**
   * A usable access token in place of the rejected one, or null when the user has to sign in again.
   * Requests that fail together share one renewal, because a refresh token works only once.
   */
  renewToken(rejected: string | null): Observable<string | null> {
    const current = this.getToken();
    if (current && current !== rejected) return of(current);
    if (this.renewal) return this.renewal;

    const refreshToken = localStorage.getItem(this.REFRESH_TOKEN_KEY);
    if (!refreshToken) return of(null);

    this.renewal = this.http
      .post<{ data: { token: string; refreshToken: string; expires: string; user: LoggedInUser } }>(
        `${environment.baseUrl}/Auth/refresh`,
        { refreshToken }
      )
      .pipe(
        map(({ data }) => {
          this.setSession(data.token, data.refreshToken, data.expires);
          this.setUser(data.user);
          return data.token;
        }),
        catchError((error) => {
          // A network or server fault does not mean the session is over.
          if (error.status !== 400 && error.status !== 401) return throwError(() => error);
          // Another tab may have used the same refresh token a moment ago and be about to store its result.
          return timer(500).pipe(
            map(() => {
              const latest = this.getToken();
              return latest && latest !== rejected ? latest : null;
            })
          );
        }),
        finalize(() => (this.renewal = undefined)),
        shareReplay(1)
      );
    return this.renewal;
  }

  /** Forgets the session on this device and returns to the sign-in page. */
  endSession(): void {
    if (!this.hasToken()) return;
    const returnUrl = this.router.getCurrentNavigation()?.initialUrl.toString() ?? this.router.url;
    this.removeToken();
    this.setUser(null);
    this.router.navigate(['/login'], { queryParams: { returnUrl } });
  }

  logout() {
    const leave = () => {
      this.removeToken();
      this.setUser(null);
      this.router.navigate(['/login']);
    };
    const token = this.getToken();
    if (!token) return leave();
    this.http
      .post(`${environment.baseUrl}/Auth/logout`, null, { headers: { Authorization: `Bearer ${token}` } })
      .pipe(catchError(() => of(null)))
      .subscribe(leave);
  }

}
