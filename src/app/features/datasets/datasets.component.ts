import { CommonModule } from '@angular/common';
import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { DatasetItem } from '../../core/models/insightflow.models';
import { AuthService } from '../../core/services/auth.service';
import { DatasetService } from '../../core/services/dataset.service';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';

@Component({
  selector: 'app-datasets',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule, MatSnackBarModule],
  template: `
    <div class="space-y-6">
      @if (error()) {
        <div class="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {{ error() }}
        </div>
      }
      @if (uploadMsg()) {
        <div class="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
          {{ uploadMsg() }}
        </div>
      }

      <!-- Drag & Drop Upload Panel -->
      <form
        (ngSubmit)="handleUploadSubmit()"
        (dragover)="onDragOver($event)"
        (dragleave)="dragActive.set(false)"
        (drop)="onDrop($event)"
        [class]="
          'p-6 rounded-xl border-2 border-dashed transition-colors ' +
          (dragActive()
            ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/20'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900')
        "
      >
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="flex items-start gap-4">
            <div class="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <mat-icon>upload</mat-icon>
            </div>
            <div>
              <h2 class="font-display text-base font-semibold text-slate-900 dark:text-white">
                Upload CSV or Excel Dataset
              </h2>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Drag and drop <code>.csv</code>, <code>.xlsx</code>, or <code>.xls</code> files (up to 15 MB). Automated EDA runs immediately on upload.
              </p>
              @if (selectedFile()) {
                <p class="text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-1.5">
                  Selected: {{ selectedFile()!.name }} ({{ (selectedFile()!.size / 1024).toFixed(1) }} KB)
                </p>
              }
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <label class="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap">
              <span>Choose File</span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                class="hidden"
                (change)="onFileInputChange($event)"
              />
            </label>

            @if (selectedFile()) {
              <input
                type="text"
                [(ngModel)]="customName"
                name="customName"
                placeholder="Dataset title"
                class="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <select
                [(ngModel)]="uploadCategory"
                name="uploadCategory"
                class="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="Custom">Custom</option>
                <option value="Education">Education</option>
                <option value="Sales">Sales</option>
                <option value="HR">HR</option>
              </select>
              <button
                type="submit"
                [disabled]="uploading()"
                class="px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
              >
                {{ uploading() ? 'Profiling...' : 'Upload & Analyze' }}
              </button>
            }
          </div>
        </div>
      </form>

      <!-- Search & Category Filter -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="relative max-w-sm w-full">
          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">
            search
          </mat-icon>
          <input
            type="text"
            [ngModel]="search()"
            (ngModelChange)="onSearchChange($event)"
            placeholder="Filter by dataset name or filename..."
            class="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
          />
        </div>

        <div class="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          @for (cat of categories; track cat) {
            <button
              type="button"
              (click)="onCategoryChange(cat)"
              [class]="
                'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ' +
                (category() === cat
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white')
              "
            >
              {{ cat }}
            </button>
          }
        </div>
      </div>

      <!-- Dataset List -->
      @if (loading()) {
        <div class="space-y-3">
          @for (i of [1, 2, 3]; track i) {
            <div class="h-20 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"></div>
          }
        </div>
      } @else if (datasets().length === 0) {
        <div class="p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4">
          <mat-icon class="text-slate-400 !text-[32px] !w-[32px] !h-[32px]">table_chart</mat-icon>
          <div class="space-y-1">
            <p class="text-sm font-medium text-slate-900 dark:text-white">
              {{ search().trim() || category() !== 'All' ? 'No matching datasets' : 'No datasets uploaded yet' }}
            </p>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              {{
                search().trim() || category() !== 'All'
                  ? 'Try clearing your search or category filter.'
                  : 'Upload your own CSV or Excel file above to begin, or optionally import a sample dataset below.'
              }}
            </p>
          </div>
          @if (!search().trim() && category() === 'All') {
            <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
              @for (sample of sampleCategories; track sample) {
                <button
                  type="button"
                  [disabled]="uploading()"
                  (click)="handleLoadSample(sample)"
                  class="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  Load {{ sample }} Sample
                </button>
              }
            </div>
          }
        </div>
      } @else {
        <div class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th class="text-left py-3 px-4 font-medium">Dataset Name</th>
                  <th class="text-right py-3 px-4 font-medium">Rows</th>
                  <th class="text-right py-3 px-4 font-medium">Columns</th>
                  <th class="text-right py-3 px-4 font-medium">Missing</th>
                  <th class="text-right py-3 px-4 font-medium">Duplicates</th>
                  <th class="text-right py-3 px-4 font-medium">Quality</th>
                  <th class="text-right py-3 px-4 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                @for (ds of datasets(); track ds.id) {
                  <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td class="py-3.5 px-4">
                      @if (editingId() === ds.id) {
                        <div class="flex items-center gap-2">
                          <input
                            type="text"
                            [(ngModel)]="editingName"
                            class="px-2.5 py-1 text-xs rounded border border-indigo-500 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            (click)="handleRename(ds.id)"
                            class="text-xs font-medium text-indigo-600 hover:underline"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            (click)="editingId.set(null)"
                            class="text-xs text-slate-500 hover:underline"
                          >
                            Cancel
                          </button>
                        </div>
                      } @else {
                        <div>
                          <p class="font-semibold text-slate-900 dark:text-white">{{ ds.name }}</p>
                          <p class="text-xs text-slate-500 dark:text-slate-400">
                            {{ ds.category }} · {{ ds.originalFilename }} · Version {{ ds.activeVersionNumber }}
                          </p>
                        </div>
                      }
                    </td>
                    <td class="py-3.5 px-4 text-right font-mono tabular-nums">
                      {{ ds.rowCount.toLocaleString() }}
                    </td>
                    <td class="py-3.5 px-4 text-right font-mono tabular-nums">
                      {{ ds.columnCount }}
                    </td>
                    <td class="py-3.5 px-4 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      {{ ds.missingCellCount }}
                    </td>
                    <td class="py-3.5 px-4 text-right font-mono tabular-nums">
                      {{ ds.duplicateCount }}
                    </td>
                    <td class="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-emerald-600 dark:text-emerald-400">
                      {{ ds.qualityScore }}%
                    </td>
                    <td class="py-3.5 px-4 text-right">
                      <div class="inline-flex items-center gap-2">
                        <button
                          type="button"
                          (click)="inspectDataset(ds.id)"
                          class="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-indigo-600 text-white rounded-md hover:bg-indigo-700 whitespace-nowrap"
                        >
                          <span>Inspect &amp; EDA</span>
                          <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">north_east</mat-icon>
                        </button>
                        <button
                          type="button"
                          (click)="startRename(ds)"
                          title="Rename dataset"
                          class="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
                        >
                          <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">edit</mat-icon>
                        </button>
                        <button
                          type="button"
                          (click)="cleanDataset(ds.id)"
                          title="Clean dataset"
                          class="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <span class="text-xs px-1">Clean</span>
                        </button>
                        <button
                          type="button"
                          (click)="handleDelete(ds.id, ds.name)"
                          title="Delete dataset"
                          class="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center"
                        >
                          <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">delete</mat-icon>
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>
  `,
})
export class DatasetsComponent implements OnInit {
  private readonly datasetService = inject(DatasetService);
  private readonly auth = inject(AuthService);
  private readonly workspace = inject(WorkspaceStateService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);

