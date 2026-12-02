import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-auth-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
  ],
  template: `
    <div class="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-center py-12 px-4 sm:px-6">
      <div class="max-w-md w-full mx-auto space-y-6">
        <a
          routerLink="/"
          (click)="auth.clearError()"
          class="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
        >
          <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">arrow_back</mat-icon>
          <span>Back to InsightFlow Home</span>
        </a>

        <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 space-y-6">
          <div class="space-y-2">
            <div class="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <mat-icon>psychology</mat-icon>
            </div>
            <h1 class="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {{ mode() === 'login' ? 'Sign in to InsightFlow' : 'Create your InsightFlow account' }}
            </h1>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              {{
                mode() === 'login'
                  ? 'Access your saved datasets, dashboards, and AI analyses.'
                  : 'Start fresh with an empty workspace and upload your own CSV or Excel datasets.'
              }}
            </p>
          </div>

          @if (auth.authError()) {
            <div class="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {{ auth.authError() }}
            </div>
          }

          <button
            type="button"
            [disabled]="submitting()"
            (click)="handleGoogle()"
            class="w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors flex items-center justify-center gap-2.5 disabled:opacity-50"
          >
            <svg class="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          <div class="relative flex items-center py-1">
            <div class="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
            <span class="shrink mx-3 text-xs text-slate-400">or with email</span>
            <div class="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
          </div>

          <form [formGroup]="form" (ngSubmit)="handleSubmit()" class="space-y-3">
            @if (mode() === 'register') {
              <mat-form-field appearance="outline" class="w-full">
                <mat-label>Full Name</mat-label>
                <input matInput formControlName="name" placeholder="Alex Morgan" />
                @if (form.controls.name.touched && form.controls.name.hasError('required')) {
                  <mat-error>Full name is required</mat-error>
                }
              </mat-form-field>
            }

            <mat-form-field appearance="outline" class="w-full">
              <mat-label>Email Address</mat-label>
              <input matInput type="email" formControlName="email" placeholder="analyst@company.com" />
              @if (form.controls.email.touched && form.controls.email.invalid) {
                <mat-error>Enter a valid email address</mat-error>
              }
            </mat-form-field>

            <mat-form-field appearance="outline" class="w-full">
              <mat-label>Password</mat-label>
              <input
                matInput
                [type]="showPassword() ? 'text' : 'password'"
                formControlName="password"
                placeholder="Minimum 6 characters"
              />
              <button
                mat-icon-button
                matSuffix
                type="button"
                (click)="showPassword.set(!showPassword())"
                [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                [attr.aria-pressed]="showPassword()"
              >
                <mat-icon>{{ showPassword() ? 'visibility_off' : 'visibility' }}</mat-icon>
              </button>
              @if (form.controls.password.touched && form.controls.password.invalid) {
                <mat-error>Password must be at least 6 characters</mat-error>
              }
            </mat-form-field>

            <button
              mat-flat-button
              color="primary"
              type="submit"
              [disabled]="submitting()"
              class="w-full !py-5 !rounded-lg !font-semibold"
            >
              {{
                submitting()
                  ? 'Please wait...'
                  : mode() === 'login'
                    ? 'Sign In'
                    : 'Create Account'
              }}
            </button>
          </form>

          <p class="text-center text-xs text-slate-500 dark:text-slate-400">
            @if (mode() === 'login') {
              New to InsightFlow?
              <a
                routerLink="/register"
                (click)="auth.clearError()"
                class="text-indigo-600 dark:text-indigo-400 font-medium hover:underline ml-1"
              >
                Create an account
              </a>
            } @else {
              Already have an account?
              <a
                routerLink="/login"
                (click)="auth.clearError()"
                class="text-indigo-600 dark:text-indigo-400 font-medium hover:underline ml-1"
              >
                Sign in
              </a>
            }
          </p>
        </div>
      </div>
    </div>
  `,
})
export class AuthPageComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly mode = signal<'login' | 'register'>('login');
  readonly submitting = signal(false);
  readonly showPassword = signal(false);

  readonly form = this.fb.nonNullable.group({
    name: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  ngOnInit(): void {
    const m = (this.route.snapshot.data['mode'] as 'login' | 'register') || 'login';
    this.mode.set(m);
    if (m === 'register') {
      this.form.controls.name.addValidators(Validators.required);
    } else {
      this.form.controls.name.clearValidators();
    }
    this.form.controls.name.updateValueAndValidity();
  }

  async handleSubmit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    try {
      const { name, email, password } = this.form.getRawValue();
      const ok =
        this.mode() === 'login'
          ? await this.auth.loginWithEmail(email, password)
          : await this.auth.registerWithEmail(name, email, password);
      if (ok) {
        await this.router.navigateByUrl('/workspace/overview');
      }
    } finally {
      this.submitting.set(false);
    }
  }

  async handleGoogle(): Promise<void> {
    this.submitting.set(true);
    try {
      const ok = await this.auth.loginWithGoogle();
      if (ok) {
        await this.router.navigateByUrl('/workspace/overview');
      }
    } finally {
      this.submitting.set(false);
    }
  }
}
