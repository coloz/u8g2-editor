import { Injectable } from '@angular/core';
import {
  GeneratedBundle,
  GeneratedFile,
  U8g2Project,
  U8g2Widget,
  U8g2WidgetType
} from '../models/editor.model';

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
        key: 'libraryH',
        name: 'U8g2Ui.h',
        language: 'cpp',
        content: U8G2_UI_HEADER
      },
      {
        key: 'libraryCpp',
        name: 'U8g2Ui.cpp',
        language: 'cpp',
        content: U8G2_UI_SOURCE
      },
      {
        key: 'libraryProperties',
        name: 'library.properties',
        language: 'properties',
        content: U8G2_UI_LIBRARY_PROPERTIES
      }
    ];

    return { files };
  }

  private generateSketch(project: U8g2Project): string {
    const screenIdentifier = toIdentifier(project.name);
    const visibleWidgets = project.widgets.filter((widget) => widget.visible);
    const widgetBlock =
      visibleWidgets.length > 0
        ? `static U8g2UiWidget ${screenIdentifier}Widgets[] = {
${visibleWidgets.map((widget) => `  ${this.widgetInitializer(widget)}`).join(',\n')}
};

static const U8g2UiScreen ${screenIdentifier}Screen = {
  ${project.width},
  ${project.height},
  ${screenIdentifier}Widgets,
  ${visibleWidgets.length}
};`
        : `static const U8g2UiScreen ${screenIdentifier}Screen = {
  ${project.width},
  ${project.height},
  nullptr,
  0
};`;

    return `#include <Arduino.h>
#include <U8g2lib.h>
#include <U8g2Ui.h>

// Replace this constructor with the exact one for your 12864 module when needed.
U8G2_SSD1306_128X64_NONAME_F_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE);
U8g2Ui ui;

${widgetBlock}

void setup() {
  u8g2.begin();
}

void loop() {
  // Example of runtime data binding: update generated widgets before drawing.
  // ${screenIdentifier}Widgets[0].text = "RUN";

  u8g2.firstPage();
  do {
    ui.draw(u8g2, ${screenIdentifier}Screen);
  } while (u8g2.nextPage());
}
`;
  }

  private widgetInitializer(widget: U8g2Widget): string {
    const type = U8G2_TYPE_MAP[widget.type];
    const widgetName = toIdentifier(widget.name) === 'u8g2_ui' ? toIdentifier(widget.id) : toIdentifier(widget.name);
    return `{ ${type}, ${int(widget.x)}, ${int(widget.y)}, ${int(widget.w)}, ${int(widget.h)}, ${int(
      widget.radius
    )}, ${int(widget.value)}, ${int(widget.min)}, ${int(widget.max)}, ${
      widget.checked ? 'true' : 'false'
    }, ${widget.font}, "${escapeCpp(widget.text)}", "${escapeCpp(widgetName)}" }`;
  }
}

const U8G2_TYPE_MAP: Record<U8g2WidgetType, string> = {
  label: 'U8G2_UI_LABEL',
  frame: 'U8G2_UI_FRAME',
  box: 'U8G2_UI_BOX',
  rframe: 'U8G2_UI_RFRAME',
  line: 'U8G2_UI_LINE',
  hline: 'U8G2_UI_HLINE',
  circle: 'U8G2_UI_CIRCLE',
  disc: 'U8G2_UI_DISC',
  progress: 'U8G2_UI_PROGRESS',
  button: 'U8G2_UI_BUTTON',
  checkbox: 'U8G2_UI_CHECKBOX',
  bitmap: 'U8G2_UI_BITMAP_PLACEHOLDER'
};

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

export const U8G2_UI_HEADER = `#ifndef U8G2_UI_H
#define U8G2_UI_H

#include <Arduino.h>
#include <U8g2lib.h>

enum U8g2UiWidgetType : uint8_t {
  U8G2_UI_LABEL,
  U8G2_UI_FRAME,
  U8G2_UI_BOX,
  U8G2_UI_RFRAME,
  U8G2_UI_LINE,
  U8G2_UI_HLINE,
  U8G2_UI_CIRCLE,
  U8G2_UI_DISC,
  U8G2_UI_PROGRESS,
  U8G2_UI_BUTTON,
  U8G2_UI_CHECKBOX,
  U8G2_UI_BITMAP_PLACEHOLDER
};

struct U8g2UiWidget {
  U8g2UiWidgetType type;
  int16_t x;
  int16_t y;
  int16_t w;
  int16_t h;
  uint8_t radius;
  int16_t value;
  int16_t min;
  int16_t max;
  bool checked;
  const uint8_t *font;
  const char *text;
  const char *name;
};

struct U8g2UiScreen {
  uint8_t width;
  uint8_t height;
  U8g2UiWidget *widgets;
  uint8_t widgetCount;
};

class U8g2Ui {
public:
  void draw(U8G2 &u8g2, const U8g2UiScreen &screen);
  U8g2UiWidget *find(U8g2UiScreen &screen, const char *name);

private:
  void drawWidget(U8G2 &u8g2, const U8g2UiWidget &widget);
  void drawText(U8G2 &u8g2, const U8g2UiWidget &widget);
  int16_t progressFillWidth(const U8g2UiWidget &widget);
};

#endif
`;

