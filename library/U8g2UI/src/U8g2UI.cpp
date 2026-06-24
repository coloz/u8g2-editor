#include "U8g2UI.h"

#include <stdio.h>
#include <string.h>

static int16_t uiMax16(int16_t a, int16_t b) {
  return a > b ? a : b;
}

static int16_t uiMin16(int16_t a, int16_t b) {
  return a < b ? a : b;
}

static U8g2UITransitionMode reverseTransition(U8g2UITransitionMode mode) {
  switch (mode) {
  case U8G2UI_TRANSITION_PUSH_LEFT:
    return U8G2UI_TRANSITION_PUSH_RIGHT;
  case U8G2UI_TRANSITION_PUSH_RIGHT:
    return U8G2UI_TRANSITION_PUSH_LEFT;
  case U8G2UI_TRANSITION_PUSH_UP:
    return U8G2UI_TRANSITION_PUSH_DOWN;
  case U8G2UI_TRANSITION_PUSH_DOWN:
    return U8G2UI_TRANSITION_PUSH_UP;
  case U8G2UI_TRANSITION_COVER_LEFT:
    return U8G2UI_TRANSITION_COVER_RIGHT;
  case U8G2UI_TRANSITION_COVER_RIGHT:
    return U8G2UI_TRANSITION_COVER_LEFT;
  case U8G2UI_TRANSITION_COVER_UP:
    return U8G2UI_TRANSITION_COVER_DOWN;
  case U8G2UI_TRANSITION_COVER_DOWN:
    return U8G2UI_TRANSITION_COVER_UP;
  default:
    return mode;
  }
}

U8g2UI::U8g2UI()
  : _display(nullptr),
    _pages(nullptr),
    _pageCount(0),
    _config(defaultConfig()),
    _currentPageIndex(-1),
    _targetPageIndex(-1),
    _fromPageIndex(-1),
    _pageTransitionActive(false),
    _pageTransitionMode(U8G2UI_TRANSITION_NONE),
    _pageTransitionStart(0),
    _pageTransitionDuration(0),
    _pageStackDepth(0),
    _focusedWidgetIndex(-1),
    _menuDepth(0),
    _menuTransitionActive(false),
    _menuFrom(nullptr),
    _menuTo(nullptr),
    _menuFromSelected(0),
    _menuFromScroll(0),
    _menuToSelected(0),
    _menuToScroll(0),
    _menuTransitionMode(U8G2UI_TRANSITION_NONE),
    _menuTransitionStart(0),
    _menuTransitionDuration(0),
    _needsRedraw(true) {
  for (uint8_t i = 0; i < U8G2UI_MAX_PAGE_STACK; i++) {
    _pageStack[i] = 0;
  }
  for (uint8_t i = 0; i < U8G2UI_MAX_MENU_DEPTH; i++) {
    _menuStack[i] = nullptr;
    _menuSelected[i] = 0;
    _menuScroll[i] = 0;
  }
}

U8g2UIConfig U8g2UI::defaultConfig() {
  U8g2UIConfig config;
  config.width = 128;
  config.height = 64;
  config.font = u8g2_font_6x10_tf;
  config.pageTransitionMs = 180;
  config.menuTransitionMs = 160;
  config.focusRadius = 2;
  config.itemRadius = 2;
  config.framePadding = 1;
  config.wrapNavigation = 1;
  config.drawScrollbars = 1;
  config.showMenuTitle = 1;
  config.defaultPageTransition = U8G2UI_TRANSITION_PUSH_LEFT;
  config.defaultMenuTransition = U8G2UI_TRANSITION_PUSH_LEFT;
  return config;
}

void U8g2UI::begin(U8G2 &display, const U8g2UIPage *pages, uint8_t pageCount) {
  begin(display, pages, pageCount, defaultConfig());
}

void U8g2UI::begin(U8G2 &display, const U8g2UIPage *pages, uint8_t pageCount, const U8g2UIConfig &config) {
  _display = &display;
  _pages = pages;
  _pageCount = pageCount;
  setConfig(config);
  _pageStackDepth = 0;
  _pageTransitionActive = false;
  _menuTransitionActive = false;
  _currentPageIndex = pageCount > 0 ? 0 : -1;
  _targetPageIndex = _currentPageIndex;
  _fromPageIndex = _currentPageIndex;

  if (_currentPageIndex >= 0) {
    resetPageRuntime(_pages[_currentPageIndex]);
    emitPageEvent(_pages[_currentPageIndex], U8G2UI_EVENT_PAGE_ENTER);
  }

  invalidate();
}

void U8g2UI::setConfig(const U8g2UIConfig &config) {
  _config = config;
  if (_config.width == 0) {
    _config.width = 128;
  }
  if (_config.height == 0) {
    _config.height = 64;
  }
  if (_config.font == nullptr) {
    _config.font = u8g2_font_6x10_tf;
  }
}

void U8g2UI::update() {
  update(millis());
}

void U8g2UI::update(uint32_t now) {
  if (_pageTransitionActive && animationProgress(now, _pageTransitionStart, _pageTransitionDuration) >= 255) {
    finishPageTransition();
  }

  if (_menuTransitionActive && animationProgress(now, _menuTransitionStart, _menuTransitionDuration) >= 255) {
    _menuTransitionActive = false;
    _menuFrom = nullptr;
    _menuTo = nullptr;
    invalidate();
  }

  if (isAnimating()) {
    invalidate();
  }
}

