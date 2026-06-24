#ifndef U8G2_UI_ADVANCED_H
#define U8G2_UI_ADVANCED_H

#include <Arduino.h>
#include <U8g2lib.h>

#ifndef U8G2UI_MAX_PAGE_STACK
#define U8G2UI_MAX_PAGE_STACK 6
#endif

#ifndef U8G2UI_MAX_MENU_DEPTH
#define U8G2UI_MAX_MENU_DEPTH 6
#endif

class U8g2UI;

struct U8g2UIPage;
struct U8g2UIWidget;
struct U8g2UIMenu;
struct U8g2UIMenuItem;

enum U8g2UIOrientation : uint8_t {
  U8G2UI_VERTICAL = 0,
  U8G2UI_HORIZONTAL = 1
};

enum U8g2UIKey : uint8_t {
  U8G2UI_KEY_NONE = 0,
  U8G2UI_KEY_UP,
  U8G2UI_KEY_DOWN,
  U8G2UI_KEY_LEFT,
  U8G2UI_KEY_RIGHT,
  U8G2UI_KEY_OK,
  U8G2UI_KEY_BACK,
  U8G2UI_KEY_HOME
};

enum U8g2UIEventType : uint8_t {
  U8G2UI_EVENT_NONE = 0,
  U8G2UI_EVENT_FOCUS,
  U8G2UI_EVENT_BLUR,
  U8G2UI_EVENT_CLICK,
  U8G2UI_EVENT_CHANGE,
  U8G2UI_EVENT_PAGE_ENTER,
  U8G2UI_EVENT_PAGE_LEAVE,
  U8G2UI_EVENT_MENU_FOCUS,
  U8G2UI_EVENT_MENU_SELECT,
  U8G2UI_EVENT_MENU_ENTER,
  U8G2UI_EVENT_MENU_BACK,
  U8G2UI_EVENT_KEY
};

enum U8g2UITransitionMode : uint8_t {
  U8G2UI_TRANSITION_NONE = 0,
  U8G2UI_TRANSITION_PUSH_LEFT,
  U8G2UI_TRANSITION_PUSH_RIGHT,
  U8G2UI_TRANSITION_PUSH_UP,
  U8G2UI_TRANSITION_PUSH_DOWN,
  U8G2UI_TRANSITION_COVER_LEFT,
  U8G2UI_TRANSITION_COVER_RIGHT,
  U8G2UI_TRANSITION_COVER_UP,
  U8G2UI_TRANSITION_COVER_DOWN,
  U8G2UI_TRANSITION_DISSOLVE
};

enum U8g2UIWidgetType : uint8_t {
  U8G2UI_WIDGET_LABEL = 0,
  U8G2UI_WIDGET_VALUE,
  U8G2UI_WIDGET_FRAME,
  U8G2UI_WIDGET_BOX,
  U8G2UI_WIDGET_LINE,
  U8G2UI_WIDGET_HLINE,
  U8G2UI_WIDGET_VLINE,
  U8G2UI_WIDGET_ICON,
  U8G2UI_WIDGET_BUTTON,
  U8G2UI_WIDGET_CHECKBOX,
  U8G2UI_WIDGET_TOGGLE,
  U8G2UI_WIDGET_PROGRESS,
  U8G2UI_WIDGET_SLIDER
};

enum U8g2UIWidgetFlags : uint8_t {
  U8G2UI_WIDGET_FOCUSABLE = 0x01,
  U8G2UI_WIDGET_CHECKED = 0x02,
  U8G2UI_WIDGET_DISABLED = 0x04,
  U8G2UI_WIDGET_HIDDEN = 0x08,
  U8G2UI_WIDGET_CENTER_TEXT = 0x10,
  U8G2UI_WIDGET_INVERTED = 0x20,
  U8G2UI_WIDGET_READONLY = 0x40
};

enum U8g2UIPageType : uint8_t {
  U8G2UI_PAGE_WIDGETS = 0,
  U8G2UI_PAGE_MENU,
  U8G2UI_PAGE_CUSTOM
};

enum U8g2UIMenuItemType : uint8_t {
  U8G2UI_MENU_ACTION = 0,
  U8G2UI_MENU_SUBMENU,
  U8G2UI_MENU_PAGE
};

struct U8g2UIRect {
  int16_t x;
  int16_t y;
  int16_t w;
  int16_t h;
};

struct U8g2UIIcon {
  const uint8_t *bitmap;
  uint8_t width;
  uint8_t height;
};

struct U8g2UIEvent {
  U8g2UIEventType type;
  U8g2UIKey key;
  uint8_t pageId;
  uint8_t widgetId;
  int16_t value;
  U8g2UIWidget *widget;
  const U8g2UIMenuItem *menuItem;
  void *userData;
};

struct U8g2UIRenderContext {
  U8G2 *display;
  int16_t offsetX;
  int16_t offsetY;
  uint8_t width;
  uint8_t height;
  uint8_t progress;
};

typedef void (*U8g2UIWidgetEventCallback)(U8g2UI &ui, U8g2UIWidget &widget, const U8g2UIEvent &event);
typedef void (*U8g2UIPageEventCallback)(U8g2UI &ui, const U8g2UIPage &page, const U8g2UIEvent &event);
typedef void (*U8g2UIMenuActionCallback)(U8g2UI &ui, const U8g2UIMenuItem &item, const U8g2UIEvent &event);
typedef void (*U8g2UIDrawCallback)(U8g2UI &ui, const U8g2UIPage &page, const U8g2UIRenderContext &context);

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

