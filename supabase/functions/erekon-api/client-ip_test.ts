import { trustedClientIp } from "./client-ip.ts";

function assertEquals(actual: string, expected: string, label: string) {
  if (actual !== expected) throw new Error(label + ": expected " + JSON.stringify(expected) + ", received " + JSON.stringify(actual));
}

Deno.test("uses the Cloudflare ingress client IP", () => {
  const headers = new Headers({ "cf-connecting-ip": "203.0.113.8" });
  assertEquals(trustedClientIp(headers), "203.0.113.8", "Cloudflare client IP");
});

Deno.test("ignores caller-controlled forwarding headers", () => {
  const headers = new Headers({ "x-forwarded-for": "198.51.100.77", "x-real-ip": "198.51.100.88" });
  assertEquals(trustedClientIp(headers), "", "untrusted forwarding headers");
});

Deno.test("rejects malformed or oversized Cloudflare header values", () => {
  assertEquals(trustedClientIp(new Headers({ "cf-connecting-ip": "  " })), "", "empty IP");
  assertEquals(trustedClientIp(new Headers({ "cf-connecting-ip": "not-an-ip" })), "", "invalid IP");
  assertEquals(trustedClientIp(new Headers({ "cf-connecting-ip": "256.1.1.1" })), "", "invalid IPv4");
  assertEquals(trustedClientIp(new Headers({ "cf-connecting-ip": "198.51.100.1, 203.0.113.1" })), "", "multiple IP values");
  assertEquals(trustedClientIp(new Headers({ "cf-connecting-ip": "x".repeat(65) })), "", "oversized IP");
});
