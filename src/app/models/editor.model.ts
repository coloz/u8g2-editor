export type U8g2WidgetType =
  | 'label'
  | 'value'
  | 'frame'
  | 'box'
  | 'line'
  | 'hline'
  | 'progress'
  | 'button'
  | 'checkbox'
  | 'toggle'
  | 'slider'
  | 'icon';

export type U8g2ClickActionType = 'none' | 'gotoPage';
export type U8g2PageAnchorSide = 'top' | 'right' | 'bottom' | 'left';

export interface U8g2ClickAction {
  type: U8g2ClickActionType;
  targetPageId?: string;
  targetAnchor?: U8g2PageAnchorSide;
}

export interface U8g2WidgetEvents {
  click?: U8g2ClickAction;
}

export interface U8g2Widget {
  id: string;
  type: U8g2WidgetType;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  text: string;
  font: string;
  value: number;
  min: number;
  max: number;
  step: number;
  checked: boolean;
  visible: boolean;
  locked: boolean;
  events: U8g2WidgetEvents;
}

export interface U8g2Page {
  id: string;
  name: string;
  x: number;
  y: number;
  widgets: U8g2Widget[];
}

export interface U8g2Project {
  name: string;
  width: number;
  height: number;
  pages: U8g2Page[];
}

export interface PaletteItem {
  type: U8g2WidgetType;
  label: string;
  mark: string;
  defaults: Omit<U8g2Widget, 'id' | 'type' | 'name'>;
}

export interface GeneratedFile {
  key: string;
  name: string;
  language: string;
  content: string;
}

export interface GeneratedBundle {
  files: GeneratedFile[];
}

export const U8G2_FONT_OPTIONS = [
  { value: 'u8g2_font_5x8_tf', label: '5x8' },
  { value: 'u8g2_font_6x10_tf', label: '6x10' },
  { value: 'u8g2_font_7x14_tf', label: '7x14' },
  { value: 'u8g2_font_helvB08_tf', label: 'Helv 8' },
  { value: 'u8g2_font_ncenB08_tr', label: 'Serif 8' },
  { value: 'u8g2_font_unifont_t_chinese2', label: '中文' }
];

export const U8G2_WIDGET_PALETTE: PaletteItem[] = [
  {
    type: 'label',
    label: '文本',
    mark: 'T',
    defaults: widgetDefaults({ x: 6, y: 5, w: 56, h: 10, text: 'READY' })
  },
  {
    type: 'value',
    label: '数值',
    mark: '42',
    defaults: widgetDefaults({ x: 8, y: 20, w: 48, h: 12, value: 42 })
  },
  {
    type: 'button',
    label: '按钮',
    mark: 'OK',
    defaults: widgetDefaults({
      x: 72,
      y: 42,
      w: 42,
      h: 16,
      radius: 3,
      text: 'OK'
    })
  },
  {
    type: 'checkbox',
    label: '勾选',
    mark: '✓',
    defaults: widgetDefaults({ x: 8, y: 34, w: 58, h: 12, text: 'AUTO', checked: true })
  },
  {
    type: 'toggle',
    label: '开关',
    mark: 'SW',
    defaults: widgetDefaults({ x: 8, y: 44, w: 60, h: 12, text: 'ON' })
  },
  {
    type: 'slider',
    label: '滑块',
    mark: '↔',
    defaults: widgetDefaults({ x: 8, y: 48, w: 80, h: 12, value: 40, step: 5 })
  },
  {
    type: 'progress',
    label: '进度',
    mark: '%',
    defaults: widgetDefaults({ x: 8, y: 45, w: 76, h: 9, value: 62 })
  },
  {
    type: 'frame',
    label: '边框',
    mark: '□',
    defaults: widgetDefaults({ x: 6, y: 8, w: 48, h: 22 })
  },
  {
    type: 'box',
    label: '填充',
    mark: '■',
    defaults: widgetDefaults({ x: 8, y: 10, w: 28, h: 12 })
  },
  {
    type: 'line',
    label: '斜线',
    mark: '/',
    defaults: widgetDefaults({ x: 8, y: 8, w: 42, h: 20 })
  },
  {
    type: 'hline',
    label: '横线',
    mark: '─',
    defaults: widgetDefaults({ x: 8, y: 28, w: 54, h: 1 })
  },
  {
    type: 'icon',
    label: '图标',
    mark: 'ICO',
    defaults: widgetDefaults({ x: 96, y: 8, w: 16, h: 16, text: 'icon' })
  }
];

export function createWidgetFromPalette(
  item: PaletteItem,
  id: string,
  index: number,
  point?: { x: number; y: number }
): U8g2Widget {
  const base = structuredClone(item.defaults);
  const x = point ? point.x - Math.round(base.w / 2) : base.x + index * 2;
  const y = point ? point.y - Math.round(base.h / 2) : base.y + index;

  return {
    ...base,
    id,
    type: item.type,
    name: `${item.label}${index + 1}`,
    x,
    y
  };
}

export function createPage(id: string, name: string, index: number): U8g2Page {
  return {
    id,
    name,
    x: 42 + index * 620,
    y: 52 + (index % 2) * 380,
    widgets: []
  };
}

