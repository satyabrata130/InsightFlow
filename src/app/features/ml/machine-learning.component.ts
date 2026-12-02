import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import type {
  ChartPayload,
  DatasetProfile,
  MlExperimentItem,
} from '../../core/models/insightflow.models';
import { AuthService } from '../../core/services/auth.service';
import { DatasetService } from '../../core/services/dataset.service';
import { MlService } from '../../core/services/ml.service';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';
import { EChartViewComponent } from '../../shared/components/echart-view/echart-view.component';

const ALGORITHMS = [
  { id: 'linear_regression', label: 'Linear Regression (Numeric Target)' },
  { id: 'logistic_regression', label: 'Logistic Regression (Binary Class)' },
  { id: 'decision_tree', label: 'Decision Tree Classifier' },
  { id: 'random_forest', label: 'Random Forest Classifier' },
  { id: 'kmeans', label: 'K-Means Clustering (Unsupervised)' },
  { id: 'anomaly_detection', label: 'Multivariate Anomaly Detection' },
];

@Component({
  selector: 'app-machine-learning',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule, EChartViewComponent],
  template: `
    @if (!activeId()) {
      <div class="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
        Upload or select a dataset first to train machine learning models.
      </div>
    } @else {
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Trainer Config Panel -->
        <aside class="lg:col-span-4 space-y-4">
          <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 class="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Model Configuration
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
              <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Algorithm
              </label>
              <select
                [ngModel]="modelType()"
                (ngModelChange)="onModelTypeChange($event)"
                class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                @for (alg of algorithms; track alg.id) {
                  <option [ngValue]="alg.id">{{ alg.label }}</option>
                }
              </select>
            </div>

            @if (isSupervised()) {
              <div>
                <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Target Column
                </label>
                <select
                  [ngModel]="targetColumn()"
                  (ngModelChange)="targetColumn.set($event)"
                  class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  @for (c of targetOptions(); track c.name) {
                    <option [ngValue]="c.name">{{ c.name }} ({{ c.dataType }})</option>
                  }
                </select>
              </div>
            }

            @if (modelType() === 'kmeans') {
              <div>
                <div class="flex items-center justify-between text-xs mb-1">
                  <span class="text-slate-500 dark:text-slate-400 font-medium">Clusters (K)</span>
                  <span class="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                    {{ clusters() }}
                  </span>
                </div>
                <input
                  type="range"
                  min="2"
                  max="6"
                  step="1"
                  [ngModel]="clusters()"
                  (ngModelChange)="clusters.set($event)"
                  class="w-full accent-indigo-600"
                />
              </div>
            }

            <div>
              <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Numeric Predictor Features ({{ selectedFeatures().length }} selected)
              </label>
              <div class="max-h-48 overflow-y-auto space-y-1.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                @for (col of numericColumns(); track col.name) {
                  @if (!isSupervised() || col.name !== targetColumn()) {
                    <label class="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        [checked]="selectedFeatures().includes(col.name)"
                        (change)="toggleFeature(col.name)"
                        class="rounded border-slate-300 text-indigo-600"
                      />
                      <span class="truncate">{{ col.name }}</span>
                    </label>
                  }
                }
              </div>
            </div>

            <button
              type="button"
              (click)="trainModel()"
              [disabled]="training() || selectedFeatures().length === 0"
              class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">play_arrow</mat-icon>
              <span>{{ training() ? 'Training model...' : 'Train & Evaluate' }}</span>
            </button>

            @if (errorMessage()) {
              <p class="text-xs text-red-600 dark:text-red-400">{{ errorMessage() }}</p>
            }
          </div>
        </aside>

        <!-- Evaluation & History -->
        <section class="lg:col-span-8 space-y-6">
          @if (activeExperiment(); as exp) {
            <div class="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 class="font-display text-base font-semibold text-slate-900 dark:text-white capitalize">
                    {{ exp.modelType.replace('_', ' ') }} Evaluation
                  </h2>
                  <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Features: {{ exp.featureColumns.join(', ') }}
                    @if (exp.targetColumn) {
                      <span> · Target: {{ exp.targetColumn }}</span>
                    }
                  </p>
                </div>
                <span class="text-xs font-mono text-slate-400">
                  {{ exp.createdAt | date: 'short' }}
                </span>
              </div>

              <!-- Metric Cards -->
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                @for (m of scalarMetrics(exp); track m.label) {
                  <div class="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <p class="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase">
                      {{ m.label }}
                    </p>
                    <p class="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                      {{ m.value }}
                    </p>
                  </div>
                }
              </div>

              <!-- Chart Visualization for Feature Importance / Coefficients / Clusters -->
              @if (experimentChart(exp); as chart) {
                <div class="pt-2">
                  <app-echart-view [data]="chart" [height]="300" />
                </div>
              }

              <!-- Sample Predictions Table -->
              @if (sampleRows(exp).length > 0) {
                <div class="space-y-2">
                  <h3 class="text-xs font-semibold text-slate-900 dark:text-white">
                    Test Split Sample Predictions
                  </h3>
                  <div class="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table class="w-full text-xs text-left">
                      <thead class="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
                        <tr>
                          @for (col of sampleKeys(exp); track col) {
                            <th class="py-2 px-3 capitalize">{{ col }}</th>
                          }
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                        @for (row of sampleRows(exp); track $index) {
                          <tr>
                            @for (col of sampleKeys(exp); track col) {
                              <td class="py-2 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                {{ row[col] }}
                              </td>
                            }
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              }

              <!-- Flagged Anomalies Table -->
              @if (anomalyRows(exp).length > 0) {
                <div class="space-y-2">
                  <h3 class="text-xs font-semibold text-slate-900 dark:text-white">
                    Top Flagged Multivariate Anomalies
                  </h3>
                  <div class="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table class="w-full text-xs text-left">
                      <thead class="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400">
                        <tr>
                          @for (col of anomalyKeys(exp); track col) {
                            <th class="py-2 px-3">{{ col }}</th>
                          }
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                        @for (row of anomalyRows(exp); track $index) {
                          <tr>
                            @for (col of anomalyKeys(exp); track col) {
                              <td class="py-2 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                {{ row[col] }}
                              </td>
                            }
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              }

              <!-- Limitations -->
              <div class="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
                <span class="font-semibold">Model Assumptions &amp; Limitations:</span>
                {{ exp.limitations }}
              </div>
            </div>
          } @else {
            <div class="p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <mat-icon class="text-indigo-500 !text-[32px] !w-[32px] !h-[32px]">memory</mat-icon>
              <p class="text-sm font-medium text-slate-900 dark:text-white">
                Configure an algorithm and click Train &amp; Evaluate
              </p>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                All regression, tree classification, clustering, and anomaly metrics are computed deterministically on an 80/20 split.
              </p>
            </div>
          }

          <!-- Saved Experiments List -->
          <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 class="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Saved ML Experiments ({{ experiments().length }})
            </h3>
            @if (experiments().length === 0) {
              <p class="text-xs text-slate-500">No trained models yet.</p>
            } @else {
              <div class="divide-y divide-slate-100 dark:divide-slate-800">
                @for (item of experiments(); track item.id) {
                  <button
                    type="button"
                    (click)="activeExperiment.set(item)"
                    class="w-full py-2.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded"
                  >
                    <div>
                      <p class="text-xs font-semibold text-slate-900 dark:text-white capitalize">
                        {{ item.modelType.replace('_', ' ') }}
                        @if (item.targetColumn) {
                          <span class="font-normal text-slate-500">→ {{ item.targetColumn }}</span>
                        }
                      </p>
                      <p class="text-[11px] text-slate-400">
                        {{ item.featureColumns.length }} feature(s) · {{ item.createdAt | date: 'short' }}
                      </p>
                    </div>
                    <span class="text-xs text-indigo-600 dark:text-indigo-400 font-medium">Inspect</span>
                  </button>
                }
              </div>
            }
          </div>
        </section>
      </div>
    }
  `,
})
export class MachineLearningComponent implements OnInit {
  private readonly datasetService = inject(DatasetService);
  private readonly mlService = inject(MlService);
  private readonly auth = inject(AuthService);
  readonly workspace = inject(WorkspaceStateService);

