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
import * as THREE from 'three';
import { ThemeService } from '../../../core/services/theme.service';

export interface Scatter3DPoint {
  x: number;
  y: number;
  z: number;
  group?: string;
}

@Component({
  selector: 'app-three-scatter-view',
  standalone: true,
  template: `
    <div class="space-y-2">
      <div
        #mountContainer
        [style.height.px]="height()"
        class="w-full rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden cursor-grab active:cursor-grabbing"
      ></div>
      <div class="flex flex-wrap items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Axes: X = {{ xLabel() }} · Y = {{ yLabel() }} · Z = {{ zLabel() }}</span>
        <span>Drag viewport to rotate 3D scatter cloud</span>
      </div>
    </div>
  `,
})
export class ThreeScatterViewComponent {
  private readonly themeService = inject(ThemeService);
  private readonly destroyRef = inject(DestroyRef);

  readonly points = input<Scatter3DPoint[]>([]);
  readonly xLabel = input<string>('X');
  readonly yLabel = input<string>('Y');
  readonly zLabel = input<string>('Z');
  readonly height = input<number>(380);

  private readonly mountRef = viewChild.required<ElementRef<HTMLDivElement>>('mountContainer');
  private viewReady = false;
  private cleanupScene: (() => void) | null = null;

  constructor() {
    afterNextRender(() => {
      this.viewReady = true;
      this.rebuildScene();
    });

    effect(() => {
      this.points();
      this.height();
      this.themeService.theme();
      if (this.viewReady) {
        this.rebuildScene();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.cleanupScene?.();
      this.cleanupScene = null;
    });
  }

  private rebuildScene(): void {
    this.cleanupScene?.();
    this.cleanupScene = null;

    const container = this.mountRef().nativeElement;
    const pts = this.points();
    const h = this.height();
    const isDark = this.themeService.theme() === 'dark';

    if (!container || pts.length === 0) return;

    const width = container.clientWidth || 640;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? '#0f172a' : '#f8fafc');

    const camera = new THREE.PerspectiveCamera(45, width / h, 0.1, 100);
    camera.position.set(2.4, 2.0, 2.8);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const gridHelper = new THREE.GridHelper(
      2,
      8,
      isDark ? 0x334155 : 0xcbd5e1,
      isDark ? 0x1e293b : 0xe2e8f0
    );
    gridHelper.position.y = -1;
    scene.add(gridHelper);

    const axesHelper = new THREE.AxesHelper(1.2);
    axesHelper.position.set(-1, -1, -1);
    scene.add(axesHelper);

    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const zs = pts.map((p) => p.z);
    const minX = Math.min(...xs);
    const spanX = Math.max(...xs) - minX || 1;
    const minY = Math.min(...ys);
    const spanY = Math.max(...ys) - minY || 1;
    const minZ = Math.min(...zs);
    const spanZ = Math.max(...zs) - minZ || 1;

    const groups = Array.from(new Set(pts.map((p) => p.group || 'All')));
    const colors = [0x4f46e5, 0x0891b2, 0x059669, 0xd97706, 0x7c3aed, 0xdc2626];

    const sphereGeo = new THREE.SphereGeometry(0.045, 14, 14);
    const materials: THREE.MeshBasicMaterial[] = [];
    const groupObj = new THREE.Group();

    pts.forEach((p) => {
      const gIdx = groups.indexOf(p.group || 'All');
      const mat = new THREE.MeshBasicMaterial({ color: colors[gIdx % colors.length] });
      materials.push(mat);
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.position.set(
        ((p.x - minX) / spanX) * 1.8 - 0.9,
        ((p.y - minY) / spanY) * 1.8 - 0.9,
        ((p.z - minZ) / spanZ) * 1.8 - 0.9
      );
      groupObj.add(mesh);
    });
    scene.add(groupObj);

    let isDragging = false;
    let prevX = 0;
    let prevY = 0;

    const onDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      groupObj.rotation.y += dx * 0.01;
      groupObj.rotation.x += dy * 0.01;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onUp = () => {
      isDragging = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      if (!isDragging) {
        groupObj.rotation.y += 0.0025;
      }
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || width;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    this.cleanupScene = () => {
      cancelAnimationFrame(animId);
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', onResize);
      sphereGeo.dispose();
      materials.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }
}
