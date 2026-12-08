import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import {
  ActiveRoute,
  ElSalvadorPlace,
  GpsReading,
  LiveBeacon,
  TrackingIntent,
  TrafficAlert,
  TravelMode,
} from "../types/beacon";
import { DEFAULT_LAT, DEFAULT_LNG } from "../services/elSalvadorPlaces";
import { computeRouteInitialBearing } from "../services/compassEngine";

if (typeof window !== "undefined") {
  maplibregl.setWorkerUrl(new URL(maplibreWorkerUrl, window.location.href).href);
}

const WAZE_STYLE_URL = "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
const TILE_CACHE_NAME = "tucaminosv-waze-tiles-v1";
const ROUTE_SOURCE_ID = "tucaminosv-route-source";
const ROUTE_CASING_LAYER_ID = "tucaminosv-route-casing";
const ROUTE_LINE_LAYER_ID = "tucaminosv-route-line";

function createSkyBlueArrowElement(): HTMLDivElement {
  const wrapper = document.createElement("div");
  wrapper.style.width = "54px";
  wrapper.style.height = "54px";
  wrapper.style.display = "flex";
  wrapper.style.alignItems = "center";
  wrapper.style.justifyContent = "center";
  wrapper.style.pointerEvents = "none";

  wrapper.innerHTML = `
    <div style="position:relative;width:54px;height:54px;display:flex;align-items:center;justify-content:center;">
      <div class="user-dot-pulse" style="position:absolute;width:44px;height:44px;border-radius:9999px;background:rgba(56,189,248,0.35);"></div>
      <svg width="42" height="42" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 4px 10px rgba(2,132,199,0.45));">
        <path d="M24 5L40 39L24 31.5L8 39L24 5Z" fill="#38BDF8" stroke="#FFFFFF" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M24 9.5L34.5 34L24 29.2V9.5Z" fill="#0EA5E9" opacity="0.45"/>
      </svg>
    </div>
  `;
  return wrapper;
}

function createDestinationPinElement(): HTMLDivElement {
  const wrapper = document.createElement("div");
  wrapper.style.width = "46px";
  wrapper.style.height = "46px";
  wrapper.style.display = "flex";
  wrapper.style.alignItems = "center";
  wrapper.style.justifyContent = "center";
  wrapper.style.cursor = "pointer";

  wrapper.innerHTML = `
    <div style="position:relative;width:46px;height:46px;display:flex;align-items:center;justify-content:center;">
      <div class="user-dot-pulse" style="position:absolute;width:42px;height:42px;border-radius:9999px;background:rgba(14,165,233,0.32);"></div>
      <div style="position:relative;width:22px;height:22px;border-radius:9999px;background:#0284C7;border:3.5px solid #FFFFFF;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(2,132,199,0.45);">
        <div style="width:6px;height:6px;border-radius:9999px;background:#FFFFFF;"></div>
      </div>
    </div>
  `;
  return wrapper;
}

interface RouteFeatureCollection {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    properties: Record<string, never>;
    geometry: {
      type: "LineString";
      coordinates: [number, number][];
    };
  }>;
}

function buildRouteFeatureCollection(
  myLocation: GpsReading | null,
  targetPt: [number, number] | null,
  activeRoute: ActiveRoute | null
): RouteFeatureCollection {
  const coords: [number, number][] =
    activeRoute && activeRoute.points.length >= 2
      ? activeRoute.points.map((p) => [p.lng, p.lat])
      : myLocation && targetPt
        ? [
            [myLocation.lng, myLocation.lat],
            [targetPt[0], targetPt[1]],
          ]
        : [];

  if (coords.length < 2) {
    return { type: "FeatureCollection", features: [] };
  }

  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "LineString",
          coordinates: coords,
        },
      },
    ],
  };
}

interface LiveTrackingMapProps {
  myLocation: GpsReading | null;
  compassHeading: number | null;
  targetBeacon: LiveBeacon | null;
  selectedPlace: ElSalvadorPlace | null;
  trackingIntent: TrackingIntent;
  activeRoute: ActiveRoute | null;
  trafficAlert: TrafficAlert | null;
  travelMode: TravelMode;
  firstPersonMode: boolean;
  offlineCacheOnly: boolean;
  recenterSignal: number;
  fitRouteSignal: number;
  precacheSignal: number;
  zoomInSignal: number;
  zoomOutSignal: number;
  onMapTap: (lat: number, lng: number) => void;
  onUserPanMap: () => void;
  onPrecacheStatus: (message: string) => void;
}

