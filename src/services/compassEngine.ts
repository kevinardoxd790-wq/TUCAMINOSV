export interface CompassPermissionResult {
  supported: boolean;
  granted: boolean;
}

interface DeviceOrientationEventWithWebkit extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

interface DeviceOrientationStaticWithPermission {
  requestPermission?: () => Promise<"granted" | "denied">;
}

export async function requestCompassPermission(): Promise<CompassPermissionResult> {
  if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) {
    return { supported: false, granted: false };
  }
  const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationStaticWithPermission;
  if (typeof ctor.requestPermission === "function") {
    try {
      const res = await ctor.requestPermission();
      return { supported: true, granted: res === "granted" };
    } catch {
      return { supported: true, granted: false };
    }
  }
  return { supported: true, granted: true };
}

function getScreenOrientationAngle(): number {
  if (typeof window === "undefined") return 0;
  if (window.screen?.orientation && typeof window.screen.orientation.angle === "number") {
    return window.screen.orientation.angle;
  }
  const legacyAngle = (window as unknown as { orientation?: number }).orientation;
  return typeof legacyAngle === "number" ? legacyAngle : 0;
}

export function subscribeCompassHeading(onHeading: (headingDeg: number) => void): () => void {
  if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) {
    return () => {};
  }

  let smoothedHeading: number | null = null;
  let lastEmitMs = 0;

  const smoothAndEmit = (rawDeg: number) => {
    const normalized = ((rawDeg % 360) + 360) % 360;
    if (smoothedHeading === null) {
      smoothedHeading = normalized;
    } else {
      let delta = normalized - smoothedHeading;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      if (Math.abs(delta) < 1.2) return;
      smoothedHeading = ((smoothedHeading + delta * 0.28) % 360 + 360) % 360;
    }

    const now = performance.now();
    if (now - lastEmitMs < 60) return;
    lastEmitMs = now;
    onHeading(smoothedHeading);
  };

  const handleOrientation = (ev: Event) => {
    const event = ev as DeviceOrientationEventWithWebkit;
    if (typeof event.webkitCompassHeading === "number" && Number.isFinite(event.webkitCompassHeading)) {
      smoothAndEmit(event.webkitCompassHeading + getScreenOrientationAngle());
      return;
    }

    if (typeof event.alpha === "number" && Number.isFinite(event.alpha)) {
      // Android / W3C absolute orientation: compass heading = 360 - alpha + screenAngle
      const heading = 360 - event.alpha + getScreenOrientationAngle();
      smoothAndEmit(heading);
    }
  };

  const hasAbsolute = "ondeviceorientationabsolute" in window;
  if (hasAbsolute) {
    window.addEventListener("deviceorientationabsolute", handleOrientation, true);
  } else {
    window.addEventListener("deviceorientation", handleOrientation, true);
  }

  return () => {
    if (hasAbsolute) {
      window.removeEventListener("deviceorientationabsolute", handleOrientation, true);
    } else {
      window.removeEventListener("deviceorientation", handleOrientation, true);
    }
  };
}

export function computeRouteInitialBearing(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const phi1 = toRad(fromLat);
  const phi2 = toRad(toLat);
  const dLon = toRad(toLng - fromLng);
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}
