type SensorWithPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

export async function requestMotionAccess(): Promise<void> {
  const sensors = [window.DeviceOrientationEvent, window.DeviceMotionEvent] as unknown as Array<SensorWithPermission | undefined>;
  await Promise.allSettled(sensors.map((sensor) => sensor?.requestPermission?.()));
}

export async function immersiveArSupported(): Promise<boolean> {
  try {
    return Boolean(await navigator.xr?.isSessionSupported('immersive-ar'));
  } catch {
    return false;
  }
}

export function endSession(session: XRSession | null) {
  session?.end().catch(() => undefined);
}

function showsTheGame(session: XRSession): boolean {
  return Boolean(session.domOverlayState);
}

export async function startImmersiveAr(overlayRoot: HTMLElement): Promise<XRSession | null> {
  if (!navigator.xr) return null;
  try {
    const session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['local', 'dom-overlay'],
      optionalFeatures: ['hit-test'],
      domOverlay: { root: overlayRoot },
    });
    if (showsTheGame(session)) return session;
    endSession(session);
    return null;
  } catch {
    return null;
  }
}
