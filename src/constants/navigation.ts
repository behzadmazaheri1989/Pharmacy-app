import {
  Activity,
  BookOpenCheck,
  Bell,
  Boxes,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardList,
  FileText,
  Pill,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Users,
  WalletCards,
  type LucideIcon,
} from "lucide-react";

export interface NavigationItem {
  label: string;
  href?: string;
  icon: LucideIcon;
  comingSoon?: boolean;
}

export const mainNavigation: NavigationItem[] = [
  { label: "داشبورد", href: "/dashboard", icon: ChartNoAxesCombined },
  { label: "محصولات و داروها", href: "/products", icon: Pill },
];

export const moduleNavigation: NavigationItem[] = [
  { label: "انبارداری", href: "/inventory", icon: Boxes },
  { label: "فروش", href: "/sales", icon: ShoppingCart },
  { label: "خرید و سفارش‌ها", href: "/purchases", icon: ShoppingBag },
  { label: "شرکت‌های پخش", href: "/suppliers", icon: Truck },
  { label: "فاکتورها", href: "/invoices", icon: FileText },
  { label: "مشتریان", href: "/customers", icon: Users },
  { label: "مالی و حسابداری", href: "/finance", icon: WalletCards },
  { label: "گزارش‌ها", href: "/reports", icon: Activity },
  { label: "تاریخ انقضا", href: "/expiry", icon: CalendarDays },
  { label: "کاربران", href: "/users", icon: ClipboardList },
  { label: "اعلان‌ها", href: "/notifications", icon: Bell },
  { label: "تاریخچه فعالیت", href: "/audit-log", icon: BookOpenCheck },
  { label: "تنظیمات", href: "/settings", icon: Settings },
];