void U8g2UI::draw() {
  if (_display == nullptr || _pages == nullptr || _currentPageIndex < 0) {
    return;
  }

  if (_pageTransitionActive && _fromPageIndex >= 0 && _targetPageIndex >= 0) {
    const uint8_t progress = animationProgress(millis(), _pageTransitionStart, _pageTransitionDuration);
    if (_pageTransitionMode == U8G2UI_TRANSITION_DISSOLVE) {
      drawPageAt(_pages[progress < 128 ? _fromPageIndex : _targetPageIndex], 0, 0, progress);
      return;
    }

    int16_t fromX = 0;
    int16_t fromY = 0;
    int16_t toX = 0;
    int16_t toY = 0;
    transitionOffsets(_pageTransitionMode, progress, fromX, fromY, toX, toY);
    drawPageAt(_pages[_fromPageIndex], fromX, fromY, progress);
    drawPageAt(_pages[_targetPageIndex], toX, toY, progress);
    return;
  }

  drawPageAt(_pages[_currentPageIndex], 0, 0, 255);
}

void U8g2UI::render() {
  if (_display == nullptr) {
    return;
  }

  update();
  _display->firstPage();
  do {
    draw();
  } while (_display->nextPage());

  _needsRedraw = isAnimating();
}

void U8g2UI::handleKey(U8g2UIKey key) {
  if (key == U8G2UI_KEY_NONE || _pages == nullptr || _currentPageIndex < 0 || isAnimating()) {
    return;
  }

  const U8g2UIPage &page = _pages[_currentPageIndex];
  if (key == U8G2UI_KEY_HOME && _pageCount > 0) {
    setPage(_pages[0].id, _config.defaultPageTransition);
    return;
  }

  if (page.type == U8G2UI_PAGE_MENU) {
    handleMenuKey(key);
  } else {
    handleWidgetKey(key);
  }

  invalidate();
}

void U8g2UI::setPage(uint8_t pageId) {
  setPage(pageId, _config.defaultPageTransition);
}

void U8g2UI::setPage(uint8_t pageId, U8g2UITransitionMode transition) {
  const int16_t nextIndex = findPageIndex(pageId);
  if (nextIndex < 0 || nextIndex == _currentPageIndex) {
    return;
  }

  if (_pageTransitionActive) {
    finishPageTransition();
  }

  if (_currentPageIndex >= 0) {
    emitPageEvent(_pages[_currentPageIndex], U8G2UI_EVENT_PAGE_LEAVE);
  }

  _fromPageIndex = _currentPageIndex;
  _targetPageIndex = nextIndex;
  _pageTransitionMode = transition;
  _pageTransitionDuration = _config.pageTransitionMs;

  if (transition == U8G2UI_TRANSITION_NONE || _pageTransitionDuration == 0 || _fromPageIndex < 0) {
    _currentPageIndex = nextIndex;
    _targetPageIndex = nextIndex;
    _fromPageIndex = nextIndex;
    _pageTransitionActive = false;
    resetPageRuntime(_pages[_currentPageIndex]);
    emitPageEvent(_pages[_currentPageIndex], U8G2UI_EVENT_PAGE_ENTER);
  } else {
    _pageTransitionStart = millis();
    _pageTransitionActive = true;
  }

  invalidate();
}

bool U8g2UI::pushPage(uint8_t pageId) {
  return pushPage(pageId, _config.defaultPageTransition);
}

bool U8g2UI::pushPage(uint8_t pageId, U8g2UITransitionMode transition) {
  if (_currentPageIndex < 0 || findPageIndex(pageId) < 0 || _pageStackDepth >= U8G2UI_MAX_PAGE_STACK) {
    return false;
  }

  _pageStack[_pageStackDepth++] = _pages[_currentPageIndex].id;
  setPage(pageId, transition);
  return true;
}

bool U8g2UI::popPage() {
  if (_pageStackDepth == 0) {
    return false;
  }

  const uint8_t pageId = _pageStack[--_pageStackDepth];
  setPage(pageId, reverseTransition(_config.defaultPageTransition));
  return true;
}

bool U8g2UI::isAnimating() const {
  return _pageTransitionActive || _menuTransitionActive;
}

bool U8g2UI::needsRedraw() const {
  return _needsRedraw || isAnimating();
}

void U8g2UI::invalidate() {
  _needsRedraw = true;
}

uint8_t U8g2UI::currentPageId() const {
  if (_pages == nullptr || _currentPageIndex < 0) {
    return 0;
  }
  return _pages[_currentPageIndex].id;
}

const U8g2UIPage *U8g2UI::currentPage() const {
  if (_pages == nullptr || _currentPageIndex < 0) {
    return nullptr;
  }
  return &_pages[_currentPageIndex];
}

U8g2UIWidget *U8g2UI::focusedWidget() {
  const U8g2UIPage *page = currentPage();
  if (page == nullptr || page->widgets == nullptr || _focusedWidgetIndex < 0 || _focusedWidgetIndex >= page->widgetCount) {
    return nullptr;
  }
  return &page->widgets[_focusedWidgetIndex];
}

U8g2UIWidget *U8g2UI::findWidget(uint8_t widgetId) {
  return findWidget(currentPageId(), widgetId);
}

U8g2UIWidget *U8g2UI::findWidget(uint8_t pageId, uint8_t widgetId) {
  const int16_t pageIndex = findPageIndex(pageId);
  if (pageIndex < 0) {
    return nullptr;
  }

  U8g2UIWidget *widgets = _pages[pageIndex].widgets;
  if (widgets == nullptr) {
    return nullptr;
  }

  for (uint8_t i = 0; i < _pages[pageIndex].widgetCount; i++) {
    if (widgets[i].id == widgetId) {
      return &widgets[i];
    }
  }
  return nullptr;
}

