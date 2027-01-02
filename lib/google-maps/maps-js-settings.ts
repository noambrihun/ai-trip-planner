export type MapsJsSettings = {
  apiKey: string;
  mapId: string;
};

export function readMapsJsSettings(): MapsJsSettings | null {
  const apiKey = readPublicValue(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY);
  const mapId = readPublicValue(process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID);
  if (!apiKey || !mapId) {
    return null;
  }
  return { apiKey, mapId };
}

function readPublicValue(value: string | undefined) {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length < 8 || /\s/.test(trimmed)) {
    return null;
  }
  return trimmed;
}
