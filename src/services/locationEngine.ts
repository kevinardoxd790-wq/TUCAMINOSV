import { EcoDataMode, ECO_DATA_MODES, GpsReading } from "../types/beacon";

export function isGeolocationSupported(): boolean {
  return typeof navigator !== "undefined" && "geolocation" in navigator;
}

export async function checkGeolocationPermission(): Promise<boolean> {
  if (!isGeolocationSupported()) return false;
  if (!("permissions" in navigator)) return false;
  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state === "granted";
  } catch {
    return false;
  }
}

export function requestSingleGpsPosition(): Promise<GpsReading> {
  return new Promise((resolve, reject) => {
    if (!isGeolocationSupported()) {
      reject(new Error("Tu navegador no soporta geolocalización."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: pos.coords.accuracy ?? 0,
          speedMps: pos.coords.speed ?? 0,
          bearingDeg: pos.coords.heading ?? 0,
          timestampMs: pos.timestamp || Date.now(),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error("Permiso de ubicación denegado en el navegador."));
        } else {
          reject(new Error("No se pudo obtener señal GPS en este momento."));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12_000,
        maximumAge: 10_000,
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

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      const now = Date.now();
      if (now - lastEmitMs < cfg.fastestIntervalMs && lastEmitMs > 0) {
        return;
      }
      lastEmitMs = now;
      onReading({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracyM: pos.coords.accuracy ?? 0,
        speedMps: pos.coords.speed ?? 0,
        bearingDeg: pos.coords.heading ?? 0,
        timestampMs: pos.timestamp || now,
      });
    },
    (err) => {
      if (err.code === err.PERMISSION_DENIED) {
        onError("Permiso de GPS denegado. Habilítalo en tu navegador.");
      }
    },
    {
      enableHighAccuracy: true,
      timeout: 15_000,
      maximumAge: cfg.minIntervalMs,
    }
  );

  return () => {
    navigator.geolocation.clearWatch(watchId);
  };
}
