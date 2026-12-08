import { FormEvent, useEffect, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  Car,
  ClipboardPaste,
  Eye,
  Footprints,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Search,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  ActiveRoute,
  BEACON_STATUS_LABEL,
  BeaconStatus,
  ElSalvadorPlace,
  GpsReading,
  LiveBeacon,
  OptimizationSettings,
  SavedBeaconLink,
  TrackingIntent,
  TrafficAlert,
  TravelMode,
} from "../types/beacon";
import { BUILT_IN_PLACES } from "../services/elSalvadorPlaces";
import {
  distanceMeters,
  formatDistance,
  formatEta,
  formatForDisplay,
  formatRelativeTime,
} from "../utils/shareCodeCodec";
import { LiveTrackingMap } from "./LiveTrackingMap";

interface TrackMapTabScreenProps {
  tracking: {
    activeCode: string | null;
    trackedBeacon: LiveBeacon | null;
    trackingIntent: TrackingIntent;
    isLoading: boolean;
    error: string | null;
    showUpdatedBanner: boolean;
    lastUpdatedAtMs: number | null;
    inputError: string | null;
  };
  routing: {
    travelMode: TravelMode;
    activeRoute: ActiveRoute | null;
    isCalculating: boolean;
    routeError: string | null;
    trafficAlert: TrafficAlert | null;
    selectedPlace: ElSalvadorPlace | null;
    placeSuggestions: ElSalvadorPlace[];
    isSearchingPlaces: boolean;
  };
  savedLinks: SavedBeaconLink[];
  myLocation: GpsReading | null;
  compassHeading: number | null;
  firstPersonMode: boolean;
  voiceEnabled: boolean;
  optimizationSettings: OptimizationSettings;
  hasLocationPermission: boolean;
  isRequestingGps: boolean;
  gpsError: string | null;
  onRequestLocationPermission: () => Promise<GpsReading | null>;
  onDismissGpsError: () => void;
  onToggleFirstPerson: () => void;
  onToggleVoice: () => void;
  onSelectTrackingIntent: (intent: TrackingIntent) => void;
  onQueryChanged: (q: string) => void;
  onSearchCodeOrLink: (input: string) => void;
  onShowElSalvadorPlaces: () => void;
  onSelectElSalvadorPlace: (place: ElSalvadorPlace) => void;
  onMapTap: (lat: number, lng: number) => void;
  onDismissPlaceSuggestions: () => void;
  onSelectTravelMode: (mode: TravelMode) => void;
  onDismissUpdatedBanner: () => void;
  onStopTracking: () => void;
  onDeleteSavedLink: (code: string) => void;
  onOpenShareTab: () => void;
}

