import 'bootstrap/dist/css/bootstrap.min.css';
import Application from 'explorviz-frontend/src/pages/application.tsx';
import 'explorviz-frontend/src/scss/app.scss';
import 'explorviz-frontend/src/utils/instrumentation/otel-setup.ts';
import { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

// Every page is loaded when it is first shown, so that none waits for the code
// of the others: the list of landscapes not for the 3D visualization, and the
// visualization not for the rest.
const loadVisualization = () => import('explorviz-frontend/src/pages/visualization.tsx');
const Landscapes = lazy(() => import('explorviz-frontend/src/pages/landscapes.tsx'));
const Privacy = lazy(() => import('explorviz-frontend/src/pages/privacy.tsx'));
const Settings = lazy(() => import('explorviz-frontend/src/pages/settings.tsx'));
const Visualization = lazy(loadVisualization);

// A landscape is what is usually opened next, so the visualization is fetched
// as soon as the browser has time for it; opening a landscape then does not
// wait for it. A failure here does not matter, the page asks again.
const whenIdle = window.requestIdleCallback ?? ((callback) => setTimeout(callback, 2000));
whenIdle(() => loadVisualization().catch(() => {}));

/** A page within its own boundary, so what surrounds it (the navigation bar) stays while it loads. */
const page = (Page) => (
  <Suspense>
    <Page />
  </Suspense>
);

ReactDOM.createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/privacy" element={page(Privacy)} />
      <Route element={<Application />}>
        <Route path="/" element={<Navigate to="/landscapes" />} />
        <Route path="/landscapes" element={page(Landscapes)} />
        <Route path="/visualization">
          <Route index element={page(Visualization)} />
          <Route path="/visualization/:mode" element={page(Visualization)} />
        </Route>
        <Route path="/settings" element={page(Settings)} />
        <Route path="*" element={<Navigate to="/landscapes" />} />
      </Route>
    </Routes>
  </BrowserRouter>
);
