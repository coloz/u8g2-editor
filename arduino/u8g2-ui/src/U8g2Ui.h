#ifndef U8G2_UI_H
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
