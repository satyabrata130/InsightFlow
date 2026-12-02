import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { UserProfile } from '../models/insightflow.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly firebaseApp = initializeApp(environment.firebase);
  private readonly firebaseAuth = getAuth(this.firebaseApp);
  private readonly googleProvider = new GoogleAuthProvider();

  // Keep Bearer token strictly in memory (never localStorage/sessionStorage)
  private bearerToken: string | null = null;
  private initResolve!: () => void;
  private readonly initPromise = new Promise<void>((resolve) => {
    this.initResolve = resolve;
  });
  private initialized = false;

  readonly user = signal<UserProfile | null>(null);
  readonly loading = signal<boolean>(true);
  readonly authError = signal<string | null>(null);
  readonly isAuthenticated = computed(() => this.user() !== null);
  readonly isAdmin = computed(() => this.user()?.role === 'admin');

  constructor() {
    onAuthStateChanged(this.firebaseAuth, async (fbUser) => {
      if (fbUser && !this.bearerToken) {
        try {
          const idToken = await fbUser.getIdToken();
          this.bearerToken = idToken;
          const res = await firstValueFrom(
            this.http.post<{ user: UserProfile }>(
              `${environment.apiBaseUrl}/api/auth/google-sync`,
              {},
              { headers: { Authorization: `Bearer ${idToken}` } }
            )
          );
          this.user.set(res.user);
        } catch {
          this.bearerToken = null;
        }
      }
      this.loading.set(false);
      if (!this.initialized) {
        this.initialized = true;
        this.initResolve();
      }
    });
  }

  getToken(): string | null {
    return this.bearerToken;
  }

  waitForInit(): Promise<void> {
    return this.initPromise;
  }

  clearError(): void {
    this.authError.set(null);
  }

  clearSession(): void {
    this.bearerToken = null;
    this.user.set(null);
  }

  async loginWithEmail(email: string, password: string): Promise<boolean> {
    this.authError.set(null);
    try {
      const res = await firstValueFrom(
        this.http.post<{ token: string; user: UserProfile }>(
          `${environment.apiBaseUrl}/api/auth/login`,
          { email, password }
        )
      );
      this.bearerToken = res.token;
      this.user.set(res.user);
      return true;
    } catch (err) {
      this.authError.set(this.extractError(err, 'Sign in failed.'));
      return false;
    }
  }

  async registerWithEmail(name: string, email: string, password: string): Promise<boolean> {
    this.authError.set(null);
    try {
      const res = await firstValueFrom(
        this.http.post<{ token: string; user: UserProfile }>(
          `${environment.apiBaseUrl}/api/auth/register`,
          { name, email, password }
        )
      );
      this.bearerToken = res.token;
      this.user.set(res.user);
      return true;
    } catch (err) {
      this.authError.set(this.extractError(err, 'Registration failed.'));
      return false;
    }
  }

  async loginWithGoogle(): Promise<boolean> {
    this.authError.set(null);
    try {
      const cred = await signInWithPopup(this.firebaseAuth, this.googleProvider);
      const idToken = await cred.user.getIdToken();
      this.bearerToken = idToken;
      const res = await firstValueFrom(
        this.http.post<{ user: UserProfile }>(
          `${environment.apiBaseUrl}/api/auth/google-sync`,
          {},
          { headers: { Authorization: `Bearer ${idToken}` } }
        )
      );
      this.user.set(res.user);
      return true;
    } catch (err) {
      this.authError.set(
        err instanceof HttpErrorResponse
          ? this.extractError(err, 'Google authentication failed.')
          : err instanceof Error
            ? err.message
            : 'Google sign-in was cancelled.'
      );
      return false;
    }
  }

  async logout(): Promise<void> {
    this.clearSession();
    try {
      await signOut(this.firebaseAuth);
    } catch {
      // ignore if signed in via local JWT
    }
    await this.router.navigateByUrl('/');
  }

  async updateProfileName(name: string): Promise<boolean> {
    this.authError.set(null);
    try {
      const res = await firstValueFrom(
        this.http.put<{ user: UserProfile }>(
          `${environment.apiBaseUrl}/api/auth/profile`,
          { name }
        )
      );
      this.user.set(res.user);
      return true;
    } catch (err) {
      this.authError.set(this.extractError(err, 'Failed to update profile.'));
      return false;
    }
  }

  extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { error?: string } | null;
      return body?.error || err.message || fallback;
    }
    if (err instanceof Error) return err.message;
    return fallback;
  }
}
