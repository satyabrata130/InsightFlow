import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type {
  CleaningOperationRecord,
  CleaningPreviewDelta,
  DatasetItem,
  DatasetProfile,
  DatasetVersion,
  OverviewResponse,
} from '../models/insightflow.models';

@Injectable({ providedIn: 'root' })
export class DatasetService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  getOverview(): Observable<OverviewResponse> {
    return this.http.get<OverviewResponse>(`${this.base}/api/overview`);
  }

  listDatasets(search = '', category = 'All'): Observable<{ datasets: DatasetItem[] }> {
    let params = new HttpParams();
    if (search.trim()) params = params.set('search', search.trim());
    if (category && category !== 'All') params = params.set('category', category);
    return this.http.get<{ datasets: DatasetItem[] }>(`${this.base}/api/datasets`, { params });
  }

  uploadDataset(
    file: File,
    name: string,
    category: string
  ): Observable<{ dataset: DatasetItem; profile: DatasetProfile }> {
    const form = new FormData();
    form.append('file', file);
    form.append('name', name);
    form.append('category', category);
    return this.http.post<{ dataset: DatasetItem; profile: DatasetProfile }>(
      `${this.base}/api/datasets/upload`,
      form
    );
  }

  loadSampleDataset(
    category: 'Education' | 'Sales' | 'HR'
  ): Observable<{ dataset: DatasetItem; profile: DatasetProfile }> {
    return this.http.post<{ dataset: DatasetItem; profile: DatasetProfile }>(
      `${this.base}/api/datasets/load-demo`,
      { category }
    );
  }

  renameDataset(id: number, name: string): Observable<{ dataset: DatasetItem }> {
    return this.http.patch<{ dataset: DatasetItem }>(`${this.base}/api/datasets/${id}`, {
      name,
    });
  }

  deleteDataset(id: number): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(`${this.base}/api/datasets/${id}`);
  }

  getProfile(id: number): Observable<{ dataset: DatasetItem; profile: DatasetProfile }> {
    return this.http.get<{ dataset: DatasetItem; profile: DatasetProfile }>(
      `${this.base}/api/datasets/${id}/profile`
    );
  }

  getPreview(
    id: number,
    page: number,
    limit = 20,
    search = ''
  ): Observable<{
    columns: string[];
    rows: Record<string, unknown>[];
    totalRows: number;
    totalFiltered: number;
    page: number;
    limit: number;
  }> {
    let params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    if (search.trim()) params = params.set('search', search.trim());
    return this.http.get<{
      columns: string[];
      rows: Record<string, unknown>[];
      totalRows: number;
      totalFiltered: number;
      page: number;
      limit: number;
    }>(`${this.base}/api/datasets/${id}/preview`, { params });
  }

  previewCleaning(id: number, payload: Record<string, unknown>): Observable<CleaningPreviewDelta> {
    return this.http.post<CleaningPreviewDelta>(
      `${this.base}/api/datasets/${id}/clean/preview`,
      payload
    );
  }

  applyCleaning(
    id: number,
    payload: Record<string, unknown>
  ): Observable<{ summary: string; rowsAffected: number; dataset: DatasetItem }> {
    return this.http.post<{ summary: string; rowsAffected: number; dataset: DatasetItem }>(
      `${this.base}/api/datasets/${id}/clean`,
      payload
    );
  }

  getCleaningHistory(id: number): Observable<{
    operations: CleaningOperationRecord[];
    versions: DatasetVersion[];
  }> {
    return this.http.get<{
      operations: CleaningOperationRecord[];
      versions: DatasetVersion[];
    }>(`${this.base}/api/datasets/${id}/cleaning-history`);
  }

  restoreVersion(id: number, versionNumber: number): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.base}/api/datasets/${id}/restore`, {
      versionNumber,
    });
  }
}
