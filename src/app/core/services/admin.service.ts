import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { AdminOverviewResponse, AdminUserRow } from '../models/insightflow.models';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  getOverview(): Observable<AdminOverviewResponse> {
    return this.http.get<AdminOverviewResponse>(`${this.base}/api/admin/overview`);
  }

  updateUser(
    id: number,
    updates: { role?: 'user' | 'admin'; isActive?: boolean }
  ): Observable<{ user: AdminUserRow }> {
    return this.http.patch<{ user: AdminUserRow }>(
      `${this.base}/api/admin/users/${id}`,
      updates
    );
  }

  saveSettings(payload: {
    maxUploadMb: number;
    allowSelfRegistration: boolean;
  }): Observable<{ setting: { key: string; valueJson: Record<string, unknown> } }> {
    return this.http.put<{ setting: { key: string; valueJson: Record<string, unknown> } }>(
      `${this.base}/api/admin/settings`,
      payload
    );
  }
}
