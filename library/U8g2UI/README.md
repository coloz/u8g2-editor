# U8g2UI

`U8g2UI` 是一个面向 Arduino + U8g2 单色屏的轻量 UI 框架。它的目标不是复刻 LVGL 这类完整 GUI 引擎，而是在 128x64、128x32、OLED、LCD 等小屏上提供够用、稳定、容易配置的页面、菜单、组件、事件和动画能力。

## 设计目标

- 多页面：支持 `setPage()`、`pushPage()`、`popPage()`，适合首页、设置页、详情页、确认页等结构。
- 多级菜单：菜单项可进入子菜单、跳转页面或触发 action callback。
- 菜单图标：每个菜单项可设置一个 `U8g2UIIcon`，图标来源是普通 C 数组，使用 U8g2 的 `drawXBMP()` 绘制。
- 横向/纵向菜单：`U8G2UI_VERTICAL` 和 `U8G2UI_HORIZONTAL` 两种布局。
- 流畅动画：页面切换和多级菜单切换都支持 push、cover、dissolve 等模式。
- 常用组件：Label、Value、Frame、Box、Line、Icon、Button、Checkbox、Toggle、Progress、Slider。
- 可选中组件：焦点系统会在可聚焦组件之间移动，适合“上下左右选择，OK 确认”的硬件按键交互。
- 事件能力：组件、页面和菜单都可设置 callback，事件在按键处理阶段触发，绘制阶段无副作用。
- 性能友好：默认无动态内存分配；页面、菜单、图标、组件都可以静态定义；可配合 U8g2 分页缓冲。

## 目录结构

```text
library/U8g2UI/
  library.properties
  keywords.txt
  src/
    U8g2UI.h
    U8g2UI.cpp
  examples/
    BasicPages/
    MultiLevelMenu/
    SelectableWidgets/
```

## 安装

把 `library/U8g2UI` 复制到 Arduino libraries 目录，或在 Arduino IDE 中选择：

```text
Sketch > Include Library > Add .ZIP Library...
```

如果在本项目中使用，可直接把 `library/U8g2UI` 整个目录打包为 ZIP。

依赖：

- Arduino
- U8g2

## 最小使用方式

```cpp
#include <Arduino.h>
#include <U8g2lib.h>
#include <U8g2UI.h>

U8G2_SSD1306_128X64_NONAME_F_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE);
U8g2UI ui;

static U8g2UIWidget widgets[] = {
  { 1, U8G2UI_WIDGET_LABEL, { 2, 0, 90, 12 }, "Hello", nullptr, u8g2_font_6x10_tf, 0, 0, 100, 1, 0, 0, nullptr, nullptr },
  { 2, U8G2UI_WIDGET_BUTTON, { 70, 44, 52, 15 }, "OK", nullptr, u8g2_font_6x10_tf, 0, 0, 1, 1, 2, U8G2UI_WIDGET_FOCUSABLE, nullptr, nullptr }
};

static const U8g2UIPage pages[] = {
  { 1, U8G2UI_PAGE_WIDGETS, "Home", widgets, 2, nullptr, nullptr, nullptr, nullptr }
};

void setup() {
  u8g2.begin();
  ui.begin(u8g2, pages, 1);
}

void loop() {
  ui.render();
}
```

`ui.render()` 内部会调用 `u8g2.firstPage()` / `u8g2.nextPage()`。如果你想自己管理 U8g2 绘制循环，可以这样写：

```cpp
ui.update();
u8g2.firstPage();
do {
  ui.draw();
} while (u8g2.nextPage());
```

## 输入模型

库不绑定具体按键硬件，只接收抽象按键：

```cpp
ui.handleKey(U8G2UI_KEY_UP);
ui.handleKey(U8G2UI_KEY_DOWN);
ui.handleKey(U8G2UI_KEY_LEFT);
ui.handleKey(U8G2UI_KEY_RIGHT);
ui.handleKey(U8G2UI_KEY_OK);
ui.handleKey(U8G2UI_KEY_BACK);
```

