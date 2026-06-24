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

static const uint8_t iconHomeBits[] PROGMEM = {
  0x08, 0x1c, 0x3e, 0x7f, 0x36, 0x36, 0x3e, 0x00
};
static const uint8_t iconGearBits[] PROGMEM = {
  0x18, 0x5a, 0x3c, 0xe7, 0xe7, 0x3c, 0x5a, 0x18
};
static const uint8_t iconInfoBits[] PROGMEM = {
  0x3c, 0x42, 0x99, 0x81, 0x99, 0x99, 0x42, 0x3c
};
static const uint8_t iconWaveBits[] PROGMEM = {
  0x00, 0x62, 0x92, 0x8a, 0x44, 0x22, 0x11, 0x00
};

static const U8g2UIIcon iconHome = { iconHomeBits, 8, 8 };
static const U8g2UIIcon iconGear = { iconGearBits, 8, 8 };
static const U8g2UIIcon iconInfo = { iconInfoBits, 8, 8 };
static const U8g2UIIcon iconWave = { iconWaveBits, 8, 8 };

enum PageId : uint8_t {
  PAGE_MENU = 1,
  PAGE_STATUS = 2,
  PAGE_ABOUT = 3
};

static void drawStatus(U8g2UI &ui, const U8g2UIPage &page, const U8g2UIRenderContext &context);
static void drawAbout(U8g2UI &ui, const U8g2UIPage &page, const U8g2UIRenderContext &context);
static void onMenuAction(U8g2UI &ui, const U8g2UIMenuItem &item, const U8g2UIEvent &event);

static const U8g2UIMenuItem displayItems[] = {
  { "Contrast", &iconGear, U8G2UI_MENU_ACTION, nullptr, 0, onMenuAction, (void *)"contrast", 1 },
  { "Invert", &iconGear, U8G2UI_MENU_ACTION, nullptr, 0, onMenuAction, (void *)"invert", 1 },
  { "Sleep", &iconGear, U8G2UI_MENU_ACTION, nullptr, 0, onMenuAction, (void *)"sleep", 1 }
};

static const U8g2UIMenuItem soundItems[] = {
  { "Beep", &iconWave, U8G2UI_MENU_ACTION, nullptr, 0, onMenuAction, (void *)"beep", 1 },
  { "Volume", &iconWave, U8G2UI_MENU_ACTION, nullptr, 0, onMenuAction, (void *)"volume", 1 },
  { "Mute", &iconWave, U8G2UI_MENU_ACTION, nullptr, 0, onMenuAction, (void *)"mute", 1 }
};

static const U8g2UIMenu displayMenu = {
  "Display",
  displayItems,
  sizeof(displayItems) / sizeof(displayItems[0]),
  { 0, 0, 128, 64 },
  U8G2UI_VERTICAL,
  0,
  13,
  1,
  1,
  U8G2UI_TRANSITION_PUSH_LEFT
};

static const U8g2UIMenu soundMenu = {
  "Sound",
  soundItems,
  sizeof(soundItems) / sizeof(soundItems[0]),
  { 0, 0, 128, 64 },
  U8G2UI_HORIZONTAL,
  40,
  52,
  2,
  1,
  U8G2UI_TRANSITION_PUSH_UP
};

static const U8g2UIMenuItem rootItems[] = {
  { "Status", &iconHome, U8G2UI_MENU_PAGE, nullptr, PAGE_STATUS, nullptr, nullptr, 1 },
  { "Display", &iconGear, U8G2UI_MENU_SUBMENU, &displayMenu, 0, nullptr, nullptr, 1 },
  { "Sound", &iconWave, U8G2UI_MENU_SUBMENU, &soundMenu, 0, nullptr, nullptr, 1 },
  { "About", &iconInfo, U8G2UI_MENU_PAGE, nullptr, PAGE_ABOUT, nullptr, nullptr, 1 }
};

static const U8g2UIMenu rootMenu = {
  "Main",
  rootItems,
  sizeof(rootItems) / sizeof(rootItems[0]),
  { 0, 0, 128, 64 },
  U8G2UI_VERTICAL,
  0,
  13,
  1,
  1,
  U8G2UI_TRANSITION_PUSH_LEFT
};

static const U8g2UIPage pages[] = {
  { PAGE_MENU, U8G2UI_PAGE_MENU, "Menu", nullptr, 0, &rootMenu, nullptr, nullptr, nullptr },
  { PAGE_STATUS, U8G2UI_PAGE_CUSTOM, "Status", nullptr, 0, nullptr, drawStatus, nullptr, nullptr },
  { PAGE_ABOUT, U8G2UI_PAGE_CUSTOM, "About", nullptr, 0, nullptr, drawAbout, nullptr, nullptr }
};

static char lastAction[18] = "none";

static void drawStatus(U8g2UI &ui, const U8g2UIPage &page, const U8g2UIRenderContext &context) {
  (void)ui;
  (void)page;
  U8G2 &d = *context.display;
  d.setFont(u8g2_font_6x10_tf);
  d.drawUTF8(context.offsetX + 4, context.offsetY + 10, "Status");
  d.drawFrame(context.offsetX + 4, context.offsetY + 16, 120, 28);
  d.drawUTF8(context.offsetX + 8, context.offsetY + 34, lastAction);
  d.drawUTF8(context.offsetX + 4, context.offsetY + 60, "BACK: menu");
}

static void drawAbout(U8g2UI &ui, const U8g2UIPage &page, const U8g2UIRenderContext &context) {
  (void)ui;
  (void)page;
  U8G2 &d = *context.display;
  d.setFont(u8g2_font_6x10_tf);
  d.drawUTF8(context.offsetX + 4, context.offsetY + 12, "U8g2UI");
  d.drawUTF8(context.offsetX + 4, context.offsetY + 28, "Pages + menus");
  d.drawUTF8(context.offsetX + 4, context.offsetY + 44, "Icons are C arrays");
  d.drawUTF8(context.offsetX + 4, context.offsetY + 60, "BACK: menu");
}

static void onMenuAction(U8g2UI &ui, const U8g2UIMenuItem &item, const U8g2UIEvent &event) {
  (void)ui;
  if (event.type == U8G2UI_EVENT_MENU_SELECT && item.userData != nullptr) {
    snprintf(lastAction, sizeof(lastAction), "%s", (const char *)item.userData);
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
  U8g2UIConfig config = U8g2UI::defaultConfig();
  config.defaultPageTransition = U8G2UI_TRANSITION_COVER_LEFT;
  config.defaultMenuTransition = U8G2UI_TRANSITION_PUSH_LEFT;
  ui.begin(u8g2, pages, sizeof(pages) / sizeof(pages[0]), config);
}

void loop() {
  readButtons();
  ui.render();
}
