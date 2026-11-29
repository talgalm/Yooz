type SensorWithPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

export function requestMotionAccess() {
  const sensors = [window.DeviceOrientationEvent, window.DeviceMotionEvent] as unknown as Array<SensorWithPermission | undefined>;
  for (const sensor of sensors) {
    if (typeof sensor?.requestPermission === 'function') sensor.requestPermission().catch(() => undefined);
  }
}

export async function immersiveArSupported(): Promise<boolean> {
  try {
    return Boolean(await navigator.xr?.isSessionSupported('immersive-ar'));
  } catch {
    return false;
  }
}

export async function startImmersiveAr(overlayRoot: HTMLElement): Promise<XRSession | null> {
  if (!navigator.xr) return null;
  try {
    return await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['local'],
      optionalFeatures: ['dom-overlay', 'hit-test'],
      domOverlay: { root: overlayRoot },
    });
  } catch {
    return null;
  }
}