export function createStarterProject(): U8g2Project {
  const homeWidgets: U8g2Widget[] = [
    starterWidget({
      id: 'w-title',
      type: 'label',
      name: '标题',
      x: 5,
      y: 5,
      w: 64,
      h: 10,
      text: 'SENSOR',
      font: 'u8g2_font_6x10_tf'
    }),
    starterWidget({
      id: 'w-panel',
      type: 'frame',
      name: '主面板',
      x: 3,
      y: 2,
      w: 122,
      h: 60,
      radius: 4
    }),
    starterWidget({
      id: 'w-value',
      type: 'label',
      name: '数值',
      x: 10,
      y: 24,
      w: 54,
      h: 14,
      text: '23.8 C',
      font: 'u8g2_font_7x14_tf'
    }),
    starterWidget({
      id: 'w-progress',
      type: 'progress',
      name: '电量',
      x: 73,
      y: 10,
      w: 42,
      h: 9,
      value: 76
    }),
    starterWidget({
      id: 'w-auto',
      type: 'checkbox',
      name: '自动模式',
      x: 73,
      y: 32,
      w: 46,
      h: 10,
      text: 'AUTO',
      checked: true
    }),
    starterWidget({
      id: 'w-settings',
      type: 'button',
      name: '设置按钮',
      x: 74,
      y: 44,
      w: 38,
      h: 13,
      radius: 2,
      text: 'SET',
      events: { click: { type: 'gotoPage', targetPageId: 'page-settings' } }
    })
  ];

  const settingsWidgets: U8g2Widget[] = [
    starterWidget({
      id: 'w-settings-title',
      type: 'label',
      name: '设置标题',
      x: 5,
      y: 6,
      w: 80,
      h: 10,
      text: 'SETTINGS'
    }),
    starterWidget({
      id: 'w-brightness',
      type: 'slider',
      name: '亮度',
      x: 10,
      y: 25,
      w: 90,
      h: 12,
      value: 65,
      step: 5
    }),
    starterWidget({
      id: 'w-back',
      type: 'button',
      name: '返回按钮',
      x: 77,
      y: 45,
      w: 40,
      h: 14,
      radius: 2,
      text: 'BACK',
      events: { click: { type: 'gotoPage', targetPageId: 'page-home' } }
    })
  ];

  return {
    name: 'U8g2Dashboard',
    width: 128,
    height: 64,
    pages: [
      { id: 'page-home', name: 'Home', x: 48, y: 56, widgets: homeWidgets },
      { id: 'page-settings', name: 'Settings', x: 660, y: 56, widgets: settingsWidgets }
    ]
  };
}

type ImportPage = Partial<Omit<U8g2Page, 'widgets'>> & { widgets?: unknown[] };

export function migrateProject(input: Partial<U8g2Project> & { widgets?: unknown[]; pages?: ImportPage[] }): U8g2Project {
  const starter = createStarterProject();
  const width = Number(input.width ?? starter.width);
  const height = Number(input.height ?? starter.height);
  const pages: ImportPage[] = Array.isArray(input.pages)
    ? input.pages
    : [
        {
          id: 'page-main',
          name: 'Main',
          x: 48,
          y: 56,
          widgets: Array.isArray(input.widgets) ? input.widgets : []
        }
      ];

  return {
    name: String(input.name ?? starter.name),
    width,
    height,
    pages: pages.map((page, index) => normalizePageLike(page, index))
  };
}

function normalizePageLike(page: ImportPage, index: number): U8g2Page {
  return {
    id: String(page.id || `page-${index + 1}`),
    name: String(page.name || `Page ${index + 1}`),
    x: Number.isFinite(Number(page.x)) ? Number(page.x) : 48 + index * 620,
    y: Number.isFinite(Number(page.y)) ? Number(page.y) : 56,
    widgets: Array.isArray(page.widgets)
      ? page.widgets.map((widget, widgetIndex) => normalizeWidgetLike(widget, widgetIndex))
      : []
  };
}

function normalizeWidgetLike(widget: unknown, index: number): U8g2Widget {
  const source = isRecord(widget) ? widget : {};
  const typed = source as Partial<U8g2Widget>;
  const type = coerceWidgetType(typed.type);
  return {
    ...widgetDefaults(),
    ...typed,
    id: String(typed.id || `w-${index + 1}`),
    type,
    name: String(typed.name || `${type}${index + 1}`),
    events: normalizeEvents(typed.events)
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeEvents(events: U8g2WidgetEvents | undefined): U8g2WidgetEvents {
  if (!events?.click || events.click.type !== 'gotoPage' || !events.click.targetPageId) {
    return {};
  }

  return {
    click: {
      type: 'gotoPage',
      targetPageId: String(events.click.targetPageId),
      targetAnchor: normalizeAnchorSide(events.click.targetAnchor)
    }
  };
}

function normalizeAnchorSide(side: unknown): U8g2PageAnchorSide | undefined {
  return side === 'top' || side === 'right' || side === 'bottom' || side === 'left'
    ? side
    : undefined;
}

function coerceWidgetType(type: unknown): U8g2WidgetType {
  const known = U8G2_WIDGET_PALETTE.some((item) => item.type === type);
  if (known) {
    return type as U8g2WidgetType;
  }

  if (type === 'rframe') {
    return 'frame';
  }
  if (type === 'bitmap') {
    return 'icon';
  }
  if (type === 'circle' || type === 'disc') {
    return 'icon';
  }

  return 'label';
}

function starterWidget(
  overrides: Pick<U8g2Widget, 'id' | 'type' | 'name'> & Partial<U8g2Widget>
): U8g2Widget {
  return {
    ...widgetDefaults(),
    ...overrides,
    events: normalizeEvents(overrides.events)
  };
}

function widgetDefaults(
  overrides: Partial<U8g2Widget> = {}
): Omit<U8g2Widget, 'id' | 'type' | 'name'> & Partial<Pick<U8g2Widget, 'id' | 'type' | 'name'>> {
  return {
    x: 0,
    y: 0,
    w: 24,
    h: 12,
    radius: 0,
    text: '',
    font: 'u8g2_font_6x10_tf',
    value: 50,
    min: 0,
    max: 100,
    step: 1,
    checked: false,
    visible: true,
    locked: false,
    events: {},
    ...overrides
  };
}
