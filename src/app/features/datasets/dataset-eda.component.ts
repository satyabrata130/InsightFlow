import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type {
  ChartPayload,
  ColumnProfile,
  DatasetItem,
  DatasetProfile,
} from '../../core/models/insightflow.models';
import { AuthService } from '../../core/services/auth.service';
import { DatasetService } from '../../core/services/dataset.service';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';
import { EChartViewComponent } from '../../shared/components/echart-view/echart-view.component';

@Component({
  selector: 'app-dataset-eda',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MatButtonModule, MatIconModule, EChartViewComponent],
  template: `
    @if (!activeId()) {
      <div class="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
        <p class="text-sm font-medium text-slate-900 dark:text-white">No dataset selected</p>
        <a
          routerLink="/workspace/datasets"
          class="inline-block px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-lg"
        >
          Go to My Datasets
        </a>
      </div>
    } @else {
      <div class="space-y-6">
        <!-- Dataset Selector & Quick Workflow Links -->
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div class="flex items-center gap-3">
            <label class="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Active Dataset
            </label>
            <select
              [ngModel]="activeId()"
              (ngModelChange)="onDatasetSwitch($event)"
              class="px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              @for (d of workspace.datasets(); track d.id) {
                <option [ngValue]="d.id">
                  {{ d.name }} (v{{ d.activeVersionNumber }})
                </option>
              }
            </select>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <a
              routerLink="/workspace/cleaning"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">auto_fix_high</mat-icon>
              <span>Clean Data</span>
            </a>
            <a
              routerLink="/workspace/visualizations"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">bar_chart</mat-icon>
              <span>Visualize</span>
            </a>
            <a
              routerLink="/workspace/ai-insights"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 whitespace-nowrap"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">auto_awesome</mat-icon>
              <span>Generate AI Insights</span>
            </a>
          </div>
        </div>

        @if (error()) {
          <div class="p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {{ error() }}
          </div>
        }

        @if (loading() || !profile() || !dataset()) {
          <div class="h-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"></div>
        } @else {
          <!-- Summary KPI Row -->
          <div class="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p class="text-xs text-slate-500 dark:text-slate-400">Total Rows</p>
              <p class="font-mono text-2xl font-bold tabular-nums mt-1">
                {{ profile()!.rowCount.toLocaleString() }}
              </p>
            </div>
            <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p class="text-xs text-slate-500 dark:text-slate-400">Columns</p>
              <p class="font-mono text-2xl font-bold tabular-nums mt-1">
                {{ profile()!.columnCount }}
              </p>
            </div>
            <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p class="text-xs text-slate-500 dark:text-slate-400">Missing Cells</p>
              <p class="font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                {{ profile()!.missingCellCount }}
              </p>
            </div>
            <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p class="text-xs text-slate-500 dark:text-slate-400">Duplicate Rows</p>
              <p class="font-mono text-2xl font-bold tabular-nums mt-1">
                {{ profile()!.duplicateCount }}
              </p>
            </div>
            <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p class="text-xs text-slate-500 dark:text-slate-400">Quality Score</p>
              <p class="font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                {{ profile()!.qualityScore }}%
              </p>
            </div>
          </div>

          <!-- Segmented View Switch -->
          <div class="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            @for (item of tabs; track item.id) {
              <button
                type="button"
                (click)="tab.set(item.id)"
                [class]="
                  'px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ' +
                  (tab() === item.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white')
                "
              >
                {{ item.label }}
              </button>
            }
          </div>

          @if (tab() === 'eda') {
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div class="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                  <h3 class="font-display text-sm font-semibold">
                    Automated Column Profiling (Click a row to inspect)
                  </h3>
                </div>
                <div class="overflow-x-auto">
                  <table class="w-full text-xs">
                    <thead class="bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th class="text-left py-2.5 px-3 font-medium">Column</th>
                        <th class="text-left py-2.5 px-3 font-medium">Type</th>
                        <th class="text-right py-2.5 px-3 font-medium">Missing</th>
                        <th class="text-right py-2.5 px-3 font-medium">Unique</th>
                        <th class="text-right py-2.5 px-3 font-medium">Mean / Mode</th>
                        <th class="text-right py-2.5 px-3 font-medium">Outliers</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                      @for (col of profile()!.columns; track col.name) {
                        <tr
                          (click)="selectedCol.set(col)"
                          [class]="
                            'cursor-pointer transition-colors ' +
                            (selectedCol()?.name === col.name
                              ? 'bg-indigo-50/70 dark:bg-indigo-950/40'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40')
                          "
                        >
                          <td class="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                            {{ col.name }}
                          </td>
                          <td class="py-2.5 px-3 capitalize text-slate-600 dark:text-slate-300">
                            {{ col.dataType }}
                          </td>
                          <td class="py-2.5 px-3 text-right font-mono tabular-nums">
                            {{ col.missingCount }} ({{ col.missingPct }}%)
                          </td>
                          <td class="py-2.5 px-3 text-right font-mono tabular-nums">
                            {{ col.uniqueCount }}
                          </td>
                          <td class="py-2.5 px-3 text-right font-mono tabular-nums">
                            {{
                              col.dataType === 'numeric'
                                ? (col.stats.mean?.toFixed(2) ?? '—')
                                : (col.stats.topValues?.[0]?.value ?? '—')
                            }}
                          </td>
                          <td class="py-2.5 px-3 text-right font-mono tabular-nums">
                            {{ col.stats.outlierCount ?? 0 }}
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>

              <div class="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                @if (selectedCol()) {
                  <div>
                    <p class="text-xs text-indigo-600 dark:text-indigo-400 font-medium capitalize">
                      {{ selectedCol()!.dataType }} column
                    </p>
                    <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {{ selectedCol()!.name }}
                    </h3>
                  </div>

                  @if (selectedCol()!.dataType === 'numeric') {
                    <div class="grid grid-cols-3 gap-3 text-xs">
                      <div class="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <p class="text-slate-500">Mean</p>
                        <p class="font-mono font-semibold tabular-nums mt-0.5">{{ selectedCol()!.stats.mean }}</p>
                      </div>
                      <div class="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <p class="text-slate-500">Median</p>
                        <p class="font-mono font-semibold tabular-nums mt-0.5">{{ selectedCol()!.stats.median }}</p>
                      </div>
                      <div class="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <p class="text-slate-500">Std Dev</p>
                        <p class="font-mono font-semibold tabular-nums mt-0.5">{{ selectedCol()!.stats.stdDev }}</p>
                      </div>
                      <div class="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <p class="text-slate-500">Min</p>
                        <p class="font-mono font-semibold tabular-nums mt-0.5">{{ selectedCol()!.stats.min }}</p>
                      </div>
                      <div class="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <p class="text-slate-500">Max</p>
                        <p class="font-mono font-semibold tabular-nums mt-0.5">{{ selectedCol()!.stats.max }}</p>
                      </div>
                      <div class="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <p class="text-slate-500">IQR Outliers</p>
                        <p class="font-mono font-semibold tabular-nums mt-0.5">{{ selectedCol()!.stats.outlierCount ?? 0 }}</p>
                      </div>
                    </div>
                  }

                  @if (inspectorChart()) {
                    <app-echart-view [data]="inspectorChart()" [height]="260" />
                  }
                } @else {
                  <p class="text-xs text-slate-500">Select a column to inspect statistics.</p>
                }
              </div>
            </div>
          }

          @if (tab() === 'correlations') {
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div class="lg:col-span-8 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                @if (profile()!.correlations.columns.length >= 2) {
                  <app-echart-view [data]="correlationChart()" [height]="400" />
                } @else {
                  <p class="text-sm text-slate-500 py-10 text-center">
                    At least two numeric columns are required to compute a correlation matrix.
                  </p>
                }
              </div>

              <div class="lg:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <h3 class="font-display text-sm font-semibold">Notable Linear Pairs (|r| &ge; 0.45)</h3>
                <p class="text-xs text-slate-500 dark:text-slate-400">
                  Correlation measures statistical co-movement and does not imply causation.
                </p>
                <div class="space-y-2">
                  @if (profile()!.correlations.strongPairs.length === 0) {
                    <p class="text-xs text-slate-500 py-4">No strong linear pairs found.</p>
                  } @else {
                    @for (p of profile()!.correlations.strongPairs; track $index) {
                      <div class="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                        <span class="font-medium text-slate-800 dark:text-slate-200">
                          {{ p.colA }} &harr; {{ p.colB }}
                        </span>
                        <span class="font-mono font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                          r = {{ p.r }}
                        </span>
                      </div>
                    }
                  }
                </div>
              </div>
            </div>
          }

          @if (tab() === 'preview') {
            <div class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden space-y-3 p-4">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="relative max-w-xs w-full">
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">
                    search
                  </mat-icon>
                  <input
                    type="text"
                    [ngModel]="rowSearch()"
                    (ngModelChange)="onRowSearchChange($event)"
                    placeholder="Search rows..."
                    class="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div class="flex items-center gap-2 text-xs text-slate-500">
                  <span class="font-mono tabular-nums">
                    {{ totalFiltered().toLocaleString() }} matching rows · Page {{ page() }}
                  </span>
                  <button
                    type="button"
                    [disabled]="page() <= 1"
                    (click)="changePage(-1)"
                    class="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 flex items-center justify-center"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">chevron_left</mat-icon>
                  </button>
                  <button
                    type="button"
                    [disabled]="page() * 20 >= totalFiltered()"
                    (click)="changePage(1)"
                    class="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 flex items-center justify-center"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">chevron_right</mat-icon>
                  </button>
                </div>
              </div>

              <div class="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table class="w-full text-xs">
                  <thead class="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      @for (c of previewCols(); track c) {
                        <th class="text-left py-2.5 px-3 font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {{ c }}
                        </th>
                      }
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                    @for (row of previewRows(); track $index) {
                      <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        @for (c of previewCols(); track c) {
                          <td
                            class="py-2 px-3 whitespace-nowrap"
                            [class.font-mono]="isNumericCell(row[c])"
                            [class.tabular-nums]="isNumericCell(row[c])"
                          >
                            @if (row[c] === null || row[c] === undefined) {
                              <span class="text-amber-600 dark:text-amber-400 italic">null</span>
                            } @else {
                              {{ row[c] }}
                            }
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
        }
      </div>
    }
  `,
})
export class DatasetEdaComponent implements OnInit {
  private readonly datasetService = inject(DatasetService);
  private readonly auth = inject(AuthService);
  readonly workspace = inject(WorkspaceStateService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly tabs: { id: 'eda' | 'correlations' | 'preview'; label: string }[] = [
    { id: 'eda', label: 'Column Statistics & Distributions' },
    { id: 'correlations', label: 'Correlation Matrix' },
    { id: 'preview', label: 'Raw Data Table Preview' },
  ];

  readonly activeId = computed(() => this.workspace.activeDatasetId());
  readonly tab = signal<'eda' | 'preview' | 'correlations'>('eda');
  readonly dataset = signal<DatasetItem | null>(null);
  readonly profile = signal<DatasetProfile | null>(null);
  readonly selectedCol = signal<ColumnProfile | null>(null);

  readonly previewCols = signal<string[]>([]);
  readonly previewRows = signal<Record<string, unknown>[]>([]);
  readonly page = signal(1);
  readonly totalFiltered = signal(0);
  readonly rowSearch = signal('');
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly inspectorChart = computed<ChartPayload | null>(() => {
    const col = this.selectedCol();
    if (!col) return null;
    if (col.dataType === 'numeric' && col.stats.histogram) {
      return {
        chartType: 'histogram',
        title: `Distribution of ${col.name}`,
        labels: col.stats.histogram.map((h) => h.bin),
        values: col.stats.histogram.map((h) => h.count),
      };
    }
    if (col.stats.topValues) {
      return {
        chartType: 'bar',
        title: `Top Categories in ${col.name}`,
        labels: col.stats.topValues.map((t) => t.value),
        values: col.stats.topValues.map((t) => t.count),
      };
    }
    return null;
  });

  readonly correlationChart = computed<ChartPayload | null>(() => {
    const prof = this.profile();
    if (!prof || prof.correlations.columns.length < 2) return null;
    return {
      chartType: 'heatmap',
      title: 'Pearson Correlation Matrix',
      correlationMatrix: prof.correlations,
    };
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('id');
      if (idParam) {
        this.workspace.selectDataset(Number(idParam));
      }
      const id = this.activeId();
      if (id) {
        this.page.set(1);
        void this.loadAll(id);
      }
    });
  }

