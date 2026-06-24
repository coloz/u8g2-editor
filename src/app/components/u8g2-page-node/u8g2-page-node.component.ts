import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { U8g2Page, U8g2Widget } from '../../models/editor.model';

export interface U8g2PageNodeData {
  page: U8g2Page;
  projectWidth: number;
  projectHeight: number;
  pageScale: number;
  pagePadding: number;
  pageHeaderHeight: number;
  selectedPageId: string;
  selectedWidgetId: string;
}

@Component({
  selector: 'app-u8g2-page-node',
  standalone: true,
  templateUrl: './u8g2-page-node.component.html',
  styleUrl: './u8g2-page-node.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class U8g2PageNodeComponent {
  @Input({ required: true }) data!: U8g2PageNodeData;

  pageCardWidth(data = this.data): number {
    return data.projectWidth * data.pageScale + data.pagePadding * 2;
  }

  pageCardHeight(data = this.data): number {
    return data.projectHeight * data.pageScale + data.pagePadding + data.pageHeaderHeight;
  }

  minorGridId(pageId: string): string {
    return `minor-grid-${this.svgId(pageId)}`;
  }

  majorGridId(pageId: string): string {
    return `major-grid-${this.svgId(pageId)}`;
  }

  widgetTextY(widget: U8g2Widget): number {
    if (widget.type === 'button') {
      return widget.y + widget.h - 4;
    }

    return widget.y + widget.h - 2;
  }

  widgetTextX(widget: U8g2Widget): number {
    if (widget.type === 'button' || widget.type === 'value') {
      const value = widget.type === 'value' ? String(widget.value) : widget.text;
      const estimate = Math.min(widget.w - 2, value.length * 5);
      return widget.x + Math.max(1, Math.round((widget.w - estimate) / 2));
    }

    return widget.x + 1;
  }

  fontPreviewSize(widget: U8g2Widget): number {
    if (widget.font.includes('7x14')) {
      return 12;
    }
    if (widget.font.includes('5x8')) {
      return 7;
    }
    if (widget.font.includes('unifont')) {
      return 10;
    }
    return 9;
  }

  progressWidth(widget: U8g2Widget): number {
    const range = widget.max - widget.min;
    if (range <= 0 || widget.w <= 2) {
      return 0;
    }

    const value = Math.min(widget.max, Math.max(widget.min, widget.value));
    return Math.round(((value - widget.min) / range) * (widget.w - 2));
  }

  checkboxPath(widget: U8g2Widget): string {
    return `M ${widget.x + 1} ${widget.y + 4} L ${widget.x + 3} ${widget.y + 6} L ${
      widget.x + 7
    } ${widget.y + 1}`;
  }

  sliderKnobX(widget: U8g2Widget): number {
    const range = widget.max - widget.min;
    if (range <= 0) {
      return widget.x + 2;
    }
    const value = Math.min(widget.max, Math.max(widget.min, widget.value));
    return widget.x + 2 + Math.round(((value - widget.min) / range) * Math.max(0, widget.w - 8));
  }

  canEmitClick(widget: U8g2Widget): boolean {
    return canEmitWidgetClick(widget);
  }

  widgetHitX(widget: U8g2Widget): number {
    return Math.max(0, widget.x - 1);
  }

  widgetHitY(widget: U8g2Widget): number {
    return Math.max(0, widget.y - 1);
  }

  widgetHitHeight(widget: U8g2Widget): number {
    return Math.max(widget.h + 2, 4);
  }

  private svgId(value: string): string {
    return value.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'page';
  }
}

export function canEmitWidgetClick(widget: U8g2Widget): boolean {
  return ['button', 'checkbox', 'toggle'].includes(widget.type);
}