struct U8g2UIConfig {
  uint8_t width;
  uint8_t height;
  const uint8_t *font;
  uint16_t pageTransitionMs;
  uint16_t menuTransitionMs;
  uint8_t focusRadius;
  uint8_t itemRadius;
  uint8_t framePadding;
  uint8_t wrapNavigation;
  uint8_t drawScrollbars;
  uint8_t showMenuTitle;
  U8g2UITransitionMode defaultPageTransition;
  U8g2UITransitionMode defaultMenuTransition;
};

class U8g2UI {
public:
  U8g2UI();

  static U8g2UIConfig defaultConfig();

  void begin(U8G2 &display, const U8g2UIPage *pages, uint8_t pageCount);
  void begin(U8G2 &display, const U8g2UIPage *pages, uint8_t pageCount, const U8g2UIConfig &config);
  void setConfig(const U8g2UIConfig &config);

  void update();
  void update(uint32_t now);
  void draw();
  void render();

  void handleKey(U8g2UIKey key);
  void setPage(uint8_t pageId);
  void setPage(uint8_t pageId, U8g2UITransitionMode transition);
  bool pushPage(uint8_t pageId);
  bool pushPage(uint8_t pageId, U8g2UITransitionMode transition);
  bool popPage();

  bool isAnimating() const;
  bool needsRedraw() const;
  void invalidate();

  uint8_t currentPageId() const;
  const U8g2UIPage *currentPage() const;
  U8g2UIWidget *focusedWidget();
  U8g2UIWidget *findWidget(uint8_t widgetId);
  U8g2UIWidget *findWidget(uint8_t pageId, uint8_t widgetId);

  void focusNext();
  void focusPrevious();
  void focusWidget(uint8_t widgetId);

  const U8g2UIMenu *currentMenu() const;
  uint8_t currentMenuIndex() const;
  const U8g2UIMenuItem *currentMenuItem() const;
  bool menuBack();

private:
  U8G2 *_display;
  const U8g2UIPage *_pages;
  uint8_t _pageCount;
  U8g2UIConfig _config;

  int16_t _currentPageIndex;
  int16_t _targetPageIndex;
  int16_t _fromPageIndex;
  bool _pageTransitionActive;
  U8g2UITransitionMode _pageTransitionMode;
  uint32_t _pageTransitionStart;
  uint16_t _pageTransitionDuration;

  uint8_t _pageStack[U8G2UI_MAX_PAGE_STACK];
  uint8_t _pageStackDepth;

  int16_t _focusedWidgetIndex;

  const U8g2UIMenu *_menuStack[U8G2UI_MAX_MENU_DEPTH];
  uint8_t _menuSelected[U8G2UI_MAX_MENU_DEPTH];
  uint8_t _menuScroll[U8G2UI_MAX_MENU_DEPTH];
  uint8_t _menuDepth;
  bool _menuTransitionActive;
  const U8g2UIMenu *_menuFrom;
  const U8g2UIMenu *_menuTo;
  uint8_t _menuFromSelected;
  uint8_t _menuFromScroll;
  uint8_t _menuToSelected;
  uint8_t _menuToScroll;
  U8g2UITransitionMode _menuTransitionMode;
  uint32_t _menuTransitionStart;
  uint16_t _menuTransitionDuration;

  bool _needsRedraw;

  int16_t findPageIndex(uint8_t pageId) const;
  void finishPageTransition();
  uint8_t animationProgress(uint32_t now, uint32_t start, uint16_t duration) const;

  void resetPageRuntime(const U8g2UIPage &page);
  void emitPageEvent(const U8g2UIPage &page, U8g2UIEventType type);
  void emitWidgetEvent(U8g2UIWidget &widget, U8g2UIEventType type, U8g2UIKey key);
  void emitMenuEvent(const U8g2UIMenuItem *item, U8g2UIEventType type, U8g2UIKey key);

  void handleWidgetKey(U8g2UIKey key);
  void handleMenuKey(U8g2UIKey key);
  void activateFocusedWidget(U8g2UIKey key);
  void moveFocus(int8_t direction);
  bool isFocusable(const U8g2UIWidget &widget) const;
  int16_t firstFocusableWidget(const U8g2UIPage &page) const;

  void drawPageAt(const U8g2UIPage &page, int16_t offsetX, int16_t offsetY, uint8_t progress);
  void drawWidgetsAt(const U8g2UIPage &page, int16_t offsetX, int16_t offsetY);
  void drawWidget(const U8g2UIWidget &widget, bool focused, int16_t offsetX, int16_t offsetY);
  void drawTextBox(int16_t x, int16_t y, int16_t w, int16_t h, const char *text, const uint8_t *font, bool centered, bool inverted);
  void drawIcon(int16_t x, int16_t y, const U8g2UIIcon *icon, bool inverted);
  void drawFocusFrame(int16_t x, int16_t y, int16_t w, int16_t h, uint8_t radius);

  void drawCurrentMenuAt(int16_t offsetX, int16_t offsetY, uint8_t progress);
  void drawMenuAt(const U8g2UIMenu &menu, uint8_t selected, uint8_t scroll, int16_t offsetX, int16_t offsetY);
  void enterSubmenu(const U8g2UIMenu &submenu);
  void ensureMenuSelectionVisible();
  uint8_t menuVisibleCapacity(const U8g2UIMenu &menu) const;
  U8g2UIRect resolvedMenuBounds(const U8g2UIMenu &menu) const;

  void transitionOffsets(U8g2UITransitionMode mode, uint8_t progress, int16_t &fromX, int16_t &fromY, int16_t &toX, int16_t &toY) const;
};

#endif