export function LiveTrackingMap({
  myLocation,
  compassHeading,
  targetBeacon,
  selectedPlace,
  trackingIntent,
  activeRoute,
  trafficAlert,
  travelMode,
  firstPersonMode,
  offlineCacheOnly,
  recenterSignal,
  fitRouteSignal,
  precacheSignal,
  zoomInSignal,
  zoomOutSignal,
  onMapTap,
  onUserPanMap,
  onPrecacheStatus,
}: LiveTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleLoadedRef = useRef(false);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const targetMarkerRef = useRef<maplibregl.Marker | null>(null);
  const lastAutoFramedKeyRef = useRef<string>("");
  const hasAutoCenteredOnUserRef = useRef(false);
  const userInteractingRef = useRef(false);
  const firstPersonZoomRef = useRef(17.3);

  // 60 FPS smooth interpolation state for markers, heading, and camera
  const userAnimRef = useRef({
    active: false,
    currentLng: DEFAULT_LNG,
    currentLat: DEFAULT_LAT,
    currentHeading: 0,
    startLng: DEFAULT_LNG,
    startLat: DEFAULT_LAT,
    targetLng: DEFAULT_LNG,
    targetLat: DEFAULT_LAT,
    targetHeading: 0,
    animStartMs: 0,
    durationMs: 900,
    lastUpdateMs: 0,
  });

  const targetAnimRef = useRef({
    active: false,
    key: "",
    currentLng: DEFAULT_LNG,
    currentLat: DEFAULT_LAT,
    startLng: DEFAULT_LNG,
    startLat: DEFAULT_LAT,
    targetLng: DEFAULT_LNG,
    targetLat: DEFAULT_LAT,
    animStartMs: 0,
    durationMs: 2400,
    lastUpdateMs: 0,
  });

  const firstPersonModeRef = useRef(firstPersonMode);
  firstPersonModeRef.current = firstPersonMode;
  const trackingIntentRef = useRef(trackingIntent);
  trackingIntentRef.current = trackingIntent;
  const hasTargetRef = useRef(Boolean(targetBeacon || selectedPlace));
  hasTargetRef.current = Boolean(targetBeacon || selectedPlace);
  const isBeaconTrackingRef = useRef(Boolean(targetBeacon));
  isBeaconTrackingRef.current = Boolean(targetBeacon);
  const hasMyLocationRef = useRef(Boolean(myLocation));
  hasMyLocationRef.current = Boolean(myLocation);

  const onMapTapRef = useRef(onMapTap);
  onMapTapRef.current = onMapTap;
  const onUserPanMapRef = useRef(onUserPanMap);
  onUserPanMapRef.current = onUserPanMap;

  // Determine active heading: GPS heading when moving, else device compass, else next route segment
  const getActiveHeading = (): number => {
    if (myLocation && myLocation.speedMps >= 1.5 && myLocation.bearingDeg > 0) {
      return myLocation.bearingDeg;
    }
    if (compassHeading !== null) {
      return compassHeading;
    }
    if (activeRoute && activeRoute.points.length >= 2) {
      const originLat = myLocation?.lat ?? activeRoute.points[0].lat;
      const originLng = myLocation?.lng ?? activeRoute.points[0].lng;
      const nextPt = activeRoute.points[Math.min(3, activeRoute.points.length - 1)];
      return computeRouteInitialBearing(originLat, originLng, nextPt.lat, nextPt.lng);
    }
    if (myLocation && (targetBeacon || selectedPlace)) {
      const tLat = targetBeacon?.lat ?? selectedPlace?.lat ?? originFallbackLat(myLocation);
      const tLng = targetBeacon?.lng ?? selectedPlace?.lng ?? originFallbackLng(myLocation);
      return computeRouteInitialBearing(myLocation.lat, myLocation.lng, tLat, tLng);
    }
    return 0;
  };

  function originFallbackLat(loc: GpsReading | null) {
    return loc?.lat ?? DEFAULT_LAT;
  }
  function originFallbackLng(loc: GpsReading | null) {
    return loc?.lng ?? DEFAULT_LNG;
  }

  // Initialize MapLibre GL Waze-style 3D map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: WAZE_STYLE_URL,
      center: [DEFAULT_LNG, DEFAULT_LAT],
      zoom: 13.5,
      pitch: firstPersonMode ? 62 : 0,
      bearing: 0,
      attributionControl: { compact: true },
    });

    const ensureRouteLayers = () => {
      if (!map.getSource(ROUTE_SOURCE_ID)) {
        map.addSource(ROUTE_SOURCE_ID, {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
      }
      if (!map.getLayer(ROUTE_CASING_LAYER_ID)) {
        map.addLayer({
          id: ROUTE_CASING_LAYER_ID,
          type: "line",
          source: ROUTE_SOURCE_ID,
          layout: {
            "line-cap": "round",
            "line-join": "round",
          },
          paint: {
            "line-color": "#0369A1",
            "line-width": 11,
            "line-opacity": 0.92,
          },
        });
      }
      if (!map.getLayer(ROUTE_LINE_LAYER_ID)) {
        map.addLayer({
          id: ROUTE_LINE_LAYER_ID,
          type: "line",
          source: ROUTE_SOURCE_ID,
          layout: {
            "line-cap": "round",
            "line-join": "round",
          },
          paint: {
            "line-color": "#38BDF8",
            "line-width": 6.5,
            "line-opacity": 1,
          },
        });
      }
    };

    map.on("load", () => {
      styleLoadedRef.current = true;
      ensureRouteLayers();
    });

    map.on("click", (e: maplibregl.MapMouseEvent) => {
      const targetEl = e.originalEvent?.target as HTMLElement | null;
      if (targetEl?.closest(".maplibregl-marker, .maplibregl-popup")) {
        return;
      }
      onMapTapRef.current(e.lngLat.lat, e.lngLat.lng);
    });

    map.on("dragstart", () => {
      userInteractingRef.current = true;
      onUserPanMapRef.current();
    });

    mapRef.current = map;

    // 60 FPS Animation Loop for markers, heading rotation, and follow camera
    let rafId = 0;
    let prevFrameMs = performance.now();

    const shortestAngleLerp = (current: number, target: number, factor: number): number => {
      let diff = ((target - current + 540) % 360) - 180;
      if (Math.abs(diff) < 0.05) return ((target % 360) + 360) % 360;
      return (((current + diff * factor) % 360) + 360) % 360;
    };

    const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

    const tick = (nowMs: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - prevFrameMs) / 1000));
      prevFrameMs = nowMs;

      const u = userAnimRef.current;
      let userMovedThisFrame = false;

      if (u.active) {
        const rawT = u.durationMs > 0 ? Math.min(1, (nowMs - u.animStartMs) / u.durationMs) : 1;
        const eased = easeOutCubic(rawT);
        const nextLng = u.startLng + (u.targetLng - u.startLng) * eased;
        const nextLat = u.startLat + (u.targetLat - u.startLat) * eased;
        if (Math.abs(nextLng - u.currentLng) > 1e-8 || Math.abs(nextLat - u.currentLat) > 1e-8) {
          u.currentLng = nextLng;
          u.currentLat = nextLat;
          userMovedThisFrame = true;
        }
        const headingAlpha = 1 - Math.exp(-12 * dtSec);
        const nextHeading = shortestAngleLerp(u.currentHeading, u.targetHeading, headingAlpha);
        const headingChanged = Math.abs(nextHeading - u.currentHeading) > 0.05;
        u.currentHeading = nextHeading;

        if (userMarkerRef.current) {
          if (userMovedThisFrame) {
            userMarkerRef.current.setLngLat([u.currentLng, u.currentLat]);
          }
          if (headingChanged) {
            userMarkerRef.current.setRotation(u.currentHeading);
          }
        }
      }

      const tg = targetAnimRef.current;
      let targetMovedThisFrame = false;
      if (tg.active) {
        const rawT = tg.durationMs > 0 ? Math.min(1, (nowMs - tg.animStartMs) / tg.durationMs) : 1;
        const eased = easeOutCubic(rawT);
        const nextLng = tg.startLng + (tg.targetLng - tg.startLng) * eased;
        const nextLat = tg.startLat + (tg.targetLat - tg.startLat) * eased;
        if (Math.abs(nextLng - tg.currentLng) > 1e-8 || Math.abs(nextLat - tg.currentLat) > 1e-8) {
          tg.currentLng = nextLng;
          tg.currentLat = nextLat;
          targetMovedThisFrame = true;
        }
        if (targetMarkerRef.current && targetMovedThisFrame) {
          targetMarkerRef.current.setLngLat([tg.currentLng, tg.currentLat]);
        }
      }

      // Smooth 60 FPS Camera Sync
      if (!userInteractingRef.current) {
        if (firstPersonModeRef.current) {
          const focusLng = u.active
            ? u.currentLng
            : tg.active
              ? tg.currentLng
              : map.getCenter().lng;
          const focusLat = u.active
            ? u.currentLat
            : tg.active
              ? tg.currentLat
              : map.getCenter().lat;

          const curZoom = map.getZoom();
          const curPitch = map.getPitch();
          const smoothAlpha = 1 - Math.exp(-8 * dtSec);
          const nextZoom = curZoom + (firstPersonZoomRef.current - curZoom) * smoothAlpha;
          const nextPitch = curPitch + (62 - curPitch) * smoothAlpha;

          map.jumpTo({
            center: [focusLng, focusLat],
            zoom: nextZoom,
            pitch: nextPitch,
            bearing: u.active ? u.currentHeading : map.getBearing(),
            padding: { top: 95, bottom: 75, left: 20, right: 20 },
          });
        } else if (
          trackingIntentRef.current === "FOLLOW_DOT" &&
          tg.active &&
          isBeaconTrackingRef.current
        ) {
          if (targetMovedThisFrame) {
            map.setCenter([tg.currentLng, tg.currentLat]);
          }
        } else if (u.active && userMovedThisFrame && !hasTargetRef.current && hasAutoCenteredOnUserRef.current) {
          map.setCenter([u.currentLng, u.currentLat]);
        } else if (tg.active && targetMovedThisFrame && isBeaconTrackingRef.current && !hasMyLocationRef.current) {
          map.setCenter([tg.currentLng, tg.currentLat]);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      userMarkerRef.current?.remove();
      targetMarkerRef.current?.remove();
      userMarkerRef.current = null;
      targetMarkerRef.current = null;
      styleLoadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update route source & colors
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const targetLngLat: [number, number] | null =
      targetBeacon && (targetBeacon.lat !== 0 || targetBeacon.lng !== 0)
        ? [targetBeacon.lng, targetBeacon.lat]
        : selectedPlace
          ? [selectedPlace.lng, selectedPlace.lat]
          : null;

    const applyUpdates = () => {
      const src = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (src) {
        src.setData(
          trackingIntent === "FOLLOW_DOT" && targetBeacon
            ? { type: "FeatureCollection", features: [] }
            : buildRouteFeatureCollection(myLocation, targetLngLat, activeRoute)
        );
      }

      if (map.getLayer(ROUTE_CASING_LAYER_ID) && map.getLayer(ROUTE_LINE_LAYER_ID)) {
        const isStraightFallback = !activeRoute || activeRoute.points.length < 2;
        if (trafficAlert?.type === "WRONG_WAY") {
          map.setPaintProperty(ROUTE_CASING_LAYER_ID, "line-color", "#7F1D1D");
          map.setPaintProperty(ROUTE_LINE_LAYER_ID, "line-color", "#EF4444");
          map.setPaintProperty(ROUTE_LINE_LAYER_ID, "line-dasharray", undefined);
        } else if (travelMode === TravelMode.WALKING) {
          map.setPaintProperty(ROUTE_CASING_LAYER_ID, "line-color", "#14532D");
          map.setPaintProperty(ROUTE_LINE_LAYER_ID, "line-color", "#22C55E");
          map.setPaintProperty(ROUTE_LINE_LAYER_ID, "line-dasharray", [1.5, 1.5]);
        } else if (isStraightFallback) {
          map.setPaintProperty(ROUTE_CASING_LAYER_ID, "line-color", "#CBD5E1");
          map.setPaintProperty(ROUTE_LINE_LAYER_ID, "line-color", "#38BDF8");
          map.setPaintProperty(ROUTE_LINE_LAYER_ID, "line-dasharray", [2, 2]);
        } else {
          // Crisp Waze-style sky-blue route matching the sky-blue navigation arrow
          map.setPaintProperty(ROUTE_CASING_LAYER_ID, "line-color", "#0369A1");
          map.setPaintProperty(ROUTE_LINE_LAYER_ID, "line-color", "#38BDF8");
          map.setPaintProperty(ROUTE_LINE_LAYER_ID, "line-dasharray", undefined);
        }
      }
    };

    if (styleLoadedRef.current) {
      applyUpdates();
    } else {
      map.once("load", applyUpdates);
    }
  }, [myLocation, targetBeacon, selectedPlace, trackingIntent, activeRoute, trafficAlert, travelMode]);

  // Feed target positions & headings into the 60 FPS interpolator
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const heading = getActiveHeading();
    const now = performance.now();

    // Sky-blue user arrow (ONLY shown at real GPS location)
    const arrowPos: [number, number] | null = myLocation
      ? [myLocation.lng, myLocation.lat]
      : null;

    if (arrowPos) {
      const u = userAnimRef.current;
      u.targetHeading = heading;

      if (!u.active) {
        u.active = true;
        u.currentLng = arrowPos[0];
        u.currentLat = arrowPos[1];
        u.startLng = arrowPos[0];
        u.startLat = arrowPos[1];
        u.targetLng = arrowPos[0];
        u.targetLat = arrowPos[1];
        u.currentHeading = heading;
        u.animStartMs = now;
        u.lastUpdateMs = now;
      } else {
        const distJumpDeg = Math.hypot(arrowPos[0] - u.currentLng, arrowPos[1] - u.currentLat);
        if (distJumpDeg > 0.045) {
          // Huge jump (>5km): snap cleanly
          u.currentLng = arrowPos[0];
          u.currentLat = arrowPos[1];
          u.startLng = arrowPos[0];
          u.startLat = arrowPos[1];
          u.targetLng = arrowPos[0];
          u.targetLat = arrowPos[1];
          u.animStartMs = now;
        } else if (arrowPos[0] !== u.targetLng || arrowPos[1] !== u.targetLat) {
          const dt = now - u.lastUpdateMs;
          u.startLng = u.currentLng;
          u.startLat = u.currentLat;
          u.targetLng = arrowPos[0];
          u.targetLat = arrowPos[1];
          u.animStartMs = now;
          u.durationMs = Math.min(1400, Math.max(450, dt > 0 ? dt * 0.92 : 850));
          u.lastUpdateMs = now;
        }
      }

      if (!userMarkerRef.current) {
        userMarkerRef.current = new maplibregl.Marker({
          element: createSkyBlueArrowElement(),
          anchor: "center",
          rotationAlignment: "map",
          pitchAlignment: "map",
        })
          .setLngLat([u.currentLng, u.currentLat])
          .setRotation(u.currentHeading)
          .addTo(map);
      }
    } else {
      userAnimRef.current.active = false;
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
    }

    const targetPos: [number, number] | null =
      targetBeacon && (targetBeacon.lat !== 0 || targetBeacon.lng !== 0)
        ? [targetBeacon.lng, targetBeacon.lat]
        : selectedPlace
          ? [selectedPlace.lng, selectedPlace.lat]
          : null;

    if (targetPos) {
      const targetKey = targetBeacon
        ? `beacon:${targetBeacon.shareCode}`
        : `place:${selectedPlace?.name ?? ""}`;
      const tg = targetAnimRef.current;

      if (!tg.active || tg.key !== targetKey) {
        tg.active = true;
        tg.key = targetKey;
        tg.currentLng = targetPos[0];
        tg.currentLat = targetPos[1];
        tg.startLng = targetPos[0];
        tg.startLat = targetPos[1];
        tg.targetLng = targetPos[0];
        tg.targetLat = targetPos[1];
        tg.animStartMs = now;
        tg.lastUpdateMs = now;
      } else {
        const distJumpDeg = Math.hypot(targetPos[0] - tg.currentLng, targetPos[1] - tg.currentLat);
        if (distJumpDeg > 0.045) {
          tg.currentLng = targetPos[0];
          tg.currentLat = targetPos[1];
          tg.startLng = targetPos[0];
          tg.startLat = targetPos[1];
          tg.targetLng = targetPos[0];
          tg.targetLat = targetPos[1];
          tg.animStartMs = now;
        } else if (targetPos[0] !== tg.targetLng || targetPos[1] !== tg.targetLat) {
          const dt = now - tg.lastUpdateMs;
          tg.startLng = tg.currentLng;
          tg.startLat = tg.currentLat;
          tg.targetLng = targetPos[0];
          tg.targetLat = targetPos[1];
          tg.animStartMs = now;
          tg.durationMs = Math.min(3600, Math.max(900, dt > 0 ? dt * 0.92 : 2200));
          tg.lastUpdateMs = now;
        }
      }

      const title = targetBeacon?.hostAlias || selectedPlace?.name || "Destino";
      const snippet = targetBeacon
        ? `Código: ${targetBeacon.shareCode}`
        : selectedPlace?.department || "";
      const popupHtml = `<div style="font-size:12px;"><strong>${title}</strong>${
        snippet ? `<div style="color:#64748b;margin-top:2px;">${snippet}</div>` : ""
      }</div>`;

      if (!targetMarkerRef.current) {
        targetMarkerRef.current = new maplibregl.Marker({
          element: createDestinationPinElement(),
          anchor: "center",
        })
          .setLngLat([tg.currentLng, tg.currentLat])
          .setPopup(new maplibregl.Popup({ offset: 18 }).setHTML(popupHtml))
          .addTo(map);
      } else {
        targetMarkerRef.current.getPopup()?.setHTML(popupHtml);
      }
    } else {
      targetAnimRef.current.active = false;
      if (targetMarkerRef.current) {
        targetMarkerRef.current.remove();
        targetMarkerRef.current = null;
      }
    }
  }, [myLocation, compassHeading, targetBeacon, selectedPlace, activeRoute]);

  // Initial auto-center when user's real GPS location first arrives
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !myLocation || hasAutoCenteredOnUserRef.current) return;
    hasAutoCenteredOnUserRef.current = true;

    if (firstPersonMode) return; // 60fps RAF loop handles 1st-person centering
    if (targetBeacon || selectedPlace) {
      const targetPos: [number, number] | null =
        targetBeacon && (targetBeacon.lat !== 0 || targetBeacon.lng !== 0)
          ? [targetBeacon.lng, targetBeacon.lat]
          : selectedPlace
            ? [selectedPlace.lng, selectedPlace.lat]
            : null;
      if (targetPos) {
        const bounds = new maplibregl.LngLatBounds(
          [myLocation.lng, myLocation.lat],
          [myLocation.lng, myLocation.lat]
        ).extend(targetPos);
        map.fitBounds(bounds, {
          padding: { top: 90, bottom: 85, left: 50, right: 50 },
          maxZoom: 16,
          duration: 500,
        });
        return;
      }
    }

    map.easeTo({
      center: [myLocation.lng, myLocation.lat],
      zoom: 16,
      duration: 550,
    });
  }, [myLocation, targetBeacon, selectedPlace, firstPersonMode]);

  // Switch cleanly between 1st-person 3D and 2D overview when mode toggles or target changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!firstPersonMode) {
      // Reset to flat 2D overview & frame full route
      const targetPos: [number, number] | null =
        targetBeacon && (targetBeacon.lat !== 0 || targetBeacon.lng !== 0)
          ? [targetBeacon.lng, targetBeacon.lat]
          : selectedPlace
            ? [selectedPlace.lng, selectedPlace.lat]
            : null;
      const myPos: [number, number] | null = myLocation
        ? [myLocation.lng, myLocation.lat]
        : null;

      const allPts: [number, number][] = [];
      if (myPos) allPts.push(myPos);
      if (targetPos) allPts.push(targetPos);
      if (activeRoute && activeRoute.points.length >= 2) {
        allPts.push([activeRoute.points[0].lng, activeRoute.points[0].lat]);
        const mid = activeRoute.points[Math.floor(activeRoute.points.length / 2)];
        allPts.push([mid.lng, mid.lat]);
        const last = activeRoute.points[activeRoute.points.length - 1];
        allPts.push([last.lng, last.lat]);
      }

      if (allPts.length >= 2) {
        const bounds = allPts.reduce(
          (b, coord) => b.extend(coord),
          new maplibregl.LngLatBounds(allPts[0], allPts[0])
        );
        map.fitBounds(bounds, {
          padding: { top: 90, bottom: 85, left: 50, right: 50 },
          maxZoom: 16,
          pitch: 0,
          bearing: 0,
          duration: 500,
        });
      } else {
        map.easeTo({
          center: targetPos || myPos || [DEFAULT_LNG, DEFAULT_LAT],
          zoom: targetPos || myPos ? 15.5 : 13.5,
          pitch: 0,
          bearing: 0,
          padding: { top: 0, bottom: 0, left: 0, right: 0 },
          duration: 450,
        });
      }
      return;
    }

    // Re-enable auto-follow when entering 1st person
    userInteractingRef.current = false;
  }, [firstPersonMode]);

  // Follow live target beacon when receiver tracks someone in 2D mode (and not manually panned)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || firstPersonMode) return;

    const frameKey = `${targetBeacon?.shareCode ?? ""}|${trackingIntent}|${
      selectedPlace ? `${selectedPlace.lat},${selectedPlace.lng}` : ""
    }`;

    const targetPos: [number, number] | null =
      targetBeacon && (targetBeacon.lat !== 0 || targetBeacon.lng !== 0)
        ? [targetBeacon.lng, targetBeacon.lat]
        : selectedPlace
          ? [selectedPlace.lng, selectedPlace.lat]
          : null;

    if (!targetPos) return;

    if (frameKey !== "||" && lastAutoFramedKeyRef.current !== frameKey) {
      lastAutoFramedKeyRef.current = frameKey;
      userInteractingRef.current = false;
      if (trackingIntent === "FOLLOW_DOT" && targetBeacon) {
        map.easeTo({
          center: targetPos,
          zoom: 16.5,
          pitch: 0,
          bearing: 0,
          duration: 500,
        });
      } else if (myLocation) {
        const bounds = new maplibregl.LngLatBounds(
          [myLocation.lng, myLocation.lat],
          [myLocation.lng, myLocation.lat]
        ).extend(targetPos);
        map.fitBounds(bounds, {
          padding: { top: 90, bottom: 85, left: 50, right: 50 },
          maxZoom: 16,
          duration: 500,
        });
      } else {
        map.easeTo({ center: targetPos, zoom: 16, duration: 500 });
      }
      return;
    }

    // In NAVIGATE 2D overview, keep both markers in viewport if target moves outside
    if (
      trackingIntent === "NAVIGATE" &&
      targetBeacon &&
      myLocation &&
      !userInteractingRef.current &&
      !map.getBounds().contains(targetPos)
    ) {
      const bounds = new maplibregl.LngLatBounds(
        [myLocation.lng, myLocation.lat],
        [myLocation.lng, myLocation.lat]
      ).extend(targetPos);
      map.fitBounds(bounds, {
        padding: { top: 90, bottom: 85, left: 50, right: 50 },
        maxZoom: 16,
        duration: 450,
      });
    }
  }, [targetBeacon, selectedPlace, trackingIntent, firstPersonMode, myLocation]);

  // Recenter button centers directly on user's real GPS (or 1st-person follow)
  useEffect(() => {
    if (recenterSignal <= 0 || !mapRef.current) return;
    userInteractingRef.current = false;
    const map = mapRef.current;

    if (!firstPersonMode) {
      const center: [number, number] = myLocation
        ? [myLocation.lng, myLocation.lat]
        : targetBeacon && (targetBeacon.lat !== 0 || targetBeacon.lng !== 0)
          ? [targetBeacon.lng, targetBeacon.lat]
          : selectedPlace
            ? [selectedPlace.lng, selectedPlace.lat]
            : [DEFAULT_LNG, DEFAULT_LAT];
      map.easeTo({
        center,
        zoom: 16,
        pitch: 0,
        bearing: 0,
        padding: { top: 0, bottom: 0, left: 0, right: 0 },
        duration: 450,
      });
    }
  }, [recenterSignal]);

  // Fit-route / Follow-dot button ("Enfocar" or "Seguir puntito")
  useEffect(() => {
    if (fitRouteSignal <= 0 || !mapRef.current) return;
    const map = mapRef.current;

    const tg = targetAnimRef.current;
    const targetPos: [number, number] | null = tg.active
      ? [tg.currentLng, tg.currentLat]
      : targetBeacon && (targetBeacon.lat !== 0 || targetBeacon.lng !== 0)
        ? [targetBeacon.lng, targetBeacon.lat]
        : selectedPlace
          ? [selectedPlace.lng, selectedPlace.lat]
          : null;

    if (trackingIntent === "FOLLOW_DOT" && targetPos) {
      userInteractingRef.current = false;
      map.easeTo({
        center: targetPos,
        zoom: 16.5,
        pitch: 0,
        bearing: 0,
        duration: 450,
      });
      return;
    }

    // Pause 1st-person auto-follow briefly if framing entire route so user sees the full overview
    userInteractingRef.current = firstPersonMode;

    const myPos: [number, number] | null = myLocation
      ? [myLocation.lng, myLocation.lat]
      : null;

    const allPts: [number, number][] = [];
    if (myPos) allPts.push(myPos);
    if (targetPos) allPts.push(targetPos);
    if (activeRoute && activeRoute.points.length >= 2) {
      allPts.push([activeRoute.points[0].lng, activeRoute.points[0].lat]);
      const mid = activeRoute.points[Math.floor(activeRoute.points.length / 2)];
      allPts.push([mid.lng, mid.lat]);
      const last = activeRoute.points[activeRoute.points.length - 1];
      allPts.push([last.lng, last.lat]);
    }

    if (allPts.length >= 2) {
      const bounds = allPts.reduce(
        (b, coord) => b.extend(coord),
        new maplibregl.LngLatBounds(allPts[0], allPts[0])
      );
      map.fitBounds(bounds, {
        padding: { top: 90, bottom: 85, left: 50, right: 50 },
        maxZoom: 16,
        pitch: 0,
        bearing: 0,
        duration: 500,
      });
    } else if (targetPos || myPos) {
      map.easeTo({
        center: targetPos || myPos || [DEFAULT_LNG, DEFAULT_LAT],
        zoom: 16,
        duration: 450,
      });
    }
  }, [fitRouteSignal]);

  // Zoom +/- (60fps RAF smoothly glides zoom in 1st-person; uses zoomIn/Out in 2D)
  useEffect(() => {
    if (zoomInSignal > 0 && mapRef.current) {
      firstPersonZoomRef.current = Math.min(20, firstPersonZoomRef.current + 1);
      if (!firstPersonModeRef.current || userInteractingRef.current) {
        mapRef.current.zoomIn({ duration: 220 });
      }
    }
  }, [zoomInSignal]);

  useEffect(() => {
    if (zoomOutSignal > 0 && mapRef.current) {
      firstPersonZoomRef.current = Math.max(11, firstPersonZoomRef.current - 1);
      if (!firstPersonModeRef.current || userInteractingRef.current) {
        mapRef.current.zoomOut({ duration: 220 });
      }
    }
  }, [zoomOutSignal]);

  // Precache vector tiles around active point for offline data saving
  useEffect(() => {
    if (precacheSignal <= 0) return;
    if (offlineCacheOnly) {
      onPrecacheStatus("Desactiva 'Solo caché' un momento para descargar esta zona.");
      return;
    }

    const centerLat =
      targetBeacon?.lat || selectedPlace?.lat || myLocation?.lat || DEFAULT_LAT;
    const centerLng =
      targetBeacon?.lng || selectedPlace?.lng || myLocation?.lng || DEFAULT_LNG;

    const runPrecache = async () => {
      if (!("caches" in window)) {
        onPrecacheStatus("Tu navegador no soporta caché offline de mapas.");
        return;
      }
      onPrecacheStatus("Guardando mapa Waze de la zona en caché...");
      const cache = await caches.open(TILE_CACHE_NAME);
      const delta = 0.02;
      const urls: string[] = [];
      for (let z = 12; z <= 14; z++) {
        const n = Math.pow(2, z);
        const minX = Math.floor(((centerLng - delta + 180) / 360) * n);
        const maxX = Math.floor(((centerLng + delta + 180) / 360) * n);
        const toY = (lat: number) => {
          const rad = (lat * Math.PI) / 180;
          return Math.floor(
            ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n
          );
        };
        const minY = toY(centerLat + delta);
        const maxY = toY(centerLat - delta);
        for (let x = minX; x <= maxX; x++) {
          for (let y = minY; y <= maxY; y++) {
            urls.push(
              `https://tiles.basemaps.cartocdn.com/v/20261118-01/vectortiles/carto.streets/v2/${z}/${x}/${y}.mvt`
            );
          }
        }
      }

      let failed = 0;
      await Promise.all(
        urls.slice(0, 48).map(async (u) => {
          try {
            const existing = await cache.match(u);
            if (!existing) {
              const resp = await fetch(u, { mode: "cors" });
              if (resp.ok) await cache.put(u, resp);
              else failed++;
            }
          } catch {
            failed++;
          }
        })
      );

      if (failed === 0) {
        onPrecacheStatus("Zona de El Salvador guardada en caché.");
      } else {
        onPrecacheStatus(`Zona guardada parcialmente (${failed} bloques pendientes).`);
      }
    };

    void runPrecache();
  }, [precacheSignal]);

  return <div ref={containerRef} className="z-0 h-full w-full bg-[#fbf8f3]" />;
}