  onDatasetSwitch(id: number): void {
    this.workspace.selectDataset(id);
    this.page.set(1);
    void this.router.navigate(['/workspace/datasets', id]);
  }

  async loadAll(id: number): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(this.datasetService.getProfile(id));
      this.dataset.set(res.dataset);
      this.profile.set(res.profile);
      this.selectedCol.set(res.profile.columns[0] || null);
      await this.loadPreview(id);
    } catch (err) {
      this.error.set(this.auth.extractError(err, 'Failed to profile dataset.'));
    } finally {
      this.loading.set(false);
    }
  }

  async loadPreview(id: number): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.datasetService.getPreview(id, this.page(), 20, this.rowSearch())
      );
      this.previewCols.set(res.columns);
      this.previewRows.set(res.rows);
      this.totalFiltered.set(res.totalFiltered);
    } catch {
      // handled by main error
    }
  }

  onRowSearchChange(q: string): void {
    this.rowSearch.set(q);
    this.page.set(1);
    const id = this.activeId();
    if (id) void this.loadPreview(id);
  }

  changePage(delta: number): void {
    this.page.update((p) => Math.max(1, p + delta));
    const id = this.activeId();
    if (id) void this.loadPreview(id);
  }

  isNumericCell(val: unknown): boolean {
    return typeof val === 'number';
  }
}
