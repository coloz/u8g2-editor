#include "U8g2Ui.h"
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
