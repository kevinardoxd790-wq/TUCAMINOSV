import { useEffect, useState } from "react";
import { Gauge, Map, Share2 } from "lucide-react";
import { useTuCaminoStore } from "./hooks/useTuCaminoStore";
import { TrackMapTabScreen } from "./components/TrackMapTabScreen";
import { ShareTabScreen } from "./components/ShareTabScreen";
import { formatBytes } from "./utils/shareCodeCodec";
import logoUrl from "./assets/tu_camino_sv_logo.jpg";

type MainTab = "MAP" | "SHARE";

export default function App() {
  const store = useTuCaminoStore();
  const [activeTab, setActiveTab] = useState<MainTab>("MAP");

  // Handle incoming deep-link / query parameter (?track=RV...) on startup
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const trackParam = params.get("track");
    const pathMatch = /\/track\/([A-Za-z0-9_-]{6,16})/i.exec(window.location.pathname);
    const incoming = trackParam || pathMatch?.[1];
    if (incoming) {
      setActiveTab("MAP");
      store.openShareCodeOrLink(incoming);
    }
  }, []);

  const totalBytes = store.telemetry.bytesSent + store.telemetry.bytesReceived;

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--bg)] text-[var(--on-surface)]">
      {/* Top AppBar */}
      <header className="relative z-30 flex h-14 shrink-0 items-center justify-between border-b border-[var(--outline)]/50 bg-[var(--surface)]/95 px-3 backdrop-blur">
        <div className="flex items-center gap-1.5 rounded-[10px] bg-[var(--primary-container)] px-2.5 py-1 text-[var(--on-primary-container)]">
          <Gauge className="h-3.5 w-3.5" />
          <span className="font-mono-code text-xs font-bold">{formatBytes(totalBytes)}</span>
        </div>

        <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-2">
          <img
            src={logoUrl}
            alt="Tu Camino SV"
            className="h-7 w-7 rounded-lg object-cover"
          />
          <h1 className="font-display text-lg font-bold tracking-tight text-[var(--on-surface)]">
            Tu Camino SV
          </h1>
        </div>

        <div className="w-14" aria-hidden="true" />
      </header>

      {/* Main Content + Adaptive Navigation Rail / Bottom Bar */}
      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        {/* Tablet/Desktop Left Navigation Rail */}
        <nav
          aria-label="Navegación principal"
          className="hidden w-20 shrink-0 flex-col items-center gap-3 border-r border-[var(--outline)]/50 bg-[var(--surface)] py-4 sm:flex"
        >
          <button
            type="button"
            onClick={() => setActiveTab("MAP")}
            className={`flex w-16 flex-col items-center gap-1 rounded-2xl py-2.5 transition ${
              activeTab === "MAP"
                ? "bg-[var(--primary-container)] text-[var(--on-primary-container)]"
                : "text-[var(--on-surface-variant)] hover:bg-[var(--surface-variant)]/50"
            }`}
          >
            <Map className="h-5 w-5" />
            <span className="text-[11px] font-semibold">Mapa SV</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("SHARE")}
            className={`flex w-16 flex-col items-center gap-1 rounded-2xl py-2.5 transition ${
              activeTab === "SHARE"
                ? "bg-[var(--primary-container)] text-[var(--on-primary-container)]"
                : "text-[var(--on-surface-variant)] hover:bg-[var(--surface-variant)]/50"
            }`}
          >
            <Share2 className="h-5 w-5" />
            <span className="text-[11px] font-semibold">Compartir</span>
          </button>
        </nav>

        {/* Active Screen */}
        <main className="relative min-h-0 flex-1 overflow-hidden">
          {activeTab === "MAP" ? (
            <TrackMapTabScreen
              tracking={store.tracking}
              routing={store.routing}
              savedLinks={store.savedLinks}
              myLocation={store.myLocation}
              optimizationSettings={store.optimizationSettings}
              hasLocationPermission={store.hasLocationPermission}
              onRequestLocationPermission={store.requestLocationPermission}
              onQueryChanged={store.onSearchQueryChanged}
              onSearchCodeOrLink={store.openShareCodeOrLink}
              onShowElSalvadorPlaces={store.showAllElSalvadorPlaces}
              onSelectElSalvadorPlace={store.selectElSalvadorPlace}
              onMapTap={store.selectMapCoordinates}
              onDismissPlaceSuggestions={store.dismissPlaceSuggestions}
              onSelectTravelMode={store.setTravelMode}
              onDismissUpdatedBanner={store.dismissUpdatedBanner}
              onStopTracking={store.stopTracking}
              onDeleteSavedLink={store.deleteSavedLink}
              onOpenShareTab={() => setActiveTab("SHARE")}
            />
          ) : (
            <ShareTabScreen
              broadcast={store.broadcast}
              optimizationSettings={store.optimizationSettings}
              telemetry={store.telemetry}
              hasLocationPermission={store.hasLocationPermission}
              onRequestLocationPermission={store.requestLocationPermission}
              onUpdateAlias={store.updateHostAlias}
              onStartSharing={store.startSharingLocation}
              onTogglePause={store.togglePauseSharing}
              onStopSharing={store.stopSharingLocation}
              onSelectEcoMode={store.setEcoMode}
              onToggleOfflineMapOnly={store.setOfflineMapCacheOnly}
              onDismissError={store.dismissBroadcastError}
            />
          )}
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Navegación móvil"
          className="grid h-16 shrink-0 grid-cols-2 border-t border-[var(--outline)]/50 bg-[var(--surface)] sm:hidden"
        >
          <button
            type="button"
            onClick={() => setActiveTab("MAP")}
            className={`flex flex-col items-center justify-center gap-1 transition ${
              activeTab === "MAP"
                ? "text-[var(--primary)]"
                : "text-[var(--on-surface-variant)]"
            }`}
          >
            <Map className="h-5 w-5" />
            <span className="text-xs font-semibold">Mapa SV</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("SHARE")}
            className={`flex flex-col items-center justify-center gap-1 transition ${
              activeTab === "SHARE"
                ? "text-[var(--primary)]"
                : "text-[var(--on-surface-variant)]"
            }`}
          >
            <Share2 className="h-5 w-5" />
            <span className="text-xs font-semibold">Compartir</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