void U8g2UI::focusNext() {
  moveFocus(1);
}

void U8g2UI::focusPrevious() {
  moveFocus(-1);
}

void U8g2UI::focusWidget(uint8_t widgetId) {
  const U8g2UIPage *page = currentPage();
  if (page == nullptr || page->widgets == nullptr) {
    return;
  }

  for (uint8_t i = 0; i < page->widgetCount; i++) {
    if (page->widgets[i].id == widgetId && isFocusable(page->widgets[i])) {
      if (_focusedWidgetIndex >= 0 && _focusedWidgetIndex < page->widgetCount) {
        emitWidgetEvent(page->widgets[_focusedWidgetIndex], U8G2UI_EVENT_BLUR, U8G2UI_KEY_NONE);
      }
      _focusedWidgetIndex = i;
      emitWidgetEvent(page->widgets[_focusedWidgetIndex], U8G2UI_EVENT_FOCUS, U8G2UI_KEY_NONE);
      invalidate();
      return;
    }
  }
}

const U8g2UIMenu *U8g2UI::currentMenu() const {
  if (_menuDepth == 0) {
    return nullptr;
  }
  return _menuStack[_menuDepth - 1];
}

uint8_t U8g2UI::currentMenuIndex() const {
  if (_menuDepth == 0) {
    return 0;
  }
  return _menuSelected[_menuDepth - 1];
}

const U8g2UIMenuItem *U8g2UI::currentMenuItem() const {
  const U8g2UIMenu *menu = currentMenu();
  if (menu == nullptr || menu->items == nullptr || menu->itemCount == 0) {
    return nullptr;
  }
  const uint8_t index = currentMenuIndex();
  return index < menu->itemCount ? &menu->items[index] : nullptr;
}

bool U8g2UI::menuBack() {
  if (_menuDepth <= 1 || _menuTransitionActive) {
    return false;
  }

  _menuFrom = _menuStack[_menuDepth - 1];
  _menuFromSelected = _menuSelected[_menuDepth - 1];
  _menuFromScroll = _menuScroll[_menuDepth - 1];
  _menuDepth--;
  _menuTo = _menuStack[_menuDepth - 1];
  _menuToSelected = _menuSelected[_menuDepth - 1];
  _menuToScroll = _menuScroll[_menuDepth - 1];
  _menuTransitionMode = reverseTransition(_menuFrom != nullptr && _menuFrom->childTransition != U8G2UI_TRANSITION_NONE
                                            ? _menuFrom->childTransition
                                            : _config.defaultMenuTransition);
  _menuTransitionDuration = _config.menuTransitionMs;

  if (_menuTransitionMode != U8G2UI_TRANSITION_NONE && _menuTransitionDuration > 0) {
    _menuTransitionStart = millis();
    _menuTransitionActive = true;
  }

  emitMenuEvent(currentMenuItem(), U8G2UI_EVENT_MENU_BACK, U8G2UI_KEY_BACK);
  invalidate();
  return true;
}

int16_t U8g2UI::findPageIndex(uint8_t pageId) const {
  if (_pages == nullptr) {
    return -1;
  }

  for (uint8_t i = 0; i < _pageCount; i++) {
    if (_pages[i].id == pageId) {
      return i;
    }
  }
  return -1;
}

void U8g2UI::finishPageTransition() {
  if (!_pageTransitionActive || _targetPageIndex < 0) {
    return;
  }

  _currentPageIndex = _targetPageIndex;
  _fromPageIndex = _targetPageIndex;
  _pageTransitionActive = false;
  resetPageRuntime(_pages[_currentPageIndex]);
  emitPageEvent(_pages[_currentPageIndex], U8G2UI_EVENT_PAGE_ENTER);
  invalidate();
}

uint8_t U8g2UI::animationProgress(uint32_t now, uint32_t start, uint16_t duration) const {
  if (duration == 0) {
    return 255;
  }
  const uint32_t elapsed = now - start;
  if (elapsed >= duration) {
    return 255;
  }
  return (uint8_t)((elapsed * 255UL) / duration);
}

void U8g2UI::resetPageRuntime(const U8g2UIPage &page) {
  _focusedWidgetIndex = firstFocusableWidget(page);

  _menuDepth = 0;
  _menuTransitionActive = false;
  if (page.type == U8G2UI_PAGE_MENU && page.menu != nullptr) {
    _menuDepth = 1;
    _menuStack[0] = page.menu;
    _menuSelected[0] = 0;
    _menuScroll[0] = 0;
    ensureMenuSelectionVisible();
  }

  if (_focusedWidgetIndex >= 0 && page.widgets != nullptr) {
    emitWidgetEvent(page.widgets[_focusedWidgetIndex], U8G2UI_EVENT_FOCUS, U8G2UI_KEY_NONE);
  }
}

void U8g2UI::emitPageEvent(const U8g2UIPage &page, U8g2UIEventType type) {
  if (page.onEvent == nullptr) {
    return;
  }

  U8g2UIEvent event;
  event.type = type;
  event.key = U8G2UI_KEY_NONE;
  event.pageId = page.id;
  event.widgetId = 0;
  event.value = 0;
  event.widget = nullptr;
  event.menuItem = nullptr;
  event.userData = page.userData;
  page.onEvent(*this, page, event);
}

