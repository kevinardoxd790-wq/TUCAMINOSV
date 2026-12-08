export enum BeaconStatus {
  LIVE = "LIVE",
  PAUSED = "PAUSED",
  ENDED = "ENDED",
}

export const BEACON_STATUS_LABEL: Record<BeaconStatus, string> = {
  [BeaconStatus.LIVE]: "En vivo",
  [BeaconStatus.PAUSED]: "En pausa",
  [BeaconStatus.ENDED]: "Finalizado",
};

export enum EcoDataMode {
  EXTREME = "EXTREME",
  BALANCED = "BALANCED",
  LIVE = "LIVE",
}

export interface EcoModeConfig {
  mode: EcoDataMode;
  minDisplacementMeters: number;
  minIntervalMs: number;
  fastestIntervalMs: number;
  labelEs: string;
  descriptionEs: string;
  estConsumptionEs: string;
}

export const ECO_DATA_MODES: Record<EcoDataMode, EcoModeConfig> = {
  [EcoDataMode.EXTREME]: {
    mode: EcoDataMode.EXTREME,
    minDisplacementMeters: 18,
    minIntervalMs: 12_000,
    fastestIntervalMs: 6_000,
    labelEs: "Ahorro Extremo",
    descriptionEs: "Sincroniza al moverte >18 m",
    estConsumptionEs: "~6–18 KB/h",
  },
  [EcoDataMode.BALANCED]: {
    mode: EcoDataMode.BALANCED,
    minDisplacementMeters: 8,
    minIntervalMs: 5_000,
    fastestIntervalMs: 3_000,
    labelEs: "Equilibrado",
    descriptionEs: "Actualiza cada 8 m o cada 5 s",
    estConsumptionEs: "~15–40 KB/h",
  },
  [EcoDataMode.LIVE]: {
    mode: EcoDataMode.LIVE,
    minDisplacementMeters: 3,
    minIntervalMs: 3_000,
    fastestIntervalMs: 1_500,
    labelEs: "Tiempo Real",
    descriptionEs: "Seguimiento continuo cada 3 m",
    estConsumptionEs: "~45–95 KB/h",
  },
};

export type TrackingIntent = "FOLLOW_DOT" | "NAVIGATE";

export enum TravelMode {
  VEHICLE = "VEHICLE",
  WALKING = "WALKING",
}

export const TRAVEL_MODE_CONFIG: Record<
  TravelMode,
  { labelEs: string; valhallaCosting: "auto" | "pedestrian" }
> = {
  [TravelMode.VEHICLE]: { labelEs: "En Auto", valhallaCosting: "auto" },
  [TravelMode.WALKING]: { labelEs: "A pie", valhallaCosting: "pedestrian" },
};

export interface RouteLatLng {
  lat: number;
  lng: number;
}

export interface RouteManeuver {
  instruction: string;
  lengthMeters: number;
  timeSeconds: number;
  streetName?: string | null;
}

export interface ActiveRoute {
  travelMode: TravelMode;
  points: RouteLatLng[];
  totalDistanceMeters: number;
  totalTimeSeconds: number;
  maneuvers: RouteManeuver[];
  destLat: number;
  destLng: number;
  endGapMeters: number;
  bytesDownloaded: number;
}

export type TrafficAlert =
  | { type: "WRONG_WAY"; streetName?: string | null }
  | { type: "PEDESTRIAN_ONLY"; gapMeters: number };

export interface ElSalvadorPlace {
  name: string;
  department: string;
  lat: number;
  lng: number;
}

export interface LiveBeacon {
  shareCode: string;
  ownerId: string;
  hostAlias: string;
  lat: number;
  lng: number;
  accuracyM: number;
  speedMps: number;
  bearingDeg: number;
  status: BeaconStatus;
  ecoMode: EcoDataMode;
  seq: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SavedBeaconLink {
  shareCode: string;
  label: string;
  lastLat: number;
  lastLng: number;
  updatedAtMs: number;
}

export interface GpsReading {
  lat: number;
  lng: number;
  accuracyM: number;
  speedMps: number;
  bearingDeg: number;
  timestampMs: number;
}

export interface OptimizationSettings {
  ecoMode: EcoDataMode;
  offlineMapCacheOnly: boolean;
}

export interface TelemetryStats {
  bytesSent: number;
  bytesReceived: number;
  updatesPublished: number;
  skippedStationaryUpdates: number;
}

export interface BroadcastUiState {
  activeCode: string | null;
  hostAlias: string;
  status: BeaconStatus;
  isStarting: boolean;
  lastReading: GpsReading | null;
  errorMessage: string | null;
}
