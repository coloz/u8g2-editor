import {
  AfterViewInit,
  ApplicationRef,
  Component,
  ComponentRef,
  ElementRef,
  EnvironmentInjector,
  HostListener,
  NgZone,
  OnDestroy,
  ViewChild,
  ViewEncapsulation,
  computed,
  createComponent,
  effect,
  inject,
  signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Edge, Graph, Node as X6Node, Shape } from '@antv/x6';
import {
  U8g2PageNodeComponent,
  U8g2PageNodeData,
  canEmitWidgetClick
} from './components/u8g2-page-node/u8g2-page-node.component';
import {
  GeneratedFile,
  PaletteItem,
  U8G2_FONT_OPTIONS,
  U8G2_WIDGET_PALETTE,
  U8g2Page,
  U8g2PageAnchorSide,
  U8g2Project,
  U8g2Widget,
  U8g2WidgetType,
  createPage,
  createStarterProject,
  createWidgetFromPalette,
  migrateProject
} from './models/editor.model';
import { U8g2CodegenService } from './services/u8g2-codegen.service';

type WidgetDragMode = 'widget-move' | 'widget-resize';

interface WidgetDrag {
  mode: WidgetDragMode;
  pageId: string;
  widgetId: string;
  offsetX: number;
  offsetY: number;
  startX: number;
  startY: number;
  startW: number;
  startH: number;
}

interface LinkDrag {
  pageId: string;
  widgetId: string;
}

interface PageDrag {
  pageId: string;
  offsetX: number;
  offsetY: number;
}

interface Point {
  x: number;
  y: number;
}

interface PageConnection {
  sourcePage: U8g2Page;
  targetPage: U8g2Page;
  widget: U8g2Widget;
  targetAnchor?: U8g2PageAnchorSide;
}

interface PageTarget {
  pageId: string;
  anchor?: U8g2PageAnchorSide;
}

interface PageBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface RouteExit {
  side: U8g2PageAnchorSide;
  point: Point;
}

interface ConnectionRouteOptions {
  targetAnchor: U8g2PageAnchorSide;
  routeDepth: number;
  targetOffset: number;
}

const PAGE_SHAPE = 'u8g2-page';
const LINK_EDGE_KIND = 'u8g2-link';
const PREVIEW_EDGE_ID = 'u8g2-link-preview';
const PAGE_COORDINATE_LIMIT = 100000;
let pageShapeRegistered = false;
let pageShapeRenderer: ((cell: { id: string; getData: <T>() => T }) => HTMLElement) | null = null;

