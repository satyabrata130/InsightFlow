import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-help-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatIconModule],
  template: `
    <div class="p-6 max-w-lg space-y-4 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
      <div class="flex items-center justify-between">
        <h2 class="font-display text-lg font-semibold">InsightFlow Workflow Guide</h2>
        <button mat-icon-button mat-dialog-close aria-label="Close guide">
          <mat-icon>close</mat-icon>
        </button>
      </div>
      <ol class="space-y-2.5 text-sm text-slate-600 dark:text-slate-300 list-decimal pl-5">
        <li>
          <strong class="text-slate-900 dark:text-white">Upload or Select Dataset:</strong>
          Start fresh by uploading any CSV or Excel file up to 15 MB, or optionally import a sample Education, Sales, or HR dataset.
        </li>
        <li>
          <strong class="text-slate-900 dark:text-white">Inspect EDA &amp; Clean Data:</strong>
          Review missing values, duplicates, and outliers, then clean records while preserving Version 1 for rollback.
        </li>
        <li>
          <strong class="text-slate-900 dark:text-white">Visualize &amp; Build Dashboards:</strong>
          Create 2D/3D charts in Visualisation Studio and pin them onto custom dashboards.
        </li>
        <li>
          <strong class="text-slate-900 dark:text-white">AI Insights, Assistant &amp; ML:</strong>
          Generate grounded AI insights, ask natural-language questions, train regression/classification/clustering models, and export PDF or CSV reports.
        </li>
      </ol>
      <div class="pt-2 flex justify-end">
        <button mat-flat-button color="primary" mat-dialog-close>Close</button>
      </div>
    </div>
  `,
})
export class HelpDialogComponent {}
