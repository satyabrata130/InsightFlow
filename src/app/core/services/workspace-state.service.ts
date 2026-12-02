import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom, forkJoin } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { DatasetItem, NotificationItem } from '../models/insightflow.models';

@Injectable({ providedIn: 'root' })
export class WorkspaceStateService {
  private readonly http = inject(HttpClient);

  readonly datasets = signal<DatasetItem[]>([]);
  readonly selectedDatasetId = signal<number | null>(null);
  readonly notifications = signal<NotificationItem[]>([]);
  readonly globalSearch = signal<string>('');

  readonly unreadCount = computed(
    () => this.notifications().filter((n) => !n.isRead).length
  );

  readonly activeDatasetId = computed(
    () => this.selectedDatasetId() ?? this.datasets()[0]?.id ?? null
  );

  async refreshWorkspace(): Promise<void> {
    try {
      const { dsRes, notifRes } = await firstValueFrom(
        forkJoin({
          dsRes: this.http.get<{ datasets: DatasetItem[] }>(
            `${environment.apiBaseUrl}/api/datasets`
          ),
          notifRes: this.http.get<{ notifications: NotificationItem[] }>(
            `${environment.apiBaseUrl}/api/notifications`
          ),
        })
      );
      this.datasets.set(dsRes.datasets);
      this.notifications.set(notifRes.notifications);

      const currentId = this.selectedDatasetId();
      if (dsRes.datasets.length === 0) {
        this.selectedDatasetId.set(null);
      } else if (!dsRes.datasets.some((d) => d.id === currentId)) {
        this.selectedDatasetId.set(dsRes.datasets[0].id);
      }
    } catch {
      // Handled per feature view if unavailable
    }
  }

  selectDataset(id: number | null): void {
    this.selectedDatasetId.set(id);
  }

  async markAllNotificationsRead(): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(`${environment.apiBaseUrl}/api/notifications/read-all`, {})
      );
      this.notifications.update((list) => list.map((n) => ({ ...n, isRead: true })));
    } catch {
      // ignore transient notification failure
    }
  }
}
