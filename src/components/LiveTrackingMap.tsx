import { useEffect, useRef } from "react";
import L from "leaflet";
import {
  ActiveRoute,
  ElSalvadorPlace,
  GpsReading,
  LiveBeacon,
  TrafficAlert,
  TravelMode,
} from "../types/beacon";
import { DEFAULT_LAT, DEFAULT_LNG } from "../services/elSalvadorPlaces";

const TILE_CACHE_NAME = "tucaminosv-osm-tiles-v1";
const OSM_TILE_TEMPLATE = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

class CachedOsmLayer extends L.TileLayer {
  offlineOnly = false;

  override createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
    const tile = document.createElement("img");
    tile.alt = "";
    tile.setAttribute("role", "presentation");
    tile.crossOrigin = "anonymous";

    const url = this.getTileUrl(coords);

    const finishWithBlank = () => {
      tile.src =
        "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
      done(undefined, tile);
    };

    const loadTile = async () => {
      try {
        if ("caches" in window) {
          const cache = await caches.open(TILE_CACHE_NAME);
          const cached = await cache.match(url);
          if (cached) {
            const blob = await cached.blob();
            const objUrl = URL.createObjectURL(blob);
            tile.onload = () => {
              URL.revokeObjectURL(objUrl);
              done(undefined, tile);
            };
            tile.onerror = () => {
              URL.revokeObjectURL(objUrl);
              done(undefined, tile);
            };
            tile.src = objUrl;
            return;
          }
          if (this.offlineOnly) {
            finishWithBlank();
            return;
          }
          const resp = await fetch(url, { mode: "cors" });
          if (resp.ok) {
            const clone = resp.clone();
            void cache.put(url, clone);
            const blob = await resp.blob();
            const objUrl = URL.createObjectURL(blob);
            tile.onload = () => {
              URL.revokeObjectURL(objUrl);
              done(undefined, tile);
            };
            tile.onerror = () => {
              URL.revokeObjectURL(objUrl);
              done(undefined, tile);
            };
            tile.src = objUrl;
            return;
          }
        }
      } catch {
        if (this.offlineOnly) {
          finishWithBlank();
          return;
        }
      }

      if (this.offlineOnly) {
        finishWithBlank();
        return;
      }

      tile.onload = () => done(undefined, tile);
      tile.onerror = (err) => done(err as unknown as Error, tile);
      tile.src = url;
    };

    void loadTile();
    return tile;
  }
}

function latLngToTile(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const n = Math.pow(2, zoom);
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return { x, y };
}

function createUserDotIcon(): L.DivIcon {
  return L.divIcon({
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `
      <div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;">
        <div class="user-dot-pulse" style="position:absolute;width:28px;height:28px;border-radius:9999px;background:rgba(56,189,248,0.45);"></div>
        <div style="position:relative;width:16px;height:16px;border-radius:9999px;background:#38BDF8;border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>
      </div>
    `,
  });
}

function createTargetPinIcon(): L.DivIcon {
  return L.divIcon({
    className: "",
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    html: `
      <div style="position:relative;width:40px;height:40px;display:flex;align-items:center;justify-content:center;">
        <div style="position:absolute;width:36px;height:36px;border-radius:9999px;background:rgba(0,209,178,0.28);"></div>
        <div style="position:relative;width:24px;height:24px;border-radius:9999px;background:#00D1B2;border:3px solid #FFFFFF;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.4);">
          <div style="width:7px;height:7px;border-radius:9999px;background:#FFFFFF;"></div>
        </div>
      </div>
    `,
  });
}

interface LiveTrackingMapProps {
  myLocation: GpsReading | null;
  targetBeacon: LiveBeacon | null;
  selectedPlace: ElSalvadorPlace | null;
  activeRoute: ActiveRoute | null;
  trafficAlert: TrafficAlert | null;
  travelMode: TravelMode;
  offlineCacheOnly: boolean;
  recenterSignal: number;
  precacheSignal: number;
  onMapTap: (lat: number, lng: number) => void;
  onPrecacheStatus: (message: string) => void;
}

