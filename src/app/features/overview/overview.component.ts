import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { ChartPayload, OverviewResponse } from '../../core/models/insightflow.models';
import { AuthService } from '../../core/services/auth.service';
import { DatasetService } from '../../core/services/dataset.service';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';
import { EChartViewComponent } from '../../shared/components/echart-view/echart-view.component';

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [CommonModule, RouterLink, MatButtonModule, MatIconModule, EChartViewComponent],
  template: `
    @if (loading()) {
      <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
        @for (n of [1, 2, 3, 4]; track n) {
          <div class="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"></div>
        }
      </div>
    } @else if (error() || !data()) {
      <div class="p-6 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
        {{ error() || 'Unable to load analytics overview.' }}
      </div>
    } @else {
      <div class="space-y-6">
        <!-- KPI Summary Strip -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Datasets Uploaded</p>
            <p class="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-2">
              {{ data()!.kpis.totalDatasets }}
            </p>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">CSV &amp; Excel sources</p>
          </div>

          <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Records Analysed</p>
            <p class="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-2">
              {{ data()!.kpis.totalRecords.toLocaleString() }}
            </p>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Across active versions</p>
          </div>

          <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Dashboards &amp; Charts</p>
            <p class="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-2">
              {{ data()!.kpis.totalDashboards }}
              <span class="text-base font-normal text-slate-400">/ {{ data()!.kpis.totalVisualizations }}</span>
            </p>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Boards / saved charts</p>
          </div>

          <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Mean Data Quality</p>
            <p class="font-mono text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-2">
              {{ data()!.kpis.avgQualityScore }}%
            </p>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Completeness &amp; uniqueness</p>
          </div>
        </div>

        <!-- Quick Actions -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <a
            routerLink="/workspace/datasets"
            class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 dark:hover:border-indigo-500 text-left transition-colors flex items-center gap-3"
          >
            <mat-icon class="text-indigo-600 dark:text-indigo-400 shrink-0">upload</mat-icon>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-slate-900 dark:text-white truncate">Upload Dataset</p>
              <p class="text-xs text-slate-500 dark:text-slate-400 truncate">CSV or XLSX</p>
            </div>
          </a>

          <a
            routerLink="/workspace/cleaning"
            class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 dark:hover:border-indigo-500 text-left transition-colors flex items-center gap-3"
          >
            <mat-icon class="text-cyan-600 dark:text-cyan-400 shrink-0">auto_fix_high</mat-icon>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-slate-900 dark:text-white truncate">Clean Records</p>
              <p class="text-xs text-slate-500 dark:text-slate-400 truncate">Impute &amp; dedupe</p>
            </div>
          </a>

          <a
            routerLink="/workspace/visualizations"
            class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 dark:hover:border-indigo-500 text-left transition-colors flex items-center gap-3"
          >
            <mat-icon class="text-indigo-600 dark:text-indigo-400 shrink-0">bar_chart</mat-icon>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-slate-900 dark:text-white truncate">Build Chart</p>
              <p class="text-xs text-slate-500 dark:text-slate-400 truncate">2D &amp; 3D studio</p>
            </div>
          </a>

          <a
            routerLink="/workspace/ai-assistant"
            class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 dark:hover:border-indigo-500 text-left transition-colors flex items-center gap-3"
          >
            <mat-icon class="text-cyan-600 dark:text-cyan-400 shrink-0">chat</mat-icon>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-slate-900 dark:text-white truncate">Ask AI Assistant</p>
              <p class="text-xs text-slate-500 dark:text-slate-400 truncate">Natural language Q&amp;A</p>
            </div>
          </a>
        </div>

        <!-- Charts Row or Fresh-Start Empty State -->
        @if (data()!.datasets.length === 0) {
          <div class="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="space-y-1">
              <h2 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                Your workspace is clean and ready
              </h2>
              <p class="text-sm text-slate-600 dark:text-slate-400 max-w-xl">
                No datasets have been uploaded yet. Upload your first CSV or Excel file to generate exploratory statistics, interactive charts, machine learning models, and grounded AI insights.
              </p>
            </div>
            <a
              routerLink="/workspace/datasets"
              class="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">upload</mat-icon>
              <span>Upload First Dataset</span>
            </a>
          </div>
        } @else {
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <app-echart-view [data]="qualityChart()" [height]="290" />
            </div>
            <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <app-echart-view [data]="rowsChart()" [height]="290" />
            </div>
          </div>
        }

        <!-- Datasets Table & Recent Insights -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div class="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div class="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 class="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Active Datasets
              </h2>
              <a
                routerLink="/workspace/datasets"
                class="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Manage all
              </a>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead class="bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th class="text-left py-2.5 px-4 font-medium">Dataset</th>
                    <th class="text-right py-2.5 px-4 font-medium">Rows</th>
                    <th class="text-right py-2.5 px-4 font-medium">Cols</th>
                    <th class="text-right py-2.5 px-4 font-medium">Quality</th>
                    <th class="text-right py-2.5 px-4 font-medium">Explore</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                  @for (ds of data()!.datasets.slice(0, 5); track ds.id) {
                    <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td class="py-3 px-4">
                        <p class="font-medium text-slate-900 dark:text-white truncate max-w-[240px]">
                          {{ ds.name }}
                        </p>
                        <p class="text-xs text-slate-500 dark:text-slate-400">
                          {{ ds.category }} · v{{ ds.activeVersionNumber }} · {{ ds.fileFormat.toUpperCase() }}
                        </p>
                      </td>
                      <td class="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {{ ds.rowCount.toLocaleString() }}
                      </td>
                      <td class="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {{ ds.columnCount }}
                      </td>
                      <td class="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {{ ds.qualityScore }}%
                      </td>
                      <td class="py-3 px-4 text-right">
                        <button
                          type="button"
                          (click)="openDataset(ds.id)"
                          class="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                        >
                          <span>Open EDA</span>
                          <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">north_east</mat-icon>
                        </button>
                      </td>
                    </tr>
                  }
                  @if (data()!.datasets.length === 0) {
                    <tr>
                      <td colspan="5" class="py-8 text-center text-xs text-slate-500">
                        No datasets uploaded yet.
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <div class="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-indigo-600 dark:text-indigo-400">
                  auto_awesome
                </mat-icon>
                <span>Recent AI Insights</span>
              </h2>
              <a
                routerLink="/workspace/ai-insights"
                class="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                View all
              </a>
            </div>
            <div class="space-y-3">
              @if (data()!.recentInsights.length === 0) {
                <div class="py-6 text-center space-y-2">
                  <mat-icon class="text-slate-400">table_chart</mat-icon>
                  <p class="text-xs text-slate-500 dark:text-slate-400">
                    Run AI Insights on any dataset to surface grounded statistical findings.
                  </p>
                </div>
              } @else {
                @for (ins of data()!.recentInsights; track ins.id) {
                  <div class="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1">
                    <p class="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
                      {{ ins.category }} · {{ ins.relevantColumns.slice(0, 3).join(', ') }}
                    </p>
                    <p class="text-sm font-semibold text-slate-900 dark:text-white">{{ ins.title }}</p>
                    <p class="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {{ ins.explanation }}
                    </p>
                  </div>
                }
              }
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class OverviewComponent implements OnInit {
  private readonly datasetService = inject(DatasetService);
  private readonly auth = inject(AuthService);
  private readonly workspace = inject(WorkspaceStateService);
  private readonly router = inject(Router);

  readonly data = signal<OverviewResponse | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly qualityChart = computed<ChartPayload | null>(() => {
    const d = this.data();
    if (!d || d.datasets.length === 0) return null;
    return {
      chartType: 'bar',
      title: 'Data Quality Score by Dataset (%)',
      xAxis: 'Dataset',
      yAxis: 'Quality %',
      labels: d.datasets.slice(0, 6).map((item) => item.name.split('(')[0].trim().slice(0, 18)),
      values: d.datasets.slice(0, 6).map((item) => item.qualityScore),
    };
  });

  readonly rowsChart = computed<ChartPayload | null>(() => {
    const d = this.data();
    if (!d || d.datasets.length === 0) return null;
    return {
      chartType: 'donut',
      title: 'Records Distribution Across Datasets',
      labels: d.datasets.slice(0, 6).map((item) => item.name.split('(')[0].trim().slice(0, 18)),
      values: d.datasets.slice(0, 6).map((item) => item.rowCount),
      colorTheme: 'cyan',
      showLegend: true,
    };
  });

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      const res = await firstValueFrom(this.datasetService.getOverview());
      this.data.set(res);
    } catch (err) {
      this.error.set(this.auth.extractError(err, 'Failed to load overview.'));
    } finally {
      this.loading.set(false);
    }
  }

  openDataset(id: number): void {
    this.workspace.selectDataset(id);
    void this.router.navigate(['/workspace/datasets', id]);
  }
}
