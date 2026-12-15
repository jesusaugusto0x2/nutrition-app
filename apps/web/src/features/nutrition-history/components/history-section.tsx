import { type ReactNode, useId } from 'react';

/** Titled card of the nutrition history, in the form and to read. */
export function HistorySection({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-card border bg-surface px-6 py-5.5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={titleId} className="m-0 text-section font-bold">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
