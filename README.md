# U8g2 UI Editor

Angular 20 based visual editor for 128x64 monochrome U8g2 interfaces. It provides a drag-and-drop canvas, widget inspector, layer ordering, project JSON import/export, Arduino sketch generation, and a tiny `u8g2-ui` runtime library.

## Project Layout

```text
src/app/
  app.*                         Angular editor shell
  models/editor.model.ts        Project schema, widgets, palette defaults
  services/u8g2-codegen.service.ts
                                Arduino and library code generator
arduino/u8g2-ui/
  library.properties            Arduino library metadata
  src/U8g2Ui.h                  Runtime API
  src/U8g2Ui.cpp                Runtime renderer
  examples/Basic/Basic.ino      Minimal U8g2 example
```

## Development

```bash
npm install
npm start
npm run build
```

The current dev server can run on any free port:

```bash
npm start -- --host 127.0.0.1 --port 4202
```

## Editor Features

- Pixel workspace with configurable display width, height, grid, and snap.
- Palette widgets: text, frame, filled box, rounded frame, line, hline, circle, disc, progress, button, checkbox, bitmap placeholder.
- Drag from palette to canvas, drag selected widgets, resize from the bottom-right handle.
- Layer list with selection, ordering, duplicate, delete, visibility, and lock state.
- Inspector for geometry, text, font, rounded corner, progress range, and boolean states.
- Export tabs for generated sketch, project JSON, and the `u8g2-ui` library files.

## Arduino Usage

Copy or install `arduino/u8g2-ui` as an Arduino library, then use the generated sketch tab from the editor.

```cpp
#include <U8g2lib.h>
#include <U8g2Ui.h>

U8G2_SSD1306_128X64_NONAME_F_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE);
U8g2Ui ui;

void loop() {
  u8g2.firstPage();
  do {
    ui.draw(u8g2, dashboardScreen);
  } while (u8g2.nextPage());
}
```

Widget coordinates use top-left layout semantics in the editor. The runtime converts text widgets to U8g2 baseline coordinates during rendering.

## Design Direction

The editor borrows the useful parts of modern embedded UI tools: modular screen data, immediate preview, inspector-driven layout, and separated generated content/runtime code. It keeps the runtime intentionally small for 12864 monochrome displays instead of copying LVGL-style object trees, style engines, animation timelines, or heavy layout systems.
