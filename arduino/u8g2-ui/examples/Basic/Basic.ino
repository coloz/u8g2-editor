#include <Arduino.h>
#include <U8g2lib.h>
#include <U8g2Ui.h>

U8G2_SSD1306_128X64_NONAME_F_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE);
U8g2Ui ui;

static U8g2UiWidget dashboardWidgets[] = {
  { U8G2_UI_RFRAME, 3, 2, 122, 60, 4, 50, 0, 100, false, u8g2_font_6x10_tf, "", "panel" },
  { U8G2_UI_LABEL, 6, 5, 64, 10, 0, 50, 0, 100, false, u8g2_font_6x10_tf, "SENSOR", "title" },
  { U8G2_UI_LABEL, 10, 24, 54, 14, 0, 50, 0, 100, false, u8g2_font_7x14_tf, "23.8 C", "value" },
  { U8G2_UI_PROGRESS, 73, 10, 42, 9, 0, 76, 0, 100, false, u8g2_font_6x10_tf, "", "battery" },
  { U8G2_UI_CHECKBOX, 73, 32, 46, 9, 0, 50, 0, 100, true, u8g2_font_6x10_tf, "AUTO", "auto" },
  { U8G2_UI_BUTTON, 74, 44, 38, 13, 2, 50, 0, 100, false, u8g2_font_6x10_tf, "SET", "set" }
};

static U8g2UiScreen dashboardScreen = {
  128,
  64,
  dashboardWidgets,
  sizeof(dashboardWidgets) / sizeof(dashboardWidgets[0])
};

void setup() {
  u8g2.begin();
}

void loop() {
  U8g2UiWidget *battery = ui.find(dashboardScreen, "battery");
  if (battery != nullptr) {
    battery->value = (millis() / 80) % 101;
  }

  u8g2.firstPage();
  do {
    ui.draw(u8g2, dashboardScreen);
  } while (u8g2.nextPage());
}
