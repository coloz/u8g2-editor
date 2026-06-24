import { Injectable } from '@angular/core';
import {
  GeneratedBundle,
  GeneratedFile,
  U8g2Page,
  U8g2Project,
  U8g2Widget,
  U8g2WidgetType
} from '../models/editor.model';

interface PageCodeInfo {
  page: U8g2Page;
  enumName: string;
  widgetsName: string;
}

interface WidgetCodeInfo {
  page: U8g2Page;
  widget: U8g2Widget;
  enumName: string;
}

@Injectable({ providedIn: 'root' })
export class U8g2CodegenService {
  generate(project: U8g2Project): GeneratedBundle {
    const files: GeneratedFile[] = [
      {
        key: 'sketch',
        name: `${toIdentifier(project.name)}.ino`,
        language: 'cpp',
        content: this.generateSketch(project)
      },
      {
        key: 'schema',
        name: `${toIdentifier(project.name)}.u8g2-ui.json`,
        language: 'json',
        content: `${JSON.stringify(project, null, 2)}\n`
      },
      {
        key: 'readme',
        name: 'README_U8g2UI.txt',
        language: 'text',
        content:
          'Install the U8g2UI Arduino library from library/U8g2UI before compiling this sketch.\n'
      }
    ];

    return { files };
  }

  private generateSketch(project: U8g2Project): string {
    const pageInfos = project.pages.map((page, index) => ({
      page,
      enumName: uniqueEnumName('PAGE', page.name || page.id, index),
      widgetsName: `${toIdentifier(page.name || page.id)}Widgets`
    }));
    const widgetInfos = pageInfos.flatMap((pageInfo) =>
      pageInfo.page.widgets
        .filter((widget) => widget.visible)
        .map((widget, index) => ({
          page: pageInfo.page,
          widget,
          enumName: uniqueEnumName('W', `${pageInfo.page.name}_${widget.name || widget.id}`, index)
        }))
    );

    const pageEnum = pageInfos
      .map((info, index) => `  ${info.enumName} = ${index + 1}`)
      .join(',\n');
    const widgetEnum = widgetInfos
      .map((info, index) => `  ${info.enumName} = ${index + 1}`)
      .join(',\n');
    const widgetBlocks = pageInfos.map((info) => this.generateWidgetBlock(info, widgetInfos)).join('\n\n');
    const pagesBlock = this.generatePagesBlock(pageInfos);
    const eventBlock = this.generateEventCallback(pageInfos, widgetInfos);

    return `#include <Arduino.h>
#include <U8g2lib.h>
#include <U8g2UI.h>

// Replace this constructor with the exact one for your display module.
U8G2_SSD1306_128X64_NONAME_F_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE);
U8g2UI ui;

enum PageId : uint8_t {
${pageEnum}
};

enum WidgetId : uint8_t {
${widgetEnum || '  W_NONE = 0'}
};

static void onWidgetEvent(U8g2UI &ui, U8g2UIWidget &widget, const U8g2UIEvent &event);

${widgetBlocks}

${pagesBlock}

${eventBlock}

void setup() {
  u8g2.begin();

  U8g2UIConfig config = U8g2UI::defaultConfig();
  config.width = ${int(project.width)};
  config.height = ${int(project.height)};
  config.defaultPageTransition = U8G2UI_TRANSITION_PUSH_LEFT;
  ui.begin(u8g2, appPages, sizeof(appPages) / sizeof(appPages[0]), config);
}

void loop() {
  // Map your real buttons or encoder to ui.handleKey(...), for example:
  // ui.handleKey(U8G2UI_KEY_OK);
  ui.render();
}
`;
  }

  private generateWidgetBlock(pageInfo: PageCodeInfo, widgetInfos: WidgetCodeInfo[]): string {
    const visibleWidgets = pageInfo.page.widgets.filter((widget) => widget.visible);
    if (visibleWidgets.length === 0) {
      return `static U8g2UIWidget ${pageInfo.widgetsName}[] = {};`;
    }

    const rows = visibleWidgets.map((widget) => {
      const widgetInfo = widgetInfos.find((info) => info.widget.id === widget.id);
      return `  ${this.widgetInitializer(widget, widgetInfo?.enumName ?? 'W_NONE')}`;
    });

    return `static U8g2UIWidget ${pageInfo.widgetsName}[] = {
${rows.join(',\n')}
};`;
  }

