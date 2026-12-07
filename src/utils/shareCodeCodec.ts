export interface ParsedExternalLocation {
  lat: number;
  lng: number;
  label?: string;
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_REGEX = /^[A-Z0-9_-]{6,16}$/;
const LINK_REGEX =
  /(?:rutaviva:\/\/track\/|https?:\/\/(?:tucamino\.sv|rutaviva\.app)\/track\/|[?&]track=|\/track\/)([A-Za-z0-9_-]{6,16})/i;
const GEO_LABEL_REGEX = /\(([^()]{1,60})\)/;
const COORDS_REGEX = /(-?\d{1,2}\.\d{3,})\s*[,\s]+\s*(-?\d{1,3}\.\d{3,})/;

export function generateShareCode(): string {
  const randomBytes = new Uint8Array(6);
  crypto.getRandomValues(randomBytes);
  let code = "RV";
  for (let i = 0; i < 6; i++) {
    code += ALPHABET[randomBytes[i] % ALPHABET.length];
  }
  return code;
}

export function normalizeCode(input?: string | null): string | null {
  if (!input || !input.trim()) return null;
  const trimmed = input.trim();
  const linkMatch = LINK_REGEX.exec(trimmed);
  const candidate = (linkMatch?.[1] ?? trimmed)
    .toUpperCase()
    .replace(/-/g, "")
    .replace(/\s+/g, "");
  return CODE_REGEX.test(candidate) ? candidate : null;
}

export function formatForDisplay(rawCode: string): string {
  const clean = normalizeCode(rawCode) ?? rawCode.toUpperCase();
  if (clean.length === 8 && clean.startsWith("RV")) {
    return `RV-${clean.substring(2, 5)}-${clean.substring(5, 8)}`;
  }
  return clean;
}

export function buildExclusiveDeepLink(rawCode: string): string {
  const clean = normalizeCode(rawCode) ?? rawCode.trim().toUpperCase();
  return `rutaviva://track/${clean}`;
}

export function buildWebShareLink(rawCode: string): string {
  const clean = normalizeCode(rawCode) ?? rawCode.trim().toUpperCase();
  if (typeof window !== "undefined") {
    const cleanPath = window.location.pathname.replace(/\/track\/[A-Za-z0-9_-]+\/?$/i, "/");
    const url = new URL(window.location.origin + cleanPath);
    url.searchParams.set("track", clean);
    return url.toString();
  }
  return `https://tucamino.sv/track/${clean}`;
}

export function parseSharedLocation(input?: string | null): ParsedExternalLocation | null {
  if (!input || !input.trim()) return null;
  const trimmed = input.trim();
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    decoded = trimmed;
  }

  const prioritizedPatterns = [
    /[?&](?:q|query|ll|destination)=(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/,
    /geo:(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/,
    COORDS_REGEX,
  ];

  for (const regex of prioritizedPatterns) {
    const match = regex.exec(decoded);
    if (!match) continue;
    const lat = Number.parseFloat(match[1]);
    const lng = Number.parseFloat(match[2]);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180 &&
      (lat !== 0 || lng !== 0)
    ) {
      const labelMatch = GEO_LABEL_REGEX.exec(decoded);
      const label = labelMatch?.[1]?.trim() || undefined;
      return { lat, lng, label };
    }
  }
  return null;
}

export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const earthRadiusM = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusM * c;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  if (meters < 10_000) return `${(meters / 1000).toFixed(2)} km`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatEta(distanceM: number, speedMps: number): string {
  const effectiveSpeedMps = speedMps > 0.8 ? speedMps : 1.4;
  const minutes = Math.max(1, Math.round(distanceM / effectiveSpeedMps / 60));
  if (minutes < 60) return `~${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remMin = minutes % 60;
  return `~${hours}h ${remMin}m`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRelativeTime(timestampMs?: number | null, nowMs = Date.now()): string {
  if (!timestampMs) return "Sincronizando...";
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 5) return "Hace un instante";
  if (diffSec < 60) return `Hace ${diffSec}s`;
  if (diffSec < 3600) return `Hace ${Math.floor(diffSec / 60)} min`;
  return `Hace ${Math.floor(diffSec / 3600)} h`;
}