export function LiveTrackingMap({
  myLocation,
  targetBeacon,
  selectedPlace,
  activeRoute,
  trafficAlert,
  travelMode,
  offlineCacheOnly,
  recenterSignal,
  precacheSignal,
  onMapTap,
  onPrecacheStatus,
}: LiveTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<CachedOsmLayer | null>(null);
  const overlaysRef = useRef<L.LayerGroup | null>(null);
  const lastAutoFramedKeyRef = useRef<string>("");
  const onMapTapRef = useRef(onMapTap);
  onMapTapRef.current = onMapTap;

  // Initialize Leaflet map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [DEFAULT_LAT, DEFAULT_LNG],
      zoom: 13,
      zoomControl: false,
      attributionControl: true,
    });

    const tileLayer = new CachedOsmLayer(OSM_TILE_TEMPLATE, {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    });
    tileLayer.offlineOnly = offlineCacheOnly;
    tileLayer.addTo(map);

    const overlays = L.layerGroup().addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      onMapTapRef.current(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    overlaysRef.current = overlays;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      overlaysRef.current = null;
    };
  }, []);

  // Update offline cache mode on tile layer
  useEffect(() => {
    if (tileLayerRef.current) {
      tileLayerRef.current.offlineOnly = offlineCacheOnly;
      if (!offlineCacheOnly) {
        tileLayerRef.current.redraw();
      }
    }
  }, [offlineCacheOnly]);

  const focusMap = (
    map: L.Map,
    myPt: [number, number] | null,
    targetPt: [number, number] | null,
    streetPts: [number, number][]
  ) => {
    const allPts: [number, number][] = [];
    if (myPt) allPts.push(myPt);
    if (targetPt) allPts.push(targetPt);
    if (streetPts.length >= 2) {
      allPts.push(streetPts[0]);
      allPts.push(streetPts[Math.floor(streetPts.length / 2)]);
      allPts.push(streetPts[streetPts.length - 1]);
    }

    if (allPts.length >= 2) {
      const bounds = L.latLngBounds(allPts);
      map.fitBounds(bounds, { padding: [70, 140], maxZoom: 16, animate: true });
    } else if (targetPt) {
      map.setView(targetPt, 16, { animate: true });
    } else if (myPt) {
      map.setView(myPt, 15.5, { animate: true });
    } else {
      map.setView([DEFAULT_LAT, DEFAULT_LNG], 13, { animate: true });
    }
  };

  // Update markers & route polyline
  useEffect(() => {
    const map = mapRef.current;
    const overlays = overlaysRef.current;
    if (!map || !overlays) return;

    overlays.clearLayers();

    const myPt: [number, number] | null = myLocation
      ? [myLocation.lat, myLocation.lng]
      : null;
    const targetPt: [number, number] | null =
      targetBeacon && (targetBeacon.lat !== 0 || targetBeacon.lng !== 0)
        ? [targetBeacon.lat, targetBeacon.lng]
        : selectedPlace
          ? [selectedPlace.lat, selectedPlace.lng]
          : null;

    const streetPts: [number, number][] =
      activeRoute?.points.map((p) => [p.lat, p.lng] as [number, number]) ?? [];

    if (streetPts.length >= 2) {
      let casingColor = "#0F172A";
      let innerColor = "#00E5C3";
      if (trafficAlert?.type === "WRONG_WAY") {
        casingColor = "#7F1D1D";
        innerColor = "#EF4444";
      } else if (travelMode === TravelMode.WALKING) {
        casingColor = "#14532D";
        innerColor = "#22C55E";
      }

      L.polyline(streetPts, {
        color: casingColor,
        weight: 10,
        opacity: 0.88,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(overlays);

      L.polyline(streetPts, {
        color: innerColor,
        weight: 6,
        opacity: 1,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(overlays);
    } else if (myPt && targetPt) {
      L.polyline([myPt, targetPt], {
        color: "#64748B",
        weight: 5,
        dashArray: "8 8",
        opacity: 0.85,
      }).addTo(overlays);
    }

    if (myPt) {
      L.marker(myPt, { icon: createUserDotIcon(), zIndexOffset: 500 })
        .bindTooltip("Tu ubicación", { direction: "top" })
        .addTo(overlays);
    }

    if (targetPt) {
      const title = targetBeacon?.hostAlias || selectedPlace?.name || "Destino";
      const snippet = targetBeacon
        ? `Código: ${targetBeacon.shareCode}`
        : selectedPlace?.department || "";
      L.marker(targetPt, { icon: createTargetPinIcon(), zIndexOffset: 600 })
        .bindPopup(`<strong>${title}</strong>${snippet ? `<br/><span>${snippet}</span>` : ""}`)
        .addTo(overlays);
    }

    const frameKey = `${targetBeacon?.shareCode ?? ""}|${
      selectedPlace ? `${selectedPlace.lat},${selectedPlace.lng}` : ""
    }|${myPt ? 1 : 0}|${streetPts.length > 0 ? 2 : 0}`;

    if (frameKey !== "||0|0" && lastAutoFramedKeyRef.current !== frameKey) {
      lastAutoFramedKeyRef.current = frameKey;
      focusMap(map, myPt, targetPt, streetPts);
    }
  }, [myLocation, targetBeacon, selectedPlace, activeRoute, trafficAlert, travelMode]);

  // Manual recenter
  useEffect(() => {
    if (recenterSignal <= 0 || !mapRef.current) return;
    const myPt: [number, number] | null = myLocation
      ? [myLocation.lat, myLocation.lng]
      : null;
    const targetPt: [number, number] | null =
      targetBeacon && (targetBeacon.lat !== 0 || targetBeacon.lng !== 0)
        ? [targetBeacon.lat, targetBeacon.lng]
        : selectedPlace
          ? [selectedPlace.lat, selectedPlace.lng]
          : null;
    const streetPts: [number, number][] =
      activeRoute?.points.map((p) => [p.lat, p.lng] as [number, number]) ?? [];
    focusMap(mapRef.current, myPt, targetPt, streetPts);
  }, [recenterSignal]);

  // Precache tiles around active point for offline use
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
      onPrecacheStatus("Guardando mapa de la zona en caché...");
      const cache = await caches.open(TILE_CACHE_NAME);
      const delta = 0.015;
      const urls: string[] = [];
      for (let z = 13; z <= 15; z++) {
        const minTile = latLngToTile(centerLat + delta, centerLng - delta, z);
        const maxTile = latLngToTile(centerLat - delta, centerLng + delta, z);
        for (let x = minTile.x; x <= maxTile.x; x++) {
          for (let y = minTile.y; y <= maxTile.y; y++) {
            urls.push(`https://tile.openstreetmap.org/${z}/${x}/${y}.png`);
          }
        }
      }
      let failed = 0;
      const limited = urls.slice(0, 60);
      await Promise.all(
        limited.map(async (u) => {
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
        onPrecacheStatus("Zona de El Salvador guardada para usar sin datos.");
      } else {
        onPrecacheStatus(`Zona guardada parcialmente (${failed} bloques pendientes).`);
      }
    };

    void runPrecache();
  }, [precacheSignal]);

  return <div ref={containerRef} className="h-full w-full z-0" />;
}
