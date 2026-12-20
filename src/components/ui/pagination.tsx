"use client";

const numberFormatter = new Intl.NumberFormat("fa-IR");

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
}: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, pageCount);
  if (total === 0) return null;

  return (
    <div className="pagination-bar">
      {onPageSizeChange && (
        <label className="pagination-size">
          <span>تعداد صفحه</span>
          <select
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            value={pageSize}
          >
            <option value="10">۱۰</option>
            <option value="20">۲۰</option>
            <option value="50">۵۰</option>
          </select>
        </label>
      )}
      <span className="pagination-summary">
        صفحه {numberFormatter.format(currentPage)} از {numberFormatter.format(pageCount)}
      </span>
      <div className="pagination-actions">
        <button
          className="secondary-button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          type="button"
        >
          قبلی
        </button>
        <button
          className="secondary-button"
          disabled={currentPage >= pageCount}
          onClick={() => onPageChange(currentPage + 1)}
          type="button"
        >
          بعدی
        </button>
      </div>
    </div>
  );
}