  private generatePagesBlock(pageInfos: PageCodeInfo[]): string {
    const rows = pageInfos.map((info) => {
      const count = info.page.widgets.filter((widget) => widget.visible).length;
      return `  { ${info.enumName}, U8G2UI_PAGE_WIDGETS, "${escapeCpp(
        info.page.name
      )}", ${info.widgetsName}, ${count}, nullptr, nullptr, nullptr, nullptr }`;
    });

    return `static const U8g2UIPage appPages[] = {
${rows.join(',\n')}
};`;
  }

  private generateEventCallback(pageInfos: PageCodeInfo[], widgetInfos: WidgetCodeInfo[]): string {
    const pageById = new Map(pageInfos.map((info) => [info.page.id, info]));
    const cases = widgetInfos
      .map((info) => {
        const targetId = info.widget.events.click?.targetPageId;
        if (info.widget.events.click?.type !== 'gotoPage' || !targetId) {
          return '';
        }

        const targetPage = pageById.get(targetId);
        if (!targetPage) {
          return '';
        }

        return `  case ${info.enumName}:
    ui.setPage(${targetPage.enumName}, U8G2UI_TRANSITION_PUSH_LEFT);
    break;`;
      })
      .filter(Boolean);

    if (cases.length === 0) {
      return `static void onWidgetEvent(U8g2UI &ui, U8g2UIWidget &widget, const U8g2UIEvent &event) {
  (void)ui;
  (void)widget;
  (void)event;
}`;
    }

    return `static void onWidgetEvent(U8g2UI &ui, U8g2UIWidget &widget, const U8g2UIEvent &event) {
  if (event.type != U8G2UI_EVENT_CLICK) {
    return;
  }

  switch (widget.id) {
${cases.join('\n')}
  default:
    break;
  }
}`;
  }

  private widgetInitializer(widget: U8g2Widget, enumName: string): string {
    const type = U8G2_TYPE_MAP[widget.type];
    const callback = widget.events.click?.type === 'gotoPage' ? 'onWidgetEvent' : 'nullptr';
    const flags = widgetFlags(widget);

    return `{ ${enumName}, ${type}, { ${int(widget.x)}, ${int(widget.y)}, ${int(widget.w)}, ${int(
      widget.h
    )} }, ${textPointer(widget.text)}, nullptr, ${widget.font}, ${int(widget.value)}, ${int(
      widget.min
    )}, ${int(widget.max)}, ${int(widget.step)}, ${int(widget.radius)}, ${flags}, ${callback}, nullptr }`;
  }
}

const U8G2_TYPE_MAP: Record<U8g2WidgetType, string> = {
  label: 'U8G2UI_WIDGET_LABEL',
  value: 'U8G2UI_WIDGET_VALUE',
  frame: 'U8G2UI_WIDGET_FRAME',
  box: 'U8G2UI_WIDGET_BOX',
  line: 'U8G2UI_WIDGET_LINE',
  hline: 'U8G2UI_WIDGET_HLINE',
  progress: 'U8G2UI_WIDGET_PROGRESS',
  button: 'U8G2UI_WIDGET_BUTTON',
  checkbox: 'U8G2UI_WIDGET_CHECKBOX',
  toggle: 'U8G2UI_WIDGET_TOGGLE',
  slider: 'U8G2UI_WIDGET_SLIDER',
  icon: 'U8G2UI_WIDGET_ICON'
};

function widgetFlags(widget: U8g2Widget): string {
  const flags: string[] = [];
  if (['button', 'checkbox', 'toggle', 'slider'].includes(widget.type)) {
    flags.push('U8G2UI_WIDGET_FOCUSABLE');
  }
  if (['button', 'value'].includes(widget.type)) {
    flags.push('U8G2UI_WIDGET_CENTER_TEXT');
  }
  if (widget.checked) {
    flags.push('U8G2UI_WIDGET_CHECKED');
  }
  if (!widget.visible) {
    flags.push('U8G2UI_WIDGET_HIDDEN');
  }

  return flags.length ? `(uint8_t)(${flags.join(' | ')})` : '0';
}

function textPointer(value: string): string {
  return value ? `"${escapeCpp(value)}"` : 'nullptr';
}

function uniqueEnumName(prefix: string, value: string, index: number): string {
  return `${prefix}_${toIdentifier(value).toUpperCase()}_${index + 1}`;
}

function int(value: number): number {
  return Math.round(Number.isFinite(value) ? value : 0);
}

function escapeCpp(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function toIdentifier(value: string): string {
  const normalized = value
    .trim()
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/^([0-9])/, '_$1')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');

  return normalized || 'u8g2_ui';
}
