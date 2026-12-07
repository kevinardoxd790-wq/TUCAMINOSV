import { useEffect, useState } from "react";
import {
  Copy,
  Gauge,
  Link2,
  Loader2,
  LocateFixed,
  MessageCircle,
  Pause,
  Play,
  Radio,
  Share2,
  Square,
  User,
} from "lucide-react";
import {
  BEACON_STATUS_LABEL,
  BeaconStatus,
  BroadcastUiState,
  ECO_DATA_MODES,
  EcoDataMode,
  OptimizationSettings,
  TelemetryStats,
} from "../types/beacon";
import {
  buildWebShareLink,
  formatBytes,
  formatForDisplay,
} from "../utils/shareCodeCodec";
import logoUrl from "../assets/tu_camino_sv_logo.jpg";

interface ShareTabScreenProps {
  broadcast: BroadcastUiState;
  optimizationSettings: OptimizationSettings;
  telemetry: TelemetryStats;
  hasLocationPermission: boolean;
  onRequestLocationPermission: () => void;
  onUpdateAlias: (alias: string) => void;
  onStartSharing: () => void;
  onTogglePause: () => void;
  onStopSharing: () => void;
  onSelectEcoMode: (mode: EcoDataMode) => void;
  onToggleOfflineMapOnly: (enabled: boolean) => void;
  onDismissError: () => void;
}

