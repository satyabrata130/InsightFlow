import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { jsPDF } from 'jspdf';
import { firstValueFrom } from 'rxjs';
import type {
  ChartPayload,
  DashboardItem,
  DashboardWidgetItem,
  DatasetItem,
  VisualizationItem,
} from '../../core/models/insightflow.models';
import { AuthService } from '../../core/services/auth.service';
import { DashboardService } from '../../core/services/dashboard.service';
import { DatasetService } from '../../core/services/dataset.service';
import { VisualizationService } from '../../core/services/visualization.service';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';
import { EChartViewComponent } from '../../shared/components/echart-view/echart-view.component';

@Component({
  selector: 'app-dashboard-builder',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule, EChartViewComponent],
  template: `
    <div class="space-y-6">
      <!-- Top Controls -->
      <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div class="flex flex-wrap items-center gap-3">
          <label class="text-xs font-medium text-slate-500 dark:text-slate-400">Dashboard</label>
          @if (dashboards().length > 0) {
            <select
              [ngModel]="selectedBoardId()"
              (ngModelChange)="selectBoard($event)"
              class="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              @for (b of dashboards(); track b.id) {
                <option [ngValue]="b.id">{{ b.name }} ({{ b.widgets.length }} widgets)</option>
              }
            </select>
          }

          <div class="flex items-center gap-2">
            <input
              type="text"
              [ngModel]="newBoardName()"
              (ngModelChange)="newBoardName.set($event)"
              placeholder="New dashboard name..."
              class="px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <button
              type="button"
              (click)="createBoard()"
              [disabled]="!newBoardName().trim()"
              class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">add</mat-icon>
              <span>Create</span>
            </button>
          </div>
        </div>

        @if (activeBoard(); as board) {
          <div class="flex flex-wrap items-center gap-2">
            @if (renaming()) {
              <input
                type="text"
                [ngModel]="renameDraft()"
                (ngModelChange)="renameDraft.set($event)"
                class="px-2.5 py-1.5 text-xs rounded-lg border border-indigo-500 bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                (click)="saveRename()"
                class="px-2.5 py-1.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg"
              >
                Save
              </button>
              <button
                type="button"
                (click)="renaming.set(false)"
                class="px-2.5 py-1.5 text-xs text-slate-500"
              >
                Cancel
              </button>
            } @else {
              <button
                type="button"
                (click)="startRename(board)"
                class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">edit</mat-icon>
                <span>Rename</span>
              </button>
            }

            <button
              type="button"
              (click)="duplicateBoard(board.id)"
              class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">content_copy</mat-icon>
              <span>Duplicate</span>
            </button>

            <button
              type="button"
              (click)="exportBoardPdf(board)"
              class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">picture_as_pdf</mat-icon>
              <span>Export PDF</span>
            </button>

            <button
              type="button"
              (click)="deleteBoard(board.id)"
              class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">delete</mat-icon>
              <span>Delete</span>
            </button>
          </div>
        }
      </div>

      @if (errorMessage()) {
        <div class="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {{ errorMessage() }}
        </div>
      }

      @if (activeBoard(); as board) {
        <!-- Add Widget Toolbar -->
        <div class="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-end gap-3">
          <div>
            <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Widget Type
            </label>
            <select
              [ngModel]="widgetType()"
              (ngModelChange)="widgetType.set($event)"
              class="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="chart">Saved Chart Widget</option>
              <option value="kpi">Dataset KPI Summary</option>
              <option value="table">Dataset Preview Table</option>
            </select>
          </div>

          @if (widgetType() === 'chart') {
            <div class="min-w-[220px]">
              <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Saved Chart
              </label>
              <select
                [ngModel]="selectedVizId()"
                (ngModelChange)="selectedVizId.set($event)"
                class="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                @for (v of visualizations(); track v.id) {
                  <option [ngValue]="v.id">{{ v.title }} ({{ v.chartType }})</option>
                }
              </select>
            </div>
          } @else {
            <div class="min-w-[220px]">
              <label class="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Dataset Source
              </label>
              <select
                [ngModel]="selectedDatasetId()"
                (ngModelChange)="selectedDatasetId.set($event)"
                class="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                @for (d of workspace.datasets(); track d.id) {
                  <option [ngValue]="d.id">{{ d.name }}</option>
                }
              </select>
            </div>
          }

          <button
            type="button"
            (click)="addWidget(board)"
            class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">add_box</mat-icon>
            <span>Add Widget</span>
          </button>
        </div>

        <!-- Widget Grid -->
        @if (board.widgets.length === 0) {
          <div class="p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
            <mat-icon class="text-slate-400 !text-[32px] !w-[32px] !h-[32px]">grid_view</mat-icon>
            <p class="text-sm font-medium text-slate-900 dark:text-white">
              This dashboard has no widgets yet
            </p>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              Use the toolbar above to pin saved charts, dataset KPIs, or data preview tables.
            </p>
          </div>
        } @else {
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
            @for (w of board.widgets; track w.id; let idx = $index) {
              <div
                [class]="
                  (w.colSpan >= 12 ? 'lg:col-span-12' : 'lg:col-span-6') +
                  ' p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col space-y-3'
                "
              >
                <div class="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div class="min-w-0">
                    <h3 class="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {{ w.title }}
                    </h3>
                    <p class="text-[11px] text-slate-400 capitalize">{{ w.widgetType }} widget</p>
                  </div>

                  <div class="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      (click)="moveWidget(board, idx, -1)"
                      [disabled]="idx === 0"
                      title="Move up"
                      class="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">arrow_upward</mat-icon>
                    </button>
                    <button
                      type="button"
                      (click)="moveWidget(board, idx, 1)"
                      [disabled]="idx === board.widgets.length - 1"
                      title="Move down"
                      class="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">arrow_downward</mat-icon>
                    </button>
                    <button
                      type="button"
                      (click)="toggleSpan(board.id, w)"
                      [title]="w.colSpan >= 12 ? 'Half width' : 'Full width'"
                      class="px-2 py-0.5 text-[11px] font-mono border border-slate-200 dark:border-slate-700 rounded text-slate-500 hover:text-indigo-500"
                    >
                      {{ w.colSpan >= 12 ? 'Full' : 'Half' }}
                    </button>
                    <button
                      type="button"
                      (click)="removeWidget(board.id, w.id)"
                      aria-label="Remove widget"
                      class="p-1 text-slate-400 hover:text-red-600"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">close</mat-icon>
                    </button>
                  </div>
                </div>

                @if (w.widgetType === 'chart') {
                  @if (widgetCharts()[w.id]; as chart) {
                    <app-echart-view [data]="chart" [height]="w.rowHeight || 300" />
                  } @else {
                    <div class="h-64 flex items-center justify-center text-xs text-slate-400">
                      Loading widget chart...
                    </div>
                  }
                } @else if (w.widgetType === 'kpi') {
                  @if (datasetForWidget(w); as ds) {
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 py-4">
                      <div class="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <p class="text-[11px] text-slate-500">Rows</p>
                        <p class="font-mono text-lg font-bold tabular-nums">{{ ds.rowCount.toLocaleString() }}</p>
                      </div>
                      <div class="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <p class="text-[11px] text-slate-500">Columns</p>
                        <p class="font-mono text-lg font-bold tabular-nums">{{ ds.columnCount }}</p>
                      </div>
                      <div class="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <p class="text-[11px] text-slate-500">Quality</p>
                        <p class="font-mono text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {{ ds.qualityScore }}%
                        </p>
                      </div>
                      <div class="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <p class="text-[11px] text-slate-500">Missing</p>
                        <p class="font-mono text-lg font-bold tabular-nums">{{ ds.missingCellCount }}</p>
                      </div>
                    </div>
                  } @else {
                    <p class="text-xs text-slate-400 py-6 text-center">Dataset no longer available.</p>
                  }
                } @else if (w.widgetType === 'table') {
                  @if (widgetTables()[w.id]; as tbl) {
                    <div class="overflow-x-auto max-h-72 border border-slate-200 dark:border-slate-800 rounded-lg">
                      <table class="w-full text-xs text-left">
                        <thead class="bg-slate-50 dark:bg-slate-950 text-slate-500">
                          <tr>
                            @for (c of tbl.columns.slice(0, 6); track c) {
                              <th class="py-2 px-2.5">{{ c }}</th>
                            }
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                          @for (row of tbl.rows.slice(0, 8); track $index) {
                            <tr>
                              @for (c of tbl.columns.slice(0, 6); track c) {
                                <td class="py-1.5 px-2.5 font-mono text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
                                  {{ row[c] }}
                                </td>
                              }
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  } @else {
                    <div class="h-44 flex items-center justify-center text-xs text-slate-400">
                      Loading table preview...
                    </div>
                  }
                }
              </div>
            }
          </div>
        }
      } @else if (!loading()) {
        <div class="p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <mat-icon class="text-indigo-500 !text-[32px] !w-[32px] !h-[32px]">dashboard_customize</mat-icon>
          <p class="text-sm font-medium text-slate-900 dark:text-white">
            No custom dashboards yet
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Enter a name above and click Create to assemble your first analytics dashboard.
          </p>
        </div>
      }
    </div>
  `,
})
export class DashboardBuilderComponent implements OnInit {
  private readonly dashboardService = inject(DashboardService);
  private readonly vizService = inject(VisualizationService);
  private readonly datasetService = inject(DatasetService);
  private readonly auth = inject(AuthService);
  readonly workspace = inject(WorkspaceStateService);

