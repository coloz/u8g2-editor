export type U8g2WidgetType =
  | 'label'
  | 'frame'
  | 'box'
  | 'rframe'
  | 'line'
  | 'hline'
  | 'circle'
  | 'disc'
  | 'progress'
  | 'button'
  | 'checkbox'
  | 'bitmap';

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
  checked: boolean;
  visible: boolean;
  locked: boolean;
}

export interface U8g2Project {
  name: string;
  width: number;
  height: number;
  widgets: U8g2Widget[];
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
    defaults: widgetDefaults({ x: 6, y: 5, w: 44, h: 10, text: 'READY' })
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
    type: 'rframe',
    label: '圆角',
    mark: '▢',
    defaults: widgetDefaults({ x: 8, y: 10, w: 48, h: 20, radius: 3 })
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
    type: 'circle',
    label: '圆形',
    mark: '○',
    defaults: widgetDefaults({ x: 16, y: 12, w: 18, h: 18 })
  },
  {
    type: 'disc',
    label: '圆点',
    mark: '●',
    defaults: widgetDefaults({ x: 18, y: 14, w: 14, h: 14 })
  },
  {
    type: 'progress',
    label: '进度',
    mark: '%',
    defaults: widgetDefaults({ x: 8, y: 45, w: 76, h: 9, value: 62 })
  },
  {
    type: 'button',
    label: '按钮',
    mark: 'OK',
    defaults: widgetDefaults({ x: 72, y: 42, w: 42, h: 16, radius: 3, text: 'OK' })
  },
  {
    type: 'checkbox',
    label: '勾选',
    mark: '✓',
    defaults: widgetDefaults({ x: 8, y: 34, w: 54, h: 10, text: 'AUTO', checked: true })
  },
  {
    type: 'bitmap',
    label: '位图',
    mark: 'IMG',
    defaults: widgetDefaults({ x: 96, y: 8, w: 20, h: 16, text: 'icon' })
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

export function createStarterProject(): U8g2Project {
  return {
    name: 'U8g2Dashboard',
    width: 128,
    height: 64,
    widgets: [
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
          id: 'w-frame',
          type: 'rframe',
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
          id: 'w-check',
          type: 'checkbox',
          name: '自动模式',
          x: 73,
          y: 32,
          w: 46,
          h: 9,
          text: 'AUTO',
          checked: true
      }),
      starterWidget({
          id: 'w-button',
          type: 'button',
          name: '确认键',
          x: 74,
          y: 44,
          w: 38,
          h: 13,
          radius: 2,
          text: 'SET'
      })
    ]
  };
}

function starterWidget(
  overrides: Pick<U8g2Widget, 'id' | 'type' | 'name'> & Partial<U8g2Widget>
): U8g2Widget {
  return {
    ...widgetDefaults(),
    ...overrides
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
    checked: false,
    visible: true,
    locked: false,
    ...overrides
  };
}
