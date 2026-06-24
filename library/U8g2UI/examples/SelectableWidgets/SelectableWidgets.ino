#include <Arduino.h>
#include <U8g2UI.h>
#include <U8g2lib.h>

U8G2_SSD1306_128X64_NONAME_F_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE);
U8g2UI ui;

static const uint8_t PIN_UP = 2;
static const uint8_t PIN_DOWN = 3;
static const uint8_t PIN_LEFT = 4;
static const uint8_t PIN_RIGHT = 5;
static const uint8_t PIN_OK = 6;
static const uint8_t PIN_BACK = 7;

enum PageId : uint8_t {
  PAGE_CONTROLS = 1
};

enum WidgetId : uint8_t {
  W_STATUS = 1,
  W_START = 2,
  W_STOP = 3,
  W_MODE = 4,
  W_LEVEL = 5,
  W_COUNT = 6
};

static char statusText[20] = "Ready";
static int16_t clickCount = 0;

static void onWidgetEvent(U8g2UI &ui, U8g2UIWidget &widget, const U8g2UIEvent &event);

static U8g2UIWidget controlWidgets[] = {
  { W_STATUS, U8G2UI_WIDGET_LABEL, { 2, 0, 124, 10 }, statusText, nullptr, u8g2_font_6x10_tf, 0, 0, 100, 1, 0, 0, nullptr, nullptr },
  { W_START, U8G2UI_WIDGET_BUTTON, { 4, 16, 38, 15 }, "Start", nullptr, u8g2_font_6x10_tf, 0, 0, 1, 1, 2, (uint8_t)(U8G2UI_WIDGET_FOCUSABLE | U8G2UI_WIDGET_CENTER_TEXT), onWidgetEvent, nullptr },
  { W_STOP, U8G2UI_WIDGET_BUTTON, { 46, 16, 36, 15 }, "Stop", nullptr, u8g2_font_6x10_tf, 0, 0, 1, 1, 2, (uint8_t)(U8G2UI_WIDGET_FOCUSABLE | U8G2UI_WIDGET_CENTER_TEXT), onWidgetEvent, nullptr },
  { W_MODE, U8G2UI_WIDGET_TOGGLE, { 86, 16, 38, 15 }, "M", nullptr, u8g2_font_6x10_tf, 0, 0, 1, 1, 0, U8G2UI_WIDGET_FOCUSABLE, onWidgetEvent, nullptr },
  { W_LEVEL, U8G2UI_WIDGET_SLIDER, { 8, 40, 86, 12 }, nullptr, nullptr, nullptr, 30, 0, 100, 10, 0, U8G2UI_WIDGET_FOCUSABLE, onWidgetEvent, nullptr },
  { W_COUNT, U8G2UI_WIDGET_VALUE, { 96, 37, 30, 16 }, nullptr, nullptr, u8g2_font_6x10_tf, 0, 0, 999, 1, 0, U8G2UI_WIDGET_CENTER_TEXT, nullptr, nullptr }
};

static const U8g2UIPage pages[] = {
  { PAGE_CONTROLS, U8G2UI_PAGE_WIDGETS, "Controls", controlWidgets, sizeof(controlWidgets) / sizeof(controlWidgets[0]), nullptr, nullptr, nullptr, nullptr }
};

static void onWidgetEvent(U8g2UI &ui, U8g2UIWidget &widget, const U8g2UIEvent &event) {
  if (event.type == U8G2UI_EVENT_CLICK) {
    clickCount++;
    if (widget.id == W_START) {
      snprintf(statusText, sizeof(statusText), "Start clicked");
    } else if (widget.id == W_STOP) {
      snprintf(statusText, sizeof(statusText), "Stop clicked");
    }
  }

  if (event.type == U8G2UI_EVENT_CHANGE) {
    if (widget.id == W_MODE) {
      snprintf(statusText, sizeof(statusText), "%s", widget.value ? "Mode on" : "Mode off");
    } else if (widget.id == W_LEVEL) {
      snprintf(statusText, sizeof(statusText), "Level %d", widget.value);
    }
  }

  U8g2UIWidget *counter = ui.findWidget(W_COUNT);
  if (counter != nullptr) {
    counter->value = clickCount;
  }
  ui.invalidate();
}

static bool pressed(uint8_t pin) {
  return digitalRead(pin) == LOW;
}

static void readKey(uint8_t pin, bool &last, U8g2UIKey key) {
  const bool now = pressed(pin);
  if (now && !last) {
    ui.handleKey(key);
  }
  last = now;
}

static void readButtons() {
  static bool lastUp = false;
  static bool lastDown = false;
  static bool lastLeft = false;
  static bool lastRight = false;
  static bool lastOk = false;
  static bool lastBack = false;

  readKey(PIN_UP, lastUp, U8G2UI_KEY_UP);
  readKey(PIN_DOWN, lastDown, U8G2UI_KEY_DOWN);
  readKey(PIN_LEFT, lastLeft, U8G2UI_KEY_LEFT);
  readKey(PIN_RIGHT, lastRight, U8G2UI_KEY_RIGHT);
  readKey(PIN_OK, lastOk, U8G2UI_KEY_OK);
  readKey(PIN_BACK, lastBack, U8G2UI_KEY_BACK);
}

void setup() {
  pinMode(PIN_UP, INPUT_PULLUP);
  pinMode(PIN_DOWN, INPUT_PULLUP);
  pinMode(PIN_LEFT, INPUT_PULLUP);
  pinMode(PIN_RIGHT, INPUT_PULLUP);
  pinMode(PIN_OK, INPUT_PULLUP);
  pinMode(PIN_BACK, INPUT_PULLUP);

  u8g2.begin();
  ui.begin(u8g2, pages, sizeof(pages) / sizeof(pages[0]));
}

void loop() {
  readButtons();
  ui.render();
}
