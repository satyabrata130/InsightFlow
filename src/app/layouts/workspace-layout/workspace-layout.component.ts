import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';
import { HelpDialogComponent } from '../../shared/components/help-dialog/help-dialog.component';

interface NavItem {
  route: string;
  label: string;
  icon: string;
  exact?: boolean;
}

@Component({
  selector: 'app-workspace-layout',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatButtonModule,
    MatIconModule,
    MatBadgeModule,
    MatMenuModule,
    MatDialogModule,
    MatTooltipModule,
  ],
  template: `
    <div class="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <!-- Desktop Persistent Sidebar -->
      <aside class="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 dark:bg-slate-950 border-r border-slate-800 text-slate-200 z-30">
        <div class="h-16 px-5 flex items-center gap-3 border-b border-slate-800">
          <div class="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shrink-0">
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">psychology</mat-icon>
          </div>
          <span class="font-display font-bold text-lg tracking-tight text-white whitespace-nowrap">
            InsightFlow
          </span>
        </div>

        <nav class="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          @for (item of navItems(); track item.route) {
            <a
              [routerLink]="item.route"
              routerLinkActive="bg-indigo-600 text-white"
              [routerLinkActiveOptions]="{ exact: !!item.exact }"
              class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800/80 hover:text-white transition-colors whitespace-nowrap"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0">{{ item.icon }}</mat-icon>
              <span class="truncate">{{ item.label }}</span>
            </a>
          }
        </nav>

        <div class="p-4 border-t border-slate-800 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <p class="text-sm font-medium text-white truncate">{{ auth.user()?.name }}</p>
            <p class="text-xs text-slate-400 truncate capitalize">
              {{ auth.user()?.role }} workspace
            </p>
          </div>
          <button
            type="button"
            (click)="auth.logout()"
            matTooltip="Sign out"
            class="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">logout</mat-icon>
          </button>
        </div>
      </aside>

      <!-- Mobile Drawer -->
      @if (mobileNavOpen()) {
        <div class="fixed inset-0 z-50 lg:hidden flex">
          <div
            class="fixed inset-0 bg-slate-950/60"
            (click)="mobileNavOpen.set(false)"
          ></div>
          <aside class="relative w-72 max-w-[85vw] bg-slate-900 text-slate-200 flex flex-col h-full z-10">
            <div class="h-16 px-5 flex items-center justify-between border-b border-slate-800">
              <span class="font-display font-bold text-lg text-white">InsightFlow</span>
              <button
                type="button"
                (click)="mobileNavOpen.set(false)"
                class="p-2 text-slate-400 hover:text-white"
              >
                <mat-icon>close</mat-icon>
              </button>
            </div>
            <nav class="flex-1 p-3 space-y-1 overflow-y-auto">
              @for (item of navItems(); track item.route) {
                <a
                  [routerLink]="item.route"
                  routerLinkActive="bg-indigo-600 text-white"
                  (click)="mobileNavOpen.set(false)"
                  class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0">{{ item.icon }}</mat-icon>
                  <span>{{ item.label }}</span>
                </a>
              }
            </nav>
            <div class="p-4 border-t border-slate-800">
              <button
                type="button"
                (click)="auth.logout()"
                class="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-800"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">logout</mat-icon>
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      }

      <!-- Main Column -->
      <div class="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header class="h-16 sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div class="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              (click)="mobileNavOpen.set(true)"
              aria-label="Open menu"
              class="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            >
              <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">menu</mat-icon>
            </button>
            <div class="relative max-w-md w-full">
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                search
              </mat-icon>
              <input
                type="text"
                [ngModel]="workspace.globalSearch()"
                (ngModelChange)="onGlobalSearch($event)"
                placeholder="Search datasets, columns, or analyses..."
                class="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              (click)="themeService.toggleTheme()"
              [matTooltip]="themeService.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
              class="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                {{ themeService.theme() === 'dark' ? 'light_mode' : 'dark_mode' }}
              </mat-icon>
            </button>

            <button
              type="button"
              (click)="openHelp()"
              matTooltip="Analytics guide"
              class="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">help_outline</mat-icon>
            </button>

            <button
              type="button"
              [matMenuTriggerFor]="notifMenu"
              matTooltip="Notifications"
              [matBadge]="workspace.unreadCount() > 0 ? workspace.unreadCount() : null"
              matBadgeColor="primary"
              matBadgeSize="small"
              class="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">notifications</mat-icon>
            </button>

            <mat-menu #notifMenu="matMenu" class="w-80">
              <div class="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between" (click)="$event.stopPropagation()">
                <span class="text-xs font-semibold text-slate-900 dark:text-slate-100">Notifications</span>
                <button
                  type="button"
                  (click)="workspace.markAllNotificationsRead()"
                  class="text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Mark all read
                </button>
              </div>
              <div class="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 px-3">
                @if (workspace.notifications().length === 0) {
                  <p class="py-4 text-xs text-slate-500 text-center">No notifications yet.</p>
                } @else {
                  @for (n of workspace.notifications(); track n.id) {
                    <div class="py-2.5 text-xs">
                      <p class="font-medium text-slate-900 dark:text-slate-100">{{ n.title }}</p>
                      <p class="text-slate-500 dark:text-slate-400 mt-0.5">{{ n.message }}</p>
                    </div>
                  }
                }
              </div>
            </mat-menu>

            <a
              routerLink="/workspace/settings"
              class="hidden sm:flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <span class="w-6 h-6 rounded-md bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center">
                {{ auth.user()?.name?.charAt(0)?.toUpperCase() || 'U' }}
              </span>
              <span class="text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap max-w-[120px] truncate">
                {{ auth.user()?.name }}
              </span>
            </a>
          </div>
        </header>

        <main class="flex-1 px-4 lg:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6">
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <div class="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                @for (part of breadcrumb(); track part; let idx = $index) {
                  @if (idx > 0) {
                    <span aria-hidden="true">/</span>
                  }
                  <span>{{ part }}</span>
                }
              </div>
              <h1 class="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
                {{ pageTitle() }}
              </h1>
            </div>
            @if (isOverviewRoute()) {
              <div class="flex items-center gap-2.5 shrink-0">
                <a
                  routerLink="/workspace/datasets"
                  class="px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 whitespace-nowrap"
                >
                  Upload Dataset
                </a>
              </div>
            }
          </div>

          <router-outlet />
        </main>
      </div>
    </div>
  `,
})
export class WorkspaceLayoutComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly themeService = inject(ThemeService);
  readonly workspace = inject(WorkspaceStateService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly mobileNavOpen = signal(false);
  readonly pageTitle = signal('Analytics Overview');
  readonly breadcrumb = signal<string[]>(['Workspace', 'Overview']);
  readonly isOverviewRoute = signal(true);

  readonly navItems = computed<NavItem[]>(() => {
    const base: NavItem[] = [
      { route: '/workspace/overview', label: 'Overview', icon: 'dashboard', exact: true },
      { route: '/workspace/datasets', label: 'My Datasets', icon: 'database' },
      { route: '/workspace/cleaning', label: 'Data Cleaning', icon: 'auto_fix_high' },
      { route: '/workspace/visualizations', label: 'Visualisation Studio', icon: 'bar_chart' },
      { route: '/workspace/ai-insights', label: 'AI Insights', icon: 'auto_awesome' },
      { route: '/workspace/ai-assistant', label: 'AI Assistant', icon: 'chat' },
      { route: '/workspace/ml', label: 'Machine Learning', icon: 'memory' },
      { route: '/workspace/dashboards', label: 'My Dashboards', icon: 'grid_view' },
      { route: '/workspace/reports', label: 'Reports', icon: 'description' },
      { route: '/workspace/settings', label: 'Settings', icon: 'settings' },
    ];
    if (this.auth.isAdmin()) {
      base.push({ route: '/workspace/admin', label: 'Admin Console', icon: 'admin_panel_settings' });
    }
    return base;
  });

  ngOnInit(): void {
    void this.workspace.refreshWorkspace();
    this.syncRouteMeta();
    this.router.events
      .pipe(
        filter((ev): ev is NavigationEnd => ev instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => this.syncRouteMeta());
  }

  private syncRouteMeta(): void {
    let leaf: ActivatedRoute | null = this.route;
    while (leaf.firstChild) {
      leaf = leaf.firstChild;
    }
    const data = leaf.snapshot.data as { title?: string; breadcrumb?: string[] };
    this.pageTitle.set(data.title || 'Analytics Overview');
    this.breadcrumb.set(data.breadcrumb || ['Workspace', 'Overview']);
    this.isOverviewRoute.set(this.router.url.startsWith('/workspace/overview'));
  }

  onGlobalSearch(query: string): void {
    this.workspace.globalSearch.set(query);
    if (!this.router.url.startsWith('/workspace/datasets') && query.trim().length > 1) {
      void this.router.navigateByUrl('/workspace/datasets');
    }
  }

  openHelp(): void {
    this.dialog.open(HelpDialogComponent, {
      panelClass: 'if-help-dialog',
      maxWidth: '520px',
      width: '92vw',
    });
  }
}
