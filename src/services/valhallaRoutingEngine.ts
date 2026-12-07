import {
  ActiveRoute,
  GpsReading,
  RouteLatLng,
  RouteManeuver,
  TrafficAlert,
  TravelMode,
  TRAVEL_MODE_CONFIG,
} from "../types/beacon";
import { distanceMeters } from "../utils/shareCodeCodec";

export function decodePolyline(encoded: string, precision: number): RouteLatLng[] {
  const poly: RouteLatLng[] = [];
  let index = 0;
  const len = encoded.length;
  let lat = 0;
  let lng = 0;

  while (index < len) {
    let b: number;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < len);
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    if (index >= len) break;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < len);
    const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    poly.push({ lat: lat / precision, lng: lng / precision });
  }
  return poly;
}

async function fetchValhallaRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  mode: TravelMode
): Promise<ActiveRoute> {
  const body: Record<string, unknown> = {
    locations: [
      { lat: fromLat, lon: fromLng },
      { lat: toLat, lon: toLng },
    ],
    costing: TRAVEL_MODE_CONFIG[mode].valhallaCosting,
    language: "es-ES",
    directions_type: "instructions",
    directions_options: {
      units: "kilometers",
      language: "es-ES",
    },
  };

  if (mode === TravelMode.VEHICLE) {
    body.costing_options = {
      auto: {
        ignore_oneways: false,
        ignore_restrictions: false,
        ignore_closures: false,
        ignore_access: false,
        shortest: false,
        use_highways: 0.7,
      },
    };
  }

  const resp = await fetch("https://valhalla1.openstreetmap.de/route", {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      "X-Client-Id": "tucaminosv-web-app",
    },
    body: JSON.stringify(body),
  });

  const rawText = await resp.text();
  const byteCount = new TextEncoder().encode(rawText).length;

  if (!resp.ok) {
    let errMsg = `No se encontró ruta (${resp.status})`;
    try {
      const parsed = JSON.parse(rawText);
      if (parsed?.error) errMsg = parsed.error;
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }

  const root = JSON.parse(rawText);
  const trip = root.trip;
  const summary = trip.summary;
  const totalKm = Number(summary.length) || 0;
  const totalSec = Math.round(Number(summary.time) || 0);
  const firstLeg = trip.legs[0];
  const points = decodePolyline(firstLeg.shape, 1e6);

  const maneuvers: RouteManeuver[] = Array.isArray(firstLeg.maneuvers)
    ? firstLeg.maneuvers.map(
        (m: {
          instruction?: string;
          length?: number;
          time?: number;
          street_names?: string[];
        }) => ({
          instruction: m.instruction || "Continúa por la ruta",
          lengthMeters: (Number(m.length) || 0) * 1000,
          timeSeconds: Math.round(Number(m.time) || 0),
          streetName: Array.isArray(m.street_names) && m.street_names[0] ? m.street_names[0] : null,
        })
      )
    : [];

  const lastPt = points[points.length - 1];
  const endGap = lastPt ? distanceMeters(lastPt.lat, lastPt.lng, toLat, toLng) : 0;

  return {
    travelMode: mode,
    points,
    totalDistanceMeters: totalKm * 1000,
    totalTimeSeconds: totalSec,
    maneuvers,
    destLat: toLat,
    destLng: toLng,
    endGapMeters: endGap,
    bytesDownloaded: byteCount,
  };
}

async function fetchOsrmDrivingFallback(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): Promise<ActiveRoute> {
  const resp = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=polyline`
  );
  const rawText = await resp.text();
  const byteCount = new TextEncoder().encode(rawText).length;

  if (!resp.ok) {
    throw new Error(`Error de ruta (${resp.status})`);
  }

  const root = JSON.parse(rawText);
  const routeObj = root.routes[0];
  const points = decodePolyline(routeObj.geometry, 1e5);
  const lastPt = points[points.length - 1];
  const endGap = lastPt ? distanceMeters(lastPt.lat, lastPt.lng, toLat, toLng) : 0;

  return {
    travelMode: TravelMode.VEHICLE,
    points,
    totalDistanceMeters: Number(routeObj.distance) || 0,
    totalTimeSeconds: Math.round(Number(routeObj.duration) || 0),
    maneuvers: [],
    destLat: toLat,
    destLng: toLng,
    endGapMeters: endGap,
    bytesDownloaded: byteCount,
  };
}

export async function calculateRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  mode: TravelMode
): Promise<ActiveRoute> {
  try {
    return await fetchValhallaRoute(fromLat, fromLng, toLat, toLng, mode);
  } catch (err) {
    if (mode === TravelMode.VEHICLE) {
      return await fetchOsrmDrivingFallback(fromLat, fromLng, toLat, toLng);
    }
    throw err;
  }
}

function computeBearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLon = toRad(lng2 - lng1);
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function angularDifferenceDeg(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

export function evaluateTrafficRules(
  myLocation: GpsReading | null,
  route: ActiveRoute | null,
  mode: TravelMode
): TrafficAlert | null {
  if (mode !== TravelMode.VEHICLE || !route) return null;

  if (route.endGapMeters > 45) {
    return { type: "PEDESTRIAN_ONLY", gapMeters: Math.round(route.endGapMeters) };
  }

  if (myLocation && myLocation.speedMps >= 2.2 && route.points.length >= 2) {
    let bestIdx = -1;
    let bestDist = Number.MAX_VALUE;
    for (let i = 0; i < route.points.length - 1; i++) {
      const p = route.points[i];
      const d = distanceMeters(myLocation.lat, myLocation.lng, p.lat, p.lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0 && bestDist <= 38) {
      const a = route.points[bestIdx];
      const b = route.points[bestIdx + 1];
      const segLen = distanceMeters(a.lat, a.lng, b.lat, b.lng);
      if (segLen >= 8) {
        const expectedBearing = computeBearingDeg(a.lat, a.lng, b.lat, b.lng);
        const diff = angularDifferenceDeg(myLocation.bearingDeg, expectedBearing);
        if (diff > 130) {
          return {
            type: "WRONG_WAY",
            streetName: route.maneuvers[0]?.streetName ?? null,
          };
        }
      }
    }
  }

  return null;
}

export function minDistanceToRouteMeters(lat: number, lng: number, route: ActiveRoute): number {
  if (route.points.length === 0) return Number.MAX_VALUE;
  let minD = Number.MAX_VALUE;
  for (const pt of route.points) {
    const d = distanceMeters(lat, lng, pt.lat, pt.lng);
    if (d < minD) minD = d;
  }
  return minD;
}
