import {
  Component,
  ElementRef,
  HostListener,
  ViewChild,
  computed,
  inject,
  signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  GeneratedFile,
  PaletteItem,
  U8G2_FONT_OPTIONS,
  U8G2_WIDGET_PALETTE,
  U8g2Project,
  U8g2Widget,
  U8g2WidgetType,
  createStarterProject,
  createWidgetFromPalette
} from './models/editor.model';
import { U8g2CodegenService } from './services/u8g2-codegen.service';

type DragMode = 'move' | 'resize';

interface CanvasDrag {
  id: string;
  mode: DragMode;
  offsetX: number;
  offsetY: number;
  startX: number;
  startY: number;
  startW: number;
  startH: number;
}

@Component({
  selector: 'app-root',
  imports: [FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  @ViewChild('screenCanvas') private screenCanvas?: ElementRef<SVGSVGElement>;

  private readonly codegen = inject(U8g2CodegenService);
  private dragState: CanvasDrag | null = null;
  private idSeed = 100;

  readonly palette = U8G2_WIDGET_PALETTE;
  readonly fonts = U8G2_FONT_OPTIONS;
  readonly project = signal<U8g2Project>(createStarterProject());
  readonly selectedId = signal<string>('w-value');
  readonly activeFileKey = signal<string>('sketch');
  readonly clipboardState = signal<string>('');
  readonly exportPanelOpen = signal<boolean>(false);
  readonly layersCollapsed = signal<boolean>(false);
  readonly inspectorCollapsed = signal<boolean>(false);

  readonly widgets = computed(() => this.project().widgets);
  readonly selectedWidget = computed(
    () => this.widgets().find((widget) => widget.id === this.selectedId()) ?? null
  );
  readonly generated = computed(() => this.codegen.generate(this.project()));
  readonly activeFile = computed(
    () =>
      this.generated().files.find((file) => file.key === this.activeFileKey()) ??
      this.generated().files[0]
  );
  readonly projectStats = computed(() => {
    const widgets = this.widgets();
    return {
      count: widgets.length,
      visible: widgets.filter((widget) => widget.visible).length,
      pixels: this.project().width * this.project().height
    };
  });

  addWidget(item: PaletteItem, point?: { x: number; y: number }): void {
    const id = `w-${Date.now().toString(36)}-${this.idSeed++}`;
    const widget = this.normalizeWidget(
      createWidgetFromPalette(item, id, this.widgets().length, point),
      this.project()
    );

    this.project.update((project) => ({
      ...project,
      widgets: [...project.widgets, widget]
    }));
    this.selectedId.set(widget.id);
  }

  selectWidget(id: string): void {
    this.selectedId.set(id);
  }

  clearSelection(): void {
    this.selectedId.set('');
  }

  onCanvasPointerDown(event: PointerEvent | MouseEvent): void {
    const target = event.target as Element | null;
    if (target?.closest?.('.resize-handle')) {
      return;
    }

    const widgetElement = target?.closest?.('.widget');
    const widgetId = widgetElement?.getAttribute('data-widget-id');
    const widget = widgetId
      ? this.widgets().find((candidate) => candidate.id === widgetId)
      : null;

    if (widget) {
      this.startWidgetMove(event, widget);
      return;
    }

    this.clearSelection();
  }

  removeSelected(): void {
    const id = this.selectedId();
    if (!id) {
      return;
    }

    this.project.update((project) => ({
      ...project,
      widgets: project.widgets.filter((widget) => widget.id !== id)
    }));
    this.selectedId.set(this.widgets()[0]?.id ?? '');
  }

  duplicateSelected(): void {
    const selected = this.selectedWidget();
    if (!selected) {
      return;
    }

    const clone = this.normalizeWidget(
      {
        ...selected,
        id: `w-${Date.now().toString(36)}-${this.idSeed++}`,
        name: `${selected.name}_copy`,
        x: selected.x + 4,
        y: selected.y + 4
      },
      this.project()
    );

    this.project.update((project) => ({
      ...project,
      widgets: [...project.widgets, clone]
    }));
    this.selectedId.set(clone.id);
  }

  moveLayer(id: string, direction: -1 | 1): void {
    this.project.update((project) => {
      const index = project.widgets.findIndex((widget) => widget.id === id);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= project.widgets.length) {
        return project;
      }

      const widgets = [...project.widgets];
      const [widget] = widgets.splice(index, 1);
      widgets.splice(nextIndex, 0, widget);

      return { ...project, widgets };
    });
  }

  resetDemo(): void {
    this.project.set(createStarterProject());
    this.selectedId.set('w-value');
    this.activeFileKey.set('sketch');
  }

  updateProjectField(field: 'name' | 'width' | 'height', value: string | number): void {
    this.project.update((project) => {
      const next: U8g2Project = { ...project, [field]: value };
      next.width = this.clampNumber(next.width, 32, 256);
      next.height = this.clampNumber(next.height, 16, 128);
      next.widgets = next.widgets.map((widget) => this.normalizeWidget(widget, next));
      return next;
    });
  }

  applySizePreset(width: 128, height: 64 | 128): void {
    this.project.update((project) => {
      const next: U8g2Project = {
        ...project,
        width,
        height
      };
      next.widgets = next.widgets.map((widget) => this.normalizeWidget(widget, next));
      return next;
    });
  }

  updateWidgetField(field: keyof U8g2Widget, value: string | number | boolean): void {
    const id = this.selectedId();
    if (!id) {
      return;
    }

    this.project.update((project) => ({
      ...project,
      widgets: project.widgets.map((widget) => {
        if (widget.id !== id) {
          return widget;
        }

        return this.normalizeWidget({ ...widget, [field]: value }, project);
      })
    }));
  }

  onPaletteDragStart(event: DragEvent, item: PaletteItem): void {
    event.dataTransfer?.setData('application/u8g2-widget', item.type);
    event.dataTransfer?.setData('text/plain', item.type);
  }

  onCanvasDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  onCanvasDrop(event: DragEvent): void {
    event.preventDefault();
    const type = event.dataTransfer?.getData('application/u8g2-widget') as U8g2WidgetType;
    const item = this.palette.find((paletteItem) => paletteItem.type === type);
    const point = this.canvasPoint(event);
    if (item && point) {
      this.addWidget(item, point);
    }
  }

  startWidgetMove(event: PointerEvent | MouseEvent, widget: U8g2Widget): void {
    event.stopPropagation();
    if (widget.locked) {
      this.selectedId.set(widget.id);
      return;
    }

    this.selectedId.set(widget.id);
    const point = this.canvasPoint(event);
    if (!point) {
      return;
    }

    this.dragState = {
      id: widget.id,
      mode: 'move',
      offsetX: point.x - widget.x,
      offsetY: point.y - widget.y,
      startX: widget.x,
      startY: widget.y,
      startW: widget.w,
      startH: widget.h
    };
    this.capturePointer(event);
  }

  startWidgetResize(event: PointerEvent, widget: U8g2Widget): void {
    event.stopPropagation();
    if (widget.locked) {
      return;
    }

    this.selectedId.set(widget.id);
    const point = this.canvasPoint(event);
    if (!point) {
      return;
    }

    this.dragState = {
      id: widget.id,
      mode: 'resize',
      offsetX: 0,
      offsetY: 0,
      startX: point.x,
      startY: point.y,
      startW: widget.w,
      startH: widget.h
    };
    this.capturePointer(event);
  }

  @HostListener('document:pointermove', ['$event'])
  onPointerMove(event: PointerEvent): void {
    if (!this.dragState) {
      return;
    }

    const point = this.canvasPoint(event);
    if (!point) {
      return;
    }

    const drag = this.dragState;
    if (drag.mode === 'move') {
      this.updateWidgetById(drag.id, {
        x: point.x - drag.offsetX,
        y: point.y - drag.offsetY
      });
      return;
    }

    const deltaX = point.x - drag.startX;
    const deltaY = point.y - drag.startY;
    this.updateWidgetById(drag.id, {
      w: drag.startW + deltaX,
      h: drag.startH + deltaY
    });
  }

  @HostListener('document:pointerup')
  onPointerUp(): void {
    this.dragState = null;
  }

  widgetTextY(widget: U8g2Widget): number {
    if (widget.type === 'button') {
      return widget.y + widget.h - 4;
    }

    return widget.y + widget.h - 2;
  }

  widgetTextX(widget: U8g2Widget): number {
    if (widget.type === 'button') {
      const estimate = Math.min(widget.w - 2, widget.text.length * 5);
      return widget.x + Math.max(1, Math.round((widget.w - estimate) / 2));
    }

    return widget.x;
  }

  fontPreviewSize(widget: U8g2Widget): number {
    if (widget.font.includes('7x14')) {
      return 12;
    }

    if (widget.font.includes('5x8')) {
      return 7;
    }

    if (widget.font.includes('unifont')) {
      return 10;
    }

    return 9;
  }

  circleRadius(widget: U8g2Widget): number {
    return Math.max(1, Math.round(Math.min(widget.w, widget.h) / 2));
  }

  progressWidth(widget: U8g2Widget): number {
    const range = widget.max - widget.min;
    if (range <= 0 || widget.w <= 2) {
      return 0;
    }

    const value = Math.min(widget.max, Math.max(widget.min, widget.value));
    return Math.round(((value - widget.min) / range) * (widget.w - 2));
  }

  checkboxPath(widget: U8g2Widget): string {
    return `M ${widget.x + 1} ${widget.y + 3} L ${widget.x + 3} ${widget.y + 5} L ${
      widget.x + 6
    } ${widget.y + 1}`;
  }

  setActiveFile(key: string): void {
    this.activeFileKey.set(key);
  }

  toggleExportPanel(): void {
    this.exportPanelOpen.update((open) => !open);
  }

  toggleLayersCollapsed(): void {
    this.layersCollapsed.update((collapsed) => !collapsed);
  }

  toggleInspectorCollapsed(): void {
    this.inspectorCollapsed.update((collapsed) => !collapsed);
  }

  async copyActiveFile(): Promise<void> {
    await navigator.clipboard.writeText(this.activeFile().content);
    this.clipboardState.set('已复制');
    window.setTimeout(() => this.clipboardState.set(''), 1600);
  }

  downloadActiveFile(): void {
    this.downloadText(this.activeFile().name, this.activeFile().content);
  }

  downloadProjectJson(): void {
    const schema = this.generated().files.find((file) => file.key === 'schema');
    if (schema) {
      this.downloadText(schema.name, schema.content);
    }
  }

  downloadProjectZip(): void {
    const archive = createZipArchive(this.generated().files);
    this.downloadBlob(`${safeFilename(this.project().name)}.zip`, archive, 'application/zip');
  }

  importProject(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<U8g2Project>;
        const starter = createStarterProject();
        const next: U8g2Project = {
          name: parsed.name ?? starter.name,
          width: parsed.width ?? starter.width,
          height: parsed.height ?? starter.height,
          widgets: Array.isArray(parsed.widgets) ? parsed.widgets : []
        };
        next.width = this.clampNumber(next.width, 32, 256);
        next.height = this.clampNumber(next.height, 16, 128);
        next.widgets = next.widgets.map((widget) => this.normalizeWidget(widget, next));
        this.project.set(next);
        this.selectedId.set(next.widgets[0]?.id ?? '');
      } catch {
        this.clipboardState.set('导入失败');
        window.setTimeout(() => this.clipboardState.set(''), 1600);
      } finally {
        input.value = '';
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  private updateWidgetById(id: string, patch: Partial<U8g2Widget>): void {
    this.project.update((project) => ({
      ...project,
      widgets: project.widgets.map((widget) =>
        widget.id === id ? this.normalizeWidget({ ...widget, ...patch }, project) : widget
      )
    }));
  }

  private normalizeWidget(widget: U8g2Widget, project: U8g2Project): U8g2Widget {
    const pixel = (value: number) => Math.round(value);
    const minSize = widget.type === 'hline' ? 1 : 2;
    const w = this.clampNumber(pixel(Number(widget.w)), minSize, project.width);
    const h = this.clampNumber(
      pixel(Number(widget.h)),
      widget.type === 'hline' ? 1 : minSize,
      project.height
    );
    const x = this.clampNumber(pixel(Number(widget.x)), 0, Math.max(0, project.width - w));
    const y = this.clampNumber(pixel(Number(widget.y)), 0, Math.max(0, project.height - h));
    const min = this.clampNumber(Number(widget.min), -32768, 32767);
    const max = this.clampNumber(Number(widget.max), min + 1, 32767);

    return {
      ...widget,
      x,
      y,
      w,
      h,
      radius: this.clampNumber(Number(widget.radius), 0, 12),
      value: this.clampNumber(Number(widget.value), min, max),
      min,
      max,
      text: String(widget.text ?? ''),
      font: String(widget.font || 'u8g2_font_6x10_tf'),
      checked: Boolean(widget.checked),
      visible: Boolean(widget.visible),
      locked: Boolean(widget.locked)
    };
  }

  private canvasPoint(event: PointerEvent | MouseEvent | DragEvent): { x: number; y: number } | null {
    const svg = this.screenCanvas?.nativeElement;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) {
      return null;
    }

    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const transformed = point.matrixTransform(matrix.inverse());

    return {
      x: transformed.x,
      y: transformed.y
    };
  }

  private capturePointer(event: PointerEvent | MouseEvent): void {
    if (!('pointerId' in event)) {
      return;
    }

    try {
      this.screenCanvas?.nativeElement.setPointerCapture(event.pointerId);
    } catch {
      // Selection should still work if the browser declines pointer capture.
    }
  }

  private clampNumber(value: number, min: number, max: number): number {
    const finiteValue = Number.isFinite(value) ? value : min;
    return Math.min(max, Math.max(min, Math.round(finiteValue)));
  }

  private downloadText(filename: string, content: string): void {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    this.downloadBlob(filename, blob, blob.type);
  }

  private downloadBlob(filename: string, blob: Blob, type = 'application/octet-stream'): void {
    const file = blob.type === type ? blob : new Blob([blob], { type });
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
  crc: number;
  offset: number;
}

function createZipArchive(files: GeneratedFile[]): Blob {
  const encoder = new TextEncoder();
  const entries: ZipEntry[] = [];
  const localParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const data = encoder.encode(file.content);
    const entry: ZipEntry = {
      name: file.name,
      data,
      crc: crc32(data),
      offset
    };
    const localHeader = createLocalFileHeader(entry, encoder);

    localParts.push(localHeader, data);
    offset += localHeader.length + data.length;
    entries.push(entry);
  }

  const centralParts = entries.map((entry) => createCentralDirectoryHeader(entry, encoder));
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const endRecord = createEndOfCentralDirectory(entries.length, centralSize, offset);
  const zipParts = [...localParts, ...centralParts, endRecord].map(toBlobPart);

  return new Blob(zipParts, { type: 'application/zip' });
}

function toBlobPart(part: Uint8Array): BlobPart {
  return part.buffer.slice(part.byteOffset, part.byteOffset + part.byteLength) as BlobPart;
}

function createLocalFileHeader(entry: ZipEntry, encoder: TextEncoder): Uint8Array {
  const filename = encoder.encode(entry.name);
  const header = new Uint8Array(30 + filename.length);
  const view = new DataView(header.buffer);

  view.setUint32(0, 0x04034b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 0x0800, true);
  view.setUint16(8, 0, true);
  view.setUint16(10, dosTime(), true);
  view.setUint16(12, dosDate(), true);
  view.setUint32(14, entry.crc, true);
  view.setUint32(18, entry.data.length, true);
  view.setUint32(22, entry.data.length, true);
  view.setUint16(26, filename.length, true);
  view.setUint16(28, 0, true);
  header.set(filename, 30);

  return header;
}

function createCentralDirectoryHeader(entry: ZipEntry, encoder: TextEncoder): Uint8Array {
  const filename = encoder.encode(entry.name);
  const header = new Uint8Array(46 + filename.length);
  const view = new DataView(header.buffer);

  view.setUint32(0, 0x02014b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 20, true);
  view.setUint16(8, 0x0800, true);
  view.setUint16(10, 0, true);
  view.setUint16(12, dosTime(), true);
  view.setUint16(14, dosDate(), true);
  view.setUint32(16, entry.crc, true);
  view.setUint32(20, entry.data.length, true);
  view.setUint32(24, entry.data.length, true);
  view.setUint16(28, filename.length, true);
  view.setUint16(30, 0, true);
  view.setUint16(32, 0, true);
  view.setUint16(34, 0, true);
  view.setUint16(36, 0, true);
  view.setUint32(38, 0, true);
  view.setUint32(42, entry.offset, true);
  header.set(filename, 46);

  return header;
}

function createEndOfCentralDirectory(entryCount: number, centralSize: number, centralOffset: number): Uint8Array {
  const header = new Uint8Array(22);
  const view = new DataView(header.buffer);

  view.setUint32(0, 0x06054b50, true);
  view.setUint16(4, 0, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, entryCount, true);
  view.setUint16(10, entryCount, true);
  view.setUint32(12, centralSize, true);
  view.setUint32(16, centralOffset, true);
  view.setUint16(20, 0, true);

  return header;
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = (crc >>> 8) ^ CRC32_TABLE[(crc ^ byte) & 0xff];
  }

  return (crc ^ 0xffffffff) >>> 0;
}

function buildCrc32Table(): Uint32Array {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let value = i;
    for (let bit = 0; bit < 8; bit++) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[i] = value >>> 0;
  }

  return table;
}

function dosTime(date = new Date()): number {
  return (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
}

function dosDate(date = new Date()): number {
  return ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
}

function safeFilename(value: string): string {
  const normalized = value
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

  return normalized || 'u8g2-ui';
}

const CRC32_TABLE = buildCrc32Table();
