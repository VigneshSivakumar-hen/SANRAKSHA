// In local dev, Vite's dev-server proxy (vite.config.js) forwards "/api" to
// the local backend. In production (a static-site deploy with no proxy),
// set VITE_API_URL to the deployed backend's URL, e.g.
// https://sanraksha-backend.onrender.com — see render.yaml / README.
const rawApiUrl = import.meta.env.VITE_API_URL || "";
// Render's `fromService` env var wiring returns a bare hostname (no
// scheme). If someone pastes a full URL instead, we leave it alone.
const API_ORIGIN =
  rawApiUrl && !rawApiUrl.startsWith("http") ? `https://${rawApiUrl}` : rawApiUrl;
const BASE_URL = `${API_ORIGIN}/api`;
const SATELLITE_REQUEST_TIMEOUT_MS = 60_000;

async function handle(res) {
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Request failed (${res.status}): ${body}`);
  }
  return res.json();
}

export async function fetchDashboard() {
  const res = await fetch(`${BASE_URL}/dashboard`);
  return handle(res);
}

export async function submitReading(reading) {
  const res = await fetch(`${BASE_URL}/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(reading),
  });
  return handle(res);
}

export async function fetchHistory(locationId) {
  const res = await fetch(`${BASE_URL}/locations/${locationId}/history`);
  return handle(res);
}

export async function fetchSatelliteLatest(locationId) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    SATELLITE_REQUEST_TIMEOUT_MS
  );

  try {
    const res = await fetch(
      `${BASE_URL}/satellite/latest/${encodeURIComponent(locationId)}`,
      { signal: controller.signal }
    );
    return await handle(res);
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(
        "Copernicus did not respond within 60 seconds. Risk monitoring is still available; try refreshing satellite data later."
      );
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function satelliteImageUrl(locationId, observation, cacheKey = "") {
  const params = new URLSearchParams({
    collection: observation.collection,
    acquired_at: observation.acquired_at,
  });
  if (cacheKey) params.set("v", cacheKey);
  return `${BASE_URL}/satellite/image/${encodeURIComponent(locationId)}?${params.toString()}`;
}
