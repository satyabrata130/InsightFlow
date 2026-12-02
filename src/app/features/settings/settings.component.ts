import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatButtonModule, MatIconModule],
  template: `
    <div class="max-w-2xl space-y-6">
      <!-- Profile Form -->
      <section class="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div>
          <h2 class="font-display text-base font-semibold text-slate-900 dark:text-white">
            Profile Settings
          </h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Update your workspace display name and view account credentials.
          </p>
        </div>

        <form [formGroup]="form" (ngSubmit)="saveProfile()" class="space-y-4">
          <div>
            <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Email Address
            </label>
            <input
              type="email"
              [value]="auth.user()?.email || ''"
              disabled
              class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 text-slate-500 dark:text-slate-400"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Role
            </label>
            <input
              type="text"
              [value]="auth.user()?.role || 'user'"
              disabled
              class="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 text-slate-500 dark:text-slate-400 capitalize"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Display Name
            </label>
            <input
              type="text"
              formControlName="name"
              class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          @if (savedMessage()) {
            <p class="text-xs text-emerald-600 dark:text-emerald-400">{{ savedMessage() }}</p>
          }
          @if (auth.authError()) {
            <p class="text-xs text-red-600 dark:text-red-400">{{ auth.authError() }}</p>
          }

          <button
            type="submit"
            [disabled]="saving() || form.invalid"
            class="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">save</mat-icon>
            <span>{{ saving() ? 'Saving...' : 'Save Profile' }}</span>
          </button>
        </form>
      </section>

      <!-- Appearance -->
      <section class="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div>
          <h2 class="font-display text-base font-semibold text-slate-900 dark:text-white">
            Interface Theme
          </h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Choose between high-clarity daylight mode or low-glare slate dark mode.
          </p>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <button
            type="button"
            (click)="themeService.setTheme('light')"
            [class]="
              'p-4 rounded-xl border text-left transition-colors flex items-center gap-3 ' +
              (themeService.theme() === 'light'
                ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/30'
                : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400')
            "
          >
            <mat-icon class="text-amber-500">light_mode</mat-icon>
            <div>
              <p class="text-sm font-semibold text-slate-900 dark:text-white">Light Mode</p>
              <p class="text-xs text-slate-500">Slate Canvas</p>
            </div>
          </button>

          <button
            type="button"
            (click)="themeService.setTheme('dark')"
            [class]="
              'p-4 rounded-xl border text-left transition-colors flex items-center gap-3 ' +
              (themeService.theme() === 'dark'
                ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/30'
                : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400')
            "
          >
            <mat-icon class="text-indigo-400">dark_mode</mat-icon>
            <div>
              <p class="text-sm font-semibold text-slate-900 dark:text-white">Dark Mode</p>
              <p class="text-xs text-slate-500">Midnight Slate</p>
            </div>
          </button>
        </div>
      </section>
    </div>
  `,
})
export class SettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly auth = inject(AuthService);
  readonly themeService = inject(ThemeService);

  readonly saving = signal(false);
  readonly savedMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
  });

  ngOnInit(): void {
    this.form.patchValue({ name: this.auth.user()?.name || '' });
  }

  async saveProfile(): Promise<void> {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.savedMessage.set(null);
    const ok = await this.auth.updateProfileName(this.form.getRawValue().name.trim());
    this.saving.set(false);
    if (ok) {
      this.savedMessage.set('Profile updated successfully.');
    }
  }
}
