import Link from "next/link";

export default function NotFound() {
  return (
    <main className="error-page">
      <span>404</span>
      <h1>صفحه پیدا نشد</h1>
      <p>نشانی واردشده در این سامانه وجود ندارد.</p>
      <Link className="primary-button" href="/dashboard">بازگشت به داشبورد</Link>
    </main>
  );
}
