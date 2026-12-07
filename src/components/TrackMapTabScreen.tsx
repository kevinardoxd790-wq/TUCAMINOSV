import { FormEvent, useEffect, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  Car,
  ClipboardPaste,
  Download,
  Footprints,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  Share2,
  ShieldCheck,
  Signal,
  Trash2,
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
  TrafficAlert,
  TravelMode,
} from "../types/beacon";
import { BUILT_IN_PLACES } from "../services/elSalvadorPlaces";
import {
  distanceMeters,
  formatBytes,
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
  optimizationSettings: OptimizationSettings;
  hasLocationPermission: boolean;
  onRequestLocationPermission: () => void;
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
  optimizationSettings,
  hasLocationPermission,
  onRequestLocationPermission,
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
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [precacheSignal, setPrecacheSignal] = useState(0);
  const [cacheMessage, setCacheMessage] = useState<string | null>(null);

  useEffect(() => {
    if (tracking.activeCode) {
      setSearchInput(formatForDisplay(tracking.activeCode));
    } else if (routing.selectedPlace) {
      setSearchInput(routing.selectedPlace.name);
    }
  }, [tracking.activeCode, routing.selectedPlace]);

  useEffect(() => {
    if (!tracking.showUpdatedBanner) return;
    const t = window.setTimeout(onDismissUpdatedBanner, 4500);
    return () => window.clearTimeout(t);
  }, [tracking.showUpdatedBanner, onDismissUpdatedBanner]);

  useEffect(() => {
    if (!cacheMessage) return;
    const t = window.setTimeout(() => setCacheMessage(null), 4000);
    return () => window.clearTimeout(t);
  }, [cacheMessage]);

  const targetBeacon = tracking.trackedBeacon;
  const hasActiveTarget =
    targetBeacon !== null || routing.selectedPlace !== null || tracking.activeCode !== null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSearchCodeOrLink(searchInput);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setSearchInput(text);
        onSearchCodeOrLink(text);
      }
    } catch {
      // Clipboard read might be restricted without focus/gesture
    }
  };

  const firstManeuver = routing.activeRoute?.maneuvers?.[0] ?? null;

  return (
    <div className="relative h-full w-full overflow-hidden">
      <LiveTrackingMap
        myLocation={myLocation}
        targetBeacon={targetBeacon}
        selectedPlace={routing.selectedPlace}
        activeRoute={routing.activeRoute}
        trafficAlert={routing.trafficAlert}
        travelMode={routing.travelMode}
        offlineCacheOnly={optimizationSettings.offlineMapCacheOnly}
        recenterSignal={recenterSignal}
        precacheSignal={precacheSignal}
        onMapTap={onMapTap}
        onPrecacheStatus={setCacheMessage}
      />

      {/* Floating Top Bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col items-center px-3 pt-2.5">
        <div className="pointer-events-auto flex w-full max-w-[620px] flex-col gap-2">
          <div className="rounded-[20px] border border-[var(--outline)]/50 bg-[var(--surface)]/95 p-2.5 shadow-lg backdrop-blur-md">
            <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
              <div className="relative flex flex-1 items-center rounded-[14px] border border-[var(--outline)]/60 bg-[var(--bg)]/50 px-3 py-2 focus-within:border-[var(--primary)]">
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    onQueryChanged(e.target.value);
                  }}
                  placeholder="¿A dónde vas en El Salvador o código?"
                  className="w-full bg-transparent text-sm text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none"
                />
                <div className="ml-1 flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={onShowElSalvadorPlaces}
                    title="Ver lugares de El Salvador"
                    className="rounded-lg p-1.5 text-[var(--primary)] transition hover:bg-[var(--surface-variant)]"
                  >
                    <MapPin className="h-4 w-4" />
                  </button>
                  {!searchInput ? (
                    <button
                      type="button"
                      onClick={handlePaste}
                      title="Pegar código o enlace"
                      className="rounded-lg p-1.5 text-[var(--on-surface-variant)] transition hover:bg-[var(--surface-variant)]"
                    >
                      <ClipboardPaste className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput("");
                        onQueryChanged("");
                      }}
                      title="Limpiar búsqueda"
                      className="rounded-lg p-1.5 text-[var(--on-surface-variant)] transition hover:bg-[var(--surface-variant)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
              <button
                type="submit"
                disabled={routing.isSearchingPlaces}
                className="flex h-10 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[var(--primary)] text-[var(--on-primary)] shadow transition hover:opacity-95 disabled:opacity-70"
                title="Buscar"
              >
                {routing.isSearchingPlaces ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Search className="h-5 w-5" />
                )}
              </button>
            </form>

            {/* Segmented travel mode switch */}
            <div className="mt-2 grid grid-cols-12 gap-2">
              <button
                type="button"
                onClick={() => onSelectTravelMode(TravelMode.VEHICLE)}
                className={`col-span-7 flex items-center gap-2 rounded-[12px] border px-3 py-2 text-left transition ${
                  routing.travelMode === TravelMode.VEHICLE
                    ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--on-surface)]"
                    : "border-[var(--outline)]/50 bg-[var(--surface-variant)]/40 text-[var(--on-surface-variant)]"
                }`}
              >
                <Car
                  className={`h-4 w-4 shrink-0 ${
                    routing.travelMode === TravelMode.VEHICLE
                      ? "text-[var(--primary)]"
                      : "text-[var(--on-surface-variant)]"
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight">En Auto</div>
                  <div className="truncate text-[10px] opacity-80">
                    Sin contra vía ni giros prohibidos
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onSelectTravelMode(TravelMode.WALKING)}
                className={`col-span-5 flex items-center gap-2 rounded-[12px] border px-3 py-2 text-left transition ${
                  routing.travelMode === TravelMode.WALKING
                    ? "border-[#16A34A] bg-[#16A34A]/15 text-[var(--on-surface)]"
                    : "border-[var(--outline)]/50 bg-[var(--surface-variant)]/40 text-[var(--on-surface-variant)]"
                }`}
              >
                <Footprints
                  className={`h-4 w-4 shrink-0 ${
                    routing.travelMode === TravelMode.WALKING
                      ? "text-[#22C55E]"
                      : "text-[var(--on-surface-variant)]"
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight">A pie</div>
                  <div className="truncate text-[10px] opacity-80">Libre</div>
                </div>
              </button>
            </div>

            {tracking.inputError && (
              <p className="mt-1.5 px-1 text-xs font-medium text-[var(--error)]">
                {tracking.inputError}
              </p>
            )}
          </div>

          {/* Quick El Salvador destinations & saved codes strip */}
          {!hasActiveTarget && routing.placeSuggestions.length === 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {savedLinks.slice(0, 4).map((saved) => (
                <div
                  key={`saved_${saved.shareCode}`}
                  className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface)]/95 py-1 pl-3 pr-1.5 shadow-md backdrop-blur"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput(formatForDisplay(saved.shareCode));
                      onSearchCodeOrLink(saved.shareCode);
                    }}
                    className="text-left"
                  >
                    <div className="max-w-[110px] truncate text-xs font-semibold text-[var(--on-surface)]">
                      {saved.label}
                    </div>
                    <div className="font-mono-code text-[10px] font-bold text-[var(--primary)]">
                      {formatForDisplay(saved.shareCode)}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedLink(saved.shareCode)}
                    title="Eliminar enlace guardado"
                    className="rounded-full p-1 text-[var(--on-surface-variant)] hover:bg-[var(--surface-variant)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {BUILT_IN_PLACES.slice(0, 8).map((place) => (
                <button
                  key={place.name}
                  type="button"
                  onClick={() => {
                    setSearchInput(place.name);
                    onSelectElSalvadorPlace(place);
                  }}
                  className="flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--primary)]/35 bg-[var(--surface)]/95 px-3 py-2 text-xs font-semibold text-[var(--on-surface)] shadow-md backdrop-blur transition hover:border-[var(--primary)]"
                >
                  <MapPin className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span className="whitespace-nowrap">{place.name.split(" (")[0]}</span>
                </button>
              ))}
            </div>
          )}

          {/* Place suggestions dropdown */}
          {routing.placeSuggestions.length > 0 && (
            <div className="overflow-hidden rounded-[16px] border border-[var(--outline)]/50 bg-[var(--surface)]/98 shadow-xl backdrop-blur">
              <div className="flex items-center justify-between border-b border-[var(--outline)]/40 px-3.5 py-2">
                <span className="text-xs font-bold text-[var(--primary)]">
                  Lugares en El Salvador
                </span>
                <button
                  type="button"
                  onClick={onDismissPlaceSuggestions}
                  className="rounded-lg p-1 text-[var(--on-surface-variant)] hover:bg-[var(--surface-variant)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-[var(--outline)]/30">
                {routing.placeSuggestions.map((place) => (
                  <button
                    key={`${place.name}-${place.lat}-${place.lng}`}
                    type="button"
                    onClick={() => {
                      setSearchInput(place.name);
                      onSelectElSalvadorPlace(place);
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-[var(--surface-variant)]/50"
                  >
                    <MapPin className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-[var(--on-surface)]">
                        {place.name}
                      </div>
                      <div className="text-[11px] text-[var(--on-surface-variant)]">
                        {place.department}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Traffic Infraction / Pedestrian Only Alert */}
          {routing.trafficAlert && routing.travelMode === TravelMode.VEHICLE && (
            <div className="flex items-center justify-between gap-2 rounded-[16px] bg-[var(--error)] px-3.5 py-2.5 text-white shadow-lg">
              <div className="flex min-w-0 items-center gap-2">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold">
                    {routing.trafficAlert.type === "WRONG_WAY"
                      ? "¡Sentido contrario detectado!"
                      : `Zona peatonal o giro restringido (${routing.trafficAlert.gapMeters} m)`}
                  </div>
                  <div className="text-[11px] opacity-90">
                    Evita infracciones o cambia si vas caminando.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectTravelMode(TravelMode.WALKING)}
                className="shrink-0 rounded-xl bg-[var(--surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--on-surface)] shadow"
              >
                Cambiar a A pie
              </button>
            </div>
          )}

          {/* Next Spanish Turn-by-Turn Instruction */}
          {firstManeuver && !routing.trafficAlert && (
            <div className="flex items-center gap-2.5 rounded-[14px] bg-[var(--primary-container)] px-3 py-2 text-[var(--on-primary-container)] shadow-md">
              <Navigation className="h-5 w-5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="line-clamp-2 text-xs font-bold">{firstManeuver.instruction}</div>
                {routing.travelMode === TravelMode.VEHICLE && (
                  <div className="mt-0.5 flex items-center gap-1 text-[11px] opacity-90">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>Ruta legal: sin sentido contrario ni giros prohibidos</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Location Updated Banner */}
          {tracking.showUpdatedBanner && (
            <button
              type="button"
              onClick={() => {
                setRecenterSignal((s) => s + 1);
                onDismissUpdatedBanner();
              }}
              className="flex w-full items-center justify-between rounded-[14px] bg-[var(--tertiary)] px-3.5 py-2.5 text-xs font-bold text-slate-950 shadow-md"
            >
              <span className="flex items-center gap-2">
                <BellRing className="h-4 w-4" />
                Ubicación actualizada
              </span>
              <span>Centrar</span>
            </button>
          )}

          {cacheMessage && (
            <div className="rounded-[12px] bg-[var(--primary-container)] px-3 py-2 text-xs font-medium text-[var(--on-primary-container)] shadow">
              {cacheMessage}
            </div>
          )}
        </div>
      </div>

      {/* Floating Right Map Controls */}
      <div className="absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2.5">
        <button
          type="button"
          onClick={() => setRecenterSignal((s) => s + 1)}
          title="Centrar mapa"
          className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--outline)]/50 bg-[var(--surface)]/95 text-[var(--on-surface)] shadow-lg backdrop-blur transition hover:bg-[var(--surface-variant)]"
        >
          <LocateFixed className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setPrecacheSignal((s) => s + 1)}
          title="Guardar zona de El Salvador offline"
          className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--outline)]/50 bg-[var(--surface)]/95 text-[var(--on-surface)] shadow-lg backdrop-blur transition hover:bg-[var(--surface-variant)]"
        >
          <Download className="h-5 w-5" />
        </button>
      </div>

      {/* Bottom Live Telemetry HUD */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 pb-3">
        <div className="pointer-events-auto flex w-full max-w-[620px] flex-col gap-2">
          {!hasLocationPermission && (
            <div className="flex items-center justify-between gap-2 rounded-[16px] border border-[var(--outline)]/40 bg-[var(--surface)]/95 px-3.5 py-2.5 shadow-lg backdrop-blur">
              <span className="text-xs text-[var(--on-surface)]">
                Activa el GPS para guiarte desde tu ubicación.
              </span>
              <button
                type="button"
                onClick={onRequestLocationPermission}
                className="shrink-0 rounded-xl bg-[var(--primary)] px-3.5 py-2 text-xs font-bold text-[var(--on-primary)] shadow"
              >
                Activar GPS
              </button>
            </div>
          )}

          {routing.routeError &&
            (!routing.trafficAlert || routing.travelMode !== TravelMode.VEHICLE) && (
              <div className="rounded-[14px] bg-[var(--surface)]/95 px-3.5 py-2.5 text-xs font-medium text-[var(--error)] shadow-md">
                {routing.routeError}
              </div>
            )}

          {tracking.isLoading && !targetBeacon ? (
            <div className="flex items-center gap-3 rounded-[18px] bg-[var(--surface)]/95 p-4 shadow-lg backdrop-blur">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
              <span className="text-sm font-medium text-[var(--on-surface)]">
                Buscando ubicación en tiempo real...
              </span>
            </div>
          ) : tracking.error ? (
            <div className="flex items-center justify-between gap-2 rounded-[18px] bg-[var(--surface)]/95 p-3.5 shadow-lg backdrop-blur">
              <span className="text-sm text-[var(--error)]">{tracking.error}</span>
              <button
                type="button"
                onClick={onStopTracking}
                className="rounded-lg p-1.5 text-[var(--on-surface-variant)] hover:bg-[var(--surface-variant)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          ) : targetBeacon ? (
            <ActiveTargetTelemetryCard
              title={targetBeacon.hostAlias}
              subtitle={`${formatForDisplay(targetBeacon.shareCode)} • ${formatRelativeTime(
                tracking.lastUpdatedAtMs
              )}`}
              status={targetBeacon.status}
              destLat={targetBeacon.lat}
              destLng={targetBeacon.lng}
              accuracyM={targetBeacon.accuracyM}
              myLocation={myLocation}
              activeRoute={routing.activeRoute}
              isCalculatingRoute={routing.isCalculating}
              offlineMapOnly={optimizationSettings.offlineMapCacheOnly}
              onCenter={() => setRecenterSignal((s) => s + 1)}
              onClose={onStopTracking}
            />
          ) : routing.selectedPlace ? (
            <ActiveTargetTelemetryCard
              title={routing.selectedPlace.name}
              subtitle={`${routing.selectedPlace.department}, El Salvador`}
              status={null}
              destLat={routing.selectedPlace.lat}
              destLng={routing.selectedPlace.lng}
              accuracyM={null}
              myLocation={myLocation}
              activeRoute={routing.activeRoute}
              isCalculatingRoute={routing.isCalculating}
              offlineMapOnly={optimizationSettings.offlineMapCacheOnly}
              onCenter={() => setRecenterSignal((s) => s + 1)}
              onClose={onStopTracking}
            />
          ) : tracking.activeCode ? (
            <div className="flex items-center justify-between gap-2 rounded-[18px] bg-[var(--surface)]/95 p-4 shadow-lg backdrop-blur">
              <div>
                <div className="text-sm font-bold text-[var(--error)]">
                  No se encontró {formatForDisplay(tracking.activeCode)}
                </div>
                <div className="text-xs text-[var(--on-surface-variant)]">
                  Verifica el código o enlace compartido.
                </div>
              </div>
              <button
                type="button"
                onClick={onStopTracking}
                className="rounded-lg p-1.5 text-[var(--on-surface-variant)] hover:bg-[var(--surface-variant)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-full border border-[var(--outline)]/40 bg-[var(--surface)]/95 py-1.5 pl-4 pr-1.5 shadow-xl backdrop-blur">
              <span className="truncate text-xs text-[var(--on-surface-variant)]">
                Toca el mapa para trazar ruta
              </span>
              <button
                type="button"
                onClick={onOpenShareTab}
                className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--primary)] px-4 text-xs font-bold text-[var(--on-primary)] shadow transition hover:opacity-95"
              >
                <Share2 className="h-4 w-4" />
                <span>Compartir</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface ActiveTargetTelemetryCardProps {
  title: string;
  subtitle: string;
  status: BeaconStatus | null;
  destLat: number;
  destLng: number;
  accuracyM: number | null;
  myLocation: GpsReading | null;
  activeRoute: ActiveRoute | null;
  isCalculatingRoute: boolean;
  offlineMapOnly: boolean;
  onCenter: () => void;
  onClose: () => void;
}

function ActiveTargetTelemetryCard({
  title,
  subtitle,
  status,
  destLat,
  destLng,
  accuracyM,
  myLocation,
  activeRoute,
  isCalculatingRoute,
  offlineMapOnly,
  onCenter,
  onClose,
}: ActiveTargetTelemetryCardProps) {
  const straightDistance = myLocation
    ? distanceMeters(myLocation.lat, myLocation.lng, destLat, destLng)
    : null;
  const displayDistance = activeRoute?.totalDistanceMeters ?? straightDistance;

  let displayTime = "--";
  if (activeRoute) {
    const mins = Math.max(1, Math.floor(activeRoute.totalTimeSeconds / 60));
    displayTime =
      mins < 60 ? `~${mins} min` : `~${Math.floor(mins / 60)}h ${mins % 60}m`;
  } else if (straightDistance !== null) {
    displayTime = formatEta(straightDistance, myLocation?.speedMps ?? 1.4);
  }

  return (
    <div className="rounded-[24px] border border-[var(--outline)]/40 bg-[var(--surface)]/97 p-4 shadow-2xl backdrop-blur">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-display truncate text-lg font-bold text-[var(--on-surface)]">
              {title}
            </h3>
            {status && (
              <span
                className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                  status === BeaconStatus.LIVE
                    ? "bg-[var(--primary)]/15 text-[var(--primary)]"
                    : status === BeaconStatus.PAUSED
                      ? "bg-[var(--tertiary)]/15 text-[var(--tertiary)]"
                      : "bg-[var(--error)]/15 text-[var(--error)]"
                }`}
              >
                {BEACON_STATUS_LABEL[status]}
              </span>
            )}
          </div>
          <p className="font-mono-code truncate text-xs text-[var(--on-surface-variant)]">
            {subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Dejar de seguir"
          className="rounded-lg p-1.5 text-[var(--on-surface-variant)] hover:bg-[var(--surface-variant)]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <div>
          <div className="text-[11px] text-[var(--on-surface-variant)]">
            {activeRoute ? "Ruta" : "Distancia"}
          </div>
          <div className="font-mono-code text-sm font-bold text-[var(--on-surface)]">
            {isCalculatingRoute
              ? "..."
              : displayDistance !== null
                ? formatDistance(displayDistance)
                : "Sin GPS"}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[var(--on-surface-variant)]">Tiempo est.</div>
          <div className="font-mono-code text-sm font-bold text-[var(--on-surface)]">
            {isCalculatingRoute ? "..." : displayTime}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[var(--on-surface-variant)]">
            {accuracyM !== null ? "Precisión" : "Datos ruta"}
          </div>
          <div className="font-mono-code text-sm font-bold text-[var(--on-surface)]">
            {accuracyM !== null
              ? `±${Math.round(accuracyM)} m`
              : activeRoute
                ? formatBytes(activeRoute.bytesDownloaded)
                : "--"}
          </div>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] text-[var(--on-surface-variant)]">
          <Signal className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>
            {offlineMapOnly
              ? "Mapa en caché (0 B)"
              : `Datos ruta: ${formatBytes(activeRoute?.bytesDownloaded ?? 0)}`}
          </span>
        </div>
        <button
          type="button"
          onClick={onCenter}
          className="rounded-lg px-2.5 py-1 text-xs font-bold text-[var(--primary)] hover:bg-[var(--primary)]/10"
        >
          Enfocar
        </button>
      </div>
    </div>
  );
}