@Component({
  selector: 'app-root',
  imports: [FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  encapsulation: ViewEncapsulation.None
})
export class App implements AfterViewInit, OnDestroy {
  @ViewChild('x6Container') private x6Container?: ElementRef<HTMLDivElement>;

  private readonly codegen = inject(U8g2CodegenService);
  private readonly zone = inject(NgZone);
  private readonly appRef = inject(ApplicationRef);
  private readonly environmentInjector = inject(EnvironmentInjector);
  private graph?: Graph;
  private graphSyncQueued = false;
  private suppressNextGraphSync = false;
  private widgetDrag: WidgetDrag | null = null;
  private linkDrag: LinkDrag | null = null;
  private pageDrag: PageDrag | null = null;
  private previewEdge: Edge | null = null;
  private draggingPageId = '';
  private pageNodeRefs = new Map<string, ComponentRef<U8g2PageNodeComponent>>();
  private idSeed = 100;

  private readonly graphPointerDownListener = (event: PointerEvent) =>
    this.zone.run(() => this.onGraphPointerDown(event));
  private readonly graphMouseDownListener = (event: MouseEvent) => this.onGraphMouseDown(event);
  private readonly renderPageShape = (cell: {
    id: string;
    getData: <T>() => T;
  }): HTMLElement => this.renderPageNode(cell.id, cell.getData<U8g2PageNodeData>());

  readonly pageScale = 4;
  readonly pagePadding = 12;
  readonly pageHeaderHeight = 34;
  readonly routePadding = 22;
  readonly routeLaneSpacing = 30;
  private readonly anchorHitSlop = 8;

  readonly palette = U8G2_WIDGET_PALETTE;
  readonly fonts = U8G2_FONT_OPTIONS;
  readonly project = signal<U8g2Project>(createStarterProject());
  readonly selectedPageId = signal<string>('page-home');
  readonly selectedWidgetId = signal<string>('w-settings');
  readonly activeFileKey = signal<string>('sketch');
  readonly clipboardState = signal<string>('');
  readonly exportPanelOpen = signal<boolean>(false);
  readonly pagesCollapsed = signal<boolean>(false);
  readonly inspectorCollapsed = signal<boolean>(false);
  readonly graphZoom = signal<number>(1);

  readonly pages = computed(() => this.project().pages);
  readonly selectedPage = computed(
    () => this.pages().find((page) => page.id === this.selectedPageId()) ?? this.pages()[0] ?? null
  );
  readonly selectedWidgetRef = computed(() => {
    const widgetId = this.selectedWidgetId();
    if (!widgetId) {
      return null;
    }

    for (const page of this.pages()) {
      const widget = page.widgets.find((candidate) => candidate.id === widgetId);
      if (widget) {
        return { page, widget };
      }
    }

    return null;
  });
  readonly selectedWidget = computed(() => this.selectedWidgetRef()?.widget ?? null);
  readonly connections = computed<PageConnection[]>(() => {
    const pages = this.pages();
    return pages.flatMap((sourcePage) =>
      sourcePage.widgets.flatMap((widget) => {
        const targetId = widget.events.click?.targetPageId;
        const targetPage = targetId ? pages.find((page) => page.id === targetId) : null;
        return targetPage
          ? [{ sourcePage, targetPage, widget, targetAnchor: widget.events.click?.targetAnchor }]
          : [];
      })
    );
  });
  readonly generated = computed(() => this.codegen.generate(this.project()));
  readonly activeFile = computed(
    () =>
      this.generated().files.find((file) => file.key === this.activeFileKey()) ??
      this.generated().files[0]
  );
  readonly projectStats = computed(() => {
    const pages = this.pages();
    const widgets = pages.flatMap((page) => page.widgets);
    return {
      pages: pages.length,
      widgets: widgets.length,
      visible: widgets.filter((widget) => widget.visible).length,
      links: this.connections().length,
      pixels: this.project().width * this.project().height
    };
  });
  readonly zoomPercent = computed(() => Math.round(this.graphZoom() * 100));

  private readonly graphSyncEffect = effect(() => {
    this.project();
    this.selectedPageId();
    this.selectedWidgetId();
    this.queueGraphSync();
  });

  ngAfterViewInit(): void {
    const container = this.x6Container?.nativeElement;
    if (!container) {
      return;
    }

    pageShapeRenderer = this.renderPageShape;
    ensurePageShapeRegistered();

    this.zone.runOutsideAngular(() => {
      container.addEventListener('pointerdown', this.graphPointerDownListener, true);
      container.addEventListener('mousedown', this.graphMouseDownListener, true);

      this.graph = new Graph({
        container,
        autoResize: true,
        grid: {
          size: 20,
          visible: true,
          type: 'dot',
          args: [{ color: '#d6dde5', thickness: 1 }]
        },
        panning: {
          enabled: true,
          eventTypes: ['leftMouseDown', 'rightMouseDown']
        },
        mousewheel: {
          enabled: true,
          modifiers: null,
          minScale: 0.35,
          maxScale: 2.5,
          factor: 1.08,
          zoomAtMousePosition: true
        },
        scaling: {
          min: 0.35,
          max: 2.5
        },
        connecting: {
          allowBlank: false,
          allowLoop: false,
          router: {
            name: 'manhattan',
            args: {
              padding: this.routePadding
            }
          },
          connector: {
            name: 'rounded',
            args: {
              radius: 8
            }
          }
        },
        interacting: {
          edgeMovable: false,
          arrowheadMovable: false,
          vertexMovable: false,
          vertexAddable: false,
          vertexDeletable: false,
          nodeMovable: false,
          magnetConnectable: false
        }
      });

      this.bindGraphEvents();
    });

    this.syncGraph();
    requestAnimationFrame(() => this.graph?.centerContent({ padding: 80 }));
  }

  ngOnDestroy(): void {
    this.x6Container?.nativeElement.removeEventListener(
      'pointerdown',
      this.graphPointerDownListener,
      true
    );
    this.x6Container?.nativeElement.removeEventListener(
      'mousedown',
      this.graphMouseDownListener,
      true
    );
    if (pageShapeRenderer === this.renderPageShape) {
      pageShapeRenderer = null;
    }
    this.destroyPageNodeRefs();
    this.graph?.dispose();
    this.graph = undefined;
  }

  addPage(): void {
    const id = `page-${Date.now().toString(36)}-${this.idSeed++}`;
    this.project.update((project) => {
      const page = createPage(id, `Page ${project.pages.length + 1}`, project.pages.length);
      return {
        ...project,
        pages: [...project.pages, page]
      };
    });
    this.selectedPageId.set(id);
    this.selectedWidgetId.set('');
  }

  removeSelectedPage(): void {
    const pageId = this.selectedPageId();
    if (this.pages().length <= 1) {
      return;
    }

    this.project.update((project) => {
      const pages = project.pages.filter((page) => page.id !== pageId);
      return {
        ...project,
        pages: pages.map((page) => ({
          ...page,
          widgets: page.widgets.map((widget) =>
            widget.events.click?.targetPageId === pageId
              ? { ...widget, events: { ...widget.events, click: undefined } }
              : widget
          )
        }))
      };
    });
    this.selectedPageId.set(this.pages()[0]?.id ?? '');
    this.selectedWidgetId.set('');
  }

  addWidget(item: PaletteItem, point?: Point, pageId = this.selectedPageId()): void {
    const page = this.pages().find((candidate) => candidate.id === pageId);
    if (!page) {
      return;
    }

    const id = `w-${Date.now().toString(36)}-${this.idSeed++}`;
    const widget = this.normalizeWidget(
      createWidgetFromPalette(item, id, page.widgets.length, point),
      this.project()
    );

    this.project.update((project) => ({
      ...project,
      pages: project.pages.map((candidate) =>
        candidate.id === pageId
          ? { ...candidate, widgets: [...candidate.widgets, widget] }
          : candidate
      )
    }));
    this.selectWidget(pageId, widget.id);
  }

  selectPage(pageId: string): void {
    this.selectedPageId.set(pageId);
    const selected = this.selectedWidgetRef();
    if (!selected || selected.page.id !== pageId) {
      this.selectedWidgetId.set('');
    }
  }

  selectWidget(pageId: string, widgetId: string): void {
    this.selectedPageId.set(pageId);
    this.selectedWidgetId.set(widgetId);
  }

  clearSelection(): void {
    this.selectedWidgetId.set('');
  }

  canEmitClick(widget: U8g2Widget): boolean {
    return canEmitWidgetClick(widget);
  }

  removeSelectedWidget(): void {
    const selected = this.selectedWidgetRef();
    if (!selected) {
      return;
    }

    this.project.update((project) => ({
      ...project,
      pages: project.pages.map((page) =>
        page.id === selected.page.id
          ? { ...page, widgets: page.widgets.filter((widget) => widget.id !== selected.widget.id) }
          : page
      )
    }));
    this.selectedWidgetId.set('');
  }

  duplicateSelectedWidget(): void {
    const selected = this.selectedWidgetRef();
    if (!selected) {
      return;
    }

    const clone = this.normalizeWidget(
      {
        ...selected.widget,
        id: `w-${Date.now().toString(36)}-${this.idSeed++}`,
        name: `${selected.widget.name}_copy`,
        x: selected.widget.x + 4,
        y: selected.widget.y + 4,
        events: structuredClone(selected.widget.events)
      },
      this.project()
    );

    this.project.update((project) => ({
      ...project,
      pages: project.pages.map((page) =>
        page.id === selected.page.id ? { ...page, widgets: [...page.widgets, clone] } : page
      )
    }));
    this.selectWidget(selected.page.id, clone.id);
  }

  moveLayer(pageId: string, widgetId: string, direction: -1 | 1): void {
    this.project.update((project) => ({
      ...project,
      pages: project.pages.map((page) => {
        if (page.id !== pageId) {
          return page;
        }

        const index = page.widgets.findIndex((widget) => widget.id === widgetId);
        const nextIndex = index + direction;
        if (index < 0 || nextIndex < 0 || nextIndex >= page.widgets.length) {
          return page;
        }

        const widgets = [...page.widgets];
        const [widget] = widgets.splice(index, 1);
        widgets.splice(nextIndex, 0, widget);
        return { ...page, widgets };
      })
    }));
  }

  resetDemo(): void {
    this.project.set(createStarterProject());
    this.selectedPageId.set('page-home');
    this.selectedWidgetId.set('w-settings');
    this.activeFileKey.set('sketch');
    requestAnimationFrame(() => this.graph?.centerContent({ padding: 80 }));
  }

  updateProjectField(field: 'name' | 'width' | 'height', value: string | number): void {
    this.project.update((project) => {
      const next: U8g2Project = {
        ...project,
        [field]: field === 'name' ? String(value) : Number(value)
      };
      next.width = this.clampNumber(next.width, 32, 256);
      next.height = this.clampNumber(next.height, 16, 128);
      next.pages = next.pages.map((page) => ({
        ...page,
        widgets: page.widgets.map((widget) => this.normalizeWidget(widget, next))
      }));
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
      next.pages = next.pages.map((page) => ({
        ...page,
        widgets: page.widgets.map((widget) => this.normalizeWidget(widget, next))
      }));
      return next;
    });
  }

  updatePageField(field: keyof Pick<U8g2Page, 'name' | 'x' | 'y'>, value: string | number): void {
    const pageId = this.selectedPageId();
    this.updatePageById(pageId, {
      [field]: field === 'name' ? String(value) : this.normalizePageCoordinate(Number(value))
    });
  }

  updateWidgetField(field: keyof U8g2Widget, value: string | number | boolean): void {
    const selected = this.selectedWidgetRef();
    if (!selected) {
      return;
    }

    this.updateWidgetById(selected.page.id, selected.widget.id, { [field]: value });
  }

  setClickTarget(widget: U8g2Widget, targetPageId: string): void {
    this.updateWidgetEvents(widget.id, {
      click: targetPageId
        ? {
            type: 'gotoPage',
            targetPageId,
            targetAnchor: widget.events.click?.targetAnchor
          }
        : undefined
    });
  }

  clearClickTarget(widget: U8g2Widget): void {
    this.updateWidgetEvents(widget.id, { click: undefined });
  }

  onPaletteDragStart(event: DragEvent, item: PaletteItem): void {
    event.dataTransfer?.setData('application/u8g2-widget', item.type);
    event.dataTransfer?.setData('text/plain', item.type);
  }

  onGraphDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  onGraphDrop(event: DragEvent): void {
    event.preventDefault();
    const type = event.dataTransfer?.getData('application/u8g2-widget') as U8g2WidgetType;
    const item = this.palette.find((paletteItem) => paletteItem.type === type);
    if (!item) {
      return;
    }

    const pageId = this.pageTargetAtClientPoint(event.clientX, event.clientY).pageId || this.selectedPageId();
    const point = this.pagePoint(event, pageId) ?? {
      x: Math.round(this.project().width / 2),
      y: Math.round(this.project().height / 2)
    };
    this.addWidget(item, point, pageId);
  }

  setActiveFile(key: string): void {
    this.activeFileKey.set(key);
  }

  toggleExportPanel(): void {
    this.exportPanelOpen.update((open) => !open);
  }

  togglePagesCollapsed(): void {
    this.pagesCollapsed.update((collapsed) => !collapsed);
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
        const next = this.normalizeProject(migrateProject(JSON.parse(String(reader.result))));
        this.project.set(next);
        this.selectedPageId.set(next.pages[0]?.id ?? '');
        this.selectedWidgetId.set(next.pages[0]?.widgets[0]?.id ?? '');
      } catch {
        this.clipboardState.set('导入失败');
        window.setTimeout(() => this.clipboardState.set(''), 1600);
      } finally {
        input.value = '';
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  @HostListener('document:pointermove', ['$event'])
  onPointerMove(event: PointerEvent): void {
    if (this.linkDrag) {
      this.previewEdge?.setTarget(this.previewLinkTargetPoint(event));
      return;
    }

    if (!this.widgetDrag) {
      if (this.pageDrag) {
        this.movePageDrag(event);
      }
      return;
    }

    const drag = this.widgetDrag;
    const point = this.pagePoint(event, drag.pageId);
    if (!point) {
      return;
    }

    if (drag.mode === 'widget-move') {
      this.updateWidgetById(
        drag.pageId,
        drag.widgetId,
        {
          x: point.x - drag.offsetX,
          y: point.y - drag.offsetY
        },
        { fromGraph: true }
      );
      return;
    }

    this.updateWidgetById(
      drag.pageId,
      drag.widgetId,
      {
        w: drag.startW + point.x - drag.startX,
        h: drag.startH + point.y - drag.startY
      },
      { fromGraph: true }
    );
  }

  @HostListener('document:pointerup', ['$event'])
  onPointerUp(event: PointerEvent): void {
    if (this.linkDrag) {
      const target = this.pageTargetAtClientPoint(event.clientX, event.clientY);
      if (target.pageId && target.pageId !== this.linkDrag.pageId) {
        this.updateWidgetEvents(this.linkDrag.widgetId, {
          click: {
            type: 'gotoPage',
            targetPageId: target.pageId,
            targetAnchor: target.anchor
          }
        });
      }
      this.stopLinkDrag();
    }

    this.widgetDrag = null;

    if (this.pageDrag) {
      const node = this.graphNode(this.pageDrag.pageId);
      if (node) {
        this.finishPageDrag(node);
      } else {
        this.pageDrag = null;
        this.draggingPageId = '';
      }
    }
  }

  pageCardWidth(): number {
    return this.project().width * this.pageScale + this.pagePadding * 2;
  }

  pageCardHeight(): number {
    return this.project().height * this.pageScale + this.pagePadding + this.pageHeaderHeight;
  }

  private bindGraphEvents(): void {
    const graph = this.graph;
    if (!graph) {
      return;
    }

    graph.on('blank:click', () => {
      this.zone.run(() => this.clearSelection());
    });

    graph.on('scale', ({ sx }: { sx: number }) => {
      this.zone.run(() => this.graphZoom.set(Math.round(sx * 100) / 100));
    });
  }

  private onGraphPointerDown(event: PointerEvent): void {
    const target = event.target as Element | null;
    if (!target) {
      return;
    }

    const port = target.closest('.event-port');
    if (port) {
      this.stopGraphEvent(event);
      const pageId = port.getAttribute('data-page-id') ?? '';
      const widgetId = port.getAttribute('data-widget-id') ?? '';
      this.startLinkDrag(pageId, widgetId);
      return;
    }

    const resizeHandle = target.closest('.resize-handle');
    if (resizeHandle) {
      this.stopGraphEvent(event);
      this.startWidgetResize(
        event,
        resizeHandle.getAttribute('data-page-id') ?? '',
        resizeHandle.getAttribute('data-widget-id') ?? ''
      );
      return;
    }

    const widgetElement = target.closest('.x6-widget');
    if (widgetElement) {
      this.stopGraphEvent(event);
      this.startWidgetMove(
        event,
        widgetElement.getAttribute('data-page-id') ?? '',
        widgetElement.getAttribute('data-widget-id') ?? ''
      );
      return;
    }

    const pageAnchor = target.closest('.page-anchor');
    if (pageAnchor) {
      this.stopGraphEvent(event);
      this.selectPage(pageAnchor.getAttribute('data-page-id') ?? '');
      return;
    }

    const screen = target.closest('.x6-page-screen');
    if (screen) {
      this.stopGraphEvent(event);
      const pageId = screen.getAttribute('data-page-screen-id') ?? '';
      this.selectPage(pageId);
      this.clearSelection();
      this.startPageMove(event, pageId);
      return;
    }

    const pageCard = target.closest('.x6-page-card');
    if (pageCard) {
      this.stopGraphEvent(event);
      this.startPageMove(event, pageCard.getAttribute('data-page-id') ?? '');
    }
  }

  private onGraphMouseDown(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (!target || !this.usesCustomGraphInteraction(target)) {
      return;
    }

    this.stopGraphEvent(event);
  }

  private usesCustomGraphInteraction(target: Element): boolean {
    return Boolean(
      target.closest(
        '.event-port, .resize-handle, .x6-widget, .page-anchor, .x6-page-screen, .x6-page-card'
      )
    );
  }

  private stopGraphEvent(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  }

  private startWidgetMove(event: PointerEvent, pageId: string, widgetId: string): void {
    const page = this.pages().find((candidate) => candidate.id === pageId);
    const widget = page?.widgets.find((candidate) => candidate.id === widgetId);
    if (!page || !widget) {
      return;
    }

    this.selectWidget(page.id, widget.id);
    if (widget.locked) {
      return;
    }

    const point = this.pagePoint(event, page.id);
    if (!point) {
      return;
    }

    this.widgetDrag = {
      mode: 'widget-move',
      pageId: page.id,
      widgetId: widget.id,
      offsetX: point.x - widget.x,
      offsetY: point.y - widget.y,
      startX: point.x,
      startY: point.y,
      startW: widget.w,
      startH: widget.h
    };
  }

  private startWidgetResize(event: PointerEvent, pageId: string, widgetId: string): void {
    const page = this.pages().find((candidate) => candidate.id === pageId);
    const widget = page?.widgets.find((candidate) => candidate.id === widgetId);
    if (!page || !widget || widget.locked) {
      return;
    }

    this.selectWidget(page.id, widget.id);
    const point = this.pagePoint(event, page.id);
    if (!point) {
      return;
    }

    this.widgetDrag = {
      mode: 'widget-resize',
      pageId: page.id,
      widgetId: widget.id,
      offsetX: 0,
      offsetY: 0,
      startX: point.x,
      startY: point.y,
      startW: widget.w,
      startH: widget.h
    };
  }

  private startLinkDrag(pageId: string, widgetId: string): void {
    const page = this.pages().find((candidate) => candidate.id === pageId);
    const widget = page?.widgets.find((candidate) => candidate.id === widgetId);
    if (!page || !widget || !this.canEmitClick(widget)) {
      return;
    }

    this.selectWidget(page.id, widget.id);
    this.stopLinkDrag();
    this.linkDrag = { pageId: page.id, widgetId: widget.id };

    const start = this.eventPortPoint(page, widget);
    this.previewEdge = this.graph?.addEdge({
      id: PREVIEW_EDGE_ID,
      source: start,
      target: start,
      zIndex: 20000,
      data: { kind: LINK_EDGE_KIND, preview: true },
      router: {
        name: 'normal'
      },
      connector: {
        name: 'rounded',
        args: { radius: 8 }
      },
      attrs: {
        line: {
          connection: true,
          stroke: '#2388ff',
          strokeWidth: 2.5,
          strokeDasharray: '7 5',
          sourceMarker: null,
          targetMarker: {
            name: 'block',
            width: 8,
            height: 6
          }
        }
      }
    }) ?? null;
  }

  private startPageMove(event: PointerEvent, pageId: string): void {
    const node = this.graphNode(pageId);
    if (!node) {
      return;
    }

    const pointer = this.graphPoint(event);
    const position = node.position();
    this.pageDrag = {
      pageId,
      offsetX: pointer.x - position.x,
      offsetY: pointer.y - position.y
    };
    this.draggingPageId = pageId;
    this.selectPage(pageId);
  }

  private movePageDrag(event: PointerEvent): void {
    const drag = this.pageDrag;
    if (!drag) {
      return;
    }

    const node = this.graphNode(drag.pageId);
    if (!node) {
      return;
    }

    const pointer = this.graphPoint(event);
    node.position(pointer.x - drag.offsetX, pointer.y - drag.offsetY);
    this.syncEdges();
  }

  private stopLinkDrag(): void {
    if (this.previewEdge) {
      this.graph?.removeCells([this.previewEdge]);
    }
    this.previewEdge = null;
    this.linkDrag = null;
  }

  private queueGraphSync(): void {
    if (this.suppressNextGraphSync) {
      this.suppressNextGraphSync = false;
      return;
    }

    if (this.graphSyncQueued) {
      return;
    }

    this.graphSyncQueued = true;
    queueMicrotask(() => {
      this.graphSyncQueued = false;
      this.syncGraph();
    });
  }

  private syncGraph(): void {
    const graph = this.graph;
    if (!graph) {
      return;
    }

    const pages = this.pages();
    const pageIds = new Set(pages.map((page) => page.id));

    for (const node of graph.getNodes()) {
      if (!pageIds.has(node.id)) {
        this.destroyPageNodeRef(node.id);
        graph.removeCells([node]);
      }
    }

    for (const page of pages) {
      const existing = this.graphNode(page.id);
      const data = this.pageNodeData(page);
      if (existing) {
        const isDraggingPage = page.id === this.draggingPageId;
        if (!isDraggingPage) {
          existing.position(page.x, page.y, { silent: true });
          existing.resize(this.pageCardWidth(), this.pageCardHeight(), { silent: true });
          existing.setData(data, { overwrite: true });
        }
        existing.setZIndex(page.id === this.selectedPageId() ? 20 : 10, { silent: true });
      } else {
        graph.addNode({
          id: page.id,
          shape: PAGE_SHAPE,
          x: page.x,
          y: page.y,
          width: this.pageCardWidth(),
          height: this.pageCardHeight(),
          zIndex: page.id === this.selectedPageId() ? 20 : 10,
          data
        });
      }
    }

    this.syncEdges();
  }

  private syncEdges(): void {
    const graph = this.graph;
    if (!graph) {
      return;
    }

    const connections = this.connections();
    const desiredEdges = new Map(
      connections.map((connection) => {
        const metadata = this.connectionEdgeMetadata(
          connection,
          this.connectionRouteOptions(connection, connections)
        );
        return [metadata.id, metadata] as const;
      })
    );
    const currentLinkEdges = graph
      .getEdges()
      .filter((edge) => edge.id !== PREVIEW_EDGE_ID && this.isLinkEdge(edge));
    const retainedIds = new Set<string>();

    for (const edge of currentLinkEdges) {
      if (!desiredEdges.has(edge.id) || retainedIds.has(edge.id)) {
        graph.removeCells([edge]);
        continue;
      }

      retainedIds.add(edge.id);
    }

    for (const [edgeId, metadata] of desiredEdges) {
      const edge = graph
        .getEdges()
        .find((candidate) => candidate.id === edgeId && this.isLinkEdge(candidate));

      if (edge) {
        this.updateLinkEdge(edge, metadata);
      } else {
        graph.addEdge(metadata);
      }
    }

    this.previewEdge?.setZIndex(20000, { silent: true });
  }

  private isLinkEdge(edge: Edge): boolean {
    return edge.getData<{ kind?: string }>()?.kind === LINK_EDGE_KIND || edge.id.startsWith('edge-');
  }

  private updateLinkEdge(edge: Edge, metadata: ReturnType<App['connectionEdgeMetadata']>): void {
    edge.setSource(metadata.source);
    edge.setTarget(metadata.target);
    edge.setVertices(metadata.vertices);
    edge.setRouter(metadata.router);
    edge.setConnector(metadata.connector);
    edge.setAttrs(metadata.attrs, { overwrite: true });
    edge.setData(metadata.data, { overwrite: true });
    edge.setZIndex(metadata.zIndex, { silent: true });
    this.refreshLinkEdgeView(edge);
  }

  private refreshLinkEdgeView(edge: Edge): void {
    const graph = this.graph;
    const view = graph?.findViewByCell(edge);
    if (!graph || !view) {
      return;
    }

    const edgeView = view as {
      update?: () => void;
      getFlag?: (actions: string | string[]) => number;
    };
    edgeView.update?.();

    if (edgeView.getFlag && 'renderer' in graph) {
      const renderer = graph.renderer as {
        requestViewUpdate?: (cellView: unknown, flag: number) => void;
      };
      renderer.requestViewUpdate?.(view, edgeView.getFlag('update'));
    }
  }

  private connectionRouteOptions(
    connection: PageConnection,
    connections: PageConnection[]
  ): ConnectionRouteOptions {
    const start = this.eventPortPoint(connection.sourcePage, connection.widget);
    const targetAnchor =
      connection.targetAnchor ?? this.pageAnchorSideClosestTo(connection.targetPage, start);
    const targetPeers = connections.filter((candidate) => {
      const candidateStart = this.eventPortPoint(candidate.sourcePage, candidate.widget);
      const candidateTargetAnchor =
        candidate.targetAnchor ?? this.pageAnchorSideClosestTo(candidate.targetPage, candidateStart);
      return (
        candidate.targetPage.id === connection.targetPage.id &&
        candidateTargetAnchor === targetAnchor
      );
    });

    return {
      targetAnchor,
      routeDepth: this.connectionLaneDepth(connection, connections),
      targetOffset: this.centeredConnectionOffset(connection, targetPeers)
    };
  }

  private connectionLaneDepth(connection: PageConnection, connections: PageConnection[]): number {
    const ordered = this.orderConnections(connections);
    const index = Math.max(0, ordered.findIndex((candidate) => this.sameConnection(candidate, connection)));
    return index * this.routeLaneSpacing;
  }

  private centeredConnectionOffset(connection: PageConnection, peers: PageConnection[]): number {
    if (peers.length <= 1) {
      return 0;
    }

    const ordered = this.orderConnections(peers);
    const index = ordered.findIndex((candidate) => this.sameConnection(candidate, connection));
    return Math.round((index - (ordered.length - 1) / 2) * this.routeLaneSpacing);
  }

  private orderConnections(connections: PageConnection[]): PageConnection[] {
    return [...connections].sort((a, b) =>
      this.connectionEdgeId(a).localeCompare(this.connectionEdgeId(b))
    );
  }

  private sameConnection(a: PageConnection, b: PageConnection): boolean {
    return a.sourcePage.id === b.sourcePage.id && a.widget.id === b.widget.id;
  }

  private connectionEdgeId(connection: PageConnection): string {
    return `edge-${connection.sourcePage.id}-${connection.widget.id}`;
  }

  private connectionEdgeMetadata(connection: PageConnection, route: ConnectionRouteOptions) {
    const start = this.eventPortPoint(connection.sourcePage, connection.widget);
    const end = this.pageAnchorPoint(
      connection.targetPage,
      start,
      route.targetAnchor,
      route.targetOffset
    );

    return {
      id: this.connectionEdgeId(connection),
      source: start,
      target: end,
      vertices: this.linkRouteVertices(
        connection.sourcePage,
        start,
        end,
        route.targetAnchor,
        route.routeDepth
      ),
      zIndex: 10000,
      data: {
        kind: LINK_EDGE_KIND,
        sourcePageId: connection.sourcePage.id,
        widgetId: connection.widget.id,
        targetPageId: connection.targetPage.id,
        targetAnchor: route.targetAnchor
      },
      router: {
        name: 'normal'
      },
      connector: {
        name: 'rounded',
        args: { radius: 8 }
      },
      attrs: {
        line: {
          connection: true,
          stroke: '#2388ff',
          strokeWidth: 2.4,
          sourceMarker: null,
          targetMarker: {
            name: 'block',
            width: 8,
            height: 6
          }
        }
      }
    };
  }

  private pageNodeData(page: U8g2Page): U8g2PageNodeData {
    return {
      page,
      projectWidth: this.project().width,
      projectHeight: this.project().height,
      pageScale: this.pageScale,
      pagePadding: this.pagePadding,
      pageHeaderHeight: this.pageHeaderHeight,
      selectedPageId: this.selectedPageId(),
      selectedWidgetId: this.selectedWidgetId()
    };
  }

  private finishPageDrag(node: X6Node): void {
    const position = node.position();
    const x = this.normalizePageCoordinate(position.x);
    const y = this.normalizePageCoordinate(position.y);
    node.position(x, y);
    this.pageDrag = null;
    this.draggingPageId = '';
    this.updatePageById(
      node.id,
      {
        x,
        y
      },
      { fromGraph: true }
    );
    this.syncEdges();
  }

  private renderPageNode(cellId: string, data: U8g2PageNodeData): HTMLElement {
    let componentRef = this.pageNodeRefs.get(cellId);
    if (!componentRef) {
      const hostElement = document.createElement('div');
      hostElement.className = 'u8g2-page-node-host';
      componentRef = createComponent(U8g2PageNodeComponent, {
        environmentInjector: this.environmentInjector,
        hostElement
      });
      this.appRef.attachView(componentRef.hostView);
      this.pageNodeRefs.set(cellId, componentRef);
    }

    componentRef.setInput('data', data);
    componentRef.changeDetectorRef.detectChanges();
    return componentRef.location.nativeElement as HTMLElement;
  }

  private destroyPageNodeRef(cellId: string): void {
    const componentRef = this.pageNodeRefs.get(cellId);
    if (!componentRef) {
      return;
    }

    this.appRef.detachView(componentRef.hostView);
    componentRef.destroy();
    this.pageNodeRefs.delete(cellId);
  }

  private destroyPageNodeRefs(): void {
    for (const cellId of Array.from(this.pageNodeRefs.keys())) {
      this.destroyPageNodeRef(cellId);
    }
  }

  private updateWidgetEvents(widgetId: string, patch: U8g2Widget['events']): void {
    this.project.update((project) => ({
      ...project,
      pages: project.pages.map((page) => ({
        ...page,
        widgets: page.widgets.map((widget) =>
          widget.id === widgetId
            ? {
                ...widget,
                events: {
                  ...widget.events,
                  ...patch
                }
              }
            : widget
        )
      }))
    }));
  }

  private updatePageById(
    pageId: string,
    patch: Partial<U8g2Page>,
    options: { fromGraph?: boolean } = {}
  ): void {
    if (options.fromGraph) {
      this.suppressNextGraphSync = true;
    }

    this.project.update((project) => ({
      ...project,
      pages: project.pages.map((page) =>
        page.id === pageId
          ? {
              ...page,
              ...patch,
              x: this.normalizePageCoordinate(Number(patch.x ?? page.x)),
              y: this.normalizePageCoordinate(Number(patch.y ?? page.y))
            }
          : page
      )
    }));

    if (options.fromGraph) {
      this.refreshPageNode(pageId);
    }
  }

  private updateWidgetById(
    pageId: string,
    widgetId: string,
    patch: Partial<U8g2Widget>,
    options: { fromGraph?: boolean } = {}
  ): void {
    if (options.fromGraph) {
      this.suppressNextGraphSync = true;
    }

    this.project.update((project) => ({
      ...project,
      pages: project.pages.map((page) =>
        page.id === pageId
          ? {
              ...page,
              widgets: page.widgets.map((widget) =>
                widget.id === widgetId
                  ? this.normalizeWidget({ ...widget, ...patch }, project)
                  : widget
              )
            }
          : page
      )
    }));

    if (options.fromGraph) {
      this.refreshPageNode(pageId);
      this.syncEdges();
    }
  }

  private refreshPageNode(pageId: string): void {
    const page = this.pages().find((candidate) => candidate.id === pageId);
    const node = this.graphNode(pageId);
    if (!page || !node) {
      return;
    }

    node.setData(this.pageNodeData(page), { overwrite: true });
  }

  private normalizeProject(project: U8g2Project): U8g2Project {
    const next: U8g2Project = {
      ...project,
      width: this.clampNumber(project.width, 32, 256),
      height: this.clampNumber(project.height, 16, 128),
      pages: project.pages.length > 0 ? project.pages : createStarterProject().pages
    };
    next.pages = next.pages.map((page) => ({
      ...page,
      x: this.normalizePageCoordinate(Number(page.x)),
      y: this.normalizePageCoordinate(Number(page.y)),
      widgets: page.widgets.map((widget) => this.normalizeWidget(widget, next))
    }));
    return next;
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
      step: this.clampNumber(Number(widget.step), 1, 32767),
      text: String(widget.text ?? ''),
      font: String(widget.font || 'u8g2_font_6x10_tf'),
      checked: Boolean(widget.checked),
      visible: Boolean(widget.visible),
      locked: Boolean(widget.locked),
      events: widget.events ?? {}
    };
  }

  private pagePoint(event: Pick<MouseEvent, 'clientX' | 'clientY'>, pageId: string): Point | null {
    const svg = this.x6Container?.nativeElement.querySelector<SVGSVGElement>(
      `svg[data-page-screen-id="${cssEscape(pageId)}"]`
    );
    if (!svg) {
      return null;
    }

    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }

    return {
      x: ((event.clientX - rect.left) / rect.width) * this.project().width,
      y: ((event.clientY - rect.top) / rect.height) * this.project().height
    };
  }

  private graphPoint(event: Pick<MouseEvent, 'clientX' | 'clientY'>): Point {
    const point = this.graph?.clientToLocal(event.clientX, event.clientY);
    return {
      x: point?.x ?? event.clientX,
      y: point?.y ?? event.clientY
    };
  }

  private previewLinkTargetPoint(event: PointerEvent): Point {
    const link = this.linkDrag;
    if (!link) {
      return this.graphPoint(event);
    }

    const target = this.pageTargetAtClientPoint(event.clientX, event.clientY);
    const sourcePage = this.pages().find((page) => page.id === link.pageId);
    const sourceWidget = sourcePage?.widgets.find((widget) => widget.id === link.widgetId);
    const targetPage = this.pages().find((page) => page.id === target.pageId);

    if (!sourcePage || !sourceWidget || !targetPage || targetPage.id === sourcePage.id) {
      return this.graphPoint(event);
    }

    return this.pageAnchorPoint(targetPage, this.eventPortPoint(sourcePage, sourceWidget), target.anchor);
  }

  private pageTargetAtClientPoint(clientX: number, clientY: number): PageTarget {
    const domTarget = this.pageTargetFromElements(document.elementsFromPoint(clientX, clientY));
    if (domTarget.pageId) {
      return domTarget;
    }

    const anchorTarget = this.pageTargetFromAnchorBounds(clientX, clientY);
    if (anchorTarget.pageId) {
      return anchorTarget;
    }

    const pageTarget = this.pageTargetFromPageBounds(clientX, clientY);
    if (pageTarget.pageId) {
      return pageTarget;
    }

    const local = this.graph?.clientToLocal(clientX, clientY);
    if (!local) {
      return { pageId: '' };
    }

    const pageId =
      this.graph
        ?.getNodesFromPoint(local.x, local.y)
        .find((node) => this.pages().some((page) => page.id === node.id))?.id ?? '';

    return { pageId };
  }

  private pageTargetFromElements(elements: Element[]): PageTarget {
    for (const element of elements) {
      const anchorElement = element.closest?.('.page-anchor');
      const anchorPageId = anchorElement?.getAttribute('data-page-id');
      if (anchorPageId) {
        return {
          pageId: anchorPageId,
          anchor: this.normalizeAnchorSide(anchorElement?.getAttribute('data-anchor-side'))
        };
      }
    }

    for (const element of elements) {
      const pageElement = element.closest?.('.x6-page-card');
      const domPageId = pageElement?.getAttribute('data-page-id');
      if (domPageId) {
        return { pageId: domPageId };
      }
    }

    return { pageId: '' };
  }

  private pageTargetFromAnchorBounds(clientX: number, clientY: number): PageTarget {
    const container = this.x6Container?.nativeElement;
    if (!container) {
      return { pageId: '' };
    }

    let bestTarget: { target: PageTarget; distance: number } | null = null;
    for (const anchor of Array.from(container.querySelectorAll<HTMLElement>('.page-anchor'))) {
      const pageId = anchor.getAttribute('data-page-id') ?? '';
      if (!pageId) {
        continue;
      }

      const rect = anchor.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        continue;
      }

      const slop = this.anchorHitSlop;
      const inside =
        clientX >= rect.left - slop &&
        clientX <= rect.right + slop &&
        clientY >= rect.top - slop &&
        clientY <= rect.bottom + slop;
      if (!inside) {
        continue;
      }

      const distance = this.distanceSquared(
        { x: clientX, y: clientY },
        { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      );
      if (!bestTarget || distance < bestTarget.distance) {
        bestTarget = {
          target: {
            pageId,
            anchor: this.normalizeAnchorSide(anchor.getAttribute('data-anchor-side'))
          },
          distance
        };
      }
    }

    return bestTarget?.target ?? { pageId: '' };
  }

  private pageTargetFromPageBounds(clientX: number, clientY: number): PageTarget {
    const container = this.x6Container?.nativeElement;
    if (!container) {
      return { pageId: '' };
    }

    const cards = Array.from(container.querySelectorAll<HTMLElement>('.x6-page-card')).reverse();
    for (const card of cards) {
      const pageId = card.getAttribute('data-page-id') ?? '';
      const rect = card.getBoundingClientRect();
      if (
        pageId &&
        rect.width > 0 &&
        rect.height > 0 &&
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        return { pageId };
      }
    }

    return { pageId: '' };
  }

  private eventPortPoint(page: U8g2Page, widget: U8g2Widget): Point {
    const position = this.pageVisualPosition(page);
    return {
      x: position.x + this.pagePadding + (widget.x + widget.w + 2) * this.pageScale,
      y:
        position.y +
        this.pageHeaderHeight +
        this.pagePadding +
        (widget.y + widget.h / 2) * this.pageScale
    };
  }

  private linkRouteVertices(
    sourcePage: U8g2Page,
    source: Point,
    target: Point,
    targetSide: U8g2PageAnchorSide,
    routeDepth: number
  ): Point[] {
    const sourceBounds = this.pageBounds(sourcePage);
    const sourceExit = this.sourcePageExitPoint(sourcePage, source, routeDepth);
    const targetApproach = this.targetAnchorApproachPoint(target, targetSide, routeDepth);

    return this.compactRouteVertices([
      sourceExit.point,
      ...this.sourceOuterRoute(sourceExit, targetApproach, sourceBounds, routeDepth),
      targetApproach
    ]);
  }

  private sourcePageExitPoint(page: U8g2Page, source: Point, routeDepth: number): RouteExit {
    const bounds = this.pageBounds(page);
    const distance = this.routeDistance(routeDepth);
    const candidates: RouteExit[] = [
      { side: 'right', point: { x: bounds.right + distance, y: source.y } },
      { side: 'bottom', point: { x: source.x, y: bounds.bottom + distance } },
      { side: 'top', point: { x: source.x, y: bounds.top - distance } },
      { side: 'left', point: { x: bounds.left - distance, y: source.y } }
    ];

    return candidates.reduce((closest, candidate) =>
      this.distanceSquared(source, candidate.point) < this.distanceSquared(source, closest.point)
        ? candidate
        : closest
    );
  }

  private targetAnchorApproachPoint(
    target: Point,
    side: U8g2PageAnchorSide,
    routeDepth: number
  ): Point {
    const distance = this.routeDistance(routeDepth);
    switch (side) {
      case 'top':
        return { x: target.x, y: target.y - distance };
      case 'right':
        return { x: target.x + distance, y: target.y };
      case 'bottom':
        return { x: target.x, y: target.y + distance };
      case 'left':
      default:
        return { x: target.x - distance, y: target.y };
    }
  }

  private sourceOuterRoute(
    sourceExit: RouteExit,
    targetApproach: Point,
    sourceBounds: PageBounds,
    routeDepth: number
  ): Point[] {
    if (sourceExit.side === 'left' || sourceExit.side === 'right') {
      const laneY = this.verticalOuterLane(sourceBounds, sourceExit.point.y, targetApproach.y, routeDepth);
      return [
        { x: sourceExit.point.x, y: laneY },
        { x: targetApproach.x, y: laneY }
      ];
    }

    const laneX = this.horizontalOuterLane(
      sourceBounds,
      sourceExit.point.x,
      targetApproach.x,
      routeDepth
    );
    return [
      { x: laneX, y: sourceExit.point.y },
      { x: laneX, y: targetApproach.y }
    ];
  }

  private verticalOuterLane(
    bounds: PageBounds,
    sourceY: number,
    targetY: number,
    routeDepth: number
  ): number {
    const distance = this.routeDistance(routeDepth);
    const topLane = bounds.top - distance;
    const bottomLane = bounds.bottom + distance;
    const topCost = Math.abs(sourceY - topLane) + Math.abs(targetY - topLane);
    const bottomCost = Math.abs(sourceY - bottomLane) + Math.abs(targetY - bottomLane);
    return bottomCost <= topCost ? bottomLane : topLane;
  }

  private horizontalOuterLane(
    bounds: PageBounds,
    sourceX: number,
    targetX: number,
    routeDepth: number
  ): number {
    const distance = this.routeDistance(routeDepth);
    const leftLane = bounds.left - distance;
    const rightLane = bounds.right + distance;
    const leftCost = Math.abs(sourceX - leftLane) + Math.abs(targetX - leftLane);
    const rightCost = Math.abs(sourceX - rightLane) + Math.abs(targetX - rightLane);
    return rightCost <= leftCost ? rightLane : leftLane;
  }

  private routeDistance(routeDepth: number): number {
    return this.routePadding + routeDepth;
  }

  private compactRouteVertices(vertices: Point[]): Point[] {
    const rounded = vertices.map((point) => ({
      x: Math.round(point.x),
      y: Math.round(point.y)
    }));
    const deduped = rounded.filter((point, index) => {
      const previous = rounded[index - 1];
      return !previous || previous.x !== point.x || previous.y !== point.y;
    });

    return deduped.filter((point, index) => {
      const previous = deduped[index - 1];
      const next = deduped[index + 1];
      if (!previous || !next) {
        return true;
      }

      return !(
        (previous.x === point.x && point.x === next.x) ||
        (previous.y === point.y && point.y === next.y)
      );
    });
  }

  private pageAnchorPoint(
    page: U8g2Page,
    from: Point,
    side?: U8g2PageAnchorSide,
    sideOffset = 0
  ): Point {
    if (side) {
      return this.pageAnchorPointForSide(page, side, sideOffset);
    }

    const anchors = this.pageAnchorPoints(page);
    return anchors[this.pageAnchorSideClosestTo(page, from)];
  }

  private pageAnchorSideClosestTo(page: U8g2Page, from: Point): U8g2PageAnchorSide {
    const anchors = this.pageAnchorPoints(page);
    const candidates = [
      'top',
      'right',
      'bottom',
      'left'
    ] as const;

    return candidates.reduce((closest, candidate) =>
      this.distanceSquared(from, anchors[candidate]) < this.distanceSquared(from, anchors[closest])
        ? candidate
        : closest
    );
  }

  private pageAnchorPoints(page: U8g2Page): Record<U8g2PageAnchorSide, Point> {
    return {
      top: this.pageAnchorPointForSide(page, 'top'),
      right: this.pageAnchorPointForSide(page, 'right'),
      bottom: this.pageAnchorPointForSide(page, 'bottom'),
      left: this.pageAnchorPointForSide(page, 'left')
    };
  }

  private pageAnchorPointForSide(
    page: U8g2Page,
    side: U8g2PageAnchorSide,
    sideOffset = 0
  ): Point {
    const bounds = this.pageBounds(page);
    const centerX = (bounds.left + bounds.right) / 2;
    const centerY = (bounds.top + bounds.bottom) / 2;
    const minX = Math.min(centerX, bounds.left + this.routePadding);
    const maxX = Math.max(centerX, bounds.right - this.routePadding);
    const minY = Math.min(centerY, bounds.top + this.routePadding);
    const maxY = Math.max(centerY, bounds.bottom - this.routePadding);

    switch (side) {
      case 'top':
        return { x: this.clampRawNumber(centerX + sideOffset, minX, maxX), y: bounds.top };
      case 'right':
        return { x: bounds.right, y: this.clampRawNumber(centerY + sideOffset, minY, maxY) };
      case 'bottom':
        return { x: this.clampRawNumber(centerX + sideOffset, minX, maxX), y: bounds.bottom };
      case 'left':
      default:
        return { x: bounds.left, y: this.clampRawNumber(centerY + sideOffset, minY, maxY) };
    }
  }

  private pageBounds(page: U8g2Page): PageBounds {
    const position = this.pageVisualPosition(page);
    return {
      left: position.x,
      right: position.x + this.pageCardWidth(),
      top: position.y,
      bottom: position.y + this.pageCardHeight()
    };
  }

  private normalizeAnchorSide(side: string | null | undefined): U8g2PageAnchorSide | undefined {
    return side === 'top' || side === 'right' || side === 'bottom' || side === 'left'
      ? side
      : undefined;
  }

  private pageVisualPosition(page: U8g2Page): Point {
    const position = this.graphNode(page.id)?.position();
    return {
      x: position?.x ?? page.x,
      y: position?.y ?? page.y
    };
  }

  private graphNode(pageId: string): X6Node | null {
    return this.graph?.getNodes().find((node) => node.id === pageId) ?? null;
  }

  private distanceSquared(a: Point, b: Point): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return dx * dx + dy * dy;
  }

  private clampRawNumber(value: number, min: number, max: number): number {
    const finiteValue = Number.isFinite(value) ? value : min;
    return Math.min(max, Math.max(min, finiteValue));
  }

  private clampNumber(value: number, min: number, max: number): number {
    const finiteValue = Number.isFinite(value) ? value : min;
    return Math.min(max, Math.max(min, Math.round(finiteValue)));
  }

  private normalizePageCoordinate(value: number): number {
    return this.clampNumber(
      Number.isFinite(value) ? value : 0,
      -PAGE_COORDINATE_LIMIT,
      PAGE_COORDINATE_LIMIT
    );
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

function ensurePageShapeRegistered(): void {
  if (pageShapeRegistered) {
    return;
  }

  Shape.HTML.register({
    shape: PAGE_SHAPE,
    effect: ['data'],
    html: (cell) => pageShapeRenderer?.(cell) ?? document.createElement('div')
  });
  pageShapeRegistered = true;
}



function cssEscape(value: string): string {
  if ('CSS' in window && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }

  return value.replace(/["\\]/g, '\\$&');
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

function createEndOfCentralDirectory(
  entryCount: number,
  centralSize: number,
  centralOffset: number
): Uint8Array {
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
