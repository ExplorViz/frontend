import { ReactNode } from 'react';

interface PanelContentProps<T> {
  /** The component to show, chosen with the panel buttons in the navbar. */
  shown: T | null;
  contents: {
    value: T;
    /** Heading of the panel, defaults to the value. Null for contents with their own heading. */
    title?: string | null;
    content: ReactNode;
  }[];
}

/** The card of the left or the right panel, showing one of its components. */
export default function PanelContent<T>({ shown, contents }: PanelContentProps<T>) {
  const selected = contents.find((c) => c.value === shown);
  if (!selected) {
    return null;
  }

  const title = selected.title === undefined ? String(selected.value) : selected.title;

  return (
    <div className="card panel-card">
      <div className="card-body d-flex flex-column">
        {title && <h5 className="text-center">{title}</h5>}
        {selected.content}
      </div>
    </div>
  );
}