这让它能适配：

- 3 个按键：上一项、下一项、确认。
- 5 个按键：上下左右确认。
- 旋钮编码器：旋转映射为上/下或左/右，按下映射为 OK。
- 红外/串口/BLE 指令：收到命令后调用 `handleKey()`。

## 页面

页面由 `U8g2UIPage` 定义：

```cpp
struct U8g2UIPage {
  uint8_t id;
  U8g2UIPageType type;
  const char *title;
  U8g2UIWidget *widgets;
  uint8_t widgetCount;
  const U8g2UIMenu *menu;
  U8g2UIDrawCallback onDraw;
  U8g2UIPageEventCallback onEvent;
  void *userData;
};
```

页面类型：

- `U8G2UI_PAGE_WIDGETS`：由组件数组自动绘制。
- `U8G2UI_PAGE_MENU`：由菜单结构自动绘制和导航。
- `U8G2UI_PAGE_CUSTOM`：用户自己绘制，适合曲线、仪表盘、复杂图形等。

跳转方式：

```cpp
ui.setPage(PAGE_SETTINGS);
ui.setPage(PAGE_SETTINGS, U8G2UI_TRANSITION_COVER_LEFT);
ui.pushPage(PAGE_DETAIL);
ui.popPage();
```

`pushPage()` 会把当前页面压入小型页面栈，`BACK` 或 `popPage()` 可返回。

默认页面栈深度是 `6`，可在 include 前配置：

```cpp
#define U8G2UI_MAX_PAGE_STACK 8
#include <U8g2UI.h>
```

## 页面动画

支持的页面切换动画：

- `U8G2UI_TRANSITION_NONE`
- `U8G2UI_TRANSITION_PUSH_LEFT`
- `U8G2UI_TRANSITION_PUSH_RIGHT`
- `U8G2UI_TRANSITION_PUSH_UP`
- `U8G2UI_TRANSITION_PUSH_DOWN`
- `U8G2UI_TRANSITION_COVER_LEFT`
- `U8G2UI_TRANSITION_COVER_RIGHT`
- `U8G2UI_TRANSITION_COVER_UP`
- `U8G2UI_TRANSITION_COVER_DOWN`
- `U8G2UI_TRANSITION_DISSOLVE`

默认动画可在 config 中设置：

```cpp
U8g2UIConfig config = U8g2UI::defaultConfig();
config.pageTransitionMs = 180;
config.defaultPageTransition = U8G2UI_TRANSITION_PUSH_LEFT;
ui.begin(u8g2, pages, pageCount, config);
```

单色屏没有真正的 alpha，因此 `DISSOLVE` 是轻量的两阶段替换效果，性能开销最低。

## 菜单

菜单项可触发三类行为：

- `U8G2UI_MENU_ACTION`：执行 callback。
- `U8G2UI_MENU_SUBMENU`：进入子菜单。
- `U8G2UI_MENU_PAGE`：跳转到页面。

菜单项结构：

```cpp
struct U8g2UIMenuItem {
  const char *label;
  const U8g2UIIcon *icon;
  U8g2UIMenuItemType type;
  const U8g2UIMenu *submenu;
  uint8_t targetPageId;
  U8g2UIMenuActionCallback onSelect;
  void *userData;
  uint8_t enabled;
};
```

菜单结构：

```cpp
struct U8g2UIMenu {
  const char *title;
  const U8g2UIMenuItem *items;
  uint8_t itemCount;
  U8g2UIRect bounds;
  U8g2UIOrientation orientation;
  uint8_t itemWidth;
  uint8_t itemHeight;
  uint8_t gap;
  uint8_t loop;
  U8g2UITransitionMode childTransition;
};
```

纵向菜单示例：

```cpp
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
```

横向菜单示例：

```cpp
static const U8g2UIMenu quickMenu = {
  "Quick",
  quickItems,
  sizeof(quickItems) / sizeof(quickItems[0]),
  { 0, 0, 128, 64 },
  U8G2UI_HORIZONTAL,
  40,
  52,
  2,
  1,
  U8G2UI_TRANSITION_PUSH_UP
};
```

