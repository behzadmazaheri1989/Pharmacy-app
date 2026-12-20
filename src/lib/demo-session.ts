export type DemoRole =
  | "admin"
  | "purchase"
  | "inventory"
  | "sales"
  | "accountant"
  | "employee"
  | "viewer";

interface DemoSessionSnapshot {
  role: DemoRole;
  error: string;
}

const STORAGE_KEY = "pharmacy-manager.demo-role";
const subscribers = new Set<() => void>();
const defaultSnapshot: DemoSessionSnapshot = { role: "admin", error: "" };

let cachedToken: string | undefined;
let cachedSnapshot = defaultSnapshot;

function publish(token: string, snapshot: DemoSessionSnapshot): void {
  cachedToken = token;
  cachedSnapshot = snapshot;
  subscribers.forEach((subscriber) => subscriber());
}

export function getDemoSessionSnapshot(): DemoSessionSnapshot {
  if (typeof window === "undefined") return defaultSnapshot;

  try {
    const storedRole = window.sessionStorage.getItem(STORAGE_KEY);
    const allowedRoles: DemoRole[] = [
      "admin",
      "purchase",
      "inventory",
      "sales",
      "accountant",
      "employee",
      "viewer",
    ];
    const role: DemoRole = allowedRoles.includes(storedRole as DemoRole)
      ? (storedRole as DemoRole)
      : "admin";
    const token = `value:${role}`;
    if (cachedToken === token) return cachedSnapshot;
    cachedToken = token;
    cachedSnapshot = { role, error: "" };
    return cachedSnapshot;
  } catch {
    const token = "error:session-storage";
    if (cachedToken === token) return cachedSnapshot;
    cachedToken = token;
    cachedSnapshot = {
      role: "admin",
      error: "ذخیره نقش نمایشی در این مرورگر امکان‌پذیر نیست.",
    };
    return cachedSnapshot;
  }
}

export function getServerDemoSessionSnapshot(): DemoSessionSnapshot {
  return defaultSnapshot;
}

export function subscribeToDemoSession(subscriber: () => void): () => void {
  subscribers.add(subscriber);
  return () => subscribers.delete(subscriber);
}

export function setDemoRole(role: DemoRole): void {
  window.sessionStorage.setItem(STORAGE_KEY, role);
  publish(`value:${role}`, { role, error: "" });
}

export function clearDemoSession(): void {
  window.sessionStorage.removeItem(STORAGE_KEY);
  publish("value:admin", { role: "admin", error: "" });
}

export function getDemoRoleLabel(role: DemoRole): string {
  const labels: Record<DemoRole, string> = {
    admin: "مدیر سیستم",
    purchase: "مسئول خرید",
    inventory: "مسئول انبار",
    sales: "مسئول فروش",
    accountant: "حسابدار",
    employee: "کارمند داروخانه",
    viewer: "مشاهده‌گر",
  };
  return labels[role];
}

export function canAccessModule(role: DemoRole, href: string): boolean {
  if (role === "admin") return true;
  if (role === "viewer") {
    return ["/dashboard", "/reports", "/notifications", "/profile"].includes(href);
  }
  if (role === "purchase") {
    return [
      "/dashboard",
      "/products",
      "/purchases",
      "/suppliers",
      "/invoices",
      "/expiry",
      "/reports",
      "/notifications",
      "/profile",
    ].includes(href);
  }
  if (role === "inventory") {
    return [
      "/dashboard",
      "/products",
      "/inventory",
      "/expiry",
      "/notifications",
      "/profile",
    ].includes(href);
  }
  if (role === "sales") {
    return [
      "/dashboard",
      "/products",
      "/sales",
      "/customers",
      "/invoices",
      "/notifications",
      "/profile",
    ].includes(href);
  }
  if (role === "accountant") {
    return [
      "/dashboard",
      "/invoices",
      "/suppliers",
      "/customers",
      "/finance",
      "/reports",
      "/notifications",
      "/profile",
    ].includes(href);
  }
  return [
    "/dashboard",
    "/products",
    "/inventory",
    "/sales",
    "/purchases",
    "/invoices",
    "/customers",
    "/expiry",
    "/notifications",
    "/profile",
  ].includes(href);
}
