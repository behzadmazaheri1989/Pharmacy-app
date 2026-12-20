"use client";

import { useState, type FormEvent } from "react";
import { CircleAlert, LockKeyhole, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDemoRole } from "../../hooks/useDemoRole";
import { clearDemoSession } from "../../lib/demo-session";
import { getDemoRoleLabel } from "../../lib/demo-session";

export function ProfileView() {
  const { role } = useDemoRole();
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");

  function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword.length < 6) {
      setMessage("رمز عبور جدید باید حداقل ۶ کاراکتر باشد.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage("تکرار رمز عبور با رمز جدید یکسان نیست.");
      return;
    }
    if (!currentPassword) {
      setMessage("رمز عبور فعلی را وارد کنید.");
      return;
    }
    window.localStorage.setItem("pharmacy-manager.profile-password", newPassword);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setMessage("رمز عبور نمایشی ذخیره شد.");
  }

  function logout() {
    clearDemoSession();
    router.push("/");
  }

  return (
    <main className="page-stack">
      <div className="page-heading">
        <div>
          <div className="breadcrumbs"><span>حساب کاربری</span><span>/</span><strong>پروفایل</strong></div>
          <h1>پروفایل کاربر</h1>
          <p>اطلاعات حساب نمایشی و تنظیمات ورود این مرورگر.</p>
        </div>
      </div>

      <section className="profile-grid">
        <article className="content-card profile-summary-card">
          <span className="profile-large-avatar">{role === "admin" ? "م" : "ک"}</span>
          <h2>{getDemoRoleLabel(role)}</h2>
          <p>{getDemoRoleLabel(role)}</p>
          <span className="status-pill status-available">
            <ShieldCheck size={14} /> فعال
          </span>
        </article>

        <article className="content-card password-card">
          <div className="profile-section-heading">
            <UserRound size={20} />
            <div><h2>اطلاعات نقش</h2><p>نقش فعلی فقط برای رابط کاربری است.</p></div>
          </div>
          <dl className="profile-details">
            <div><dt>نقش</dt><dd>{getDemoRoleLabel(role)}</dd></div>
            <div><dt>حالت ورود</dt><dd>نمایشی و محلی</dd></div>
          </dl>

          <form className="profile-password-form" onSubmit={changePassword}>
            <h3><LockKeyhole size={17} /> تغییر رمز نمایشی</h3>
            <label className="form-field"><span>رمز فعلی</span><input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
            <label className="form-field"><span>رمز جدید</span><input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></label>
            <label className="form-field"><span>تکرار رمز جدید</span><input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>
            {message && (
              <p className={message.includes("ذخیره") ? "profile-success" : "profile-error"} role="status">
                {!message.includes("ذخیره") && <CircleAlert size={15} />} {message}
              </p>
            )}
            <button className="primary-button" type="submit">ذخیره رمز نمایشی</button>
          </form>
        </article>
      </section>

      <button className="secondary-button profile-logout" onClick={logout} type="button">
        <LogOut size={16} /> خروج از پنل
      </button>
    </main>
  );
}
