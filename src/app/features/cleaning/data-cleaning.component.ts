import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import type {
  CleaningOperationRecord,
  CleaningPreviewDelta,
  DatasetProfile,
  DatasetVersion,
} from '../../core/models/insightflow.models';
import { AuthService } from '../../core/services/auth.service';
import { DatasetService } from '../../core/services/dataset.service';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';

@Component({
  selector: 'app-data-cleaning',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule],
  template: `
    @if (!activeId()) {
      <div class="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
        Upload or select a dataset first to access Data Cleaning Studio.
      </div>
    } @else {
      <div class="space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div class="flex items-center gap-3">
            <label class="text-xs font-medium text-slate-500 dark:text-slate-400">Dataset</label>
            <select
              [ngModel]="activeId()"
              (ngModelChange)="onDatasetSwitch($event)"
              class="px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              @for (d of workspace.datasets(); track d.id) {
                <option [ngValue]="d.id">{{ d.name }} (v{{ d.activeVersionNumber }})</option>
              }
            </select>
          </div>

          @if (profile()) {
            <div class="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              <span>Rows: {{ profile()!.rowCount }}</span>
              <span>Missing: {{ profile()!.missingCellCount }}</span>
              <span>Duplicates: {{ profile()!.duplicateCount }}</span>
              <span class="text-emerald-600 dark:text-emerald-400 font-semibold">
                Quality: {{ profile()!.qualityScore }}%
              </span>
            </div>
          }
        </div>

        @if (error()) {
          <div class="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {{ error() }}
          </div>
        }
        @if (message()) {
          <div class="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
            {{ message() }}
          </div>
        }

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <!-- Operation Builder -->
          <div class="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div class="flex items-center gap-2">
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-indigo-600 dark:text-indigo-400">
                auto_fix_high
              </mat-icon>
              <h2 class="font-display text-base font-semibold">Configure Cleaning Step</h2>
            </div>

            <div class="space-y-3">
              <div>
                <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Operation
                </label>
                <select
                  [(ngModel)]="operationType"
                  (ngModelChange)="preview.set(null)"
                  class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="remove_duplicates">Remove Duplicate Rows</option>
                  <option value="fill_missing_mean">Fill Numeric Missing Values (Mean)</option>
                  <option value="fill_missing_median">Fill Numeric Missing Values (Median)</option>
                  <option value="fill_missing_mode">Fill Categorical Missing Values (Mode)</option>
                  <option value="drop_missing_rows">Drop Rows with Missing Values</option>
                  <option value="handle_outliers_clip">Clip Outliers to IQR Bounds (Winsorize)</option>
                  <option value="handle_outliers_remove">Remove Outlier Rows (IQR 1.5x)</option>
                  <option value="rename_column">Rename Column</option>
                  <option value="drop_columns">Drop Selected Column</option>
                  <option value="cast_column_type">Change Column Data Type</option>
                  <option value="filter_rows">Filter Rows by Condition</option>
                </select>
              </div>

              @if ((needsColumn() || supportsOptionalColumn()) && profile()) {
                <div>
                  <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Target Column {{ supportsOptionalColumn() ? '(optional — leave blank for all eligible)' : '' }}
                  </label>
                  <select
                    [(ngModel)]="selectedColumn"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    @if (supportsOptionalColumn()) {
                      <option value="">All eligible columns</option>
                    }
                    @for (c of profile()!.columns; track c.name) {
                      <option [value]="c.name">
                        {{ c.name }} ({{ c.dataType }}, {{ c.missingCount }} missing)
                      </option>
                    }
                  </select>
                </div>
              }

              @if (operationType === 'rename_column') {
                <div>
                  <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    New Column Name
                  </label>
                  <input
                    type="text"
                    [(ngModel)]="newName"
                    placeholder="Enter new column name"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              }

              @if (operationType === 'cast_column_type') {
                <div>
                  <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Convert To
                  </label>
                  <select
                    [(ngModel)]="targetType"
                    class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="numeric">Numeric</option>
                    <option value="categorical">Categorical (Text)</option>
                  </select>
                </div>
              }

              @if (operationType === 'filter_rows') {
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Condition
                    </label>
                    <select
                      [(ngModel)]="filterOperator"
                      class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    >
                      <option value="equals">Equals</option>
                      <option value="not_equals">Not Equals</option>
                      <option value="contains">Contains</option>
                      <option value="gt">Greater Than (&gt;)</option>
                      <option value="lt">Less Than (&lt;)</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Value
                    </label>
                    <input
                      type="text"
                      [(ngModel)]="filterValue"
                      placeholder="Comparison value"
                      class="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                </div>
              }
            </div>

            <div class="flex items-center gap-3 pt-2">
              <button
                type="button"
                [disabled]="busy()"
                (click)="handlePreview()"
                class="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">visibility</mat-icon>
                <span>Preview Changes</span>
              </button>
              <button
                type="button"
                [disabled]="busy()"
                (click)="handleApply()"
                class="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">check</mat-icon>
                <span>Apply &amp; Save Version</span>
              </button>
            </div>
          </div>

          <!-- Preview Panel & Version History -->
          <div class="lg:col-span-7 space-y-6">
            @if (preview()) {
              <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-800 space-y-4">
                <div class="flex items-center justify-between">
                  <h3 class="font-display text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                    Dry-Run Preview (Not Yet Applied)
                  </h3>
                  <span class="text-xs font-mono tabular-nums">
                    {{ preview()!.rowsAffected }} cell(s)/row(s) affected
                  </span>
                </div>
                <p class="text-sm text-slate-700 dark:text-slate-300">{{ preview()!.summary }}</p>
                <div class="grid grid-cols-4 gap-3 text-xs">
                  <div class="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950">
                    <p class="text-slate-500">Rows</p>
                    <p class="font-mono font-semibold tabular-nums">
                      {{ preview()!.before.rowCount }} &rarr; {{ preview()!.after.rowCount }}
                    </p>
                  </div>
                  <div class="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950">
                    <p class="text-slate-500">Missing</p>
                    <p class="font-mono font-semibold tabular-nums">
                      {{ preview()!.before.missingCellCount }} &rarr; {{ preview()!.after.missingCellCount }}
                    </p>
                  </div>
                  <div class="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950">
                    <p class="text-slate-500">Duplicates</p>
                    <p class="font-mono font-semibold tabular-nums">
                      {{ preview()!.before.duplicateCount }} &rarr; {{ preview()!.after.duplicateCount }}
                    </p>
                  </div>
                  <div class="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950">
                    <p class="text-slate-500">Quality</p>
                    <p class="font-mono font-semibold tabular-nums text-emerald-600">
                      {{ preview()!.before.qualityScore }}% &rarr; {{ preview()!.after.qualityScore }}%
                    </p>
                  </div>
                </div>
              </div>
            } @else {
              <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                Click <strong>Preview Changes</strong> to inspect the exact row and data quality impact before creating a new cleaned dataset version.
              </div>
            }

            <!-- Version Rollback & Operation Log -->
            <div class="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <h3 class="font-display text-sm font-semibold">
                Dataset Versions &amp; Revert Controls
              </h3>
              <div class="space-y-2">
                @for (v of versions(); track v.id) {
                  <div class="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p class="font-semibold text-slate-900 dark:text-white">
                        Version {{ v.versionNumber }} · {{ v.rowCount }} rows &times; {{ v.columnCount }} cols
                      </p>
                      <p class="text-slate-500 dark:text-slate-400">{{ v.notes }}</p>
                    </div>
                    <button
                      type="button"
                      (click)="handleRestore(v.versionNumber)"
                      [disabled]="busy()"
                      class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">restart_alt</mat-icon>
                      <span>Restore</span>
                    </button>
                  </div>
                }
              </div>

              @if (operations().length > 0) {
                <div class="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <p class="text-xs font-medium text-slate-500 mb-2">Cleaning Operation Log</p>
                  <div class="space-y-1.5 max-h-40 overflow-y-auto text-xs text-slate-600 dark:text-slate-300">
                    @for (op of operations(); track op.id) {
                      <div class="flex items-center justify-between">
                        <span>v{{ op.versionNumber }} · {{ formatOpName(op.operationType) }}</span>
                        <span class="font-mono tabular-nums text-slate-400">
                          {{ op.rowsAffected }} affected
                        </span>
                      </div>
                    }
                  </div>
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class DataCleaningComponent implements OnInit {
  private readonly datasetService = inject(DatasetService);
  private readonly auth = inject(AuthService);
  readonly workspace = inject(WorkspaceStateService);

  readonly activeId = computed(() => this.workspace.activeDatasetId());
  readonly profile = signal<DatasetProfile | null>(null);
  readonly versions = signal<DatasetVersion[]>([]);
  readonly operations = signal<CleaningOperationRecord[]>([]);

  operationType = 'remove_duplicates';
  selectedColumn = '';
  newName = '';
  targetType: 'numeric' | 'categorical' = 'numeric';
  filterOperator = 'equals';
  filterValue = '';

  readonly preview = signal<CleaningPreviewDelta | null>(null);
  readonly busy = signal(false);
  readonly message = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  needsColumn(): boolean {
    return [
      'drop_columns',
      'rename_column',
      'cast_column_type',
      'filter_rows',
      'handle_outliers_clip',
      'handle_outliers_remove',
    ].includes(this.operationType);
  }

  supportsOptionalColumn(): boolean {
    return [
      'fill_missing_mean',
      'fill_missing_median',
      'fill_missing_mode',
      'drop_missing_rows',
    ].includes(this.operationType);
  }

  ngOnInit(): void {
    const id = this.activeId();
    if (id) {
      void this.loadState(id);
    }
  }

  onDatasetSwitch(id: number): void {
    this.workspace.selectDataset(id);
    this.selectedColumn = '';
    this.preview.set(null);
    this.message.set(null);
    void this.loadState(id);
  }

  async loadState(id: number): Promise<void> {
    try {
      const [profRes, histRes] = await Promise.all([
        firstValueFrom(this.datasetService.getProfile(id)),
        firstValueFrom(this.datasetService.getCleaningHistory(id)),
      ]);
      this.profile.set(profRes.profile);
      this.operations.set(histRes.operations);
      this.versions.set(histRes.versions);
      if (profRes.profile.columns.length > 0 && !this.selectedColumn) {
        this.selectedColumn = profRes.profile.columns[0].name;
      }
    } catch (err) {
      this.error.set(this.auth.extractError(err, 'Failed to load cleaning context.'));
    }
  }

  private buildPayload(): Record<string, unknown> {
    return {
      operationType: this.operationType,
      column: this.selectedColumn || undefined,
      newName: this.newName || undefined,
      targetType: this.targetType,
      operator: this.filterOperator,
      value: this.filterValue,
    };
  }

  async handlePreview(): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(this.datasetService.previewCleaning(id, this.buildPayload()));
      this.preview.set(res);
    } catch (err) {
      this.error.set(this.auth.extractError(err, 'Preview failed.'));
    } finally {
      this.busy.set(false);
    }
  }

  async handleApply(): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(this.datasetService.applyCleaning(id, this.buildPayload()));
      this.message.set(res.summary);
      this.preview.set(null);
      await Promise.all([this.loadState(id), this.workspace.refreshWorkspace()]);
    } catch (err) {
      this.error.set(this.auth.extractError(err, 'Cleaning failed.'));
    } finally {
      this.busy.set(false);
    }
  }

  async handleRestore(versionNumber: number): Promise<void> {
    const id = this.activeId();
    if (!id) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(this.datasetService.restoreVersion(id, versionNumber));
      this.message.set(res.message);
      this.preview.set(null);
      await Promise.all([this.loadState(id), this.workspace.refreshWorkspace()]);
    } catch (err) {
      this.error.set(this.auth.extractError(err, 'Restore failed.'));
    } finally {
      this.busy.set(false);
    }
  }

  formatOpName(op: string): string {
    return op.replace(/_/g, ' ');
  }
}