void U8g2UI::emitWidgetEvent(U8g2UIWidget &widget, U8g2UIEventType type, U8g2UIKey key) {
  U8g2UIEvent event;
  event.type = type;
  event.key = key;
  event.pageId = currentPageId();
  event.widgetId = widget.id;
  event.value = widget.value;
  event.widget = &widget;
  event.menuItem = nullptr;
  event.userData = widget.userData;

  if (widget.onEvent != nullptr) {
    widget.onEvent(*this, widget, event);
  }

  const U8g2UIPage *page = currentPage();
  if (page != nullptr && page->onEvent != nullptr) {
    page->onEvent(*this, *page, event);
  }
}

void U8g2UI::emitMenuEvent(const U8g2UIMenuItem *item, U8g2UIEventType type, U8g2UIKey key) {
  U8g2UIEvent event;
  event.type = type;
  event.key = key;
  event.pageId = currentPageId();
  event.widgetId = 0;
  event.value = currentMenuIndex();
  event.widget = nullptr;
  event.menuItem = item;
  event.userData = item != nullptr ? item->userData : nullptr;

  if (item != nullptr && item->onSelect != nullptr && type == U8G2UI_EVENT_MENU_SELECT) {
    item->onSelect(*this, *item, event);
  }

  const U8g2UIPage *page = currentPage();
  if (page != nullptr && page->onEvent != nullptr) {
    page->onEvent(*this, *page, event);
  }
}

void U8g2UI::handleWidgetKey(U8g2UIKey key) {
  if (key == U8G2UI_KEY_BACK) {
    popPage();
    return;
  }

  U8g2UIWidget *widget = focusedWidget();
  if (widget != nullptr && widget->type == U8G2UI_WIDGET_SLIDER && !(widget->flags & U8G2UI_WIDGET_READONLY)) {
    if (key == U8G2UI_KEY_LEFT || key == U8G2UI_KEY_RIGHT) {
      const int16_t delta = key == U8G2UI_KEY_LEFT ? -uiMax16(1, widget->step) : uiMax16(1, widget->step);
      const int16_t next = constrain(widget->value + delta, widget->minValue, widget->maxValue);
      if (next != widget->value) {
        widget->value = next;
        emitWidgetEvent(*widget, U8G2UI_EVENT_CHANGE, key);
      }
      return;
    }
  }

  switch (key) {
  case U8G2UI_KEY_UP:
  case U8G2UI_KEY_LEFT:
    focusPrevious();
    break;
  case U8G2UI_KEY_DOWN:
  case U8G2UI_KEY_RIGHT:
    focusNext();
    break;
  case U8G2UI_KEY_OK:
    activateFocusedWidget(key);
    break;
  default:
    break;
  }
}

void U8g2UI::handleMenuKey(U8g2UIKey key) {
  const U8g2UIMenu *menu = currentMenu();
  if (menu == nullptr || menu->items == nullptr || menu->itemCount == 0) {
    if (key == U8G2UI_KEY_BACK) {
      popPage();
    }
    return;
  }

  const bool previousKey = menu->orientation == U8G2UI_HORIZONTAL ? key == U8G2UI_KEY_LEFT : key == U8G2UI_KEY_UP;
  const bool nextKey = menu->orientation == U8G2UI_HORIZONTAL ? key == U8G2UI_KEY_RIGHT : key == U8G2UI_KEY_DOWN;
  const uint8_t depth = _menuDepth - 1;

  if (previousKey || nextKey) {
    const int8_t direction = nextKey ? 1 : -1;
    const uint8_t oldIndex = _menuSelected[depth];
    int16_t next = oldIndex;

    for (uint8_t attempt = 0; attempt < menu->itemCount; attempt++) {
      next += direction;
      if (next < 0) {
        if (menu->loop || _config.wrapNavigation) {
          next = menu->itemCount - 1;
        } else {
          next = 0;
          break;
        }
      } else if (next >= menu->itemCount) {
        if (menu->loop || _config.wrapNavigation) {
          next = 0;
        } else {
          next = menu->itemCount - 1;
          break;
        }
      }

      if (menu->items[next].enabled) {
        break;
      }
    }

    if (next != oldIndex) {
      _menuSelected[depth] = (uint8_t)next;
      ensureMenuSelectionVisible();
      emitMenuEvent(currentMenuItem(), U8G2UI_EVENT_MENU_FOCUS, key);
      invalidate();
    }
    return;
  }

  if (key == U8G2UI_KEY_BACK) {
    if (!menuBack()) {
      popPage();
    }
    return;
  }

  if (key != U8G2UI_KEY_OK) {
    return;
  }

  const U8g2UIMenuItem *item = currentMenuItem();
  if (item == nullptr || !item->enabled) {
    return;
  }

  emitMenuEvent(item, U8G2UI_EVENT_MENU_SELECT, key);
  if (item->type == U8G2UI_MENU_SUBMENU && item->submenu != nullptr) {
    enterSubmenu(*item->submenu);
  } else if (item->type == U8G2UI_MENU_PAGE) {
    pushPage(item->targetPageId, _config.defaultPageTransition);
  }
}

void U8g2UI::activateFocusedWidget(U8g2UIKey key) {
  U8g2UIWidget *widget = focusedWidget();
  if (widget == nullptr || widget->flags & U8G2UI_WIDGET_DISABLED) {
    return;
  }

  emitWidgetEvent(*widget, U8G2UI_EVENT_CLICK, key);

  if ((widget->type == U8G2UI_WIDGET_CHECKBOX || widget->type == U8G2UI_WIDGET_TOGGLE) && !(widget->flags & U8G2UI_WIDGET_READONLY)) {
    widget->flags ^= U8G2UI_WIDGET_CHECKED;
    widget->value = (widget->flags & U8G2UI_WIDGET_CHECKED) ? 1 : 0;
    emitWidgetEvent(*widget, U8G2UI_EVENT_CHANGE, key);
  }
}

