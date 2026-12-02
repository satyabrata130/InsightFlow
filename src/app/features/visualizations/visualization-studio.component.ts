import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import type {
  ChartPayload,
  DashboardItem,
  DatasetProfile,
  VisualizationItem,
} from '../../core/models/insightflow.models';
import { AuthService } from '../../core/services/auth.service';
import { DashboardService } from '../../core/services/dashboard.service';
import { DatasetService } from '../../core/services/dataset.service';
import { VisualizationService } from '../../core/services/visualization.service';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';
import { EChartViewComponent } from '../../shared/components/echart-view/echart-view.component';
import {
  ThreeScatterViewComponent,
  type Scatter3DPoint,
} from '../../shared/components/three-scatter-view/three-scatter-view.component';

const CHART_TYPES = [
  { id: 'bar', label: 'Bar' },
  { id: 'line', label: 'Line' },
  { id: 'area', label: 'Area' },
  { id: 'pie', label: 'Pie' },
  { id: 'donut', label: 'Donut' },
  { id: 'scatter', label: 'Scatter 2D' },
  { id: 'scatter3d', label: '3D Scatter' },
  { id: 'histogram', label: 'Histogram' },
  { id: 'boxplot', label: 'Boxplot' },
  { id: 'correlation', label: 'Heatmap' },
];

