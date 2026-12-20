"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { setDemoRole } from "../lib/demo-session";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  LockKeyhole,
  Pill,
  ShieldCheck,
  ShoppingBag,
  Stethoscope,
  UserRound,
} from "lucide-react";

import type { DemoRole } from "../lib/demo-session";
type UserRole = DemoRole;

const roles: { id: UserRole; label: string }[] = [
  { id: "admin", label: "مدیر سیستم" },
  { id: "purchase", label: "مسئول خرید" },
  { id: "inventory", label: "مسئول انبار" },
  { id: "sales", label: "مسئول فروش" },
  { id: "accountant", label: "حسابدار" },
  { id: "employee", label: "کارمند داروخانه" },
  { id: "viewer", label: "مشاهده‌گر" },
];

export default function Home() {
  const router = useRouter();
  const [role, setRole] = useState<UserRole>("admin");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setDemoRole(role);
      router.push("/dashboard");
    } catch {
      setMessage("ورود نمایشی انجام نشد؛ ذخیره‌سازی مرورگر در دسترس نیست.");
    }
  }

  return (
    <main className="login-page">
      <div className="login-shell">
        <section className="login-panel" aria-labelledby="login-title">
          <div className="brand brand-mobile" aria-label="داروخانه من">
            <span className="brand-icon">
              <Pill size={22} strokeWidth={2.2} />
            </span>
            <span>داروخانه‌من</span>
          </div>

          <div className="login-content">
            <div className="welcome-copy">
              <span className="eyebrow">به پنل مدیریت خوش آمدید</span>
              <h1 id="login-title">ورود به حساب کاربری</h1>
              <p>برای ادامه، اطلاعات حساب خود را وارد کنید.</p>
            </div>

            <div className="role-picker" aria-label="نوع حساب">
              {roles.map((item) => (
                <button
                  aria-pressed={role === item.id}
                  className={`role-option${role === item.id ? " is-active" : ""}`}
                  key={item.id}
                  onClick={() => {
                    setRole(item.id);
                    setMessage("");
                  }}
                  type="button"
                >
                  {item.id === "admin" ? (
                    <ShieldCheck size={18} />
                  ) : item.id === "purchase" ? (
                    <ShoppingBag size={18} />
                  ) : (
                    <Stethoscope size={18} />
                  )}
                  {item.label}
                </button>
              ))}
            </div>

            <form className="login-form" onSubmit={handleSubmit}>
              <label className="field-label" htmlFor="username">
                نام کاربری
              </label>
              <div className="input-wrap">
                <UserRound
                  aria-hidden="true"
                  className="input-icon"
                  size={19}
                />
                <input
                  autoComplete="username"
                  id="username"
                  name="username"
                  placeholder="نام کاربری خود را وارد کنید"
                  required
                />
              </div>

              <div className="password-label-row">
                <label className="field-label" htmlFor="password">
                  رمز عبور
                </label>
                <button
                  className="text-button"
                  onClick={() =>
                    setMessage(
                      "برای بازیابی رمز عبور با مدیر سامانه تماس بگیرید.",
                    )
                  }
                  type="button"
                >
                  رمز عبور را فراموش کرده‌اید؟
                </button>
              </div>
              <div className="input-wrap">
                <LockKeyhole
                  aria-hidden="true"
                  className="input-icon"
                  size={19}
                />
                <input
                  autoComplete="current-password"
                  id="password"
                  name="password"
                  placeholder="رمز عبور خود را وارد کنید"
                  required
                  type={showPassword ? "text" : "password"}
                />
                <button
                  aria-label={
                    showPassword ? "پنهان کردن رمز عبور" : "نمایش رمز عبور"
                  }
                  className="visibility-button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  type="button"
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>

              <label className="remember-option">
                <input name="remember" type="checkbox" />
                <span>مرا به خاطر بسپار</span>
              </label>

              <button className="submit-button" type="submit">
                ورود به پنل
                <ArrowLeft aria-hidden="true" size={18} />
              </button>

              <p aria-live="polite" className="form-message" role="status">
                {message}
              </p>
              <p className="demo-login-note">
                ورود این نسخه نمایشی است؛ احراز هویت واقعی هنوز فعال نیست.
              </p>
            </form>

            <p className="login-footer">
              ورود شما به‌عنوان{" "}
              <strong>
                {roles.find((item) => item.id === role)?.label ??
                  "کارمند داروخانه"}
              </strong>{" "}
              ثبت خواهد شد.
            </p>
          </div>

          <p className="copyright">© ۱۴۰۵ داروخانه‌من · تمامی حقوق محفوظ است</p>
        </section>

        <aside className="visual-panel">
          <div className="visual-topbar">
            <div className="brand" aria-label="داروخانه من">
              <span className="brand-icon">
                <Pill size={22} strokeWidth={2.2} />
              </span>
              <span>داروخانه‌من</span>
            </div>
            <span className="secure-badge">
              <ShieldCheck size={15} />
              محیط آزمایشی
            </span>
          </div>

          <div className="visual-copy">
            <span className="visual-kicker">مدیریت هوشمند، ساده و مطمئن</span>
            <h2>
              همه‌چیز برای
              <br />
              <span>داروخانه‌ی شما</span>
            </h2>
            <p>
              فروش، موجودی و امور روزانه داروخانه را
              <br className="desktop-break" /> یک‌جا و با خیال راحت مدیریت کنید.
            </p>
          </div>

          <div className="dashboard-art" aria-hidden="true">
            <div className="art-glow" />
            <div className="art-orbit orbit-one" />
            <div className="art-orbit orbit-two" />
            <div className="art-cross">
              <span />
              <span />
            </div>
            <div className="art-card">
              <div className="art-card-header">
                <span className="art-card-dot" />
                <span className="art-card-line" />
                <span className="art-card-menu">•••</span>
              </div>
              <div className="art-card-body">
                <div className="art-stat">
                  <span className="art-stat-label" />
                  <span className="art-stat-value" />
                </div>
                <div className="art-stat-icon">
                  <Pill size={22} />
                </div>
              </div>
              <div className="art-chart">
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="art-chart-baseline" />
            </div>
            <div className="floating-pill">
              <Pill size={18} />
              <span>
                <i />
                <i />
                <i />
              </span>
            </div>
            <div className="floating-check">
              <ShieldCheck size={21} />
            </div>
          </div>

          <div className="visual-bottom">
            <span className="bottom-mark">
              <ShieldCheck size={17} />
            </span>
            <span>اطلاعات شما با امنیت محافظت می‌شود</span>
            <span className="bottom-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
        </aside>
      </div>
    </main>
  );
}