export function ShareTabScreen({
  broadcast,
  optimizationSettings,
  telemetry,
  hasLocationPermission,
  onRequestLocationPermission,
  onUpdateAlias,
  onStartSharing,
  onTogglePause,
  onStopSharing,
  onSelectEcoMode,
  onToggleOfflineMapOnly,
  onDismissError,
}: ShareTabScreenProps) {
  const [copiedFeedback, setCopiedFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!copiedFeedback) return;
    const t = window.setTimeout(() => setCopiedFeedback(null), 2600);
    return () => window.clearTimeout(t);
  }, [copiedFeedback]);

  const activeCode = broadcast.activeCode;
  const formattedCode = activeCode ? formatForDisplay(activeCode) : "";
  const shareUrl = activeCode ? buildWebShareLink(activeCode) : "";
  const isPaused = broadcast.status === BeaconStatus.PAUSED;

  const buildShareMessage = () =>
    `Mira mi ubicación en tiempo real en Tu Camino SV:\n${shareUrl}\n\nCódigo: ${formattedCode}`;

  const handleCopyLocation = async () => {
    const payloadText = `${shareUrl} (Código: ${formattedCode})`;
    try {
      await navigator.clipboard.writeText(payloadText);
      setCopiedFeedback(`Ubicación copiada: ${formattedCode}`);
    } catch {
      setCopiedFeedback(`Código: ${formattedCode}`);
    }
  };

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(buildShareMessage());
    const link = document.createElement("a");
    link.href = `https://wa.me/?text=${text}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.click();
  };

  const handleShareOther = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Ubicación en vivo en Tu Camino SV",
          text: buildShareMessage(),
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported
      }
    }
    await handleCopyLocation();
  };

  const activeEcoConfig = ECO_DATA_MODES[optimizationSettings.ecoMode];

  return (
    <div className="h-full w-full overflow-y-auto px-4 py-4">
      <div className="mx-auto flex w-full max-w-[580px] flex-col gap-4">
        {broadcast.errorMessage && (
          <div className="flex items-center justify-between gap-3 rounded-[16px] bg-[var(--error)]/15 p-3.5 text-sm text-[var(--error)]">
            <span className="flex-1">{broadcast.errorMessage}</span>
            <button
              type="button"
              onClick={onDismissError}
              className="rounded-xl border border-[var(--error)]/40 px-3 py-1.5 text-xs font-semibold hover:bg-[var(--error)]/10"
            >
              Cerrar
            </button>
          </div>
        )}

        {copiedFeedback && (
          <div className="rounded-[12px] bg-[var(--primary-container)] px-3.5 py-2.5 text-xs font-semibold text-[var(--on-primary-container)]">
            {copiedFeedback}
          </div>
        )}

        {/* Hero Card */}
        <div className="overflow-hidden rounded-[24px] border border-[var(--primary)]/25 bg-[var(--surface)] shadow-lg">
          <div className="bg-gradient-to-b from-[var(--primary)]/10 to-transparent p-5">
            {!activeCode ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-3.5">
                  <img
                    src={logoUrl}
                    alt="Logo de Tu Camino SV"
                    className="h-14 w-14 shrink-0 rounded-[16px] object-cover shadow"
                  />
                  <div>
                    <h2 className="font-display text-lg font-bold text-[var(--on-surface)]">
                      Comparte tu camino en vivo
                    </h2>
                    <p className="text-xs leading-relaxed text-[var(--on-surface-variant)]">
                      Sin registro ni claves: escribe tu nombre y comparte tu movimiento en vivo.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--on-surface-variant)]">
                    Tu nombre o apodo (opcional)
                  </label>
                  <div className="flex items-center gap-2 rounded-[14px] border border-[var(--outline)] bg-[var(--bg)]/60 px-3 py-2.5 focus-within:border-[var(--primary)]">
                    <User className="h-4 w-4 shrink-0 text-[var(--on-surface-variant)]" />
                    <input
                      type="text"
                      value={broadcast.hostAlias === "Mi ubicación" ? "" : broadcast.hostAlias}
                      onChange={(e) => onUpdateAlias(e.target.value)}
                      placeholder="Ej. Mamá, Carlos, Mi auto"
                      maxLength={40}
                      className="w-full bg-transparent text-sm text-[var(--on-surface)] placeholder:text-[var(--on-surface-variant)] focus:outline-none"
                    />
                  </div>
                </div>

                {!hasLocationPermission ? (
                  <button
                    type="button"
                    onClick={onRequestLocationPermission}
                    className="flex h-14 w-full items-center justify-center gap-2 rounded-[16px] bg-[var(--primary)] text-sm font-bold text-[var(--on-primary)] shadow transition hover:opacity-95"
                  >
                    <LocateFixed className="h-5 w-5" />
                    <span>Empezar a compartir ubicación</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onStartSharing}
                    disabled={broadcast.isStarting}
                    className="flex h-14 w-full items-center justify-center gap-2 rounded-[16px] bg-[var(--primary)] text-sm font-bold text-[var(--on-primary)] shadow transition hover:opacity-95 disabled:opacity-70"
                  >
                    {broadcast.isStarting ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" />
                        <span>Generando enlace...</span>
                      </>
                    ) : (
                      <>
                        <Radio className="h-5 w-5" />
                        <span>Empezar a compartir ubicación</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-[var(--on-surface)]">
                    Compartiendo en vivo
                  </h2>
                  <span
                    className={`rounded-[10px] px-2.5 py-1 text-xs font-bold uppercase ${
                      isPaused
                        ? "bg-[var(--tertiary)]/15 text-[var(--tertiary)]"
                        : "bg-[var(--primary)]/15 text-[var(--primary)]"
                    }`}
                  >
                    {BEACON_STATUS_LABEL[broadcast.status]}
                  </span>
                </div>

                <div className="rounded-[14px] bg-[var(--surface-variant)] p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--on-surface-variant)]">
                    CÓDIGO Y ENLACE EN VIVO
                  </div>
                  <div className="font-display font-mono-code mt-1 text-2xl font-bold text-[var(--primary)]">
                    {formattedCode}
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--on-surface-variant)]">
                    <Link2 className="h-4 w-4 shrink-0" />
                    <span className="font-mono-code truncate">{shareUrl}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleShareWhatsApp}
                    className="flex h-13 items-center justify-center gap-2 rounded-[14px] bg-[#16A34A] text-sm font-bold text-white shadow transition hover:opacity-95"
                  >
                    <MessageCircle className="h-5 w-5" />
                    <span>WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyLocation}
                    className="flex h-13 items-center justify-center gap-2 rounded-[14px] border border-[var(--outline)] bg-[var(--surface)] text-sm font-semibold text-[var(--on-surface)] transition hover:bg-[var(--surface-variant)]"
                  >
                    <Copy className="h-4 w-4" />
                    <span>Copiar ubicación</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleShareOther}
                  className="mx-auto flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/10"
                >
                  <Share2 className="h-4 w-4" />
                  <span>Enviar por otra app</span>
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onTogglePause}
                    className="flex h-12 items-center justify-center gap-1.5 rounded-[14px] border border-[var(--outline)] bg-[var(--surface)] text-sm font-semibold text-[var(--on-surface)] transition hover:bg-[var(--surface-variant)]"
                  >
                    {isPaused ? (
                      <>
                        <Play className="h-4 w-4" />
                        <span>Reanudar</span>
                      </>
                    ) : (
                      <>
                        <Pause className="h-4 w-4" />
                        <span>Pausar</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onStopSharing}
                    className="flex h-12 items-center justify-center gap-1.5 rounded-[14px] bg-[var(--error)] text-sm font-bold text-white shadow transition hover:opacity-95"
                  >
                    <Square className="h-4 w-4 fill-current" />
                    <span>Finalizar</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Data Saver Controls Card */}
        <div className="rounded-[24px] border border-[var(--outline)]/50 bg-[var(--surface)] p-4.5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <Gauge className="h-5 w-5 shrink-0 text-[var(--primary)]" />
            <div>
              <h3 className="text-sm font-bold text-[var(--on-surface)]">Ahorro de datos</h3>
              <p className="text-xs text-[var(--on-surface-variant)]">
                {activeEcoConfig.descriptionEs} ({activeEcoConfig.estConsumptionEs})
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {Object.values(ECO_DATA_MODES).map((cfg) => {
              const selected = optimizationSettings.ecoMode === cfg.mode;
              return (
                <button
                  key={cfg.mode}
                  type="button"
                  onClick={() => onSelectEcoMode(cfg.mode)}
                  className={`truncate rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                    selected
                      ? "border-[var(--primary)] bg-[var(--primary-container)] text-[var(--on-primary-container)]"
                      : "border-[var(--outline)]/70 bg-transparent text-[var(--on-surface-variant)] hover:bg-[var(--surface-variant)]/40"
                  }`}
                >
                  {cfg.labelEs}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[var(--on-surface)]">
                Mapa solo en caché (0 B)
              </div>
              <div className="text-[11px] text-[var(--on-surface-variant)]">
                Usa mapas ya guardados y solo gasta en rutas.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={optimizationSettings.offlineMapCacheOnly}
              onClick={() =>
                onToggleOfflineMapOnly(!optimizationSettings.offlineMapCacheOnly)
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                optimizationSettings.offlineMapCacheOnly
                  ? "bg-[var(--primary)]"
                  : "bg-[var(--outline)]"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  optimizationSettings.offlineMapCacheOnly
                    ? "translate-x-5"
                    : "translate-x-0.5"
                }`}
              />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--outline)]/40 pt-3">
            <div>
              <div className="text-[11px] text-[var(--on-surface-variant)]">Enviados</div>
              <div className="font-mono-code text-sm font-bold text-[var(--primary)]">
                {formatBytes(telemetry.bytesSent)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--on-surface-variant)]">Recibidos</div>
              <div className="font-mono-code text-sm font-bold text-[var(--primary)]">
                {formatBytes(telemetry.bytesReceived)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--on-surface-variant)]">Ahorrados</div>
              <div className="font-mono-code text-sm font-bold text-[var(--primary)]">
                {telemetry.skippedStationaryUpdates} quieto
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
