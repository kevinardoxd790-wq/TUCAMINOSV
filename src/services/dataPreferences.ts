import {
  BeaconStatus,
  EcoDataMode,
  LiveBeacon,
  OptimizationSettings,
  SavedBeaconLink,
} from "../types/beacon";

const KEYS = {
  ECO_MODE: "tcsv_eco_mode",
  CACHE_ONLY: "tcsv_offline_map_cache_only",
  DISPLAY_NAME: "tcsv_user_display_name",
  SAVED_LINKS: "tcsv_saved_links_json",
  DEVICE_ANON_ID: "tcsv_device_anon_id",
  ACTIVE_BROADCAST: "tcsv_active_broadcast_json",
};

export function getOptimizationSettings(): OptimizationSettings {
  const rawMode = localStorage.getItem(KEYS.ECO_MODE);
  const ecoMode =
    rawMode && rawMode in EcoDataMode ? (rawMode as EcoDataMode) : EcoDataMode.EXTREME;
  const offlineMapCacheOnly = localStorage.getItem(KEYS.CACHE_ONLY) === "true";
  return { ecoMode, offlineMapCacheOnly };
}

export function setEcoMode(mode: EcoDataMode): void {
  localStorage.setItem(KEYS.ECO_MODE, mode);
}

export function setOfflineMapCacheOnly(enabled: boolean): void {
  localStorage.setItem(KEYS.CACHE_ONLY, enabled ? "true" : "false");
}

export function getDisplayName(): string {
  return localStorage.getItem(KEYS.DISPLAY_NAME) || "Mi ubicación";
}

export function setDisplayName(name: string): void {
  const safe = name.trim().slice(0, 40) || "Mi ubicación";
  localStorage.setItem(KEYS.DISPLAY_NAME, safe);
}

export function getOrCreateDeviceId(): string {
  const existing = localStorage.getItem(KEYS.DEVICE_ANON_ID);
  if (existing && existing.trim()) return existing;
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const created = `sv-${hex}`;
  localStorage.setItem(KEYS.DEVICE_ANON_ID, created);
  return created;
}

export function getActiveBroadcast(): LiveBeacon | null {
  const raw = localStorage.getItem(KEYS.ACTIVE_BROADCAST);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as LiveBeacon;
    if (!parsed.shareCode) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveBroadcast(beacon: LiveBeacon | null): void {
  if (!beacon || beacon.status === BeaconStatus.ENDED) {
    localStorage.removeItem(KEYS.ACTIVE_BROADCAST);
  } else {
    localStorage.setItem(KEYS.ACTIVE_BROADCAST, JSON.stringify(beacon));
  }
}

export function getSavedLinks(): SavedBeaconLink[] {
  const raw = localStorage.getItem(KEYS.SAVED_LINKS);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((item) => item && typeof item.shareCode === "string" && item.shareCode.trim());
  } catch {
    return [];
  }
}

export function upsertSavedLink(link: SavedBeaconLink): SavedBeaconLink[] {
  const current = getSavedLinks().filter((item) => item.shareCode !== link.shareCode);
  const next = [link, ...current].slice(0, 20);
  localStorage.setItem(KEYS.SAVED_LINKS, JSON.stringify(next));
  return next;
}

export function deleteSavedLink(shareCode: string): SavedBeaconLink[] {
  const next = getSavedLinks().filter((item) => item.shareCode !== shareCode);
  localStorage.setItem(KEYS.SAVED_LINKS, JSON.stringify(next));
  return next;
}
