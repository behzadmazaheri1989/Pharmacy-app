"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  ChevronLeft,
  LogOut,
  Menu,
  Moon,
  Pill,
  Search,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { useDemoRole } from "../../hooks/useDemoRole";
import { useLocalDatabase } from "../../hooks/useLocalDatabase";
import { useProducts } from "../../hooks/useProducts";
import { initializeDemoData } from "../../lib/demo-data";
import { addRecord } from "../../lib/local-database";
import {
  canAccessModule,
  clearDemoSession,
  getDemoRoleLabel,
} from "../../lib/demo-session";
import type { LocalRecord } from "../../types/local-record";
import {
  mainNavigation,
  moduleNavigation,
  type NavigationItem,
} from "../../constants/navigation";

interface SearchResult {
  id: string;
  title: string;
  detail: string;
  section: string;
  href: string;
}

function normalizeSearchText(value: unknown): string {
  return String(value ?? "")
    .toLocaleLowerCase()
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[\u200c\s]+/g, " ")
    .trim();
}

function recordSearchText(record: LocalRecord, keys: string[]): string {
  return keys.map((key) => String(record.values[key] ?? "")).join(" ");
}

function NavigationLink({
  item,
  active,
  onNavigate,
}: {
  item: NavigationItem;
  active: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const className = `sidebar-link${active ? " is-active" : ""}`;

  if (!item.href) {
    return (
      <span className={`${className} is-disabled`} aria-disabled="true">
        <Icon size={18} strokeWidth={1.8} />
        <span className="sidebar-link-label">{item.label}</span>
        <span className="sidebar-soon">بعداً</span>
      </span>
    );
  }

  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={className}
      href={item.href}
      onClick={onNavigate}
    >
      <Icon size={18} strokeWidth={1.8} />
      <span className="sidebar-link-label">{item.label}</span>
      {active && <ChevronLeft className="sidebar-chevron" size={16} />}
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    typeof window !== "undefined" &&
    window.localStorage.getItem("pharmacy-manager.theme") === "dark"
      ? "dark"
      : "light",
  );
  const [demoDataError, setDemoDataError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const { role } = useDemoRole();
  const { database } = useLocalDatabase();
  const { products } = useProducts();

  const searchResults = useMemo(() => {
    const query = normalizeSearchText(searchQuery);
    if (query.length < 2) return [];

    const results: SearchResult[] = [];
    const appendRecords = (
      records: LocalRecord[],
      section: string,
      href: string,
      titleKeys: string[],
      detailKeys: string[],
      searchKeys: string[],
    ) => {
      for (const record of records) {
        if (!normalizeSearchText(recordSearchText(record, searchKeys)).includes(query)) continue;
        results.push({
          id: `${section}-${record.id}`,
          title: recordSearchText(record, titleKeys) || section,
          detail: recordSearchText(record, detailKeys),
          section,
          href,
        });
      }
    };

    for (const product of products) {
      if (!normalizeSearchText([
        product.name,
        product.genericName,
        product.sku,
        product.barcode,
        product.manufacturer,
        product.supplier,
      ].join(" ")).includes(query)) continue;
      results.push({
        id: `product-${product.id}`,
        title: product.name,
        detail: `${product.sku} · ${product.supplier}`,
        section: "محصول",
        href: "/products",
      });
    }

    appendRecords(
      database.invoices,
      "فاکتور",
      "/invoices",
      ["invoiceNumber"],
      ["partyName", "customerName", "supplierName", "date"],
      ["invoiceNumber", "referenceNumber", "partyName", "customerName", "supplierName", "itemsSummary"],
    );
    appendRecords(
      database.purchaseOrders,
      "سفارش خرید",
      "/purchases",
      ["orderNumber"],
      ["supplierName", "orderDate", "status"],
      ["orderNumber", "invoiceNumber", "supplierName", "itemsSummary"],
    );
    appendRecords(
      database.suppliers,
      "شرکت پخش",
      "/suppliers",
      ["name"],
      ["brandName", "phone"],
      ["name", "brandName", "phone", "nationalId"],
    );
    appendRecords(
      database.customers,
      "مشتری",
      "/customers",
      ["name"],
      ["phone", "category"],
      ["name", "phone", "nationalId", "category"],
    );

    return results.slice(0, 10);
  }, [database, products, searchQuery]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        initializeDemoData();
      } catch (error) {
        setDemoDataError(
          error instanceof Error
            ? error.message
            : "بارگذاری اطلاعات نمونه با خطای غیرمنتظره روبه‌رو شد.",
        );
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function updateConnectivity() {
      setIsOnline(navigator.onLine);
    }
    updateConnectivity();
    window.addEventListener("online", updateConnectivity);
    window.addEventListener("offline", updateConnectivity);
    return () => {
      window.removeEventListener("online", updateConnectivity);
      window.removeEventListener("offline", updateConnectivity);
    };
  }, []);

  useEffect(() => {
    const basePath = pathname.split("/").slice(0, 2).join("/") || "/";
    if (
      pathname !== "/" &&
      basePath !== "/profile" &&
      !canAccessModule(role, basePath)
    ) {
      router.replace("/dashboard");
    }
  }, [pathname, role, router]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const labels: Record<string, string> = {
      "/dashboard": "داشبورد",
      "/products": "محصولات و داروها",
      "/inventory": "انبارداری",
      "/sales": "فروش",
      "/purchases": "خرید و سفارش‌ها",
      "/suppliers": "شرکت‌های پخش",
      "/invoices": "فاکتورها",
      "/customers": "مشتریان",
      "/finance": "مالی و حسابداری",
      "/reports": "گزارش‌ها",
      "/expiry": "تاریخ انقضا",
      "/users": "کاربران",
      "/notifications": "اعلان‌ها",
      "/audit-log": "تاریخچه فعالیت",
      "/settings": "تنظیمات",
      "/profile": "پروفایل",
    };
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
    try {
      addRecord("auditLogs", {
        actor: getDemoRoleLabel(role),
        action: "بازدید صفحه",
        entity: "صفحات سامانه",
        description: labels[pathname] ?? pathname,
        page: labels[pathname] ?? pathname,
        path: pathname,
        date,
        time,
      });
    } catch {
      // صفحه فعال می‌ماند حتی اگر ثبت تاریخچه در localStorage ناموفق باشد.
    }
  }, [pathname, role]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (!searchContainerRef.current?.contains(event.target as Node)) {
        setSearchOpen(false);
      }
    }
    function handleShortcut(event: KeyboardEvent) {
      if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !(event.target instanceof HTMLElement && (
          event.target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)
        ))
      ) {
        event.preventDefault();
        searchContainerRef.current?.querySelector("input")?.focus();
        setSearchOpen(true);
      }
      if (event.key === "Escape") setSearchOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleShortcut);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleShortcut);
    };
  }, []);

  function toggleTheme() {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem("pharmacy-manager.theme", nextTheme);
  }

  function logout() {
    clearDemoSession();
    router.push("/");
  }

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <div className="workspace">
      {menuOpen && (
        <button
          aria-label="بستن منو"
          className="sidebar-backdrop"
          onClick={closeMenu}
          type="button"
        />
      )}
      <aside className={`app-sidebar${menuOpen ? " is-open" : ""}`}>
        <div className="sidebar-brand-row">
          <Link className="sidebar-brand" href="/dashboard" onClick={closeMenu}>
            <span className="sidebar-brand-icon">
              <Pill size={21} />
            </span>
            <span>
              <strong>داروخانه‌من</strong>
              <small>سامانه مدیریت داروخانه</small>
            </span>
          </Link>
          <button
            aria-label="بستن منو"
            className="icon-button mobile-menu-close"
            onClick={closeMenu}
            type="button"
          >
            <X size={19} />
          </button>
        </div>

        <div className="sidebar-section-title">مدیریت</div>
        <nav aria-label="منوی اصلی" className="sidebar-navigation">
          {mainNavigation.filter((item) => canAccessModule(role, item.href ?? "")).map((item) => (
            <NavigationLink
              active={pathname === item.href}
              item={item}
              key={item.label}
              onNavigate={closeMenu}
            />
          ))}
        </nav>

        <div className="sidebar-section-title upcoming-title">ماژول‌ها</div>
        <nav aria-label="ماژول‌های سامانه" className="sidebar-navigation">
          {moduleNavigation
            .filter((item) => canAccessModule(role, item.href ?? ""))
            .map((item) => (
              <NavigationLink
                active={pathname === item.href}
                item={item}
                key={item.label}
                onNavigate={closeMenu}
              />
            ))}
        </nav>

        <div className="sidebar-storage-note">
          <ShieldCheck size={17} />
          <span>
            <strong>ذخیره‌سازی محلی</strong>
            <small>اطلاعات روی همین مرورگر است</small>
          </span>
        </div>
      </aside>

      <div className="workspace-main">
        {!isOnline && (
          <div className="offline-banner" role="status">
            اتصال اینترنت قطع است؛ این نسخه با اطلاعات ذخیره‌شده روی مرورگر کار می‌کند.
          </div>
        )}
        <header className="workspace-header">
          <div className="header-start">
            <button
              aria-label="باز کردن منو"
              className="icon-button mobile-menu-open"
              onClick={() => setMenuOpen(true)}
              type="button"
            >
              <Menu size={20} />
            </button>
            <div className="header-search-container" ref={searchContainerRef}>
              <div className="header-search">
              <Search aria-hidden="true" size={17} />
              <input
                aria-label="جست‌وجو در سامانه"
                autoComplete="off"
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                placeholder="جست‌وجوی محصول، فاکتور، شرکت..."
                value={searchQuery}
              />
              {searchQuery ? (
                <button
                  aria-label="پاک‌کردن جست‌وجو"
                  className="header-search-clear"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchOpen(true);
                  }}
                  type="button"
                >
                  <X size={14} />
                </button>
              ) : <kbd>/</kbd>}
              </div>
              {searchOpen && searchQuery.trim().length >= 2 && (
                <div aria-label="نتایج جست‌وجو" className="header-search-results">
                  {searchResults.length ? searchResults.map((result) => (
                    <Link
                      className="header-search-result"
                      href={result.href}
                      key={result.id}
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery("");
                      }}
                    >
                      <span>
                        <strong>{result.title}</strong>
                        {result.detail && <small>{result.detail}</small>}
                      </span>
                      <span className="header-search-result-meta">
                        {result.section}
                        <ChevronLeft size={14} />
                      </span>
                    </Link>
                  )) : (
                    <p className="header-search-empty">نتیجه‌ای برای «{searchQuery.trim()}» پیدا نشد.</p>
                  )}
                  {searchResults.length === 10 && (
                    <small className="header-search-limit">برای دیدن نتایج بیشتر، جست‌وجو را دقیق‌تر کنید.</small>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="header-actions">
            <span className="demo-badge">نسخه آزمایشی</span>
            <button
              aria-label={theme === "light" ? "فعال‌کردن حالت تاریک" : "فعال‌کردن حالت روشن"}
              className="icon-button"
              onClick={toggleTheme}
              title={theme === "light" ? "حالت تاریک" : "حالت روشن"}
              type="button"
            >
              {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            <Link
              aria-label="رفتن به مرکز اعلان‌ها"
              className="icon-button notification-button"
              href="/notifications"
            >
              <Bell size={19} />
            </Link>
            <div className="header-divider" />
            <Link className="profile-chip" href="/profile">
              <span className="profile-avatar">
                {role === "admin" ? "م" : "ک"}
              </span>
              <span className="profile-copy">
                <strong>
                  {getDemoRoleLabel(role)}
                </strong>
                <small>
                  {role === "employee" ? "کارمند" : getDemoRoleLabel(role)}
                </small>
              </span>
            </Link>
            <button
              aria-label="خروج از پنل"
              className="icon-button"
              onClick={logout}
              title="خروج"
              type="button"
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>
        {demoDataError && (
          <div className="storage-error" role="alert">
            {demoDataError}
          </div>
        )}
        <main className="workspace-content">{children}</main>
      </div>
    </div>
  );
}
