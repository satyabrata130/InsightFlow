import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import * as echarts from 'echarts';
import type { ChartPayload } from '../../../core/models/insightflow.models';
import { ThemeService } from '../../../core/services/theme.service';

const PALETTES: Record<string, string[]> = {
  indigo: ['#4F46E5', '#0891B2', '#2563EB', '#7C3AED', '#059669', '#D97706'],
  cyan: ['#0891B2', '#2563EB', '#4F46E5', '#0D9488', '#0284C7', '#6366F1'],
  emerald: ['#059669', '#0891B2', '#2563EB', '#4F46E5', '#D97706', '#0D9488'],
};

@Component({
  selector: 'app-echart-view',
  standalone: true,
  template: `
    <div
      #chartContainer
      [style.height.px]="height()"
      class="w-full"
      [class]="className()"
    ></div>
  `,
})
export class EChartViewComponent {
  private readonly themeService = inject(ThemeService);
  private readonly destroyRef = inject(DestroyRef);

  readonly data = input<ChartPayload | null>(null);
  readonly height = input<number>(340);
  readonly className = input<string>('');

  private readonly containerRef = viewChild.required<ElementRef<HTMLDivElement>>('chartContainer');
  private chartInstance: echarts.ECharts | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor() {
    afterNextRender(() => {
      const el = this.containerRef().nativeElement;
      const instance = echarts.init(el);
      this.chartInstance = instance;

      this.resizeObserver = new ResizeObserver(() => {
        instance.resize();
      });
      this.resizeObserver.observe(el);

      this.renderChart();

      this.destroyRef.onDestroy(() => {
        this.resizeObserver?.disconnect();
        this.chartInstance?.dispose();
        this.chartInstance = null;
      });
    });

    effect(() => {
      // Track reactive inputs and theme signal
      this.data();
      this.themeService.theme();
      this.renderChart();
    });
  }

  downloadPng(filename = 'insightflow-chart.png'): void {
    if (!this.chartInstance) return;
    const isDark = this.themeService.theme() === 'dark';
    const url = this.chartInstance.getDataURL({
      type: 'png',
      pixelRatio: 2,
      backgroundColor: isDark ? '#0f172a' : '#ffffff',
    });
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  }

  private renderChart(): void {
    const chart = this.chartInstance;
    const payload = this.data();
    if (!chart || !payload) return;

    const isDark = this.themeService.theme() === 'dark';
    const textColor = isDark ? '#cbd5e1' : '#334155';
    const mutedLine = isDark ? '#1e293b' : '#e2e8f0';
    const palette = PALETTES[payload.colorTheme || 'indigo'] || PALETTES['indigo'];
    const primary = palette[0];

    const baseOption: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      color: palette,
      tooltip: {
        trigger:
          payload.chartType === 'pie' ||
          payload.chartType === 'donut' ||
          payload.chartType === 'scatter'
            ? 'item'
            : 'axis',
        backgroundColor: isDark ? '#0f172a' : '#ffffff',
        borderColor: isDark ? '#334155' : '#e2e8f0',
        textStyle: { color: isDark ? '#f1f5f9' : '#0f172a', fontSize: 12 },
      },
      grid: {
        top: payload.title ? 46 : 24,
        left: 56,
        right: 24,
        bottom: 48,
        containLabel: true,
      },
    };

    if (payload.title) {
      baseOption.title = {
        text: payload.title,
        left: 8,
        top: 4,
        textStyle: {
          color: isDark ? '#f1f5f9' : '#0f172a',
          fontSize: 13,
          fontWeight: 600,
        },
      };
    }

