import { ComponentProps, lazy, Suspense } from 'react';

const TraceTimeline = lazy(
  () =>
    import('explorviz-frontend/src/components/visualization/page-setup/sidebar/toolbar/trace-replayer/trace-timeline')
);

/** The trace timeline, whose chart library (Plotly) is only loaded once a timeline is shown. */
export default function LazyTraceTimeline(props: ComponentProps<typeof TraceTimeline>) {
  return (
    <Suspense>
      <TraceTimeline {...props} />
    </Suspense>
  );
}