  readonly algorithms = ALGORITHMS;
  readonly activeId = computed(() => this.workspace.activeDatasetId());

  readonly profile = signal<DatasetProfile | null>(null);
  readonly modelType = signal<string>('linear_regression');
  readonly targetColumn = signal<string>('');
  readonly selectedFeatures = signal<string[]>([]);
  readonly clusters = signal<number>(3);

  readonly experiments = signal<MlExperimentItem[]>([]);
  readonly activeExperiment = signal<MlExperimentItem | null>(null);
  readonly training = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly numericColumns = computed(() =>
    (this.profile()?.columns ?? []).filter((c) => c.dataType === 'numeric')
  );

  readonly isSupervised = computed(
    () => this.modelType() !== 'kmeans' && this.modelType() !== 'anomaly_detection'
  );

  readonly targetOptions = computed(() => {
    const cols = this.profile()?.columns ?? [];
    if (this.modelType() === 'linear_regression') {
      return cols.filter((c) => c.dataType === 'numeric');
    }
    return cols;
  });

  ngOnInit(): void {
    void this.initMl();
  }

  async initMl(): Promise<void> {
    if (this.workspace.datasets().length === 0) {
      await this.workspace.refreshWorkspace();
    }
    await Promise.all([this.loadExperiments(), this.loadActiveProfile()]);
  }

  async onDatasetSwitch(id: number): Promise<void> {
    this.workspace.selectDataset(Number(id));
    await this.loadActiveProfile();
  }

  onModelTypeChange(type: string): void {
    this.modelType.set(type);
    const opts = this.targetOptions();
    if (opts.length > 0 && !opts.some((o) => o.name === this.targetColumn())) {
      this.targetColumn.set(opts[0].name);
    }
  }