void U8g2UI::moveFocus(int8_t direction) {
  const U8g2UIPage *page = currentPage();
  if (page == nullptr || page->widgets == nullptr || page->widgetCount == 0) {
    return;
  }

  int16_t current = _focusedWidgetIndex;
  if (current < 0) {
    current = firstFocusableWidget(*page);
    if (current >= 0) {
      _focusedWidgetIndex = current;
      emitWidgetEvent(page->widgets[_focusedWidgetIndex], U8G2UI_EVENT_FOCUS, U8G2UI_KEY_NONE);
      invalidate();
    }
    return;
  }

  for (uint8_t attempt = 0; attempt < page->widgetCount; attempt++) {
    int16_t next = current + direction;
    if (next < 0) {
      if (_config.wrapNavigation) {
        next = page->widgetCount - 1;
      } else {
        return;
      }
    } else if (next >= page->widgetCount) {
      if (_config.wrapNavigation) {
        next = 0;
      } else {
        return;
      }
    }

    if (isFocusable(page->widgets[next])) {
      emitWidgetEvent(page->widgets[_focusedWidgetIndex], U8G2UI_EVENT_BLUR, U8G2UI_KEY_NONE);
      _focusedWidgetIndex = next;
      emitWidgetEvent(page->widgets[_focusedWidgetIndex], U8G2UI_EVENT_FOCUS, U8G2UI_KEY_NONE);
      invalidate();
      return;
    }
    current = next;
  }
}

bool U8g2UI::isFocusable(const U8g2UIWidget &widget) const {
  return (widget.flags & U8G2UI_WIDGET_FOCUSABLE) && !(widget.flags & U8G2UI_WIDGET_DISABLED) && !(widget.flags & U8G2UI_WIDGET_HIDDEN);
}

int16_t U8g2UI::firstFocusableWidget(const U8g2UIPage &page) const {
  if (page.widgets == nullptr) {
    return -1;
  }

  for (uint8_t i = 0; i < page.widgetCount; i++) {
    if (isFocusable(page.widgets[i])) {
      return i;
    }
  }
  return -1;
}

void U8g2UI::drawPageAt(const U8g2UIPage &page, int16_t offsetX, int16_t offsetY, uint8_t progress) {
  if (_display == nullptr) {
    return;
  }

  if (page.type == U8G2UI_PAGE_CUSTOM && page.onDraw != nullptr) {
    U8g2UIRenderContext context;
    context.display = _display;
    context.offsetX = offsetX;
    context.offsetY = offsetY;
    context.width = _config.width;
    context.height = _config.height;
    context.progress = progress;
    page.onDraw(*this, page, context);
    return;
  }

  if (page.type == U8G2UI_PAGE_MENU) {
    if (_currentPageIndex >= 0 && page.id == _pages[_currentPageIndex].id) {
      drawCurrentMenuAt(offsetX, offsetY, progress);
    } else if (page.menu != nullptr) {
      drawMenuAt(*page.menu, 0, 0, offsetX, offsetY);
    }
    return;
  }

  drawWidgetsAt(page, offsetX, offsetY);
}

void U8g2UI::drawWidgetsAt(const U8g2UIPage &page, int16_t offsetX, int16_t offsetY) {
  if (page.widgets == nullptr) {
    return;
  }

  for (uint8_t i = 0; i < page.widgetCount; i++) {
    drawWidget(page.widgets[i], i == _focusedWidgetIndex && page.id == currentPageId(), offsetX, offsetY);
  }
}

