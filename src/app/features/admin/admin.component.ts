import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import type { AdminOverviewResponse, AdminUserRow } from '../../core/models/insightflow.models';
import { AdminService } from '../../core/services/admin.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule],
  template: `
    @if (loading()) {
      <div class="grid grid-cols-1 sm:grid-cols-5 gap-4">
        @for (n of [1, 2, 3, 4, 5]; track n) {
          <div class="h-24 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"></div>
        }
      </div>
    } @else if (errorMessage() || !overview()) {
      <div class="p-6 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
        {{ errorMessage() || 'Unable to load admin console.' }}
      </div>
    } @else {
      <div class="space-y-6">
        <!-- Platform Telemetry KPIs -->
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs text-slate-500">Total Users</p>
            <p class="font-mono text-2xl font-bold tabular-nums mt-1">
              {{ overview()!.stats.totalUsers }}
            </p>
          </div>
          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs text-slate-500">Datasets</p>
            <p class="font-mono text-2xl font-bold tabular-nums mt-1">
              {{ overview()!.stats.totalDatasets }}
            </p>
          </div>
          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs text-slate-500">Analyses Run</p>
            <p class="font-mono text-2xl font-bold tabular-nums mt-1">
              {{ overview()!.stats.totalAnalyses }}
            </p>
          </div>
          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs text-slate-500">ML Models</p>
            <p class="font-mono text-2xl font-bold tabular-nums mt-1">
              {{ overview()!.stats.totalExperiments }}
            </p>
          </div>
          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs text-slate-500">Reports Exported</p>
            <p class="font-mono text-2xl font-bold tabular-nums mt-1">
              {{ overview()!.stats.totalReports }}
            </p>
          </div>
        </div>

        <!-- Registered Users Management -->
        <section class="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 class="font-display text-base font-semibold text-slate-900 dark:text-white">
            Registered Users ({{ overview()!.users.length }})
          </h2>

          <div class="overflow-x-auto">
            <table class="w-full text-xs text-left">
              <thead class="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th class="py-2.5 pr-4">User</th>
                  <th class="py-2.5 px-4">Role</th>
                  <th class="py-2.5 px-4 text-right">Datasets</th>
                  <th class="py-2.5 px-4">Status</th>
                  <th class="py-2.5 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                @for (u of overview()!.users; track u.id) {
                  <tr>
                    <td class="py-3 pr-4">
                      <p class="font-medium text-slate-900 dark:text-white">{{ u.name }}</p>
                      <p class="text-slate-400">{{ u.email }}</p>
                    </td>
                    <td class="py-3 px-4">
                      <select
                        [ngModel]="u.role"
                        (ngModelChange)="changeRole(u, $event)"
                        class="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      >
                        <option value="user">user</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td class="py-3 px-4 text-right font-mono tabular-nums">{{ u.datasetCount }}</td>
                    <td class="py-3 px-4">
                      <span
                        [class]="
                          'px-2 py-0.5 rounded font-medium ' +
                          (u.isActive
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300')
                        "
                      >
                        {{ u.isActive ? 'Active' : 'Suspended' }}
                      </span>
                    </td>
                    <td class="py-3 pl-4 text-right">
                      <button
                        type="button"
                        (click)="toggleActive(u)"
                        class="px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {{ u.isActive ? 'Suspend' : 'Activate' }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <!-- Platform Configuration -->
        <section class="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 class="font-display text-base font-semibold text-slate-900 dark:text-white">
            Global Platform Configuration
          </h2>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
            <div>
              <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Max Upload Limit (MB)
              </label>
              <input
                type="number"
                min="1"
                max="100"
                [ngModel]="maxUploadMb()"
                (ngModelChange)="maxUploadMb.set($event)"
                class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <label class="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-5 cursor-pointer">
              <input
                type="checkbox"
                [ngModel]="allowSelfRegistration()"
                (ngModelChange)="allowSelfRegistration.set($event)"
                class="rounded border-slate-300 text-indigo-600"
              />
              Allow self-registration on sign up page
            </label>
          </div>

          <button
            type="button"
            (click)="saveSettings()"
            class="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">save</mat-icon>
            <span>Save Configuration</span>
          </button>

          @if (settingsStatus()) {
            <p class="text-xs text-emerald-600 dark:text-emerald-400">{{ settingsStatus() }}</p>
          }
        </section>
      </div>
    }
  `,
})
export class AdminComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly auth = inject(AuthService);

  readonly overview = signal<AdminOverviewResponse | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly settingsStatus = signal<string | null>(null);

  readonly maxUploadMb = signal<number>(15);
  readonly allowSelfRegistration = signal<boolean>(true);

  ngOnInit(): void {
    void this.loadOverview();
  }

  async loadOverview(): Promise<void> {
    this.loading.set(true);
    try {
      const res = await firstValueFrom(this.adminService.getOverview());
      this.overview.set(res);
      const cfg = res.settings.find((s) => s.key === 'platform_config')?.valueJson;
      if (cfg) {
        if (typeof cfg['maxUploadMb'] === 'number') this.maxUploadMb.set(cfg['maxUploadMb']);
        if (typeof cfg['allowSelfRegistration'] === 'boolean') {
          this.allowSelfRegistration.set(cfg['allowSelfRegistration']);
        }
      }
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to load admin console.'));
    } finally {
      this.loading.set(false);
    }
  }

  async changeRole(user: AdminUserRow, role: 'user' | 'admin'): Promise<void> {
    try {
      const res = await firstValueFrom(this.adminService.updateUser(user.id, { role }));
      this.patchUserRow(res.user);
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to update user role.'));
    }
  }

  async toggleActive(user: AdminUserRow): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.adminService.updateUser(user.id, { isActive: !user.isActive })
      );
      this.patchUserRow(res.user);
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to update account status.'));
    }
  }

  private patchUserRow(updated: AdminUserRow): void {
    this.overview.update((curr) =>
      curr
        ? {
            ...curr,
            users: curr.users.map((u) =>
              u.id === updated.id ? { ...u, role: updated.role, isActive: updated.isActive } : u
            ),
          }
        : curr
    );
  }

  async saveSettings(): Promise<void> {
    this.settingsStatus.set(null);
    this.errorMessage.set(null);
    try {
      await firstValueFrom(
        this.adminService.saveSettings({
          maxUploadMb: this.maxUploadMb(),
          allowSelfRegistration: this.allowSelfRegistration(),
        })
      );
      this.settingsStatus.set('Global platform settings saved.');
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to save configuration.'));
    }
  }
}
