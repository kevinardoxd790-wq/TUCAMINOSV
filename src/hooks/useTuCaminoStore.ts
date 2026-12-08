import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActiveRoute,
  BeaconStatus,
  BroadcastUiState,
  ECO_DATA_MODES,
  EcoDataMode,
  ElSalvadorPlace,
  GpsReading,
  LiveBeacon,
  OptimizationSettings,
  SavedBeaconLink,
  TelemetryStats,
  TrafficAlert,
  TravelMode,
} from "../types/beacon";
import {
  distanceMeters,
  generateShareCode,
  normalizeCode,
  parseSharedLocation,
} from "../utils/shareCodeCodec";
import * as prefs from "../services/dataPreferences";
import * as relay from "../services/liveRelayClient";
import {
  BUILT_IN_PLACES,
  filterBuiltInPlaces,
  searchOnlineInElSalvador,
} from "../services/elSalvadorPlaces";
import {
  calculateRoute,
  evaluateTrafficRules,
  minDistanceToRouteMeters,
} from "../services/valhallaRoutingEngine";
import {
  checkGeolocationPermission,
  requestSingleGpsPosition,
  watchGpsPosition,
} from "../services/locationEngine";
import {
  requestCompassPermission,
  subscribeCompassHeading,
} from "../services/compassEngine";
import {
  formatManeuverForVoice,
  getVoiceEnabledPref,
  setVoiceEnabledPref,
  speakWazeInstruction,
  unlockVoiceAudio,
} from "../services/voiceGuidance";

