import { useThree } from '@react-three/fiber';
import {
  registerCityImageCapture,
  renderCityImage,
  unregisterCityImageCapture,
} from 'explorviz-frontend/src/utils/city-image/capture';
import { useEffect } from 'react';

/** Lets the UI outside the canvas take screenshots of the city (see saveCityScreenshot). */
export default function CityImageCaptureRegister() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    const capture = async () => {
      try {
        return await renderCityImage(gl, scene, camera);
      } finally {
        // Overlays that render in their own passes (e.g. the minimap) are back with the next frame
        invalidate();
      }
    };
    registerCityImageCapture(capture);
    return () => unregisterCityImageCapture(capture);
  }, [gl, scene, camera, invalidate]);

  return null;
}
