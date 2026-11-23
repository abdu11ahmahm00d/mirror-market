import type { ServerHandle } from "express";
import { createApp } from "./app";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`SMOKE FAIL: ${message}`);
}

async function main(): Promise<void> {
  const server: ServerHandle = createApp(0).listen(0);
  const address = server.address();
  const port = address === null ? 0 : address.port;
  const base = `http://127.0.0.1:${port}`;
  try {
    const ok = await fetch(`${base}/api/analyze`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        rawText: "Vintage camera. Act now, limited time, last chance, must sell.",
      }),
    });
    assert(ok.status === 200, `expected 200, got ${ok.status}`);
    const payload = (await ok.json()) as Record<string, unknown>;
    assert(Array.isArray(payload.findings), "findings array present");
    assert((payload.findings as unknown[]).length === 4, "four engine findings");
    assert(Array.isArray(payload.trace), "trace array present");
    assert((payload.trace as unknown[]).length === 3, "three adapter trace entries");
    const serialized = JSON.stringify(payload);
    assert(!/token|authorization|secret|api[_-]?key/i.test(serialized), "no credential-shaped keys in response");

    const oversized = await fetch(`${base}/api/analyze`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ rawText: "x".repeat(70000) }),
    });
    assert(oversized.status === 400, `oversized expected 400, got ${oversized.status}`);

    const malformed = await fetch(`${base}/api/analyze`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not json",
    });
    assert(malformed.status === 400, `malformed expected 400, got ${malformed.status}`);

    const withUrl = await fetch(`${base}/api/analyze`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ rawText: "camera", url: "https://example.com" }),
    });
    assert(withUrl.status === 400, `client url expected 400, got ${withUrl.status}`);

    const crossOrigin = await fetch(`${base}/api/analyze`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({ rawText: "camera" }),
    });
    assert(crossOrigin.status === 403, `cross-origin expected 403, got ${crossOrigin.status}`);
  } finally {
    server.close();
  }
}

void main();