void U8g2UI::drawWidget(const U8g2UIWidget &widget, bool focused, int16_t offsetX, int16_t offsetY) {
  if (_display == nullptr || (widget.flags & U8G2UI_WIDGET_HIDDEN)) {
    return;
  }

  const int16_t x = widget.bounds.x + offsetX;
  const int16_t y = widget.bounds.y + offsetY;
  const int16_t w = widget.bounds.w;
  const int16_t h = widget.bounds.h;
  if (x + w < 0 || y + h < 0 || x >= _config.width || y >= _config.height) {
    return;
  }

  const bool checked = widget.flags & U8G2UI_WIDGET_CHECKED;
  const bool inverted = widget.flags & U8G2UI_WIDGET_INVERTED;
  const bool disabled = widget.flags & U8G2UI_WIDGET_DISABLED;
  const uint8_t radius = widget.radius > 0 ? widget.radius : _config.focusRadius;
  _display->setDrawColor(1);

  switch (widget.type) {
  case U8G2UI_WIDGET_LABEL:
    drawTextBox(x, y, w, h, widget.text, widget.font, widget.flags & U8G2UI_WIDGET_CENTER_TEXT, inverted);
    break;

  case U8G2UI_WIDGET_VALUE: {
    char valueText[16];
    snprintf(valueText, sizeof(valueText), "%d", widget.value);
    if (widget.text != nullptr) {
      drawTextBox(x, y, w / 2, h, widget.text, widget.font, false, inverted);
      drawTextBox(x + w / 2, y, w - w / 2, h, valueText, widget.font, true, inverted);
    } else {
      drawTextBox(x, y, w, h, valueText, widget.font, true, inverted);
    }
    break;
  }

  case U8G2UI_WIDGET_FRAME:
    _display->drawFrame(x, y, w, h);
    break;

  case U8G2UI_WIDGET_BOX:
    _display->drawBox(x, y, w, h);
    break;

  case U8G2UI_WIDGET_LINE:
    _display->drawLine(x, y, x + w, y + h);
    break;

  case U8G2UI_WIDGET_HLINE:
    _display->drawHLine(x, y, w);
    break;

  case U8G2UI_WIDGET_VLINE:
    _display->drawVLine(x, y, h);
    break;

  case U8G2UI_WIDGET_ICON:
    if (widget.icon != nullptr) {
      drawIcon(x + uiMax16(0, (w - widget.icon->width) / 2), y + uiMax16(0, (h - widget.icon->height) / 2), widget.icon, inverted);
    }
    break;

  case U8G2UI_WIDGET_BUTTON: {
    const bool filled = focused || checked || inverted;
    if (filled) {
      _display->drawRBox(x, y, w, h, radius);
      _display->setDrawColor(0);
    } else {
      _display->drawRFrame(x, y, w, h, radius);
    }

    int16_t textX = x;
    int16_t textW = w;
    if (widget.icon != nullptr) {
      drawIcon(x + 3, y + uiMax16(0, (h - widget.icon->height) / 2), widget.icon, filled);
      textX = x + widget.icon->width + 6;
      textW = uiMax16(0, w - widget.icon->width - 7);
    }
    drawTextBox(textX, y, textW, h, widget.text, widget.font, true, filled);
    _display->setDrawColor(1);
    break;
  }

  case U8G2UI_WIDGET_CHECKBOX:
    _display->drawFrame(x, y + uiMax16(0, (h - 8) / 2), 8, 8);
    if (checked) {
      const int16_t cy = y + uiMax16(0, (h - 8) / 2);
      _display->drawLine(x + 1, cy + 4, x + 3, cy + 6);
      _display->drawLine(x + 3, cy + 6, x + 7, cy + 1);
    }
    drawTextBox(x + 11, y, uiMax16(0, w - 11), h, widget.text, widget.font, false, inverted);
    if (focused) {
      drawFocusFrame(x - 1, y - 1, w + 2, h + 2, radius);
    }
    break;

  case U8G2UI_WIDGET_TOGGLE: {
    const int16_t switchW = uiMin16(22, w);
    const int16_t switchH = uiMin16(11, h);
    const int16_t sy = y + uiMax16(0, (h - switchH) / 2);
    _display->drawRFrame(x, sy, switchW, switchH, switchH / 2);
    if (checked) {
      _display->drawRBox(x + switchW - switchH + 1, sy + 1, switchH - 2, switchH - 2, (switchH - 2) / 2);
    } else {
      _display->drawRBox(x + 1, sy + 1, switchH - 2, switchH - 2, (switchH - 2) / 2);
    }
    drawTextBox(x + switchW + 4, y, uiMax16(0, w - switchW - 4), h, widget.text, widget.font, false, inverted);
    if (focused) {
      drawFocusFrame(x - 1, y - 1, w + 2, h + 2, radius);
    }
    break;
  }

  case U8G2UI_WIDGET_PROGRESS: {
    _display->drawFrame(x, y, w, h);
    const int16_t range = widget.maxValue - widget.minValue;
    if (range > 0 && w > 2 && h > 2) {
      const int16_t value = constrain(widget.value, widget.minValue, widget.maxValue);
      const int16_t fill = (int32_t)(value - widget.minValue) * (w - 2) / range;
      _display->drawBox(x + 1, y + 1, fill, h - 2);
    }
    break;
  }

  case U8G2UI_WIDGET_SLIDER: {
    const int16_t cy = y + h / 2;
    _display->drawHLine(x + 2, cy, uiMax16(0, w - 4));
    const int16_t range = widget.maxValue - widget.minValue;
    int16_t knobX = x + 2;
    if (range > 0) {
      const int16_t value = constrain(widget.value, widget.minValue, widget.maxValue);
      knobX = x + 2 + (int32_t)(value - widget.minValue) * uiMax16(0, w - 8) / range;
    }
    _display->drawBox(knobX, cy - 3, 5, 7);
    if (focused) {
      drawFocusFrame(x - 1, y - 1, w + 2, h + 2, radius);
    }
    break;
  }
  }

  if (disabled) {
    _display->drawLine(x, y + h - 1, x + w - 1, y + h - 1);
  }
}

void U8g2UI::drawTextBox(int16_t x, int16_t y, int16_t w, int16_t h, const char *text, const uint8_t *font, bool centered, bool inverted) {
  if (_display == nullptr || text == nullptr || w <= 0 || h <= 0) {
    return;
  }

  _display->setFont(font != nullptr ? font : _config.font);
  const int16_t ascent = _display->getAscent();
  const int16_t descent = _display->getDescent();
  const int16_t textHeight = ascent - descent;
  int16_t baseline = y + ascent;
  if (h > textHeight) {
    baseline = y + (h - textHeight) / 2 + ascent;
  }

  int16_t textX = x + 1;
  if (centered) {
    const int16_t textWidth = _display->getUTF8Width(text);
    textX = x + uiMax16(0, (w - textWidth) / 2);
  }

  _display->setDrawColor(inverted ? 0 : 1);
  _display->drawUTF8(textX, baseline, text);
  _display->setDrawColor(1);
}

void U8g2UI::drawIcon(int16_t x, int16_t y, const U8g2UIIcon *icon, bool inverted) {
  if (_display == nullptr || icon == nullptr || icon->bitmap == nullptr) {
    return;
  }

  _display->setDrawColor(inverted ? 0 : 1);
  _display->drawXBMP(x, y, icon->width, icon->height, icon->bitmap);
  _display->setDrawColor(1);
}

