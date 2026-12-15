import * as THREE from 'three';
import { create } from 'zustand';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { cityImageFileName } from 'explorviz-frontend/src/utils/city-image/image-file';

/*
 * Saves the 3D canvas of the visualization as a PNG at the size it is shown. The canvas registers how to
 * render it (CityImageCaptureRegister); everything outside the canvas uses saveCityScreenshot.
 */

type CaptureFn = () => Promise<Blob>;

export const useCityImageCaptureStore = create<{ capture: CaptureFn | null }>(() => ({ capture: null }));

export function registerCityImageCapture(capture: CaptureFn) {
  useCityImageCaptureStore.setState({ capture });
}

export function unregisterCityImageCapture(capture: CaptureFn) {
  if (useCityImageCaptureStore.getState().capture === capture) {
    useCityImageCaptureStore.setState({ capture: null });
  }
}

/**
 * Renders the scene and reads the canvas out in the same frame, so the image never shows a cleared buffer.
 * Only the scene is rendered: overlays drawn by own passes (the minimap, the magnifier) and HTML on top of
 * the canvas are left out.
 */
export function renderCityImage(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): Promise<Blob> {
  if (gl.xr.isPresenting) {
    return Promise.reject(new Error('Screenshots cannot be taken during a VR or AR session'));
  }
  gl.render(scene, camera);
  // toBlob copies the canvas's pixels right away, before the next frame clears them
  return new Promise<Blob | null>((resolve) => gl.domElement.toBlob(resolve, 'image/png')).then((blob) => {
    if (!blob) {
      throw new Error('The browser could not encode the image');
    }
    return blob;
  });
}

/** Lets the browser download the blob as a file of the given name. */
function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoked later: some browsers start the download only after the click handler returns
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Downloads a PNG of the city, named after the Landscape. Rejects if no canvas shows a city. */
export async function saveCityScreenshot(): Promise<void> {
  const { capture } = useCityImageCaptureStore.getState();
  if (!capture) {
    throw new Error('There is no city to take a screenshot of');
  }
  const blob = await capture();
  const landscapeName = useLandscapeTokenStore.getState().token?.alias;
  downloadBlob(blob, cityImageFileName(landscapeName, new Date()));
}