  toggleFeature(colName: string): void {
    this.selectedFeatures.update((prev) =>
      prev.includes(colName) ? prev.filter((c) => c !== colName) : [...prev, colName]
    );
  }

  private async loadExperiments(): Promise<void> {
    try {
      const res = await firstValueFrom(this.mlService.listExperiments());
      this.experiments.set(res.experiments);
      if (res.experiments.length > 0 && !this.activeExperiment()) {
        this.activeExperiment.set(res.experiments[0]);
      }
    } catch {
      // handled per run
    }
  }

  private async loadActiveProfile(): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    try {
      const res = await firstValueFrom(this.datasetService.getProfile(id));
      this.profile.set(res.profile);
      const numCols = res.profile.columns.filter((c) => c.dataType === 'numeric');
      const target = numCols[0]?.name || res.profile.columns[0]?.name || '';
      this.targetColumn.set(target);
      this.selectedFeatures.set(
        numCols.filter((c) => c.name !== target).slice(0, 4).map((c) => c.name)
      );
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to load dataset schema.'));
    }
  }

  async trainModel(): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    this.training.set(true);
    this.errorMessage.set(null);
    try {
      const res = await firstValueFrom(
        this.mlService.trainModel({
          datasetId: id,
          modelType: this.modelType(),
          targetColumn: this.isSupervised() ? this.targetColumn() : undefined,
          featureColumns: this.selectedFeatures(),
          clusters: this.modelType() === 'kmeans' ? this.clusters() : undefined,
        })
      );
      this.activeExperiment.set(res.experiment);
      this.experiments.update((list) => [res.experiment, ...list]);
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Model training failed.'));
    } finally {
      this.training.set(false);
    }
  }

  scalarMetrics(exp: MlExperimentItem): { label: string; value: string }[] {
    const m = exp.metricsJson;
    const out: { label: string; value: string }[] = [];
    for (const [k, v] of Object.entries(m)) {
      if (typeof v === 'number' || typeof v === 'string') {
        const suffix = ['accuracy', 'precision', 'recall', 'f1Score', 'anomalyRatePct'].includes(k)
          ? '%'
          : '';
        out.push({
          label: k.replace(/([A-Z])/g, ' $1').trim(),
          value: `${v}${suffix}`,
        });
      }
    }
    return out.slice(0, 8);
  }

  experimentChart(exp: MlExperimentItem): ChartPayload | null {
    const m = exp.metricsJson;
    if (Array.isArray(m['featureImportance'])) {
      const list = m['featureImportance'] as { feature: string; importance: number }[];
      return {
        chartType: 'bar',
        title: 'Feature Importance (%)',
        xAxis: 'Feature',
        yAxis: 'Importance %',
        labels: list.map((i) => i.feature),
        values: list.map((i) => i.importance),
      };
    }
    if (Array.isArray(m['coefficients'])) {
      const list = m['coefficients'] as { feature: string; weight: number }[];
      return {
        chartType: 'bar',
        title: 'Linear Regression Coefficients',
        xAxis: 'Predictor',
        yAxis: 'Weight',
        labels: list.map((i) => i.feature),
        values: list.map((i) => i.weight),
      };
    }
    if (Array.isArray(m['featureWeights'])) {
      const list = m['featureWeights'] as { feature: string; weight: number }[];
      return {
        chartType: 'bar',
        title: 'Standardized Feature Weights',
        xAxis: 'Predictor',
        yAxis: 'Weight',
        labels: list.map((i) => i.feature),
        values: list.map((i) => i.weight),
      };
    }
    const preds = exp.predictionsJson;
    if (preds && Array.isArray(preds['scatter2D'])) {
      const pts = preds['scatter2D'] as { x: number; y: number; cluster: string }[];
      return {
        chartType: 'scatter',
        title: 'K-Means Cluster Projection',
        xAxis: exp.featureColumns[0] || 'Feature 1',
        yAxis: exp.featureColumns[1] || 'Feature 2',
        points: pts.map((p) => ({ x: p.x, y: p.y, group: p.cluster })),
      };
    }
    return null;
  }

  sampleRows(exp: MlExperimentItem): Record<string, unknown>[] {
    const p = exp.predictionsJson;
    if (!p || !Array.isArray(p['samples'])) return [];
    return p['samples'] as Record<string, unknown>[];
  }

  sampleKeys(exp: MlExperimentItem): string[] {
    const rows = this.sampleRows(exp);
    return rows.length > 0 ? Object.keys(rows[0]) : [];
  }

  anomalyRows(exp: MlExperimentItem): Record<string, unknown>[] {
    const p = exp.predictionsJson;
    if (!p || !Array.isArray(p['anomalies'])) return [];
    return p['anomalies'] as Record<string, unknown>[];
  }

  anomalyKeys(exp: MlExperimentItem): string[] {
    const rows = this.anomalyRows(exp);
    return rows.length > 0 ? Object.keys(rows[0]) : [];
  }
}