  readonly dashboards = signal<DashboardItem[]>([]);
  readonly visualizations = signal<VisualizationItem[]>([]);
  readonly selectedBoardId = signal<number | null>(null);
  readonly newBoardName = signal('');
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);

  readonly renaming = signal(false);
  readonly renameDraft = signal('');

  readonly widgetType = signal<'chart' | 'kpi' | 'table'>('chart');
  readonly selectedVizId = signal<number | null>(null);
  readonly selectedDatasetId = signal<number | null>(null);

  readonly widgetCharts = signal<Record<number, ChartPayload>>({});
  readonly widgetTables = signal<
    Record<number, { columns: string[]; rows: Record<string, unknown>[] }>
  >({});

  readonly activeBoard = computed(
    () => this.dashboards().find((b) => b.id === this.selectedBoardId()) ?? null
  );

  ngOnInit(): void {
    void this.initDashboards();
  }

  async initDashboards(): Promise<void> {
    this.loading.set(true);
    try {
      if (this.workspace.datasets().length === 0) {
        await this.workspace.refreshWorkspace();
      }
      const [dashRes, vizRes] = await Promise.all([
        firstValueFrom(this.dashboardService.listDashboards()),
        firstValueFrom(this.vizService.listVisualizations()),
      ]);
      this.dashboards.set(dashRes.dashboards);
      this.visualizations.set(vizRes.visualizations);

      if (vizRes.visualizations.length > 0) {
        this.selectedVizId.set(vizRes.visualizations[0].id);
      }
      if (this.workspace.datasets().length > 0) {
        this.selectedDatasetId.set(this.workspace.datasets()[0].id);
      }
      if (dashRes.dashboards.length > 0) {
        await this.selectBoard(dashRes.dashboards[0].id);
      }
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to load dashboards.'));
    } finally {
      this.loading.set(false);
    }
  }

  async selectBoard(id: number): Promise<void> {
    const boardId = Number(id);
    this.selectedBoardId.set(boardId);
    const board = this.dashboards().find((b) => b.id === boardId);
    if (board) {
      await this.hydrateWidgets(board);
    }
  }

  private async hydrateWidgets(board: DashboardItem): Promise<void> {
    const chartsMap: Record<number, ChartPayload> = { ...this.widgetCharts() };
    const tablesMap: Record<number, { columns: string[]; rows: Record<string, unknown>[] }> = {
      ...this.widgetTables(),
    };

    for (const w of board.widgets) {
      if (w.widgetType === 'chart' && w.visualizationId && !chartsMap[w.id]) {
        const viz = this.visualizations().find((v) => v.id === w.visualizationId);
        if (viz) {
          try {
            const payload = await firstValueFrom(
              this.vizService.computeChart({
                datasetId: viz.datasetId,
                chartType: viz.chartType,
                ...viz.configJson,
              })
            );
            chartsMap[w.id] = {
              ...payload,
              colorTheme: viz.configJson.colorTheme,
              showLegend: viz.configJson.showLegend,
            };
          } catch {
            // skip deleted dataset chart
          }
        }
      } else if (w.widgetType === 'table' && w.datasetId && !tablesMap[w.id]) {
        try {
          const preview = await firstValueFrom(
            this.datasetService.getPreview(w.datasetId, 1, 8)
          );
          tablesMap[w.id] = { columns: preview.columns, rows: preview.rows };
        } catch {
          // skip
        }
      }
    }
    this.widgetCharts.set(chartsMap);
    this.widgetTables.set(tablesMap);
  }

  async createBoard(): Promise<void> {
    const name = this.newBoardName().trim();
    if (!name) return;
    try {
      const res = await firstValueFrom(this.dashboardService.createDashboard(name));
      this.dashboards.update((list) => [res.dashboard, ...list]);
      this.newBoardName.set('');
      await this.selectBoard(res.dashboard.id);
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to create dashboard.'));
    }
  }

  startRename(board: DashboardItem): void {
    this.renameDraft.set(board.name);
    this.renaming.set(true);
  }

  async saveRename(): Promise<void> {
    const board = this.activeBoard();
    if (!board || !this.renameDraft().trim()) return;
    try {
      const res = await firstValueFrom(
        this.dashboardService.updateDashboard(board.id, this.renameDraft().trim(), board.description)
      );
      this.dashboards.update((list) =>
        list.map((b) => (b.id === board.id ? res.dashboard : b))
      );
      this.renaming.set(false);
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to rename dashboard.'));
    }
  }

  async duplicateBoard(id: number): Promise<void> {
    try {
      const res = await firstValueFrom(this.dashboardService.duplicateDashboard(id));
      this.dashboards.update((list) => [res.dashboard, ...list]);
      await this.selectBoard(res.dashboard.id);
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to duplicate dashboard.'));
    }
  }

  async deleteBoard(id: number): Promise<void> {
    try {
      await firstValueFrom(this.dashboardService.deleteDashboard(id));
      const remaining = this.dashboards().filter((b) => b.id !== id);
      this.dashboards.set(remaining);
      this.selectedBoardId.set(remaining[0]?.id ?? null);
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to delete dashboard.'));
    }
  }

  async addWidget(board: DashboardItem): Promise<void> {
    this.errorMessage.set(null);
    try {
      const type = this.widgetType();
      let payload: {
        widgetType: string;
        visualizationId?: number;
        datasetId?: number;
        title: string;
        colSpan: number;
      };

      if (type === 'chart') {
        const viz = this.visualizations().find((v) => v.id === this.selectedVizId());
        if (!viz) {
          this.errorMessage.set('Save at least one chart in Visualisation Studio first.');
          return;
        }
        payload = {
          widgetType: 'chart',
          visualizationId: viz.id,
          datasetId: viz.datasetId,
          title: viz.title,
          colSpan: 6,
        };
      } else {
        const ds = this.workspace.datasets().find((d) => d.id === this.selectedDatasetId());
        if (!ds) {
          this.errorMessage.set('Select a dataset first.');
          return;
        }
        payload = {
          widgetType: type,
          datasetId: ds.id,
          title: `${ds.name} — ${type === 'kpi' ? 'KPI Summary' : 'Data Preview'}`,
          colSpan: type === 'table' ? 12 : 6,
        };
      }

      const res = await firstValueFrom(this.dashboardService.addWidget(board.id, payload));
      const updatedBoard: DashboardItem = {
        ...board,
        widgets: [...board.widgets, res.widget],
      };
      this.dashboards.update((list) =>
        list.map((b) => (b.id === board.id ? updatedBoard : b))
      );
      await this.hydrateWidgets(updatedBoard);
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to add widget.'));
    }
  }

  async toggleSpan(boardId: number, w: DashboardWidgetItem): Promise<void> {
    const nextSpan = w.colSpan >= 12 ? 6 : 12;
    try {
      const res = await firstValueFrom(
        this.dashboardService.updateWidget(boardId, w.id, { colSpan: nextSpan })
      );
      this.dashboards.update((list) =>
        list.map((b) =>
          b.id === boardId
            ? {
                ...b,
                widgets: b.widgets.map((item) => (item.id === w.id ? res.widget : item)),
              }
            : b
        )
      );
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to resize widget.'));
    }
  }

  async moveWidget(board: DashboardItem, idx: number, dir: -1 | 1): Promise<void> {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= board.widgets.length) return;
    const widgets = [...board.widgets];
    [widgets[idx], widgets[targetIdx]] = [widgets[targetIdx], widgets[idx]];
    this.dashboards.update((list) =>
      list.map((b) => (b.id === board.id ? { ...b, widgets } : b))
    );
    await Promise.all(
      widgets.map((w, order) =>
        firstValueFrom(
          this.dashboardService.updateWidget(board.id, w.id, { positionOrder: order })
        )
      )
    );
  }

  async removeWidget(boardId: number, widgetId: number): Promise<void> {
    try {
      await firstValueFrom(this.dashboardService.deleteWidget(boardId, widgetId));
      this.dashboards.update((list) =>
        list.map((b) =>
          b.id === boardId
            ? { ...b, widgets: b.widgets.filter((w) => w.id !== widgetId) }
            : b
        )
      );
    } catch (err) {
      this.errorMessage.set(this.auth.extractError(err, 'Failed to remove widget.'));
    }
  }

  datasetForWidget(w: DashboardWidgetItem): DatasetItem | null {
    return this.workspace.datasets().find((d) => d.id === w.datasetId) ?? null;
  }

  exportBoardPdf(board: DashboardItem): void {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`InsightFlow Dashboard: ${board.name}`, 14, 18);
    doc.setFontSize(10);
    doc.text(`Exported ${new Date().toLocaleString()} · ${board.widgets.length} widget(s)`, 14, 26);

    let y = 36;
    board.widgets.forEach((w, idx) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      doc.setFontSize(11);
      doc.text(`${idx + 1}. ${w.title} (${w.widgetType.toUpperCase()})`, 14, y);
      y += 8;
    });

    const slug = board.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    doc.save(`${slug || 'dashboard'}.pdf`);
  }
}