void U8g2UI::drawFocusFrame(int16_t x, int16_t y, int16_t w, int16_t h, uint8_t radius) {
  if (_display == nullptr || w <= 0 || h <= 0) {
    return;
  }
  _display->drawRFrame(x, y, w, h, radius);
}

void U8g2UI::drawCurrentMenuAt(int16_t offsetX, int16_t offsetY, uint8_t progress) {
  const U8g2UIMenu *menu = currentMenu();
  if (menu == nullptr) {
    return;
  }

  if (_menuTransitionActive && _menuFrom != nullptr && _menuTo != nullptr) {
    const uint8_t menuProgress = animationProgress(millis(), _menuTransitionStart, _menuTransitionDuration);
    if (_menuTransitionMode == U8G2UI_TRANSITION_DISSOLVE) {
      if (menuProgress < 128) {
        drawMenuAt(*_menuFrom, _menuFromSelected, _menuFromScroll, offsetX, offsetY);
      } else {
        drawMenuAt(*_menuTo, _menuToSelected, _menuToScroll, offsetX, offsetY);
      }
      return;
    }

    int16_t fromX = 0;
    int16_t fromY = 0;
    int16_t toX = 0;
    int16_t toY = 0;
    transitionOffsets(_menuTransitionMode, menuProgress, fromX, fromY, toX, toY);
    drawMenuAt(*_menuFrom, _menuFromSelected, _menuFromScroll, offsetX + fromX, offsetY + fromY);
    drawMenuAt(*_menuTo, _menuToSelected, _menuToScroll, offsetX + toX, offsetY + toY);
    return;
  }

  (void)progress;
  drawMenuAt(*menu, _menuSelected[_menuDepth - 1], _menuScroll[_menuDepth - 1], offsetX, offsetY);
}

void U8g2UI::drawMenuAt(const U8g2UIMenu &menu, uint8_t selected, uint8_t scroll, int16_t offsetX, int16_t offsetY) {
  if (_display == nullptr || menu.items == nullptr) {
    return;
  }

  U8g2UIRect bounds = resolvedMenuBounds(menu);
  bounds.x += offsetX;
  bounds.y += offsetY;

  _display->setFont(_config.font);
  _display->setDrawColor(1);

  const uint8_t titleHeight = (_config.showMenuTitle && menu.title != nullptr && menu.title[0] != '\0') ? 11 : 0;
  if (titleHeight > 0) {
    _display->drawUTF8(bounds.x + 2, bounds.y + 9, menu.title);
    _display->drawHLine(bounds.x, bounds.y + titleHeight, bounds.w);
  }

  const int16_t areaX = bounds.x;
  const int16_t areaY = bounds.y + titleHeight + 1;
  const int16_t areaW = bounds.w;
  const int16_t areaH = bounds.h - titleHeight - 1;
  const uint8_t capacity = menuVisibleCapacity(menu);
  const int16_t itemW = menu.orientation == U8G2UI_HORIZONTAL ? uiMax16(1, menu.itemWidth) : areaW - (_config.drawScrollbars ? 3 : 0);
  const int16_t itemH = menu.orientation == U8G2UI_HORIZONTAL ? areaH : uiMax16(1, menu.itemHeight);
  const int16_t span = (menu.orientation == U8G2UI_HORIZONTAL ? itemW : itemH) + menu.gap;

  for (uint8_t slot = 0; slot < capacity; slot++) {
    const uint8_t itemIndex = scroll + slot;
    if (itemIndex >= menu.itemCount) {
      break;
    }

    const U8g2UIMenuItem &item = menu.items[itemIndex];
    const bool active = itemIndex == selected;
    const bool enabled = item.enabled;
    int16_t x = areaX;
    int16_t y = areaY;
    if (menu.orientation == U8G2UI_HORIZONTAL) {
      x += slot * span;
    } else {
      y += slot * span;
    }

    if (active) {
      _display->drawRBox(x, y, itemW, itemH, _config.itemRadius);
      _display->setDrawColor(0);
    } else {
      _display->setDrawColor(1);
    }

    if (item.icon != nullptr) {
      if (menu.orientation == U8G2UI_HORIZONTAL) {
        const int16_t iconX = x + uiMax16(0, (itemW - item.icon->width) / 2);
        drawIcon(iconX, y + 2, item.icon, active);
        drawTextBox(x, y + item.icon->height + 3, itemW, uiMax16(0, itemH - item.icon->height - 3), item.label, _config.font, true, active);
      } else {
        const int16_t iconY = y + uiMax16(0, (itemH - item.icon->height) / 2);
        drawIcon(x + 3, iconY, item.icon, active);
        drawTextBox(x + item.icon->width + 7, y, uiMax16(0, itemW - item.icon->width - 8), itemH, item.label, _config.font, false, active);
      }
    } else {
      drawTextBox(x + 2, y, itemW - 4, itemH, item.label, _config.font, menu.orientation == U8G2UI_HORIZONTAL, active);
    }

    if (!enabled) {
      _display->setDrawColor(active ? 0 : 1);
      _display->drawHLine(x + 2, y + itemH - 2, itemW - 4);
    }
    _display->setDrawColor(1);
  }

  if (_config.drawScrollbars && menu.itemCount > capacity) {
    if (menu.orientation == U8G2UI_VERTICAL) {
      const int16_t trackX = bounds.x + bounds.w - 2;
      const int16_t trackY = areaY;
      const int16_t trackH = uiMax16(1, areaH);
      const int16_t thumbH = uiMax16(2, (int32_t)trackH * capacity / menu.itemCount);
      const int16_t thumbY = trackY + ((int32_t)(trackH - thumbH) * scroll / uiMax16(1, menu.itemCount - capacity));
      _display->drawVLine(trackX, trackY, trackH);
      _display->drawBox(trackX - 1, thumbY, 3, thumbH);
    } else {
      const int16_t trackX = areaX;
      const int16_t trackY = bounds.y + bounds.h - 2;
      const int16_t trackW = uiMax16(1, areaW);
      const int16_t thumbW = uiMax16(2, (int32_t)trackW * capacity / menu.itemCount);
      const int16_t thumbX = trackX + ((int32_t)(trackW - thumbW) * scroll / uiMax16(1, menu.itemCount - capacity));
      _display->drawHLine(trackX, trackY, trackW);
      _display->drawBox(thumbX, trackY - 1, thumbW, 3);
    }
  }
}