多级菜单切换会使用 `childTransition`。返回上一级时会自动使用反方向动画。

默认菜单深度是 `6`，可在 include 前配置：

```cpp
#define U8G2UI_MAX_MENU_DEPTH 8
#include <U8g2UI.h>
```

## 图标

图标是 C 数组，推荐使用 XBM 位图格式，宽高一般为 8x8、12x12 或 16x16。

```cpp
static const uint8_t iconGearBits[] PROGMEM = {
  0x18, 0x5a, 0x3c, 0xe7, 0xe7, 0x3c, 0x5a, 0x18
};

static const U8g2UIIcon iconGear = {
  iconGearBits,
  8,
  8
};
```

菜单项使用：

```cpp
{ "Display", &iconGear, U8G2UI_MENU_SUBMENU, &displayMenu, 0, nullptr, nullptr, 1 }
```

普通组件也可以使用：

```cpp
{ 9, U8G2UI_WIDGET_ICON, { 4, 4, 12, 12 }, nullptr, &iconGear, nullptr, 0, 0, 0, 1, 0, 0, nullptr, nullptr }
```

## 组件

当前组件类型：

- `U8G2UI_WIDGET_LABEL`：文本。
- `U8G2UI_WIDGET_VALUE`：数值显示。
- `U8G2UI_WIDGET_FRAME`：矩形边框。
- `U8G2UI_WIDGET_BOX`：填充矩形。
- `U8G2UI_WIDGET_LINE`：线段。
- `U8G2UI_WIDGET_HLINE`：水平线。
- `U8G2UI_WIDGET_VLINE`：垂直线。
- `U8G2UI_WIDGET_ICON`：图标。
- `U8G2UI_WIDGET_BUTTON`：按钮，可聚焦、可点击。
- `U8G2UI_WIDGET_CHECKBOX`：复选框，OK 切换。
- `U8G2UI_WIDGET_TOGGLE`：开关，OK 切换。
- `U8G2UI_WIDGET_PROGRESS`：进度条。
- `U8G2UI_WIDGET_SLIDER`：滑块，左右键调整。

组件结构：

```cpp
struct U8g2UIWidget {
  uint8_t id;
  U8g2UIWidgetType type;
  U8g2UIRect bounds;
  const char *text;
  const U8g2UIIcon *icon;
  const uint8_t *font;
  int16_t value;
  int16_t minValue;
  int16_t maxValue;
  int16_t step;
  uint8_t radius;
  uint8_t flags;
  U8g2UIWidgetEventCallback onEvent;
  void *userData;
};
```

常用 flags：

- `U8G2UI_WIDGET_FOCUSABLE`：可被方向键选中。
- `U8G2UI_WIDGET_CHECKED`：选中/开启状态。
- `U8G2UI_WIDGET_DISABLED`：禁用。
- `U8G2UI_WIDGET_HIDDEN`：隐藏。
- `U8G2UI_WIDGET_CENTER_TEXT`：文本居中。
- `U8G2UI_WIDGET_INVERTED`：反色绘制。
- `U8G2UI_WIDGET_READONLY`：只读，禁止自动修改值。

按钮示例：

```cpp
static void onWidgetEvent(U8g2UI &ui, U8g2UIWidget &widget, const U8g2UIEvent &event) {
  if (event.type == U8G2UI_EVENT_CLICK) {
    // do something
  }
}

{ 1, U8G2UI_WIDGET_BUTTON, { 72, 45, 52, 15 }, "Setup", nullptr, u8g2_font_6x10_tf, 0, 0, 1, 1, 2, U8G2UI_WIDGET_FOCUSABLE, onWidgetEvent, nullptr }
```

多个按钮时，方向键会切换焦点，OK 触发当前按钮。这正是“小屏 + 少量实体按键”的常见交互。

## 事件

事件类型：