export const U8G2_UI_SOURCE = `#include "U8g2Ui.h"
#include <string.h>

static int16_t uiMin(int16_t a, int16_t b) {
  return a < b ? a : b;
}

static int16_t uiMax(int16_t a, int16_t b) {
  return a > b ? a : b;
}

void U8g2Ui::draw(U8G2 &u8g2, const U8g2UiScreen &screen) {
  for (uint8_t i = 0; i < screen.widgetCount; i++) {
    drawWidget(u8g2, screen.widgets[i]);
  }
}

U8g2UiWidget *U8g2Ui::find(U8g2UiScreen &screen, const char *name) {
  if (name == nullptr) {
    return nullptr;
  }

  for (uint8_t i = 0; i < screen.widgetCount; i++) {
    if (screen.widgets[i].name != nullptr && strcmp(screen.widgets[i].name, name) == 0) {
      return &screen.widgets[i];
    }
  }

  return nullptr;
}

void U8g2Ui::drawWidget(U8G2 &u8g2, const U8g2UiWidget &widget) {
  u8g2.setDrawColor(1);

  switch (widget.type) {
  case U8G2_UI_LABEL:
    drawText(u8g2, widget);
    break;
  case U8G2_UI_FRAME:
    u8g2.drawFrame(widget.x, widget.y, widget.w, widget.h);
    break;
  case U8G2_UI_BOX:
    u8g2.drawBox(widget.x, widget.y, widget.w, widget.h);
    break;
  case U8G2_UI_RFRAME:
    u8g2.drawRFrame(widget.x, widget.y, widget.w, widget.h, widget.radius);
    break;
  case U8G2_UI_LINE:
    u8g2.drawLine(widget.x, widget.y, widget.x + widget.w, widget.y + widget.h);
    break;
  case U8G2_UI_HLINE:
    u8g2.drawHLine(widget.x, widget.y, widget.w);
    break;
  case U8G2_UI_CIRCLE:
    u8g2.drawCircle(widget.x + widget.w / 2, widget.y + widget.h / 2, uiMin(widget.w, widget.h) / 2);
    break;
  case U8G2_UI_DISC:
    u8g2.drawDisc(widget.x + widget.w / 2, widget.y + widget.h / 2, uiMin(widget.w, widget.h) / 2);
    break;
  case U8G2_UI_PROGRESS:
    u8g2.drawFrame(widget.x, widget.y, widget.w, widget.h);
    if (widget.w > 2 && widget.h > 2) {
      u8g2.drawBox(widget.x + 1, widget.y + 1, progressFillWidth(widget), widget.h - 2);
    }
    break;
  case U8G2_UI_BUTTON: {
    const bool filled = widget.checked;
    if (filled) {
      u8g2.drawRBox(widget.x, widget.y, widget.w, widget.h, widget.radius);
      u8g2.setDrawColor(0);
    } else {
      u8g2.drawRFrame(widget.x, widget.y, widget.w, widget.h, widget.radius);
    }
    drawText(u8g2, widget);
    u8g2.setDrawColor(1);
    break;
  }
  case U8G2_UI_CHECKBOX:
    u8g2.drawFrame(widget.x, widget.y, 7, 7);
    if (widget.checked) {
      u8g2.drawLine(widget.x + 1, widget.y + 3, widget.x + 3, widget.y + 5);
      u8g2.drawLine(widget.x + 3, widget.y + 5, widget.x + 6, widget.y + 1);
    }
    if (widget.text != nullptr) {
      if (widget.font != nullptr) {
        u8g2.setFont(widget.font);
      }
      u8g2.drawUTF8(widget.x + 10, widget.y + 7, widget.text);
    }
    break;
  case U8G2_UI_BITMAP_PLACEHOLDER:
    u8g2.drawFrame(widget.x, widget.y, widget.w, widget.h);
    u8g2.drawLine(widget.x, widget.y, widget.x + widget.w, widget.y + widget.h);
    u8g2.drawLine(widget.x + widget.w, widget.y, widget.x, widget.y + widget.h);
    break;
  }
}

void U8g2Ui::drawText(U8G2 &u8g2, const U8g2UiWidget &widget) {
  if (widget.text == nullptr) {
    return;
  }

  if (widget.font != nullptr) {
    u8g2.setFont(widget.font);
  }

  if (widget.type == U8G2_UI_BUTTON) {
    const int16_t width = u8g2.getUTF8Width(widget.text);
    const int16_t x = widget.x + uiMax(1, (widget.w - width) / 2);
    const int16_t y = widget.y + widget.h - 4;
    u8g2.drawUTF8(x, y, widget.text);
    return;
  }

  u8g2.drawUTF8(widget.x, widget.y + widget.h - 2, widget.text);
}

int16_t U8g2Ui::progressFillWidth(const U8g2UiWidget &widget) {
  const int16_t range = widget.max - widget.min;
  if (range <= 0) {
    return 0;
  }

  const int16_t value = constrain(widget.value, widget.min, widget.max);
  const int16_t innerWidth = uiMax(0, widget.w - 2);
  return (int32_t)(value - widget.min) * innerWidth / range;
}
`;

export const U8G2_UI_LIBRARY_PROPERTIES = `name=U8g2Ui
version=0.1.0
author=Aily Project
maintainer=Aily Project
sentence=Tiny generated UI runtime for Arduino U8g2 monochrome displays.
paragraph=Draws editor-generated widgets on 128x64 U8g2 displays with a small C++ API.
category=Display
url=https://example.invalid/u8g2-ui
architectures=*
depends=U8g2
`;
