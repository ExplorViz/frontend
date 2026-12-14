import { ReactNode } from 'react';

interface SortableHeaderProps {
  children: ReactNode;
  /** The order of the rows by this column, or undefined if they are sorted by another column. */
  sortOrder: 'asc' | 'desc' | undefined;
  onSort(): void;
  className?: string;
}

/** Column title of an .eviz-table that sorts the rows by its column when clicked. */
export default function SortableHeader({ children, sortOrder, onSort, className }: SortableHeaderProps) {
  return (
    <th
      scope="col"
      className={className}
      aria-sort={sortOrder === 'asc' ? 'ascending' : sortOrder === 'desc' ? 'descending' : 'none'}
    >
      <button type="button" className="eviz-table-sort" onClick={onSort}>
        {children}
      </button>
    </th>
  );
}
