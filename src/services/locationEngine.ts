import { EcoDataMode, ECO_DATA_MODES, GpsReading } from "../types/beacon";

export function isGeolocationSupported(): boolean {
  return typeof navigator !== "undefined" && "geolocation" in navigator;
}

export async function checkGeolocationPermission(): Promise<"granted" | "prompt" | "denied"> {
  if (!isGeolocationSupported()) return "denied";
  if (!("permissions" in navigator)) return "prompt";
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state;
  } catch {
    return "prompt";
  }
}

function toReading(pos: GeolocationPosition): GpsReading {
  return {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracyM: pos.coords.accuracy ?? 0,
    speedMps: pos.coords.speed ?? 0,
    bearingDeg: pos.coords.heading ?? 0,
    timestampMs: pos.timestamp || Date.now(),
  };
}

function formatGeolocationError(err: GeolocationPositionError): string {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "El GPS requiere conexión segura (HTTPS).";
  }
  if (err.code === err.PERMISSION_DENIED) {
    return "Permiso de ubicación denegado. Actívalo en el candado del navegador.";
  }
  if (err.code === err.POSITION_UNAVAILABLE) {
    return "Ubicación no disponible. Activa el GPS o Wi-Fi del dispositivo.";
  }
  return "Tiempo de espera agotado buscando tu ubicación real. Intenta de nuevo.";
}

/**
 * Obtains the freshest, highest-accuracy real GPS fix possible.
 * If the initial fix is coarse (> 150m, typical IP/Wi-Fi fallback), briefly listens
 * up to 2.5s for a tighter GPS lock before resolving.
 */
export function requestSingleGpsPosition(): Promise<GpsReading> {
  return new Promise((resolve, reject) => {
    if (!isGeolocationSupported()) {
      reject(new Error("Tu navegador no soporta geolocalización."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (initialPos) => {
        const initial = toReading(initialPos);
        if (initial.accuracyM > 0 && initial.accuracyM <= 150) {
          resolve(initial);
          return;
        }

        // Initial fix is coarse — wait briefly for real GPS lock if available
        let best = initial;
        let settled = false;
        let watchId: number | null = null;

        const finish = () => {
          if (settled) return;
          settled = true;
          if (watchId !== null) {
            navigator.geolocation.clearWatch(watchId);
          }
          resolve(best);
        };

        const timer = window.setTimeout(finish, 2500);

        watchId = navigator.geolocation.watchPosition(
          (pos) => {
            const candidate = toReading(pos);
            if (candidate.accuracyM > 0 && candidate.accuracyM < best.accuracyM) {
              best = candidate;
            }
            if (best.accuracyM > 0 && best.accuracyM <= 80) {
              window.clearTimeout(timer);
              finish();
            }
          },
          () => {
            window.clearTimeout(timer);
            finish();
          },
          {
            enableHighAccuracy: true,
            timeout: 4000,
            maximumAge: 0,
          }
        );
      },
      (err) => {
        reject(new Error(formatGeolocationError(err)));
      },
      {
        enableHighAccuracy: true,
        timeout: 15_000,
        maximumAge: 0,
      }
    );
  });
}

export function watchGpsPosition(
  ecoMode: EcoDataMode,
  onReading: (reading: GpsReading) => void,
  onError: (message: string) => void
): () => void {
  if (!isGeolocationSupported()) {
    onError("Tu navegador no soporta geolocalización.");
    return () => {};
  }

  const cfg = ECO_DATA_MODES[ecoMode];
  let lastEmitMs = 0;
  let lastEmittedAccuracy = Infinity;

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      const now = Date.now();
      const reading = toReading(pos);
      const acc = reading.accuracyM > 0 ? reading.accuracyM : 9999;

      // Ignore sudden bogus coarse cell/IP jumps when we already have a recent accurate GPS lock
      if (
        lastEmitMs > 0 &&
        now - lastEmitMs < 20_000 &&
        lastEmittedAccuracy <= 60 &&
        acc > 500
      ) {
        return;
      }

      // Never throttle if accuracy improved meaningfully (e.g. IP fallback -> real GPS lock)
      const accuracyImproved =
        acc < lastEmittedAccuracy * 0.75 || (acc <= 40 && lastEmittedAccuracy > 60);

      if (!accuracyImproved && lastEmitMs > 0 && now - lastEmitMs < cfg.fastestIntervalMs) {
        return;
      }

      lastEmitMs = now;
      lastEmittedAccuracy = acc;
      onReading(reading);
    },
    (err) => {
      if (err.code === err.PERMISSION_DENIED) {
        onError(formatGeolocationError(err));
      }
    },
    {
      enableHighAccuracy: true,
      timeout: 18_000,
      maximumAge: 0,
    }
  );

  return () => {
    navigator.geolocation.clearWatch(watchId);
  };
}
