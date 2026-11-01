/* Web Push 发送：VAPID 签名（RFC 8292）+ 内容加密 aes128gcm（RFC 8291），只用 WebCrypto，不引第三方库。 */
import { b64u, fromB64u } from "./auth";
import type { Env } from "./http";

export type PushSub = { endpoint: string; p256dh: string; auth: string };

export const pushConfigured = (env: Env) => !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT);

/* 主流浏览器的推送服务。endpoint 是用户提交的地址，服务器会往这里发请求，所以只放行这些，防止被当成跳板。 */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|jmt[0-9]+\.google\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
export function validEndpoint(env: Env, endpoint: string) {
  if (env.PUSH_TEST_ORIGIN && endpoint.startsWith(env.PUSH_TEST_ORIGIN + "/")) return true;
  try { const u = new URL(endpoint); return u.protocol === "https:" && !u.port && PUSH_HOSTS.test(u.hostname); } catch { return false; }
}
export function validKeys(p256dh: string, auth: string) {
  try { const k = fromB64u(p256dh); return k.length === 65 && k[0] === 4 && fromB64u(auth).length === 16; } catch { return false; }
}

const utf8 = (s: string) => new TextEncoder().encode(s);
const join = (...a: Uint8Array[]) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };

async function hkdf(salt: Uint8Array, ikm: ArrayBuffer | Uint8Array, info: Uint8Array, bytes: number) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8));
}

/** RFC 8291：用订阅者的公钥加密，只有那台浏览器能解开，推送服务看不到内容。 */
export async function encryptPayload(text: string, sub: { p256dh: string; auth: string }) {
  const ua = fromB64u(sub.p256dh), authSecret = fromB64u(sub.auth), salt = crypto.getRandomValues(new Uint8Array(16));
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const as = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey) as ArrayBuffer);
  const peer = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: peer } as any, pair.privateKey, 256);
  const ikm = await hkdf(authSecret, shared, join(utf8("WebPush: info\0"), ua, as), 32);
  const cek = await hkdf(salt, ikm, utf8("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, utf8("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, join(utf8(text), new Uint8Array([2]))));
  const rs = new Uint8Array(4); new DataView(rs.buffer).setUint32(0, 4096);
  return join(salt, rs, new Uint8Array([as.length]), as, cipher);
}

/** RFC 8292：证明这条推送来自持有私钥的服务器。 */
async function vapidAuth(env: Env, endpoint: string) {
  const pub = fromB64u(env.VAPID_PUBLIC_KEY!);
  const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), d: env.VAPID_PRIVATE_KEY!, ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part = (v: unknown) => b64u(utf8(JSON.stringify(v)));
  const input = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT })}`;
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, utf8(input));
  return `vapid t=${input}.${b64u(sig)}, k=${env.VAPID_PUBLIC_KEY}`;
}

/** 发一条，返回推送服务的状态码；连不上时返回 0。 */
export async function sendPush(env: Env, sub: PushSub, payload: unknown, ttl: number): Promise<number> {
  try {
    const res = await fetch(sub.endpoint, {
      method: "POST",
      headers: { Authorization: await vapidAuth(env, sub.endpoint), TTL: String(ttl), Urgency: "normal", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream" },
      body: await encryptPayload(JSON.stringify(payload), sub),
      signal: AbortSignal.timeout(10_000),
    });
    return res.status;
  } catch (e) { console.error("push send failed", e); return 0; }
}
