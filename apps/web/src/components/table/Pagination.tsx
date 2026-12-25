import { Pagination as PagePicker } from "@tutly/ui/pagination";

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  pageSize: number;
  total?: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

/** Screens still on the older props. New code uses `@tutly/ui/pagination`. */
export function Pagination({
  currentPage,
  totalPages,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
}: PaginationProps) {
  return (
    <PagePicker
      page={currentPage}
      pageSize={pageSize}
      total={total ?? totalPages * pageSize}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
    />
  );
}