export function useTuCaminoStore() {
  const [hasLocationPermission, setHasLocationPermission] = useState(false);
  const [myLocation, setMyLocation] = useState<GpsReading | null>(null);
  const [isRequestingGps, setIsRequestingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [optimizationSettings, setOptimizationSettings] = useState<OptimizationSettings>(() =>
    prefs.getOptimizationSettings()
  );
  const [savedLinks, setSavedLinks] = useState<SavedBeaconLink[]>(() => prefs.getSavedLinks());
  const [telemetry, setTelemetry] = useState<TelemetryStats>({
    bytesSent: 0,
    bytesReceived: 0,
    updatesPublished: 0,
    skippedStationaryUpdates: 0,
  });

  const [broadcast, setBroadcast] = useState<BroadcastUiState>(() => {
    const active = prefs.getActiveBroadcast();
    const savedName = prefs.getDisplayName();
    if (active && active.status !== BeaconStatus.ENDED) {
      return {
        activeCode: active.shareCode,
        hostAlias: active.hostAlias || savedName,
        status: active.status,
        isStarting: false,
        lastReading: {
          lat: active.lat,
          lng: active.lng,
          accuracyM: active.accuracyM,
          speedMps: active.speedMps,
          bearingDeg: active.bearingDeg,
          timestampMs: active.updatedAtMs || Date.now(),
        },
        errorMessage: null,
      };
    }
    return {
      activeCode: null,
      hostAlias: savedName,
      status: BeaconStatus.ENDED,
      isStarting: false,
      lastReading: null,
      errorMessage: null,
    };
  });

  // Tracking state
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [trackedBeacon, setTrackedBeacon] = useState<LiveBeacon | null>(null);
  const [isTrackingLoading, setIsTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const [showUpdatedBanner, setShowUpdatedBanner] = useState(false);
  const [lastUpdatedAtMs, setLastUpdatedAtMs] = useState<number | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);

  // Routing & Places state
  const [travelMode, setTravelModeState] = useState<TravelMode>(TravelMode.VEHICLE);
  const [activeRoute, setActiveRoute] = useState<ActiveRoute | null>(null);
  const [isCalculatingRoute, setIsCalculatingRoute] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [trafficAlert, setTrafficAlert] = useState<TrafficAlert | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<ElSalvadorPlace | null>(null);
  const [placeSuggestions, setPlaceSuggestions] = useState<ElSalvadorPlace[]>([]);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);

  // First-person 3D navigation, device compass & Waze voice guidance
  const [compassHeading, setCompassHeading] = useState<number | null>(null);
  const [firstPersonMode, setFirstPersonMode] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => getVoiceEnabledPref());

  const lastTrackedSeqRef = useRef(0);
  const currentSeqRef = useRef(prefs.getActiveBroadcast()?.seq ?? 1);
  const lastPublishedReadingRef = useRef<GpsReading | null>(broadcast.lastReading);
  const routeCacheRef = useRef<Map<string, ActiveRoute>>(new Map());
  const routeCalcIdRef = useRef(0);
  const searchIdRef = useRef(0);
  const arrivedAnnouncedRef = useRef(false);
  const lastAnnouncedRouteKeyRef = useRef("");

  // Check initial browser geolocation permission and immediately grab real GPS fix
  useEffect(() => {
    let active = true;
    void checkGeolocationPermission().then((state) => {
      if (!active) return;
      if (state === "granted") {
        setHasLocationPermission(true);
      }
      if (state !== "denied") {
        void requestSingleGpsPosition()
          .then((reading) => {
            if (!active) return;
            setMyLocation(reading);
            setHasLocationPermission(true);
            setGpsError(null);
          })
          .catch(() => {
            // Silent on auto-mount if user hasn't clicked GPS button yet
          });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Watch GPS continuously when permission is granted (or once first location arrives)
  useEffect(() => {
    if (!hasLocationPermission) return;
    const stopWatch = watchGpsPosition(
      optimizationSettings.ecoMode,
      (reading) => {
        setMyLocation(reading);
        setGpsError(null);
      },
      (errMsg) => {
        setGpsError(errMsg);
        setBroadcast((prev) => ({ ...prev, errorMessage: errMsg }));
      }
    );
    return stopWatch;
  }, [hasLocationPermission, optimizationSettings.ecoMode]);

  // Subscribe to phone compass heading for rotating first-person camera & sky-blue arrow
  useEffect(() => {
    if (!hasLocationPermission && !firstPersonMode) return;
    return subscribeCompassHeading((headingDeg) => {
      setCompassHeading(headingDeg);
    });
  }, [hasLocationPermission, firstPersonMode]);

  // Announce Waze-style Spanish voice instructions for new route, alerts, and arrival
  useEffect(() => {
    if (!voiceEnabled) return;
    if (trafficAlert?.type === "WRONG_WAY") {
      speakWazeInstruction(
        "¡Cuidado! Vas en sentido contrario. Da la vuelta cuando sea seguro.",
        { interrupt: true }
      );
      return;
    }
    if (trafficAlert?.type === "PEDESTRIAN_ONLY") {
      speakWazeInstruction(
        "Atención, zona peatonal adelante. Puedes cambiar a modo a pie."
      );
      return;
    }
    if (!activeRoute) return;

    if (myLocation) {
      const distToDest = distanceMeters(
        myLocation.lat,
        myLocation.lng,
        activeRoute.destLat,
        activeRoute.destLng
      );
      if (distToDest <= 35 && !arrivedAnnouncedRef.current) {
        arrivedAnnouncedRef.current = true;
        speakWazeInstruction("Has llegado a tu destino.", { force: true, interrupt: true });
        return;
      }
    }

    const first = activeRoute.maneuvers?.[0];
    if (first) {
      const routeVoiceKey = `${activeRoute.destLat.toFixed(4)},${activeRoute.destLng.toFixed(4)}|${first.instruction}`;
      if (lastAnnouncedRouteKeyRef.current !== routeVoiceKey) {
        lastAnnouncedRouteKeyRef.current = routeVoiceKey;
        arrivedAnnouncedRef.current = false;
        const msg = formatManeuverForVoice(first.instruction, first.lengthMeters);
        speakWazeInstruction(`En marcha. ${msg}`, { force: true, interrupt: true });
      }
    }
  }, [voiceEnabled, activeRoute, trafficAlert, myLocation]);

  // Request GPS & Compass permission explicitly (returns latest reading or null)
  const requestLocationPermission = useCallback(async (): Promise<GpsReading | null> => {
    unlockVoiceAudio();
    void requestCompassPermission();
    setIsRequestingGps(true);
    setGpsError(null);
    try {
      const reading = await requestSingleGpsPosition();
      setMyLocation(reading);
      setHasLocationPermission(true);
      setIsRequestingGps(false);
      setGpsError(null);
      setBroadcast((prev) => ({ ...prev, errorMessage: null }));
      return reading;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Activa el permiso de ubicación en tu navegador.";
      setIsRequestingGps(false);
      setGpsError(msg);
      setBroadcast((prev) => ({ ...prev, errorMessage: msg }));
      return null;
    }
  }, []);

  // Broadcast loop: publish position delta when movement exceeds ecoMode threshold
  useEffect(() => {
    const code = broadcast.activeCode;
    if (!code || broadcast.status !== BeaconStatus.LIVE || !myLocation) return;

    const prev = lastPublishedReadingRef.current;
    const ecoCfg = ECO_DATA_MODES[optimizationSettings.ecoMode];

    const shouldPublish = !prev
      ? true
      : (() => {
          const movedMeters = distanceMeters(prev.lat, prev.lng, myLocation.lat, myLocation.lng);
          const timeElapsed = myLocation.timestampMs - prev.timestampMs;
          return (
            movedMeters >= ecoCfg.minDisplacementMeters ||
            (movedMeters >= 5 && timeElapsed >= ecoCfg.minIntervalMs * 3)
          );
        })();

    if (!shouldPublish) {
      setTelemetry((t) => ({
        ...t,
        skippedStationaryUpdates: t.skippedStationaryUpdates + 1,
      }));
      return;
    }

    const nextSeq = currentSeqRef.current + 1;
    let cancelled = false;

    void relay
      .publishPositionDelta(code, myLocation, nextSeq)
      .then((bytes) => {
        if (cancelled) return;
        currentSeqRef.current = nextSeq;
        lastPublishedReadingRef.current = myLocation;
        setBroadcast((b) => ({ ...b, lastReading: myLocation }));
        setTelemetry((t) => ({
          ...t,
          bytesSent: t.bytesSent + bytes,
          updatesPublished: t.updatesPublished + 1,
        }));
      })
      .catch(() => {
        // Retry on next movement reading
      });

    return () => {
      cancelled = true;
    };
  }, [myLocation, broadcast.activeCode, broadcast.status, optimizationSettings.ecoMode]);

  // Subscribe to tracked beacon by shareCode
  useEffect(() => {
    if (!activeCode) {
      setTrackedBeacon(null);
      setIsTrackingLoading(false);
      setTrackingError(null);
      return;
    }

    setIsTrackingLoading(true);
    setTrackingError(null);

    const unsubscribe = relay.subscribeBeaconByCode(activeCode, {
      onBeacon: (beacon) => {
        setIsTrackingLoading(false);
        if (beacon) {
          setTelemetry((t) => ({ ...t, bytesReceived: t.bytesReceived + 112 }));
          if (lastTrackedSeqRef.current > 0 && beacon.seq > lastTrackedSeqRef.current) {
            setShowUpdatedBanner(true);
          }
          lastTrackedSeqRef.current = beacon.seq;
          setLastUpdatedAtMs(beacon.updatedAtMs > 0 ? beacon.updatedAtMs : Date.now());
          const updatedLinks = prefs.upsertSavedLink({
            shareCode: beacon.shareCode,
            label: beacon.hostAlias.trim().slice(0, 40) || "Ubicación compartida",
            lastLat: Math.max(-90, Math.min(90, beacon.lat)),
            lastLng: Math.max(-180, Math.min(180, beacon.lng)),
            updatedAtMs: Date.now(),
          });
          setSavedLinks(updatedLinks);
        }
        setTrackedBeacon(beacon);
      },
      onError: (err) => {
        setIsTrackingLoading(false);
        setTrackingError(err.message || "No se pudo seguir la ubicación");
      },
    });

    return unsubscribe;
  }, [activeCode]);

  // Compute street route & evaluate traffic rules whenever destination/GPS/mode changes
  useEffect(() => {
    const dest =
      trackedBeacon && (trackedBeacon.lat !== 0 || trackedBeacon.lng !== 0)
        ? { lat: trackedBeacon.lat, lng: trackedBeacon.lng }
        : selectedPlace
          ? { lat: selectedPlace.lat, lng: selectedPlace.lng }
          : null;

    if (!dest || !myLocation) {
      setActiveRoute(null);
      setTrafficAlert(null);
      setRouteError(null);
      setIsCalculatingRoute(false);
      return;
    }

    const originLat = myLocation.lat;
    const originLng = myLocation.lng;

    const needsRecalc =
      !activeRoute ||
      activeRoute.travelMode !== travelMode ||
      distanceMeters(activeRoute.destLat, activeRoute.destLng, dest.lat, dest.lng) > 45 ||
      minDistanceToRouteMeters(myLocation.lat, myLocation.lng, activeRoute) > 55;

    if (!needsRecalc) {
      setTrafficAlert(evaluateTrafficRules(myLocation, activeRoute, travelMode));
      return;
    }

    const cacheKey = `${travelMode}|${Math.trunc(originLat * 4000)},${Math.trunc(originLng * 4000)}->${Math.trunc(dest.lat * 4000)},${Math.trunc(dest.lng * 4000)}`;
    const cached = routeCacheRef.current.get(cacheKey);
    if (cached) {
      setRouteError(null);
      setActiveRoute({ ...cached, bytesDownloaded: 0 });
      setTrafficAlert(evaluateTrafficRules(myLocation, cached, travelMode));
      return;
    }

    const calcId = ++routeCalcIdRef.current;
    setIsCalculatingRoute(true);
    setRouteError(null);

    void calculateRoute(originLat, originLng, dest.lat, dest.lng, travelMode)
      .then((route) => {
        if (calcId !== routeCalcIdRef.current) return;
        if (routeCacheRef.current.size >= 20) {
          routeCacheRef.current.clear();
        }
        routeCacheRef.current.set(cacheKey, route);
        setActiveRoute(route);
        setIsCalculatingRoute(false);
        setTelemetry((t) => ({ ...t, bytesReceived: t.bytesReceived + route.bytesDownloaded }));
        setTrafficAlert(evaluateTrafficRules(myLocation, route, travelMode));
      })
      .catch((err) => {
        if (calcId !== routeCalcIdRef.current) return;
        setIsCalculatingRoute(false);
        setActiveRoute(null);
        if (travelMode === TravelMode.VEHICLE) {
          setTrafficAlert({ type: "PEDESTRIAN_ONLY", gapMeters: 100 });
          setRouteError(
            "Sin acceso vehicular directo (sentido contrario, giro prohibido o vía peatonal). Cambia a A pie."
          );
        } else {
          setTrafficAlert(null);
          setRouteError(err instanceof Error ? err.message : "No se pudo calcular la ruta");
        }
      });
  }, [myLocation, trackedBeacon, selectedPlace, travelMode, activeRoute]);

  const updateHostAlias = useCallback((alias: string) => {
    const clean = alias.slice(0, 40);
    setBroadcast((prev) => ({ ...prev, hostAlias: clean }));
  }, []);

  const setEcoMode = useCallback(
    (mode: EcoDataMode) => {
      prefs.setEcoMode(mode);
      setOptimizationSettings((prev) => ({ ...prev, ecoMode: mode }));
      const code = broadcast.activeCode;
      if (code) {
        const nextSeq = currentSeqRef.current + 1;
        void relay
          .updateBeaconState(code, broadcast.status, mode, broadcast.hostAlias, nextSeq)
          .then((bytes) => {
            currentSeqRef.current = nextSeq;
            setTelemetry((t) => ({ ...t, bytesSent: t.bytesSent + bytes }));
          })
          .catch(() => {});
      }
    },
    [broadcast.activeCode, broadcast.status, broadcast.hostAlias]
  );

  const setOfflineMapCacheOnly = useCallback((enabled: boolean) => {
    prefs.setOfflineMapCacheOnly(enabled);
    setOptimizationSettings((prev) => ({ ...prev, offlineMapCacheOnly: enabled }));
  }, []);

  const startSharingLocation = useCallback(async () => {
    setBroadcast((prev) => ({ ...prev, isStarting: true, errorMessage: null }));
    let initialReading = myLocation;
    if (!initialReading) {
      initialReading = await requestLocationPermission();
      if (!initialReading) {
        setBroadcast((prev) => ({
          ...prev,
          isStarting: false,
          errorMessage:
            prev.errorMessage ||
            "No pudimos detectar tu GPS. Permite el acceso a tu ubicación e intenta de nuevo.",
        }));
        return;
      }
    }

    const newCode = generateShareCode();
    const alias = broadcast.hostAlias.trim().slice(0, 40) || "Mi ubicación";
    prefs.setDisplayName(alias);

    try {
      const bytes = await relay.createLiveBeacon(
        newCode,
        alias,
        initialReading,
        optimizationSettings.ecoMode
      );
      currentSeqRef.current = 1;
      lastPublishedReadingRef.current = initialReading;
      setTelemetry((t) => ({
        ...t,
        bytesSent: t.bytesSent + bytes,
        updatesPublished: t.updatesPublished + 1,
      }));
      setBroadcast({
        activeCode: newCode,
        hostAlias: alias,
        status: BeaconStatus.LIVE,
        isStarting: false,
        lastReading: initialReading,
        errorMessage: null,
      });
    } catch (err) {
      setBroadcast((prev) => ({
        ...prev,
        isStarting: false,
        errorMessage:
          err instanceof Error ? err.message : "No se pudo iniciar la transmisión",
      }));
    }
  }, [myLocation, requestLocationPermission, broadcast.hostAlias, optimizationSettings.ecoMode]);

  const togglePauseSharing = useCallback(async () => {
    const code = broadcast.activeCode;
    if (!code) return;
    const nextStatus =
      broadcast.status === BeaconStatus.LIVE ? BeaconStatus.PAUSED : BeaconStatus.LIVE;
    const nextSeq = currentSeqRef.current + 1;
    try {
      const bytes = await relay.updateBeaconState(
        code,
        nextStatus,
        optimizationSettings.ecoMode,
        broadcast.hostAlias,
        nextSeq
      );
      currentSeqRef.current = nextSeq;
      setTelemetry((t) => ({ ...t, bytesSent: t.bytesSent + bytes }));
      setBroadcast((prev) => ({ ...prev, status: nextStatus, errorMessage: null }));
    } catch (err) {
      setBroadcast((prev) => ({
        ...prev,
        errorMessage: err instanceof Error ? err.message : "Error al cambiar estado",
      }));
    }
  }, [broadcast.activeCode, broadcast.status, broadcast.hostAlias, optimizationSettings.ecoMode]);

  const stopSharingLocation = useCallback(async () => {
    const code = broadcast.activeCode;
    if (!code) return;
    const nextSeq = currentSeqRef.current + 1;
    try {
      const bytes = await relay.updateBeaconState(
        code,
        BeaconStatus.ENDED,
        optimizationSettings.ecoMode,
        broadcast.hostAlias,
        nextSeq
      );
      currentSeqRef.current = nextSeq;
      setTelemetry((t) => ({ ...t, bytesSent: t.bytesSent + bytes }));
    } catch {
      // Best-effort notification: still end local session so user is never stuck
    } finally {
      lastPublishedReadingRef.current = null;
      setBroadcast((prev) => ({
        ...prev,
        activeCode: null,
        status: BeaconStatus.ENDED,
        errorMessage: null,
      }));
    }
  }, [broadcast.activeCode, broadcast.hostAlias, optimizationSettings.ecoMode]);

  const setTravelMode = useCallback((mode: TravelMode) => {
    setTravelModeState(mode);
    if (mode === TravelMode.WALKING) {
      setTrafficAlert(null);
      setRouteError(null);
    }
  }, []);

  const selectElSalvadorPlace = useCallback(
    (place: ElSalvadorPlace) => {
      unlockVoiceAudio();
      void requestCompassPermission();
      if (!myLocation) {
        void requestLocationPermission();
      }
      setActiveCode(null);
      setInputError(null);
      setPlaceSuggestions([]);
      setSelectedPlace(place);
      setFirstPersonMode(true);
      arrivedAnnouncedRef.current = false;
      lastAnnouncedRouteKeyRef.current = "";
    },
    [myLocation, requestLocationPermission]
  );

  const selectMapCoordinates = useCallback(
    (lat: number, lng: number) => {
      selectElSalvadorPlace({
        name: "Punto en el mapa",
        department: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        lat,
        lng,
      });
    },
    [selectElSalvadorPlace]
  );

  const onSearchQueryChanged = useCallback((query: string) => {
    const clean = query.trim();
    if (!clean || normalizeCode(clean)) {
      setPlaceSuggestions([]);
      return;
    }
    setPlaceSuggestions(filterBuiltInPlaces(clean));
  }, []);

  const showAllElSalvadorPlaces = useCallback(() => {
    setPlaceSuggestions(BUILT_IN_PLACES);
  }, []);

  const dismissPlaceSuggestions = useCallback(() => {
    setPlaceSuggestions([]);
  }, []);

  const openShareCodeOrLink = useCallback(
    (rawInput: string) => {
      unlockVoiceAudio();
      void requestCompassPermission();
      if (!myLocation) {
        void requestLocationPermission();
      }
      const normalized = normalizeCode(rawInput);
      if (normalized) {
        setInputError(null);
        setSelectedPlace(null);
        setPlaceSuggestions([]);
        setShowUpdatedBanner(false);
        lastTrackedSeqRef.current = 0;
        arrivedAnnouncedRef.current = false;
        lastAnnouncedRouteKeyRef.current = "";
        setFirstPersonMode(true);
        if (normalized === activeCode) {
          setActiveCode(null);
          window.setTimeout(() => setActiveCode(normalized), 0);
        } else {
          setActiveCode(normalized);
        }
        return;
      }

      const externalPin = parseSharedLocation(rawInput);
      if (externalPin) {
        selectElSalvadorPlace({
          name: externalPin.label || "Ubicación compartida",
          department: "Enlace externo",
          lat: externalPin.lat,
          lng: externalPin.lng,
        });
        return;
      }

      const query = rawInput.trim();
      if (query.length < 2) {
        setInputError("Escribe un código (RV-8K3P-42), un enlace o un lugar de El Salvador.");
        return;
      }

      setInputError(null);
      const localMatches = filterBuiltInPlaces(query);
      setPlaceSuggestions(localMatches);
      const currentSearchId = ++searchIdRef.current;
      setIsSearchingPlaces(true);

      void searchOnlineInElSalvador(query).then(({ places: onlineMatches, bytes }) => {
        if (currentSearchId !== searchIdRef.current) return;
        setIsSearchingPlaces(false);
        if (bytes > 0) {
          setTelemetry((t) => ({ ...t, bytesReceived: t.bytesReceived + bytes }));
        }
        const seen = new Set<string>();
        const combined: ElSalvadorPlace[] = [];
        for (const p of [...localMatches, ...onlineMatches]) {
          const key = `${p.name}|${p.department}`;
          if (!seen.has(key)) {
            seen.add(key);
            combined.push(p);
          }
        }
        setPlaceSuggestions(combined);
        if (combined.length === 1) {
          selectElSalvadorPlace(combined[0]);
        } else if (combined.length === 0) {
          setInputError("No se encontró ese código ni lugar en El Salvador.");
        }
      });
    },
    [selectElSalvadorPlace, myLocation, requestLocationPermission, activeCode]
  );

  const stopTracking = useCallback(() => {
    setActiveCode(null);
    setTrackedBeacon(null);
    setSelectedPlace(null);
    setActiveRoute(null);
    setTrafficAlert(null);
    setRouteError(null);
    setShowUpdatedBanner(false);
    setFirstPersonMode(false);
    lastTrackedSeqRef.current = 0;
    lastAnnouncedRouteKeyRef.current = "";
    arrivedAnnouncedRef.current = false;
    setLastUpdatedAtMs(null);
  }, []);

  const deleteSavedLink = useCallback((shareCode: string) => {
    setSavedLinks(prefs.deleteSavedLink(shareCode));
  }, []);

  const toggleFirstPersonMode = useCallback(() => {
    unlockVoiceAudio();
    void requestCompassPermission();
    if (!myLocation) {
      void requestLocationPermission();
    }
    setFirstPersonMode((prev) => !prev);
  }, [myLocation, requestLocationPermission]);

  const toggleVoiceEnabled = useCallback(() => {
    unlockVoiceAudio();
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    setVoiceEnabledPref(next);
    if (next) {
      speakWazeInstruction("Voz de navegación activada.", { force: true, interrupt: true });
    }
  }, [voiceEnabled]);

  return {
    hasLocationPermission,
    myLocation,
    isRequestingGps,
    gpsError,
    compassHeading,
    firstPersonMode,
    voiceEnabled,
    optimizationSettings,
    savedLinks,
    telemetry,
    broadcast,
    tracking: {
      activeCode,
      trackedBeacon,
      isLoading: isTrackingLoading,
      error: trackingError,
      showUpdatedBanner,
      lastUpdatedAtMs,
      inputError,
    },
    routing: {
      travelMode,
      activeRoute,
      isCalculating: isCalculatingRoute,
      routeError,
      trafficAlert,
      selectedPlace,
      placeSuggestions,
      isSearchingPlaces,
    },
    requestLocationPermission,
    dismissGpsError: () => setGpsError(null),
    toggleFirstPersonMode,
    toggleVoiceEnabled,
    updateHostAlias,
    setEcoMode,
    setOfflineMapCacheOnly,
    startSharingLocation,
    togglePauseSharing,
    stopSharingLocation,
    setTravelMode,
    selectElSalvadorPlace,
    selectMapCoordinates,
    onSearchQueryChanged,
    showAllElSalvadorPlaces,
    dismissPlaceSuggestions,
    openShareCodeOrLink,
    dismissUpdatedBanner: () => setShowUpdatedBanner(false),
    stopTracking,
    deleteSavedLink,
    dismissBroadcastError: () => setBroadcast((b) => ({ ...b, errorMessage: null })),
  };
}