- `U8G2UI_EVENT_FOCUS`
- `U8G2UI_EVENT_BLUR`
- `U8G2UI_EVENT_CLICK`
- `U8G2UI_EVENT_CHANGE`
- `U8G2UI_EVENT_PAGE_ENTER`
- `U8G2UI_EVENT_PAGE_LEAVE`
- `U8G2UI_EVENT_MENU_FOCUS`
- `U8G2UI_EVENT_MENU_SELECT`
- `U8G2UI_EVENT_MENU_ENTER`
- `U8G2UI_EVENT_MENU_BACK`
- `U8G2UI_EVENT_KEY`

组件事件在 `handleKey()` 阶段触发，不会在 `draw()` 中重复触发。这一点很重要，因为 U8g2 的分页缓冲会让同一帧绘制函数执行多次。

## 自定义页面

复杂页面可以使用 `U8G2UI_PAGE_CUSTOM`：

```cpp
static void drawAbout(U8g2UI &ui, const U8g2UIPage &page, const U8g2UIRenderContext &context) {
  U8G2 &d = *context.display;
  d.setFont(u8g2_font_6x10_tf);
  d.drawUTF8(context.offsetX + 4, context.offsetY + 12, "About");
}

static const U8g2UIPage pages[] = {
  { 1, U8G2UI_PAGE_CUSTOM, "About", nullptr, 0, nullptr, drawAbout, nullptr, nullptr }
};
```

`context.offsetX` 和 `context.offsetY` 会随着页面动画变化，所以自定义页面也能跟随页面切换动画。

## 性能建议

1. 优先使用静态数组

页面、菜单、组件、图标都建议定义为 `static` 或 `static const`。库本身默认不做 `new` / `malloc`。

2. 大图标和大量文本放到 Flash

图标数组可以使用 `PROGMEM`：

```cpp
static const uint8_t iconBits[] PROGMEM = { ... };
```

3. 绘制阶段不要写业务状态

自定义 `onDraw` 只绘制，不要在里面切换页面、修改菜单或写 EEPROM。U8g2 分页绘制会重复调用 `draw()`。

4. 动画时间不要过长

小屏推荐：

```cpp
config.pageTransitionMs = 140; // 120-220 都比较自然
config.menuTransitionMs = 120;
```

5. AVR 上控制菜单深度和组件数量

UNO/Nano 这类设备 SRAM 很小，建议：

- 菜单层级控制在 3-4 层。
- 每页组件尽量少于 20 个。
- 少用超大字体和大 bitmap。

6. 只在需要时重绘

如果你的项目有低功耗需求，可以配合：

```cpp
if (ui.needsRedraw()) {
  ui.render();
}
```

当外部数据变化时调用：

```cpp
ui.invalidate();
```

示例为了直观，默认每次 loop 都渲染。

## 示例说明

- `BasicPages`：基础多页面、按钮跳转、滑块和复选框。
- `MultiLevelMenu`：多级菜单、横向/纵向菜单、菜单图标、子菜单动画。
- `SelectableWidgets`：多个按钮和组件的焦点选择、OK 确认、事件回调。

## 推荐交互设计

对于 128x64 屏：

- 首页展示关键状态，最多 2-3 个可操作入口。
- 设置页使用纵向列表或表单组件。
- 快捷功能可使用横向菜单，图标优先，文字短。
- 深层功能使用 `pushPage()`，BACK 返回。
- 对于会改变设备状态的操作，优先使用 Toggle/Checkbox/Slider，而不是把所有行为塞进菜单 action。

## 后续可扩展方向

这个库当前已经预留了几个扩展点：

- 新增组件：扩展 `U8g2UIWidgetType` 和 `drawWidget()`。
- 新增动画：扩展 `U8g2UITransitionMode` 和 `transitionOffsets()`。
- 自定义控件：使用 `U8G2UI_PAGE_CUSTOM` 或在 widget event 中接管绘制。
- 输入长按/连发：在应用层判断按键持续时间，然后重复调用 `handleKey()` 或自定义事件。
- 样式系统：当前为轻量参数化风格，未来可加入 `U8g2UIStyle` 指针，按页面或组件复用。
