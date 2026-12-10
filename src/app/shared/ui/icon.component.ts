import { Component, ElementRef, effect, input, viewChild } from '@angular/core';
import {
  ArrowUpDown,
  Ban,
  Bell,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  History,
  Info,
  KeyRound,
  LayoutDashboard,
  ListFilter,
  LoaderCircle,
  LogOut,
  Menu,
  Minus,
  Package,
  PanelLeft,
  Pencil,
  PieChart,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  ShoppingCart,
  TriangleAlert,
  Upload,
  UserRound,
  Users,
  Wallet,
  Warehouse,
  Wifi,
  WifiOff,
  X,
} from 'lucide';

const ICONS = {
  'layout-dashboard': LayoutDashboard,
  package: Package,
  warehouse: Warehouse,
  'shopping-cart': ShoppingCart,
  wallet: Wallet,
  receipt: Receipt,
  'pie-chart': PieChart,
  users: Users,
  clipboard: ClipboardList,
  user: UserRound,
  logout: LogOut,
  menu: Menu,
  x: X,
  bell: Bell,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-down': ChevronDown,
  search: Search,
  plus: Plus,
  minus: Minus,
  pencil: Pencil,
  eye: Eye,
  'eye-off': EyeOff,
  download: Download,
  upload: Upload,
  alert: TriangleAlert,
  info: Info,
  calendar: Calendar,
  check: Check,
  settings: Settings,
  reset: RotateCcw,
  ban: Ban,
  loader: LoaderCircle,
  panel: PanelLeft,
  wifi: Wifi,
  'wifi-off': WifiOff,
  database: Database,
  key: KeyRound,
  sort: ArrowUpDown,
  sheet: FileSpreadsheet,
  filter: ListFilter,
  history: History,
} as const;

export type IconName = keyof typeof ICONS;

@Component({
  selector: 'app-icon',
  host: { class: 'icon', '[class.spin]': 'spin()', '[attr.aria-hidden]': 'label() ? null : "true"', '[attr.aria-label]': 'label() || null', '[attr.role]': 'label() ? "img" : null' },
  template: `<svg #svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></svg>`,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly label = input('');
  readonly spin = input(false);
  private readonly svg = viewChild<ElementRef<SVGElement>>('svg');

  constructor() {
    effect(() => {
      const host = this.svg();
      const nodes = ICONS[this.name()];
      if (!host) {
        return;
      }
      const element = host.nativeElement;
      element.replaceChildren();
      for (const [tag, attrs] of nodes) {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [key, value] of Object.entries(attrs)) {
          node.setAttribute(key, String(value));
        }
        element.appendChild(node);
      }
    });
  }
}