  readonly categories = ['All', 'Education', 'Sales', 'HR', 'Custom'];
  readonly sampleCategories = ['Education', 'Sales', 'HR'] as const;

  readonly datasets = signal<DatasetItem[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly search = signal('');
  readonly category = signal('All');

  readonly dragActive = signal(false);
  readonly selectedFile = signal<File | null>(null);
  customName = '';
  uploadCategory = 'Custom';
  readonly uploading = signal(false);
  readonly uploadMsg = signal<string | null>(null);

  readonly editingId = signal<number | null>(null);
  editingName = '';

  constructor() {
    effect(() => {
      const globalQ = this.workspace.globalSearch();
      if (globalQ !== this.search()) {
        this.search.set(globalQ);
        void this.loadDatasets();
      }
    });
  }

  async ngOnInit(): Promise<void> {
    this.search.set(this.workspace.globalSearch());
    await this.loadDatasets();
  }

  async loadDatasets(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(
        this.datasetService.listDatasets(this.search(), this.category())
      );
      this.datasets.set(res.datasets);
    } catch (err) {
      this.error.set(this.auth.extractError(err, 'Failed to load datasets.'));
    } finally {
      this.loading.set(false);
    }
  }

  onSearchChange(val: string): void {
    this.search.set(val);
    void this.loadDatasets();
  }