void U8g2UI::enterSubmenu(const U8g2UIMenu &submenu) {
  if (_menuDepth == 0 || _menuDepth >= U8G2UI_MAX_MENU_DEPTH || _menuTransitionActive) {
    return;
  }

  const uint8_t fromDepth = _menuDepth - 1;
  const U8g2UIMenu *from = _menuStack[fromDepth];
  _menuFrom = from;
  _menuFromSelected = _menuSelected[fromDepth];
  _menuFromScroll = _menuScroll[fromDepth];

  _menuStack[_menuDepth] = &submenu;
  _menuSelected[_menuDepth] = 0;
  _menuScroll[_menuDepth] = 0;
  _menuDepth++;
  ensureMenuSelectionVisible();

  _menuTo = &submenu;
  _menuToSelected = _menuSelected[_menuDepth - 1];
  _menuToScroll = _menuScroll[_menuDepth - 1];
  _menuTransitionMode = from != nullptr && from->childTransition != U8G2UI_TRANSITION_NONE ? from->childTransition : _config.defaultMenuTransition;
  _menuTransitionDuration = _config.menuTransitionMs;

  if (_menuTransitionMode != U8G2UI_TRANSITION_NONE && _menuTransitionDuration > 0) {
    _menuTransitionStart = millis();
    _menuTransitionActive = true;
  }

  emitMenuEvent(currentMenuItem(), U8G2UI_EVENT_MENU_ENTER, U8G2UI_KEY_OK);
  invalidate();
}

void U8g2UI::ensureMenuSelectionVisible() {
  const U8g2UIMenu *menu = currentMenu();
  if (menu == nullptr || _menuDepth == 0) {
    return;
  }

  const uint8_t depth = _menuDepth - 1;
  if (_menuSelected[depth] >= menu->itemCount) {
    _menuSelected[depth] = menu->itemCount > 0 ? menu->itemCount - 1 : 0;
  }

  const uint8_t capacity = menuVisibleCapacity(*menu);
  if (_menuSelected[depth] < _menuScroll[depth]) {
    _menuScroll[depth] = _menuSelected[depth];
  } else if (_menuSelected[depth] >= _menuScroll[depth] + capacity) {
    _menuScroll[depth] = _menuSelected[depth] - capacity + 1;
  }
}

uint8_t U8g2UI::menuVisibleCapacity(const U8g2UIMenu &menu) const {
  U8g2UIRect bounds = resolvedMenuBounds(menu);
  const uint8_t titleHeight = (_config.showMenuTitle && menu.title != nullptr && menu.title[0] != '\0') ? 11 : 0;
  const int16_t areaW = uiMax16(1, bounds.w);
  const int16_t areaH = uiMax16(1, bounds.h - titleHeight - 1);
  const int16_t span = (menu.orientation == U8G2UI_HORIZONTAL ? uiMax16(1, menu.itemWidth) : uiMax16(1, menu.itemHeight)) + menu.gap;
  const int16_t capacity = menu.orientation == U8G2UI_HORIZONTAL ? areaW / span : areaH / span;
  return (uint8_t)uiMax16(1, capacity);
}

U8g2UIRect U8g2UI::resolvedMenuBounds(const U8g2UIMenu &menu) const {
  U8g2UIRect bounds = menu.bounds;
  if (bounds.w <= 0) {
    bounds.w = _config.width;
  }
  if (bounds.h <= 0) {
    bounds.h = _config.height;
  }
  return bounds;
}

void U8g2UI::transitionOffsets(U8g2UITransitionMode mode, uint8_t progress, int16_t &fromX, int16_t &fromY, int16_t &toX, int16_t &toY) const {
  const int16_t w = _config.width;
  const int16_t h = _config.height;
  const int16_t px = (int32_t)w * progress / 255;
  const int16_t py = (int32_t)h * progress / 255;

  fromX = 0;
  fromY = 0;
  toX = 0;
  toY = 0;

  switch (mode) {
  case U8G2UI_TRANSITION_PUSH_LEFT:
    fromX = -px;
    toX = w - px;
    break;
  case U8G2UI_TRANSITION_PUSH_RIGHT:
    fromX = px;
    toX = -w + px;
    break;
  case U8G2UI_TRANSITION_PUSH_UP:
    fromY = -py;
    toY = h - py;
    break;
  case U8G2UI_TRANSITION_PUSH_DOWN:
    fromY = py;
    toY = -h + py;
    break;
  case U8G2UI_TRANSITION_COVER_LEFT:
    toX = w - px;
    break;
  case U8G2UI_TRANSITION_COVER_RIGHT:
    toX = -w + px;
    break;
  case U8G2UI_TRANSITION_COVER_UP:
    toY = h - py;
    break;
  case U8G2UI_TRANSITION_COVER_DOWN:
    toY = -h + py;
    break;
  default:
    break;
  }
}
