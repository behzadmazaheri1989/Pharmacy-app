"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="error-page">
      <h1>خطای غیرمنتظره در سامانه</h1>
      <p>می‌توانید عملیات را دوباره انجام دهید.</p>
      <div className="module-heading-actions">
        <button className="primary-button" onClick={reset} type="button">تلاش دوباره</button>
        <Link className="secondary-button" href="/dashboard">بازگشت به داشبورد</Link>
      </div>
    </main>
  );
}