  onCategoryChange(cat: string): void {
    this.category.set(cat);
    void this.loadDatasets();
  }

  onDragOver(e: DragEvent): void {
    e.preventDefault();
    this.dragActive.set(true);
  }

  onDrop(e: DragEvent): void {
    e.preventDefault();
    this.dragActive.set(false);
    this.handleFileChosen(e.dataTransfer?.files?.[0]);
  }

  onFileInputChange(e: Event): void {
    const input = e.target as HTMLInputElement;
    this.handleFileChosen(input.files?.[0]);
  }

  private handleFileChosen(file?: File): void {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['csv', 'xlsx', 'xls'].includes(ext)) {
      this.error.set('Unsupported file format. Please choose a .csv, .xlsx, or .xls file.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      this.error.set('File exceeds maximum allowed size of 15 MB.');
      return;
    }
    this.error.set(null);
    this.selectedFile.set(file);
    this.customName = file.name.replace(/\.(csv|xlsx|xls)$/i, '');
  }

  async handleUploadSubmit(): Promise<void> {
    const file = this.selectedFile();
    if (!file) return;
    this.uploading.set(true);
    this.error.set(null);
    this.uploadMsg.set(null);
    try {
      const res = await firstValueFrom(
        this.datasetService.uploadDataset(
          file,
          this.customName.trim() || file.name,
          this.uploadCategory
        )
      );
      const msg = `Uploaded and profiled "${res.dataset.name}" (${res.dataset.rowCount} rows, ${res.dataset.qualityScore}% quality).`;
      this.uploadMsg.set(msg);
      this.snackBar.open(msg, 'Close', { duration: 3500 });
      this.selectedFile.set(null);
      this.customName = '';
      await Promise.all([this.loadDatasets(), this.workspace.refreshWorkspace()]);
    } catch (err) {
      this.error.set(this.auth.extractError(err, 'Upload failed.'));
    } finally {
      this.uploading.set(false);
    }
  }

  async handleLoadSample(sampleCategory: 'Education' | 'Sales' | 'HR'): Promise<void> {
    this.uploading.set(true);
    this.error.set(null);
    this.uploadMsg.set(null);
    try {
      const res = await firstValueFrom(this.datasetService.loadSampleDataset(sampleCategory));
      const msg = `Loaded optional ${sampleCategory} sample dataset ("${res.dataset.name}").`;
      this.uploadMsg.set(msg);
      this.snackBar.open(msg, 'Close', { duration: 3500 });
      await Promise.all([this.loadDatasets(), this.workspace.refreshWorkspace()]);
    } catch (err) {
      this.error.set(this.auth.extractError(err, 'Failed to load sample dataset.'));
    } finally {
      this.uploading.set(false);
    }
  }

  startRename(ds: DatasetItem): void {
    this.editingId.set(ds.id);
    this.editingName = ds.name;
  }

  async handleRename(id: number): Promise<void> {
    if (!this.editingName.trim()) return;
    try {
      await firstValueFrom(this.datasetService.renameDataset(id, this.editingName.trim()));
      this.editingId.set(null);
      await Promise.all([this.loadDatasets(), this.workspace.refreshWorkspace()]);
    } catch (err) {
      this.error.set(this.auth.extractError(err, 'Rename failed.'));
    }
  }

  async handleDelete(id: number, name: string): Promise<void> {
    try {
      await firstValueFrom(this.datasetService.deleteDataset(id));
      this.uploadMsg.set(`Deleted dataset "${name}".`);
      await Promise.all([this.loadDatasets(), this.workspace.refreshWorkspace()]);
    } catch (err) {
      this.error.set(this.auth.extractError(err, 'Delete failed.'));
    }
  }

  inspectDataset(id: number): void {
    this.workspace.selectDataset(id);
    void this.router.navigate(['/workspace/datasets', id]);
  }

  cleanDataset(id: number): void {
    this.workspace.selectDataset(id);
    void this.router.navigateByUrl('/workspace/cleaning');
  }
}