export function TrackMapTabScreen({
  tracking,
  routing,
  savedLinks,
  myLocation,
  compassHeading,
  firstPersonMode,
  voiceEnabled,
  optimizationSettings,
  hasLocationPermission,
  isRequestingGps,
  gpsError,
  onRequestLocationPermission,
  onDismissGpsError,
  onToggleFirstPerson,
  onToggleVoice,
  onSelectTrackingIntent,
  onQueryChanged,
  onSearchCodeOrLink,
  onShowElSalvadorPlaces,
  onSelectElSalvadorPlace,
  onMapTap,
  onDismissPlaceSuggestions,
  onSelectTravelMode,
  onDismissUpdatedBanner,
  onStopTracking,
  onDeleteSavedLink,
  onOpenShareTab,
}: TrackMapTabScreenProps) {
  const [searchInput, setSearchInput] = useState("");
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [localHint, setLocalHint] = useState<string | null>(null);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [fitRouteSignal, setFitRouteSignal] = useState(0);
  const [zoomInSignal, setZoomInSignal] = useState(0);
  const [zoomOutSignal, setZoomOutSignal] = useState(0);

  useEffect(() => {
    if (tracking.activeCode) {
      setSearchInput(formatForDisplay(tracking.activeCode));
      setSearchExpanded(false);
    } else if (routing.selectedPlace) {
      setSearchInput(routing.selectedPlace.name);
      setSearchExpanded(false);
    }
  }, [tracking.activeCode, routing.selectedPlace]);

  useEffect(() => {
    if (!tracking.showUpdatedBanner) return;
    const t = window.setTimeout(onDismissUpdatedBanner, 4000);
    return () => window.clearTimeout(t);
  }, [tracking.showUpdatedBanner, onDismissUpdatedBanner]);

  useEffect(() => {
    if (!localHint) return;
    const t = window.setTimeout(() => setLocalHint(null), 3000);
    return () => window.clearTimeout(t);
  }, [localHint]);

  const targetBeacon = tracking.trackedBeacon;
  const hasActiveTarget =
    targetBeacon !== null || routing.selectedPlace !== null || tracking.activeCode !== null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSearchExpanded(false);
    onSearchCodeOrLink(searchInput);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setSearchInput(text);
        setSearchExpanded(false);
        onSearchCodeOrLink(text);
      } else {
        setLocalHint("El portapapeles está vacío.");
      }
    } catch {
      setLocalHint("Pega el código manualmente en la barra.");
    }
  };

  const handleCenterOnMe = async () => {
    if (!myLocation || !hasLocationPermission) {
      const reading = await onRequestLocationPermission();
      if (reading) {
        setRecenterSignal((s) => s + 1);
      }
    } else {
      setRecenterSignal((s) => s + 1);
    }
  };

  const firstManeuver = routing.activeRoute?.maneuvers?.[0] ?? null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-white">
      <LiveTrackingMap
        myLocation={myLocation}
        compassHeading={compassHeading}
        targetBeacon={targetBeacon}
        selectedPlace={routing.selectedPlace}
        trackingIntent={tracking.trackingIntent}
        activeRoute={routing.activeRoute}
        trafficAlert={routing.trafficAlert}
        travelMode={routing.travelMode}
        firstPersonMode={firstPersonMode}
        offlineCacheOnly={optimizationSettings.offlineMapCacheOnly}
        recenterSignal={recenterSignal}
        fitRouteSignal={fitRouteSignal}
        precacheSignal={0}
        zoomInSignal={zoomInSignal}
        zoomOutSignal={zoomOutSignal}
        onMapTap={onMapTap}
        onUserPanMap={() => {}}
        onPrecacheStatus={() => {}}
      />

      {/* Slim Floating Top Bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col items-center px-2.5 pt-2">
        <div className="pointer-events-auto flex w-full max-w-[540px] flex-col gap-1.5">
          {/* When tracking a code/place and search is collapsed */}
          {hasActiveTarget && !searchExpanded ? (
            <div className="flex flex-col gap-1.5">
              {/* If tracking a live code, show clean "Seguir puntito" vs "Ir a ubicación" switcher */}
              {tracking.activeCode ? (
                <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white/95 px-2 py-1.5 shadow-[0_6px_20px_rgba(15,23,42,0.08)] backdrop-blur">
                  <div className="flex flex-1 items-center gap-1 rounded-xl bg-slate-100/80 p-0.5">
                    <button
                      type="button"
                      onClick={() => onSelectTrackingIntent("FOLLOW_DOT")}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-[10px] px-2 py-1.5 text-xs font-semibold transition ${
                        tracking.trackingIntent === "FOLLOW_DOT"
                          ? "bg-white text-[var(--primary)] shadow-sm"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span className="truncate">Seguir puntito</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectTrackingIntent("NAVIGATE")}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-[10px] px-2 py-1.5 text-xs font-semibold transition ${
                        tracking.trackingIntent === "NAVIGATE"
                          ? "bg-white text-sky-600 shadow-sm"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      <span className="truncate">Ir a ubicación</span>
                    </button>
                  </div>

                  {tracking.trackingIntent === "NAVIGATE" && (
                    <div className="flex shrink-0 items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        type="button"
                        onClick={() => onSelectTravelMode(TravelMode.VEHICLE)}
                        title="En Auto"
                        className={`rounded-lg p-1.5 transition ${
                          routing.travelMode === TravelMode.VEHICLE
                            ? "bg-white text-[var(--primary)] shadow-sm"
                            : "text-slate-400"
                        }`}
                      >
                        <Car className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectTravelMode(TravelMode.WALKING)}
                        title="A pie"
                        className={`rounded-lg p-1.5 transition ${
                          routing.travelMode === TravelMode.WALKING
                            ? "bg-white text-emerald-600 shadow-sm"
                            : "text-slate-400"
                        }`}
                      >
                        <Footprints className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setSearchExpanded(true)}
                    title="Buscar otro código o lugar"
                    className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100"
                  >
                    <Search className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                /* Navigating to static El Salvador place / tapped map pin */
                <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 px-2.5 py-1.5 shadow-[0_6px_20px_rgba(15,23,42,0.08)] backdrop-blur">
                  {routing.trafficAlert && routing.travelMode === TravelMode.VEHICLE ? (
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                      <span className="truncate text-xs font-bold text-red-700">
                        {routing.trafficAlert.type === "WRONG_WAY"
                          ? "¡Sentido contrario!"
                          : "Zona peatonal adelante"}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectTravelMode(TravelMode.WALKING)}
                        className="shrink-0 rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white"
                      >
                        A pie
                      </button>
                    </div>
                  ) : (
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-50">
                        <Navigation className="h-4 w-4 fill-sky-400 text-sky-600" />
                      </div>
                      <span className="truncate text-xs font-bold text-slate-900">
                        {firstManeuver
                          ? firstManeuver.instruction
                          : routing.selectedPlace?.name || "En camino"}
                      </span>
                    </div>
                  )}

                  <div className="flex shrink-0 items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      onClick={() => onSelectTravelMode(TravelMode.VEHICLE)}
                      title="En Auto"
                      className={`rounded-lg p-1.5 transition ${
                        routing.travelMode === TravelMode.VEHICLE
                          ? "bg-white text-[var(--primary)] shadow-sm"
                          : "text-slate-400"
                      }`}
                    >
                      <Car className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectTravelMode(TravelMode.WALKING)}
                      title="A pie"
                      className={`rounded-lg p-1.5 transition ${
                        routing.travelMode === TravelMode.WALKING
                          ? "bg-white text-emerald-600 shadow-sm"
                          : "text-slate-400"
                      }`}
                    >
                      <Footprints className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSearchExpanded(true)}
                    title="Buscar otro código o lugar"
                    className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100"
                  >
                    <Search className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Compact 1-line turn instruction under the toggle when navigating to a live code */}
              {tracking.activeCode && tracking.trackingIntent === "NAVIGATE" && firstManeuver && (
                <div className="flex items-center gap-2 rounded-xl border border-sky-100 bg-white/95 px-2.5 py-1 shadow-sm backdrop-blur">
                  <Navigation className="h-3.5 w-3.5 shrink-0 fill-sky-400 text-sky-600" />
                  <span className="truncate text-[11px] font-semibold text-slate-800">
                    {firstManeuver.instruction}
                  </span>
                </div>
              )}
            </div>
          ) : (
            /* Compact Search Bar */
            <div className="rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-[0_6px_20px_rgba(15,23,42,0.08)] backdrop-blur">
              <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
                <div className="flex flex-1 items-center rounded-xl bg-slate-50 px-2.5 py-1.5">
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      onQueryChanged(e.target.value);
                    }}
                    placeholder="Código RV-... o lugar en El Salvador"
                    className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      routing.placeSuggestions.length > 0
                        ? onDismissPlaceSuggestions()
                        : onShowElSalvadorPlaces()
                    }
                    title="Lugares de El Salvador"
                    className="rounded-lg p-1 text-[var(--primary)] hover:bg-slate-200/60"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                  </button>
                  {!searchInput ? (
                    <button
                      type="button"
                      onClick={handlePaste}
                      title="Pegar"
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/60"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput("");
                        onQueryChanged("");
                      }}
                      title="Limpiar"
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/60"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Inline mode switch */}
                <div className="flex shrink-0 items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => onSelectTravelMode(TravelMode.VEHICLE)}
                    title="En Auto"
                    className={`rounded-lg p-1.5 transition ${
                      routing.travelMode === TravelMode.VEHICLE
                        ? "bg-white text-[var(--primary)] shadow-sm"
                        : "text-slate-400"
                    }`}
                  >
                    <Car className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTravelMode(TravelMode.WALKING)}
                    title="A pie"
                    className={`rounded-lg p-1.5 transition ${
                      routing.travelMode === TravelMode.WALKING
                        ? "bg-white text-emerald-600 shadow-sm"
                        : "text-slate-400"
                    }`}
                  >
                    <Footprints className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={routing.isSearchingPlaces}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-white shadow-sm transition hover:opacity-95"
                  title="Buscar"
                >
                  {routing.isSearchingPlaces ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                </button>

                {hasActiveTarget && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchExpanded(false);
                      onDismissPlaceSuggestions();
                    }}
                    title="Cerrar búsqueda"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </form>

              {(tracking.inputError || localHint) && (
                <p className="mt-1 px-1 text-[11px] font-medium text-red-600">
                  {tracking.inputError || localHint}
                </p>
              )}
            </div>
          )}

          {/* Quick chips strip only when idle */}
          {!hasActiveTarget && routing.placeSuggestions.length === 0 && (
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {savedLinks.slice(0, 3).map((saved) => (
                <div
                  key={`saved_${saved.shareCode}`}
                  className="flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white/95 py-1 pl-2.5 pr-1 shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput(formatForDisplay(saved.shareCode));
                      onSearchCodeOrLink(saved.shareCode);
                    }}
                    className="flex items-center gap-1.5 text-xs"
                  >
                    <span className="max-w-[90px] truncate font-semibold text-slate-800">
                      {saved.label}
                    </span>
                    <span className="font-mono-code text-[10px] font-semibold text-[var(--primary)]">
                      {formatForDisplay(saved.shareCode)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedLink(saved.shareCode)}
                    className="rounded-full p-0.5 text-slate-400 hover:bg-slate-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {BUILT_IN_PLACES.slice(0, 6).map((place) => (
                <button
                  key={place.name}
                  type="button"
                  onClick={() => {
                    setSearchInput(place.name);
                    onSelectElSalvadorPlace(place);
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-sm hover:border-[var(--primary)]"
                >
                  <MapPin className="h-3 w-3 text-[var(--primary)]" />
                  <span className="whitespace-nowrap">{place.name.split(" (")[0]}</span>
                </button>
              ))}
            </div>
          )}

          {/* Place suggestions dropdown */}
          {routing.placeSuggestions.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
              <div className="flex items-center justify-between border-b border-slate-100 px-3 py-1.5">
                <span className="text-[11px] font-semibold text-[var(--primary)]">
                  Lugares en El Salvador
                </span>
                <button
                  type="button"
                  onClick={onDismissPlaceSuggestions}
                  className="rounded-lg p-0.5 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="max-h-48 divide-y divide-slate-100 overflow-y-auto">
                {routing.placeSuggestions.map((place) => (
                  <button
                    key={`${place.name}-${place.lat}-${place.lng}`}
                    type="button"
                    onClick={() => {
                      setSearchInput(place.name);
                      onSelectElSalvadorPlace(place);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-slate-50"
                  >
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-slate-900">
                        {place.name}
                      </div>
                      <div className="text-[10px] text-slate-500">{place.department}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* GPS status or error toast on the map */}
          {gpsError && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-red-200 bg-white/95 px-3 py-1.5 text-[11px] font-medium text-red-600 shadow">
              <span className="flex-1">{gpsError}</span>
              <button
                type="button"
                onClick={onDismissGpsError}
                className="rounded-lg p-0.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Subtle Location Updated Toast */}
          {tracking.showUpdatedBanner && (
            <button
              type="button"
              onClick={() => {
                setRecenterSignal((s) => s + 1);
                onDismissUpdatedBanner();
              }}
              className="mx-auto flex items-center gap-1.5 rounded-full border border-amber-200 bg-white/95 px-3 py-1 text-[11px] font-semibold text-amber-700 shadow"
            >
              <BellRing className="h-3 w-3" />
              <span>Ubicación actualizada • Centrar</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact Right Floating Map Controls */}
      <div className="absolute right-2.5 bottom-16 z-20 flex flex-col gap-1.5">
        <div className="flex flex-col divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white/95 shadow-md backdrop-blur">
          <button
            type="button"
            onClick={onToggleFirstPerson}
            title={firstPersonMode ? "Vista 2D" : "1ra Persona 3D"}
            className={`flex h-9 w-9 items-center justify-center transition ${
              firstPersonMode ? "bg-sky-50 text-sky-600" : "text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Navigation className={`h-4 w-4 ${firstPersonMode ? "fill-sky-400" : ""}`} />
          </button>
          <button
            type="button"
            onClick={onToggleVoice}
            title={voiceEnabled ? "Silenciar voz" : "Activar voz"}
            className={`flex h-9 w-9 items-center justify-center transition ${
              voiceEnabled ? "bg-sky-50 text-sky-600" : "text-slate-400 hover:bg-slate-50"
            }`}
          >
            {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={handleCenterOnMe}
            title="Centrar en mi ubicación real"
            className="flex h-9 w-9 items-center justify-center text-slate-700 transition hover:bg-slate-50"
          >
            {isRequestingGps ? (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--primary)]" />
            ) : (
              <LocateFixed className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setZoomInSignal((s) => s + 1)}
            title="Acercar"
            className="flex h-9 w-9 items-center justify-center text-slate-700 transition hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoomOutSignal((s) => s + 1)}
            title="Alejar"
            className="flex h-9 w-9 items-center justify-center text-slate-700 transition hover:bg-slate-50"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Slim, Ultra-Compact Bottom Bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-2.5 pb-2.5">
        <div className="pointer-events-auto w-full max-w-[540px]">
          {tracking.isLoading && !targetBeacon ? (
            <div className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white/95 px-4 py-2 shadow-md backdrop-blur">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--primary)]" />
              <span className="text-xs font-medium text-slate-800">
                Buscando ubicación...
              </span>
            </div>
          ) : tracking.error ? (
            <div className="flex items-center justify-between gap-2 rounded-full border border-red-200 bg-white/95 px-4 py-2 shadow-md backdrop-blur">
              <span className="truncate text-xs text-red-600">{tracking.error}</span>
              <button
                type="button"
                onClick={onStopTracking}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : targetBeacon ? (
            <SlimBottomTelemetryBar
              title={targetBeacon.hostAlias}
              shareCode={targetBeacon.shareCode}
              status={targetBeacon.status}
              trackingIntent={tracking.trackingIntent}
              lastUpdatedAtMs={tracking.lastUpdatedAtMs}
              beaconSpeedMps={targetBeacon.speedMps}
              destLat={targetBeacon.lat}
              destLng={targetBeacon.lng}
              myLocation={myLocation}
              activeRoute={routing.activeRoute}
              isCalculatingRoute={routing.isCalculating}
              hasLocationPermission={hasLocationPermission}
              isRequestingGps={isRequestingGps}
              onRequestLocationPermission={handleCenterOnMe}
              onCenter={() => setFitRouteSignal((s) => s + 1)}
              onClose={onStopTracking}
            />
          ) : routing.selectedPlace ? (
            <SlimBottomTelemetryBar
              title={routing.selectedPlace.name}
              shareCode={null}
              status={null}
              trackingIntent="NAVIGATE"
              lastUpdatedAtMs={null}
              beaconSpeedMps={0}
              destLat={routing.selectedPlace.lat}
              destLng={routing.selectedPlace.lng}
              myLocation={myLocation}
              activeRoute={routing.activeRoute}
              isCalculatingRoute={routing.isCalculating}
              hasLocationPermission={hasLocationPermission}
              isRequestingGps={isRequestingGps}
              onRequestLocationPermission={handleCenterOnMe}
              onCenter={() => setFitRouteSignal((s) => s + 1)}
              onClose={onStopTracking}
            />
          ) : tracking.activeCode ? (
            <div className="flex items-center justify-between gap-2 rounded-full border border-slate-200 bg-white/95 px-4 py-2 shadow-md backdrop-blur">
              <span className="truncate text-xs font-semibold text-red-600">
                No se encontró {formatForDisplay(tracking.activeCode)}
              </span>
              <button
                type="button"
                onClick={onStopTracking}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-full border border-slate-200 bg-white/95 py-1 pl-3.5 pr-1 shadow-md backdrop-blur">
              <span className="truncate text-xs text-slate-500">
                {isRequestingGps
                  ? "Buscando tu GPS real..."
                  : !hasLocationPermission
                    ? "Activa el GPS o toca el mapa"
                    : "Toca el mapa para ir"}
              </span>
              <div className="flex items-center gap-1.5">
                {(!hasLocationPermission || !myLocation) && (
                  <button
                    type="button"
                    onClick={handleCenterOnMe}
                    disabled={isRequestingGps}
                    className="flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100"
                  >
                    {isRequestingGps ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : null}
                    <span>GPS</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenShareTab}
                  className="flex items-center gap-1 rounded-full bg-[var(--primary)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:opacity-95"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Compartir</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface SlimBottomTelemetryBarProps {
  title: string;
  shareCode: string | null;
  status: BeaconStatus | null;
  trackingIntent: TrackingIntent;
  lastUpdatedAtMs: number | null;
  beaconSpeedMps: number;
  destLat: number;
  destLng: number;
  myLocation: GpsReading | null;
  activeRoute: ActiveRoute | null;
  isCalculatingRoute: boolean;
  hasLocationPermission: boolean;
  isRequestingGps: boolean;
  onRequestLocationPermission: () => void;
  onCenter: () => void;
  onClose: () => void;
}

function SlimBottomTelemetryBar({
  title,
  shareCode,
  status,
  trackingIntent,
  lastUpdatedAtMs,
  beaconSpeedMps,
  destLat,
  destLng,
  myLocation,
  activeRoute,
  isCalculatingRoute,
  hasLocationPermission,
  isRequestingGps,
  onRequestLocationPermission,
  onCenter,
  onClose,
}: SlimBottomTelemetryBarProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!lastUpdatedAtMs) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [lastUpdatedAtMs]);

  const straightDistance = myLocation
    ? distanceMeters(myLocation.lat, myLocation.lng, destLat, destLng)
    : null;
  const displayDistance = activeRoute?.totalDistanceMeters ?? straightDistance;

  let displayTime = "--";
  if (activeRoute) {
    const mins = Math.max(1, Math.floor(activeRoute.totalTimeSeconds / 60));
    displayTime =
      mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
  } else if (straightDistance !== null) {
    displayTime = formatEta(straightDistance, myLocation?.speedMps ?? 1.4).replace("~", "");
  }

  const isFollowDot = trackingIntent === "FOLLOW_DOT" && shareCode !== null;
  const speedKmh = beaconSpeedMps > 0.7 ? Math.round(beaconSpeedMps * 3.6) : 0;

  return (
    <div className="flex items-center justify-between gap-2 rounded-full border border-slate-200 bg-white/97 py-1.5 pl-4 pr-1.5 shadow-[0_8px_24px_rgba(15,23,42,0.1)] backdrop-blur">
      <div className="min-w-0 flex-1">
        {isFollowDot ? (
          <>
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-full bg-sky-500 animate-pulse" />
              <span className="truncate text-xs font-bold text-slate-900">{title}</span>
              {status && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    status === BeaconStatus.LIVE
                      ? "bg-teal-50 text-[var(--primary)]"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {BEACON_STATUS_LABEL[status]}
                </span>
              )}
              {speedKmh > 0 && (
                <span className="font-mono-code text-[11px] font-semibold text-sky-600">
                  {speedKmh} km/h
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 truncate text-[11px] text-slate-500">
              <span>{formatRelativeTime(lastUpdatedAtMs, nowMs)}</span>
              {straightDistance !== null && (
                <>
                  <span>•</span>
                  <span className="font-mono-code">a {formatDistance(straightDistance)}</span>
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <span className="font-mono-code text-sm font-bold text-slate-900">
                {isCalculatingRoute ? "..." : displayTime}
              </span>
              <span className="text-slate-300">•</span>
              <span className="font-mono-code text-xs font-semibold text-slate-600">
                {isCalculatingRoute
                  ? "..."
                  : displayDistance !== null
                    ? formatDistance(displayDistance)
                    : "--"}
              </span>
              {status && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    status === BeaconStatus.LIVE
                      ? "bg-teal-50 text-[var(--primary)]"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {BEACON_STATUS_LABEL[status]}
                </span>
              )}
            </div>
            <div className="truncate text-[11px] text-slate-500">{title}</div>
          </>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {(!hasLocationPermission || !myLocation) && !isFollowDot && (
          <button
            type="button"
            onClick={onRequestLocationPermission}
            disabled={isRequestingGps}
            className="flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
          >
            {isRequestingGps ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
            <span>GPS</span>
          </button>
        )}
        <button
          type="button"
          onClick={onCenter}
          title={isFollowDot ? "Centrar en el puntito" : "Enfocar ruta"}
          className="rounded-full bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--primary)] hover:bg-teal-100"
        >
          {isFollowDot ? "Seguir" : "Enfocar"}
        </button>
        <button
          type="button"
          onClick={onClose}
          title="Cerrar"
          className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
