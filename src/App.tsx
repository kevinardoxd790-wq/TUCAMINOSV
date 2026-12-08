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
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white text-slate-900">
      {/* Top AppBar */}
      <header className="relative z-30 flex h-11 shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-3 backdrop-blur">
        <div className="flex items-center gap-1.5 rounded-lg border border-teal-100 bg-teal-50/70 px-2 py-0.5 text-[var(--primary)]">
          <Gauge className="h-3.5 w-3.5" />
          <span className="font-mono-code text-[11px] font-semibold">{formatBytes(totalBytes)}</span>
        </div>

        <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-2">
          <img
            src={logoUrl}
            alt="Tu Camino SV"
            className="h-6 w-6 rounded-md border border-slate-200 object-cover"
          />
          <h1 className="font-display text-sm font-bold tracking-tight text-slate-900">
            Tu Camino SV
          </h1>
        </div>

        <div className="w-12" aria-hidden="true" />
      </header>

      {/* Main Content + Adaptive Navigation Rail / Bottom Bar */}
      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        {/* Tablet/Desktop Left Navigation Rail */}
        <nav
          aria-label="Navegación principal"
          className="hidden w-16 shrink-0 flex-col items-center gap-1.5 border-r border-slate-200 bg-white py-3 sm:flex"
        >
          <button
            type="button"
            onClick={() => setActiveTab("MAP")}
            className={`flex w-13 flex-col items-center gap-1 rounded-2xl py-2.5 transition ${
              activeTab === "MAP"
                ? "bg-teal-50 text-[var(--primary)]"
                : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            }`}
          >
            <Map className="h-5 w-5" />
            <span className="text-[11px] font-semibold">Mapa SV</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("SHARE")}
            className={`flex w-13 flex-col items-center gap-1 rounded-2xl py-2.5 transition ${
              activeTab === "SHARE"
                ? "bg-teal-50 text-[var(--primary)]"
                : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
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
              compassHeading={store.compassHeading}
              firstPersonMode={store.firstPersonMode}
              voiceEnabled={store.voiceEnabled}
              optimizationSettings={store.optimizationSettings}
              hasLocationPermission={store.hasLocationPermission}
              isRequestingGps={store.isRequestingGps}
              gpsError={store.gpsError}
              onRequestLocationPermission={store.requestLocationPermission}
              onDismissGpsError={store.dismissGpsError}
              onToggleFirstPerson={store.toggleFirstPersonMode}
              onToggleVoice={store.toggleVoiceEnabled}
              onSelectTrackingIntent={store.setTrackingIntent}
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
          className="grid h-16 shrink-0 grid-cols-2 border-t border-slate-200 bg-white sm:hidden"
        >
          <button
            type="button"
            onClick={() => setActiveTab("MAP")}
            className={`flex flex-col items-center justify-center gap-1 transition ${
              activeTab === "MAP" ? "text-[var(--primary)]" : "text-slate-400"
            }`}
          >
            <Map className="h-5 w-5" />
            <span className="text-xs font-semibold">Mapa SV</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("SHARE")}
            className={`flex flex-col items-center justify-center gap-1 transition ${
              activeTab === "SHARE" ? "text-[var(--primary)]" : "text-slate-400"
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