    if (payload.chartType === 'pie' || payload.chartType === 'donut') {
      const labels = payload.labels || [];
      const values = payload.values || [];
      baseOption.legend =
        payload.showLegend !== false
          ? {
              bottom: 0,
              textStyle: { color: textColor, fontSize: 11 },
            }
          : undefined;
      baseOption.series = [
        {
          type: 'pie',
          radius: payload.chartType === 'donut' ? ['44%', '70%'] : '68%',
          center: ['50%', '46%'],
          data: labels.map((name, i) => ({ name, value: values[i] ?? 0 })),
          label: { color: textColor, fontSize: 11 },
        },
      ];
    } else if (payload.chartType === 'scatter') {
      const pts = payload.points || [];
      const groups = Array.from(new Set(pts.map((p) => p.group || 'All')));
      baseOption.legend =
        groups.length > 1 && payload.showLegend !== false
          ? { bottom: 0, textStyle: { color: textColor, fontSize: 11 } }
          : undefined;
      baseOption.xAxis = {
        type: 'value',
        name: payload.xAxis || 'X',
        nameTextStyle: { color: textColor },
        axisLabel: { color: textColor },
        splitLine: { lineStyle: { color: mutedLine } },
      };
      baseOption.yAxis = {
        type: 'value',
        name: payload.yAxis || 'Y',
        nameTextStyle: { color: textColor },
        axisLabel: { color: textColor },
        splitLine: { lineStyle: { color: mutedLine } },
      };
      baseOption.series = groups.map((g, idx) => ({
        name: g,
        type: 'scatter',
        symbolSize: 9,
        itemStyle: { color: palette[idx % palette.length], opacity: 0.85 },
        data: pts.filter((p) => (p.group || 'All') === g).map((p) => [p.x, p.y]),
      }));
    } else if (payload.chartType === 'boxplot') {
      baseOption.xAxis = {
        type: 'category',
        data: payload.categories || [],
        axisLabel: { color: textColor, rotate: 18 },
        axisLine: { lineStyle: { color: mutedLine } },
      };
      baseOption.yAxis = {
        type: 'value',
        name: payload.yAxis || 'Value',
        axisLabel: { color: textColor },
        splitLine: { lineStyle: { color: mutedLine } },
      };
      baseOption.series = [
        {
          name: payload.yAxis || 'Distribution',
          type: 'boxplot',
          data: payload.boxData || [],
          itemStyle: {
            color: isDark ? 'rgba(79,70,229,0.25)' : 'rgba(79,70,229,0.14)',
            borderColor: primary,
          },
        },
      ];
    } else if (
      (payload.chartType === 'heatmap' || payload.chartType === 'correlation') &&
      payload.correlationMatrix
    ) {
      const cols = payload.correlationMatrix.columns;
      const mat = payload.correlationMatrix.matrix;
      const heatPoints: [number, number, number][] = [];
      for (let i = 0; i < cols.length; i++) {
        for (let j = 0; j < cols.length; j++) {
          heatPoints.push([j, i, mat[i]?.[j] ?? 0]);
        }
      }
      baseOption.tooltip = { position: 'top' };
      baseOption.grid = { top: 24, bottom: 72, left: 96, right: 24 };
      baseOption.xAxis = {
        type: 'category',
        data: cols,
        axisLabel: { color: textColor, rotate: 28, fontSize: 10 },
        splitArea: { show: true },
      };
      baseOption.yAxis = {
        type: 'category',
        data: cols,
        axisLabel: { color: textColor, fontSize: 10 },
        splitArea: { show: true },
      };
      baseOption.visualMap = {
        min: -1,
        max: 1,
        calculable: true,
        orient: 'horizontal',
        left: 'center',
        bottom: 4,
        textStyle: { color: textColor, fontSize: 10 },
        inRange: {
          color: ['#dc2626', isDark ? '#1e293b' : '#f1f5f9', '#4f46e5'],
        },
      };
      baseOption.series = [
        {
          type: 'heatmap',
          data: heatPoints,
          label: {
            show: cols.length <= 8,
            color: isDark ? '#f8fafc' : '#0f172a',
            fontSize: 10,
            formatter: (params: unknown) => {
              const p = params as { value?: [number, number, number] };
              return p.value ? p.value[2].toFixed(2) : '';
            },
          },
        },
      ];
    } else {
      const isLine = payload.chartType === 'line' || payload.chartType === 'area';
      baseOption.xAxis = {
        type: 'category',
        data: payload.labels || [],
        name: payload.xAxis,
        axisLabel: {
          color: textColor,
          fontSize: 11,
          rotate: (payload.labels?.length || 0) > 6 ? 20 : 0,
        },
        axisLine: { lineStyle: { color: mutedLine } },
      };
      baseOption.yAxis = {
        type: 'value',
        name: payload.yAxis,
        nameTextStyle: { color: textColor, fontSize: 11 },
        axisLabel: { color: textColor, fontSize: 11 },
        splitLine: { lineStyle: { color: mutedLine } },
      };
      baseOption.series = [
        isLine
          ? {
              type: 'line',
              smooth: true,
              symbolSize: 7,
              data: payload.values || [],
              lineStyle: { width: 2.5, color: primary },
              itemStyle: { color: primary },
              areaStyle:
                payload.chartType === 'area'
                  ? {
                      color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                        { offset: 0, color: 'rgba(79, 70, 229, 0.30)' },
                        { offset: 1, color: 'rgba(79, 70, 229, 0.02)' },
                      ]),
                    }
                  : undefined,
            }
          : {
              type: 'bar',
              barMaxWidth: 38,
              data: payload.values || [],
              itemStyle: {
                color: primary,
                borderRadius: [4, 4, 0, 0],
              },
            },
      ];
    }

    chart.setOption(baseOption, true);
  }
}
