const buckets = new Map();

export function tooMany(request, limit, windowMs) {
  const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "unknown";
  const now = Date.now();
  const prev = (buckets.get(ip) || []).filter((t) => now - t < windowMs);
  if (prev.length >= limit) {
    buckets.set(ip, prev);
    return true;
  }
  prev.push(now);
  buckets.set(ip, prev);
  return false;
}
