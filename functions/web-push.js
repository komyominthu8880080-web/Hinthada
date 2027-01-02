const DEFAULT_VAPID_PUBLIC_KEY = "BPuNRqr7SVwLAjuktj_0HFXHYFaLbECIPRwpi6Xfqzb0mQvnCojrnOqN-Nebp0XOfXxZeNg4YlcwqKHOOnYsYPY";

function bytesToB64url(bytes) {
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64urlToBytes(text) {
  const pad = "=".repeat((4 - (text.length % 4)) % 4);
  const bin = atob(String(text).replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concat(...parts) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  parts.forEach((part) => {
    out.set(part, offset);
    offset += part.length;
  });
  return out;
}

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    key,
    length * 8
  );
  return new Uint8Array(bits);
}

async function encryptPayload(userPublicKey, userAuth, payload) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const local = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  );
  const localPublic = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const remote = await crypto.subtle.importKey(
    "raw",
    userPublicKey,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );
  const shared = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "ECDH", public: remote },
    local.privateKey,
    256
  ));
  const keyInfo = concat(
    new TextEncoder().encode("WebPush: info\0"),
    userPublicKey,
    localPublic
  );
  const ikm = await hkdf(userAuth, shared, keyInfo, 32);
  const contentKey = await hkdf(salt, ikm, new TextEncoder().encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, new TextEncoder().encode("Content-Encoding: nonce\0"), 12);
  const padded = concat(payload, new Uint8Array([2]));
  const aes = await crypto.subtle.importKey("raw", contentKey, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, padded));
  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, 4096);
  return concat(salt, recordSize, new Uint8Array([localPublic.length]), localPublic, cipher);
}

async function vapidAuthorization(endpoint, privateKey, publicKey) {
  const header = bytesToB64url(new TextEncoder().encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = bytesToB64url(new TextEncoder().encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: "mailto:blueocean21584@gmail.com"
  })));
  const rawPublic = b64urlToBytes(publicKey);
  const jwk = {
    kty: "EC",
    crv: "P-256",
    d: privateKey,
    x: bytesToB64url(rawPublic.slice(1, 33)),
    y: bytesToB64url(rawPublic.slice(33, 65)),
    ext: true
  };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const signed = new Uint8Array(await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(`${header}.${body}`)
  ));
  return `vapid t=${header}.${body}.${bytesToB64url(signed)}, k=${publicKey}`;
}

export async function sendWebPush(subscription, message, env) {
  const privateKey = env.VAPID_PRIVATE_KEY;
  const publicKey = env.VAPID_PUBLIC_KEY || DEFAULT_VAPID_PUBLIC_KEY;
  if (!privateKey || !subscription?.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) return 0;
  const body = await encryptPayload(
    b64urlToBytes(subscription.keys.p256dh),
    b64urlToBytes(subscription.keys.auth),
    new TextEncoder().encode(JSON.stringify(message))
  );
  const res = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidAuthorization(subscription.endpoint, privateKey, publicKey),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "high"
    },
    body
  });
  return res.status;
}

export async function notifySubscribers(env, filter) {
  if (!env.VAPID_PRIVATE_KEY) return;
  const dbUrl = env.FIREBASE_DB_URL || "https://hinthada-a45e1-default-rtdb.asia-southeast1.firebasedatabase.app";
  const authParam = env.FIREBASE_DB_SECRET ? `?auth=${encodeURIComponent(env.FIREBASE_DB_SECRET)}` : "";
  let all = {};
  try {
    const res = await fetch(`${dbUrl}/push_subs.json${authParam}`);
    all = await res.json();
  } catch (_) {
    return;
  }
  if (!all || typeof all !== "object") return;
  const message = { title: filter.title, body: filter.body, url: filter.url || "/" };
  await Promise.all(Object.entries(all).map(async ([id, sub]) => {
    if (!sub?.endpoint) return;
    if (filter.guestId && sub.guestId !== filter.guestId) return;
    if (filter.role && sub.role !== filter.role) return;
    try {
      const status = await sendWebPush(sub, message, env);
      if (status === 404 || status === 410) {
        await fetch(`${dbUrl}/push_subs/${id}.json${authParam}`, { method: "DELETE" });
      }
    } catch (_) {}
  }));
}
