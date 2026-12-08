import {
  BeaconStatus,
  EcoDataMode,
  GpsReading,
  LiveBeacon,
} from "../types/beacon";
import { normalizeCode } from "../utils/shareCodeCodec";
import {
  getActiveBroadcast,
  getOrCreateDeviceId,
  saveActiveBroadcast,
} from "./dataPreferences";

const RELAY_BASE_HTTPS = "https://ntfy.sh";

export async function deriveTopic(rawCode: string): Promise<string> {
  const clean = normalizeCode(rawCode) ?? rawCode.trim().toUpperCase();
  const data = new TextEncoder().encode(`tucaminosv-live-v1:${clean}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return `tcsv-${hex.slice(0, 20)}`;
}

export function encodeBeaconPayload(b: LiveBeacon): string {
  return JSON.stringify({
    c: b.shareCode,
    o: b.ownerId,
    a: b.hostAlias,
    la: b.lat,
    ln: b.lng,
    ac: b.accuracyM,
    sp: b.speedMps,
    br: b.bearingDeg,
    st: b.status,
    em: b.ecoMode,
    q: b.seq,
    cr: b.createdAtMs,
    up: b.updatedAtMs,
  });
}

export function parseBeaconPayload(rawJson: string): LiveBeacon | null {
  if (!rawJson.trim()) return null;
  try {
    const obj = JSON.parse(rawJson);
    const code = typeof obj.c === "string" ? obj.c : "";
    if (!code) return null;
    const status =
      typeof obj.st === "string" && obj.st in BeaconStatus
        ? (obj.st as BeaconStatus)
        : BeaconStatus.LIVE;
    const ecoMode =
      typeof obj.em === "string" && obj.em in EcoDataMode
        ? (obj.em as EcoDataMode)
        : EcoDataMode.EXTREME;
    return {
      shareCode: code,
      ownerId: typeof obj.o === "string" ? obj.o : "",
      hostAlias: typeof obj.a === "string" && obj.a ? obj.a : "Mi ubicación",
      lat: Number(obj.la) || 0,
      lng: Number(obj.ln) || 0,
      accuracyM: Number(obj.ac) || 0,
      speedMps: Number(obj.sp) || 0,
      bearingDeg: Number(obj.br) || 0,
      status,
      ecoMode,
      seq: Number(obj.q) || 1,
      createdAtMs: Number(obj.cr) || 0,
      updatedAtMs: Number(obj.up) || 0,
    };
  } catch {
    return null;
  }
}

export function parseNtfyEnvelope(line: string): LiveBeacon | null {
  if (!line.trim()) return null;
  try {
    const env = JSON.parse(line);
    if (env.event !== "message" || typeof env.message !== "string") return null;
    return parseBeaconPayload(env.message);
  } catch {
    return null;
  }
}

export function extractLatestFromNdjson(ndjson: string): LiveBeacon | null {
  if (!ndjson.trim()) return null;
  let best: LiveBeacon | null = null;
  for (const line of ndjson.split(/\r?\n/)) {
    const parsed = parseNtfyEnvelope(line);
    if (!parsed) continue;
    if (
      !best ||
      parsed.seq > best.seq ||
      (parsed.seq === best.seq && parsed.updatedAtMs > best.updatedAtMs)
    ) {
      best = parsed;
    }
  }
  return best;
}

async function publishBeacon(beacon: LiveBeacon): Promise<number> {
  const topic = await deriveTopic(beacon.shareCode);
  const payload = encodeBeaconPayload(beacon);
  const byteCount = new TextEncoder().encode(payload).length;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await fetch(`${RELAY_BASE_HTTPS}/${topic}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Title": "loc",
          "X-Priority": "2",
        },
        body: payload,
      });

      if (resp.status === 429 && attempt === 0) {
        const retrySec = Math.min(5, Math.max(1, Number(resp.headers.get("Retry-After")) || 2));
        await new Promise((r) => setTimeout(r, retrySec * 1000));
        continue;
      }

      if (!resp.ok) {
        throw new Error(`Error enviando ubicación (${resp.status})`);
      }

      return byteCount;
    } catch (err) {
      if (attempt >= 1) {
        throw err instanceof Error
          ? err
          : new Error("No se pudo enviar la ubicación en tiempo real");
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  throw new Error("No se pudo enviar la ubicación en tiempo real");
}

export async function createLiveBeacon(
  shareCode: string,
  hostAlias: string,
  reading: GpsReading,
  ecoMode: EcoDataMode
): Promise<number> {
  const ownerId = getOrCreateDeviceId();
  const now = Date.now();
  const beacon: LiveBeacon = {
    shareCode,
    ownerId,
    hostAlias: hostAlias.trim().slice(0, 40) || "Mi ubicación",
    lat: reading.lat,
    lng: reading.lng,
    accuracyM: reading.accuracyM,
    speedMps: reading.speedMps,
    bearingDeg: reading.bearingDeg,
    status: BeaconStatus.LIVE,
    ecoMode,
    seq: 1,
    createdAtMs: now,
    updatedAtMs: now,
  };
  const bytes = await publishBeacon(beacon);
  saveActiveBroadcast(beacon);
  return bytes;
}

export async function publishPositionDelta(
  shareCode: string,
  reading: GpsReading,
  seq: number
): Promise<number> {
  const existing = getActiveBroadcast();
  const ownerId = existing?.ownerId || getOrCreateDeviceId();
  const now = Date.now();
  const updated: LiveBeacon = {
    shareCode,
    ownerId,
    hostAlias: existing?.hostAlias || "Mi ubicación",
    lat: reading.lat,
    lng: reading.lng,
    accuracyM: reading.accuracyM,
    speedMps: reading.speedMps,
    bearingDeg: reading.bearingDeg,
    status: existing?.status ?? BeaconStatus.LIVE,
    ecoMode: existing?.ecoMode ?? EcoDataMode.EXTREME,
    seq,
    createdAtMs: existing?.createdAtMs || now,
    updatedAtMs: now,
  };
  const bytes = await publishBeacon(updated);
  saveActiveBroadcast(updated);
  return bytes;
}

export async function updateBeaconState(
  shareCode: string,
  status: BeaconStatus,
  ecoMode: EcoDataMode,
  hostAlias: string,
  seq: number
): Promise<number> {
  const existing = getActiveBroadcast();
  const ownerId = existing?.ownerId || getOrCreateDeviceId();
  const now = Date.now();
  const updated: LiveBeacon = {
    shareCode,
    ownerId,
    hostAlias: hostAlias.trim().slice(0, 40) || existing?.hostAlias || "Mi ubicación",
    lat: existing?.lat ?? 0,
    lng: existing?.lng ?? 0,
    accuracyM: existing?.accuracyM ?? 0,
    speedMps: existing?.speedMps ?? 0,
    bearingDeg: existing?.bearingDeg ?? 0,
    status,
    ecoMode,
    seq: Math.max(seq, (existing?.seq ?? 1) + 1),
    createdAtMs: existing?.createdAtMs || now,
    updatedAtMs: now,
  };
  const bytes = await publishBeacon(updated);
  if (status === BeaconStatus.ENDED) {
    saveActiveBroadcast(null);
  } else {
    saveActiveBroadcast(updated);
  }
  return bytes;
}

export async function fetchLatestBeaconByCode(rawCode: string): Promise<LiveBeacon | null> {
  const code = normalizeCode(rawCode);
  if (!code) throw new Error("Código de ubicación inválido.");
  const topic = await deriveTopic(code);
  const resp = await fetch(`${RELAY_BASE_HTTPS}/${topic}/json?poll=1&since=12h`, {
    cache: "no-store",
  });
  if (!resp.ok) {
    throw new Error(`Error consultando ubicación (${resp.status})`);
  }
  const body = await resp.text();
  return extractLatestFromNdjson(body);
}

export function subscribeBeaconByCode(
  rawCode: string,
  callbacks: {
    onBeacon: (beacon: LiveBeacon | null) => void;
    onError: (err: Error) => void;
  }
): () => void {
  const code = normalizeCode(rawCode);
  if (!code) {
    callbacks.onError(new Error("Código de ubicación inválido."));
    return () => {};
  }

  let closed = false;
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let pollTimer: number | null = null;
  let latestSeq = 0;
  let latestUpdatedAt = 0;

  const emitIfNewer = (candidate: LiveBeacon) => {
    if (candidate.shareCode.toUpperCase() !== code) return;
    const moved =
      candidate.seq > latestSeq ||
      candidate.updatedAtMs > latestUpdatedAt;
    if (moved) {
      latestSeq = Math.max(latestSeq, candidate.seq);
      latestUpdatedAt = Math.max(latestUpdatedAt, candidate.updatedAtMs);
      callbacks.onBeacon(candidate);
    }
  };

  const pollOnce = async () => {
    if (closed) return;
    try {
      const latest = await fetchLatestBeaconByCode(code);
      if (!closed && latest) {
        emitIfNewer(latest);
      }
    } catch {
      // Keep running quietly; WebSocket / next poll will recover
    }
  };

  const start = async () => {
    try {
      const existing = await fetchLatestBeaconByCode(code);
      if (closed) return;
      if (existing) {
        emitIfNewer(existing);
      } else {
        callbacks.onBeacon(null);
      }
    } catch (err) {
      if (!closed) {
        callbacks.onError(
          err instanceof Error ? err : new Error("No se pudo seguir la ubicación")
        );
      }
      return;
    }

    // Reliable 4s HTTP poll backup ensures receiver sees movement even if WebSocket stalls on mobile networks
    pollTimer = window.setInterval(() => {
      void pollOnce();
    }, 4000);

    const topic = await deriveTopic(code);
    const wsBase = RELAY_BASE_HTTPS.replace(/^https:\/\//, "wss://").replace(/^http:\/\//, "ws://");
    let firstConnect = true;

    const connectWs = () => {
      if (closed) return;
      const sinceParam = firstConnect ? "2m" : "1m";
      firstConnect = false;
      const ws = new WebSocket(`${wsBase}/${topic}/ws?since=${sinceParam}`);
      socket = ws;

      ws.onmessage = (event) => {
        if (closed || typeof event.data !== "string") return;
        const parsed = parseNtfyEnvelope(event.data);
        if (parsed) emitIfNewer(parsed);
      };

      ws.onerror = () => {
        ws.close();
      };

      ws.onclose = () => {
        if (closed) return;
        reconnectTimer = window.setTimeout(async () => {
          if (closed) return;
          await pollOnce();
          connectWs();
        }, 3500);
      };
    };

    connectWs();
  };

  void start();

  return () => {
    closed = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
    }
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
    }
    if (socket) {
      try {
        socket.close(1000, "closed");
      } catch {
        // ignore
      }
    }
  };
}
