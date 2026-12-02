import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ReportItem } from '../models/insightflow.models';

@Injectable({ providedIn: 'root' })
export class ReportService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  listReports(): Observable<{ reports: ReportItem[] }> {
    return this.http.get<{ reports: ReportItem[] }>(`${this.base}/api/reports`);
  }

  generateReport(payload: {
    datasetId: number;
    title?: string;
    format: 'pdf' | 'csv';
  }): Observable<{ report: ReportItem }> {
    return this.http.post<{ report: ReportItem }>(`${this.base}/api/reports/generate`, payload);
  }
}