@Component({
  selector: 'app-visualization-studio',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    EChartViewComponent,
    ThreeScatterViewComponent,
  ],
  template: `
    @if (!activeId()) {
      <div class="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
        Upload or select a dataset first to explore Visualisation Studio.
      </div>
    } @else {
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Chart Config Sidebar -->
        <aside class="lg:col-span-4 space-y-4">
          <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 class="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Chart Configuration
            </h2>

            <div>
              <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Dataset
              </label>
              <select
                [ngModel]="activeId()"
                (ngModelChange)="onDatasetSwitch($event)"
                class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                @for (d of workspace.datasets(); track d.id) {
                  <option [ngValue]="d.id">{{ d.name }}</option>
                }
              </select>
            </div>

            <div>
              <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Chart Type
              </label>
              <div class="grid grid-cols-2 gap-1.5">
                @for (ct of chartTypes; track ct.id) {
                  <button
                    type="button"
                    (click)="chartType.set(ct.id); computeChart()"
                    [class]="
                      'px-2.5 py-2 text-xs font-medium rounded-lg border text-left transition-colors whitespace-nowrap ' +
                      (chartType() === ct.id
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-400')
                    "
                  >
                    {{ ct.label }}
                  </button>
                }
              </div>
            </div>

            <div>
              <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Chart Title
              </label>
              <input
                type="text"
                [ngModel]="title()"
                (ngModelChange)="title.set($event)"
                placeholder="Descriptive chart title"
                class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            @if (chartType() !== 'correlation') {
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    X-Axis / Category
                  </label>
                  <select
                    [ngModel]="xAxis()"
                    (ngModelChange)="xAxis.set($event)"
                    class="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    @for (c of xAxisOptions(); track c.name) {
                      <option [ngValue]="c.name">{{ c.name }}</option>
                    }
                  </select>
                </div>

                @if (chartType() !== 'histogram') {
                  <div>
                    <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Y-Axis / Metric
                    </label>
                    <select
                      [ngModel]="yAxis()"
                      (ngModelChange)="yAxis.set($event)"
                      class="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      @for (c of numericCols(); track c.name) {
                        <option [ngValue]="c.name">{{ c.name }}</option>
                      }
                    </select>
                  </div>
                }
              </div>
            }

            @if (chartType() === 'scatter3d') {
              <div>
                <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Z-Axis (3D Depth)
                </label>
                <select
                  [ngModel]="zAxis()"
                  (ngModelChange)="zAxis.set($event)"
                  class="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  @for (c of numericCols(); track c.name) {
                    <option [ngValue]="c.name">{{ c.name }}</option>
                  }
                </select>
              </div>
            }

            @if (chartType() === 'scatter' || chartType() === 'scatter3d') {
              <div>
                <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Group / Color By
                </label>
                <select
                  [ngModel]="groupBy()"
                  (ngModelChange)="groupBy.set($event)"
                  class="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="">None</option>
                  @for (c of categoricalCols(); track c.name) {
                    <option [ngValue]="c.name">{{ c.name }}</option>
                  }
                </select>
              </div>
            }

            @if (isAggregatedType()) {
              <div>
                <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Aggregation
                </label>
                <select
                  [ngModel]="aggregation()"
                  (ngModelChange)="aggregation.set($event)"
                  class="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="avg">Average (Mean)</option>
                  <option value="sum">Sum</option>
                  <option value="count">Record Count</option>
                  <option value="min">Minimum</option>
                  <option value="max">Maximum</option>
                </select>
              </div>
            }

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Filter Column
                </label>
                <select
                  [ngModel]="filterCol()"
                  (ngModelChange)="filterCol.set($event)"
                  class="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="">All rows</option>
                  @for (c of columns(); track c.name) {
                    <option [ngValue]="c.name">{{ c.name }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Filter Equals
                </label>
                <input
                  type="text"
                  [ngModel]="filterVal()"
                  (ngModelChange)="filterVal.set($event)"
                  [disabled]="!filterCol()"
                  placeholder="Exact value..."
                  class="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-50"
                />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3 items-end">
              <div>
                <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Palette Theme
                </label>
                <select
                  [ngModel]="colorTheme()"
                  (ngModelChange)="colorTheme.set($event)"
                  class="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="indigo">Indigo Slate</option>
                  <option value="cyan">Cyan Cobalt</option>
                  <option value="emerald">Emerald Teal</option>
                </select>
              </div>

              <label class="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 pb-2 cursor-pointer">
                <input
                  type="checkbox"
                  [ngModel]="showLegend()"
                  (ngModelChange)="showLegend.set($event)"
                  class="rounded border-slate-300 text-indigo-600"
                />
                Show legend
              </label>
            </div>

            <div class="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                (click)="computeChart()"
                [disabled]="computing()"
                class="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">refresh</mat-icon>
                <span>{{ computing() ? 'Computing...' : 'Render Chart' }}</span>
              </button>

              <button
                type="button"
                (click)="saveChart()"
                [disabled]="saving()"
                class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">save</mat-icon>
                <span>Save</span>
              </button>
            </div>

            @if (statusMessage()) {
              <p class="text-xs text-emerald-600 dark:text-emerald-400">{{ statusMessage() }}</p>
            }
            @if (errorMessage()) {
              <p class="text-xs text-red-600 dark:text-red-400">{{ errorMessage() }}</p>
            }
          </div>

          <!-- Pin to Dashboard -->
          <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <h3 class="text-xs font-semibold text-slate-900 dark:text-white">
              Add to Custom Dashboard
            </h3>
            @if (dashboards().length === 0) {
              <p class="text-xs text-slate-500 dark:text-slate-400">
                Create a dashboard first under My Dashboards to pin charts.
              </p>
            } @else {
              <div class="flex gap-2">
                <select
                  [ngModel]="targetDashboardId()"
                  (ngModelChange)="targetDashboardId.set($event)"
                  class="flex-1 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  @for (b of dashboards(); track b.id) {
                    <option [ngValue]="b.id">{{ b.name }}</option>
                  }
                </select>
                <button
                  type="button"
                  (click)="pinToDashboard()"
                  class="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 whitespace-nowrap"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">push_pin</mat-icon>
                  <span>Pin</span>
                </button>
              </div>
            }
          </div>
        </aside>

        <!-- Main Canvas & Saved Library -->
        <div class="lg:col-span-8 space-y-6">
          <div class="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div class="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {{ title() || 'Chart Preview' }}
                </h2>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
                  {{ chartType() === 'scatter3d' ? 'Interactive Three.js 3D Scatter' : chartType() + ' chart · Apache ECharts' }}
                </p>
              </div>
              @if (chartType() !== 'scatter3d') {
                <button
                  type="button"
                  (click)="exportPng()"
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">download</mat-icon>
                  <span>Download PNG</span>
                </button>
              }
            </div>

            @if (chartType() === 'scatter3d' && threePoints().length > 0) {
              <app-three-scatter-view
                [points]="threePoints()"
                [xLabel]="payload()?.xAxis || xAxis()"
                [yLabel]="payload()?.yAxis || yAxis()"
                [zLabel]="payload()?.zAxis || zAxis()"
                [height]="420"
              />
            } @else if (chartPayloadWithOptions()) {
              <app-echart-view
                #chartView
                [data]="chartPayloadWithOptions()"
                [height]="420"
              />
            } @else {
              <div class="h-[420px] flex items-center justify-center text-sm text-slate-500">
                Select options and click Render Chart.
              </div>
            }
          </div>

          <!-- Saved Visualisations -->
          <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 class="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Saved Visualisations ({{ savedCharts().length }})
            </h3>

            @if (savedCharts().length === 0) {
              <p class="text-xs text-slate-500 dark:text-slate-400">
                No saved charts yet. Configure a chart and click Save to store it to your library.
              </p>
            } @else {
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                @for (v of savedCharts(); track v.id) {
                  <div class="p-4 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div class="min-w-0">
                      <p class="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {{ v.title }}
                      </p>
                      <p class="text-xs text-slate-500 dark:text-slate-400 capitalize">
                        {{ v.chartType }} · {{ v.configJson.xAxis || 'Matrix' }}
                        {{ v.configJson.yAxis ? ' vs ' + v.configJson.yAxis : '' }}
                      </p>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        (click)="loadSavedChart(v)"
                        class="px-2.5 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 rounded"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        (click)="deleteSavedChart(v.id)"
                        aria-label="Delete visualisation"
                        class="p-1.5 text-slate-400 hover:text-red-600"
                      >
                        <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">delete</mat-icon>
                      </button>
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class VisualizationStudioComponent implements OnInit {
  private readonly datasetService = inject(DatasetService);
  private readonly vizService = inject(VisualizationService);
  private readonly dashboardService = inject(DashboardService);
  private readonly auth = inject(AuthService);
  readonly workspace = inject(WorkspaceStateService);

  private readonly chartView = viewChild<EChartViewComponent>('chartView');

  readonly chartTypes = CHART_TYPES;
  readonly activeId = computed(() => this.workspace.activeDatasetId());

  readonly profile = signal<DatasetProfile | null>(null);
  readonly chartType = signal<string>('bar');
  readonly xAxis = signal<string>('');
  readonly yAxis = signal<string>('');
  readonly zAxis = signal<string>('');
  readonly groupBy = signal<string>('');
  readonly aggregation = signal<'sum' | 'avg' | 'count' | 'min' | 'max'>('avg');
  readonly filterCol = signal<string>('');
  readonly filterVal = signal<string>('');
  readonly colorTheme = signal<string>('indigo');
  readonly showLegend = signal<boolean>(true);
  readonly title = signal<string>('Metric Breakdown');

  readonly payload = signal<ChartPayload | null>(null);
  readonly savedCharts = signal<VisualizationItem[]>([]);
  readonly dashboards = signal<DashboardItem[]>([]);
  readonly targetDashboardId = signal<number | null>(null);

  readonly computing = signal(false);
  readonly saving = signal(false);
  readonly statusMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  readonly columns = computed(() => this.profile()?.columns ?? []);
  readonly numericCols = computed(() =>
    this.columns().filter((c) => c.dataType === 'numeric')
  );
  readonly categoricalCols = computed(() =>
    this.columns().filter((c) => c.dataType === 'categorical' || c.dataType === 'datetime')
  );

  readonly xAxisOptions = computed(() => {
    const type = this.chartType();
    if (type === 'scatter' || type === 'scatter3d' || type === 'histogram') {
      return this.numericCols();
    }
    return this.columns();
  });

  readonly isAggregatedType = computed(() =>
    ['bar', 'line', 'area', 'pie', 'donut'].includes(this.chartType())
  );

  readonly threePoints = computed<Scatter3DPoint[]>(() => {
    const pts = this.payload()?.points ?? [];
    return pts.map((p) => ({
      x: p.x,
      y: p.y,
      z: p.z ?? 0,
      group: p.group,
    }));
  });

  readonly chartPayloadWithOptions = computed<ChartPayload | null>(() => {
    const p = this.payload();
    if (!p) return null;
    return {
      ...p,
      title: this.title(),
      colorTheme: this.colorTheme(),
      showLegend: this.showLegend(),
    };
  });

  ngOnInit(): void {
    void this.initStudio();
  }

  async initStudio(): Promise<void> {
    if (this.workspace.datasets().length === 0) {
      await this.workspace.refreshWorkspace();
    }
    await Promise.all([this.loadSavedAndDashboards(), this.loadActiveProfile()]);
  }

  async onDatasetSwitch(id: number): Promise<void> {
    this.workspace.selectDataset(Number(id));
    await this.loadActiveProfile();
  }

  private async loadSavedAndDashboards(): Promise<void> {
    try {
      const [vizRes, dashRes] = await Promise.all([
        firstValueFrom(this.vizService.listVisualizations()),
        firstValueFrom(this.dashboardService.listDashboards()),
      ]);
      this.savedCharts.set(vizRes.visualizations);
      this.dashboards.set(dashRes.dashboards);
      if (dashRes.dashboards.length > 0 && !this.targetDashboardId()) {
        this.targetDashboardId.set(dashRes.dashboards[0].id);
      }
    } catch {
      // handled per user action
    }
  }

  private async loadActiveProfile(): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    try {
      const res = await firstValueFrom(this.datasetService.getProfile(id));
      this.profile.set(res.profile);

      const numCols = res.profile.columns.filter((c) => c.dataType === 'numeric');
      const catCols = res.profile.columns.filter(
        (c) => c.dataType === 'categorical' || c.dataType === 'datetime'
      );

      this.xAxis.set(catCols[0]?.name || numCols[0]?.name || res.profile.columns[0]?.name || '');
      this.yAxis.set(numCols[0]?.name || '');
      this.zAxis.set(numCols[2]?.name || numCols[1]?.name || numCols[0]?.name || '');
      this.groupBy.set(catCols[0]?.name || '');
      this.title.set(`${res.dataset.name} — ${this.chartType().toUpperCase()} Chart`);
      await this.computeChart();
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to load dataset profile.'));
    }
  }

  async computeChart(): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    this.computing.set(true);
    this.errorMessage.set(null);
    try {
      const res = await firstValueFrom(
        this.vizService.computeChart({
          datasetId: id,
          chartType: this.chartType(),
          xAxis: this.xAxis() || undefined,
          yAxis: this.yAxis() || undefined,
          zAxis: this.zAxis() || undefined,
          groupBy: this.groupBy() || undefined,
          aggregation: this.aggregation(),
          filterCol: this.filterCol() || undefined,
          filterVal: this.filterVal() || undefined,
        })
      );
      this.payload.set(res);
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to compute chart.'));
    } finally {
      this.computing.set(false);
    }
  }

  async saveChart(): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    this.saving.set(true);
    this.statusMessage.set(null);
    this.errorMessage.set(null);
    try {
      const res = await firstValueFrom(
        this.vizService.saveVisualization({
          datasetId: id,
          title: this.title().trim() || 'Untitled Chart',
          chartType: this.chartType(),
          configJson: {
            xAxis: this.xAxis(),
            yAxis: this.yAxis(),
            zAxis: this.zAxis(),
            groupBy: this.groupBy(),
            aggregation: this.aggregation(),
            filterCol: this.filterCol(),
            filterVal: this.filterVal(),
            colorTheme: this.colorTheme(),
            showLegend: this.showLegend(),
          },
        })
      );
      this.savedCharts.update((list) => [res.visualization, ...list]);
      this.statusMessage.set('Visualisation saved to your library.');
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to save visualisation.'));
    } finally {
      this.saving.set(false);
    }
  }

  async pinToDashboard(): Promise<void> {
    const boardId = this.targetDashboardId();
    const datasetId = this.activeId();
    if (!boardId || !datasetId) return;
    this.statusMessage.set(null);
    this.errorMessage.set(null);
    try {
      const saved = await firstValueFrom(
        this.vizService.saveVisualization({
          datasetId,
          title: this.title().trim() || 'Pinned Chart',
          chartType: this.chartType(),
          configJson: {
            xAxis: this.xAxis(),
            yAxis: this.yAxis(),
            zAxis: this.zAxis(),
            groupBy: this.groupBy(),
            aggregation: this.aggregation(),
            filterCol: this.filterCol(),
            filterVal: this.filterVal(),
            colorTheme: this.colorTheme(),
            showLegend: this.showLegend(),
          },
        })
      );
      this.savedCharts.update((list) => [saved.visualization, ...list]);
      await firstValueFrom(
        this.dashboardService.addWidget(boardId, {
          widgetType: 'chart',
          visualizationId: saved.visualization.id,
          datasetId,
          title: saved.visualization.title,
          colSpan: 6,
          rowHeight: 340,
        })
      );
      this.statusMessage.set('Chart saved and pinned to selected dashboard.');
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to pin chart to dashboard.'));
    }
  }

  async loadSavedChart(v: VisualizationItem): Promise<void> {
    this.workspace.selectDataset(v.datasetId);
    this.chartType.set(v.chartType);
    this.title.set(v.title);
    this.xAxis.set(v.configJson.xAxis || '');
    this.yAxis.set(v.configJson.yAxis || '');
    this.zAxis.set(v.configJson.zAxis || '');
    this.groupBy.set(v.configJson.groupBy || '');
    this.aggregation.set(v.configJson.aggregation || 'avg');
    this.filterCol.set(v.configJson.filterCol || '');
    this.filterVal.set(v.configJson.filterVal || '');
    this.colorTheme.set(v.configJson.colorTheme || 'indigo');
    this.showLegend.set(v.configJson.showLegend ?? true);
    await this.computeChart();
  }

  async deleteSavedChart(id: number): Promise<void> {
    try {
      await firstValueFrom(this.vizService.deleteVisualization(id));
      this.savedCharts.update((list) => list.filter((c) => c.id !== id));
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to delete saved chart.'));
    }
  }

  exportPng(): void {
    const safeName = (this.title() || 'chart').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    this.chartView()?.downloadPng(`${safeName}.png`);
  }
}
