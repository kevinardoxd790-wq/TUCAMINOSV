import { ElSalvadorPlace } from "../types/beacon";

export const DEFAULT_LAT = 13.6929;
export const DEFAULT_LNG = -89.2182;

export const BUILT_IN_PLACES: ElSalvadorPlace[] = [
  { name: "Centro Histórico San Salvador", department: "San Salvador", lat: 13.6975, lng: -89.1914 },
  { name: "Metrocentro San Salvador", department: "San Salvador", lat: 13.7056, lng: -89.2121 },
  { name: "Plaza Salvador del Mundo", department: "San Salvador", lat: 13.7013, lng: -89.2244 },
  { name: "Multiplaza Panamericana", department: "Antiguo Cuscatlán", lat: 13.6793, lng: -89.2478 },
  { name: "Santa Tecla (Parque Daniel Hernández)", department: "La Libertad", lat: 13.6769, lng: -89.2797 },
  { name: "Soyapango (Plaza Mundo)", department: "San Salvador", lat: 13.6989, lng: -89.1506 },
  { name: "Ciudad Merliot", department: "Antiguo Cuscatlán", lat: 13.6736, lng: -89.2614 },
  { name: "Puerto de La Libertad", department: "La Libertad", lat: 13.4883, lng: -89.3220 },
  { name: "Playa El Tunco", department: "La Libertad", lat: 13.4926, lng: -89.3831 },
  { name: "Aeropuerto Internacional (SAL)", department: "La Paz", lat: 13.4409, lng: -89.0557 },
  { name: "Santa Ana (Parque Libertad)", department: "Santa Ana", lat: 13.9942, lng: -89.5597 },
  { name: "San Miguel (Parque Guzmán)", department: "San Miguel", lat: 13.4834, lng: -88.1833 },
  { name: "Sonsonate Centro", department: "Sonsonate", lat: 13.7189, lng: -89.7242 },
  { name: "San Vicente", department: "San Vicente", lat: 13.6333, lng: -88.8000 },
  { name: "Usulután", department: "Usulután", lat: 13.3500, lng: -88.4500 },
  { name: "Ahuachapán", department: "Ahuachapán", lat: 13.9214, lng: -89.8450 },
  { name: "Cojutepeque", department: "Cuscatlán", lat: 13.7167, lng: -88.9333 },
  { name: "Zacatecoluca", department: "La Paz", lat: 13.5000, lng: -88.8667 },
  { name: "Chalatenango", department: "Chalatenango", lat: 14.0333, lng: -88.9333 },
  { name: "Lago de Coatepeque", department: "Santa Ana", lat: 13.8630, lng: -89.5535 },
  { name: "Volcán de San Salvador (El Boquerón)", department: "La Libertad", lat: 13.7339, lng: -89.2886 },
  { name: "Suchitoto", department: "Cuscatlán", lat: 13.9381, lng: -89.0278 },
  { name: "Ataco (Ruta de Las Flores)", department: "Ahuachapán", lat: 13.8703, lng: -89.8486 },
  { name: "La Unión", department: "La Unión", lat: 13.3369, lng: -87.8439 },
];

export function filterBuiltInPlaces(query: string): ElSalvadorPlace[] {
  const clean = query.trim().toLowerCase();
  if (!clean) return BUILT_IN_PLACES.slice(0, 8);
  return BUILT_IN_PLACES.filter(
    (p) => p.name.toLowerCase().includes(clean) || p.department.toLowerCase().includes(clean)
  );
}

export async function searchOnlineInElSalvador(
  query: string
): Promise<{ places: ElSalvadorPlace[]; bytes: number }> {
  const clean = query.trim();
  if (clean.length < 3) return { places: [], bytes: 0 };

  try {
    const encoded = encodeURIComponent(clean);
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encoded}&countrycodes=sv&format=jsonv2&limit=6&addressdetails=1`,
      {
        headers: {
          "Accept-Language": "es",
        },
      }
    );
    if (!resp.ok) return { places: [], bytes: 0 };
    const raw = await resp.text();
    const bytes = new TextEncoder().encode(raw).length;
    const arr = JSON.parse(raw) as Array<{
      name?: string;
      display_name?: string;
      lat?: string;
      lon?: string;
      address?: { state?: string; city?: string };
    }>;

    const places: ElSalvadorPlace[] = [];
    for (const obj of arr) {
      const lat = Number.parseFloat(obj.lat || "");
      const lng = Number.parseFloat(obj.lon || "");
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const display = obj.display_name || "";
      const shortName =
        (obj.name && obj.name.trim()) ||
        display.split(",")[0]?.trim() ||
        "Lugar en El Salvador";
      const dept =
        obj.address?.state?.trim() ||
        obj.address?.city?.trim() ||
        "El Salvador";
      places.push({ name: shortName, department: dept, lat, lng });
    }
    return { places, bytes };
  } catch {
    return { places: [], bytes: 0 };
  }
}
