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
  PAGE_DASHBOARD = 1,
  PAGE_SETTINGS = 2
};

enum WidgetId : uint8_t {
  W_TITLE = 1,
  W_BATTERY = 2,
  W_AUTO = 3,
  W_OPEN_SETTINGS = 4,
  W_BRIGHTNESS = 5,
  W_BACK = 6
};

static void onWidgetEvent(U8g2UI &ui, U8g2UIWidget &widget, const U8g2UIEvent &event);

static U8g2UIWidget dashboardWidgets[] = {
  { W_TITLE, U8G2UI_WIDGET_LABEL, { 2, 0, 72, 11 }, "Dashboard", nullptr, u8g2_font_6x10_tf, 0, 0, 100, 1, 0, 0, nullptr, nullptr },
  { W_BATTERY, U8G2UI_WIDGET_PROGRESS, { 72, 2, 52, 8 }, nullptr, nullptr, nullptr, 64, 0, 100, 1, 0, 0, nullptr, nullptr },
  { W_AUTO, U8G2UI_WIDGET_CHECKBOX, { 6, 22, 68, 12 }, "Auto", nullptr, u8g2_font_6x10_tf, 1, 0, 1, 1, 0, (uint8_t)(U8G2UI_WIDGET_FOCUSABLE | U8G2UI_WIDGET_CHECKED), onWidgetEvent, nullptr },
  { W_OPEN_SETTINGS, U8G2UI_WIDGET_BUTTON, { 72, 45, 52, 15 }, "Setup", nullptr, u8g2_font_6x10_tf, 0, 0, 1, 1, 2, (uint8_t)(U8G2UI_WIDGET_FOCUSABLE | U8G2UI_WIDGET_CENTER_TEXT), onWidgetEvent, nullptr }
};

static U8g2UIWidget settingsWidgets[] = {
  { W_TITLE, U8G2UI_WIDGET_LABEL, { 2, 0, 90, 11 }, "Settings", nullptr, u8g2_font_6x10_tf, 0, 0, 100, 1, 0, 0, nullptr, nullptr },
  { W_BRIGHTNESS, U8G2UI_WIDGET_SLIDER, { 10, 24, 108, 12 }, "Brightness", nullptr, nullptr, 70, 0, 100, 5, 0, U8G2UI_WIDGET_FOCUSABLE, onWidgetEvent, nullptr },
  { W_BACK, U8G2UI_WIDGET_BUTTON, { 74, 46, 48, 15 }, "Back", nullptr, u8g2_font_6x10_tf, 0, 0, 1, 1, 2, (uint8_t)(U8G2UI_WIDGET_FOCUSABLE | U8G2UI_WIDGET_CENTER_TEXT), onWidgetEvent, nullptr }
};

static const U8g2UIPage pages[] = {
  { PAGE_DASHBOARD, U8G2UI_PAGE_WIDGETS, "Dashboard", dashboardWidgets, sizeof(dashboardWidgets) / sizeof(dashboardWidgets[0]), nullptr, nullptr, nullptr, nullptr },
  { PAGE_SETTINGS, U8G2UI_PAGE_WIDGETS, "Settings", settingsWidgets, sizeof(settingsWidgets) / sizeof(settingsWidgets[0]), nullptr, nullptr, nullptr, nullptr }
};

static void onWidgetEvent(U8g2UI &ui, U8g2UIWidget &widget, const U8g2UIEvent &event) {
  if (event.type != U8G2UI_EVENT_CLICK) {
    return;
  }

  if (widget.id == W_OPEN_SETTINGS) {
    ui.pushPage(PAGE_SETTINGS, U8G2UI_TRANSITION_PUSH_LEFT);
  } else if (widget.id == W_BACK) {
    ui.popPage();
  }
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

  U8g2UIWidget *battery = ui.findWidget(PAGE_DASHBOARD, W_BATTERY);
  if (battery != nullptr) {
    battery->value = (millis() / 80) % 101;
    ui.invalidate();
  }

  ui.render();
}
