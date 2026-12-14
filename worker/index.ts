interface RemoteScanPayload {
  id: string;
  docType: 'ktp' | 'kk';
  imageDataUrl: string;
  sentAt: number;
}

interface Env {
  ASSETS: {
    fetch: (request: Request) => Promise<Response>;
  };
  REMOTE_SCAN_KV?: {
    get: (key: string) => Promise<string | null>;
    put: (
      key: string,
      value: string,
      opts?: { expirationTtl?: number }
    ) => Promise<void>;
    delete: (key: string) => Promise<void>;
  };
}

const MAX_AGE_SEC = 300; // 5 minutes max retention

function sanitizeSession(raw: string | null): string {
  if (!raw) return '';
  return raw.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function getCacheKey(origin: string, session: string): Request {
  return new Request(`${origin}/__kmp_relay/${encodeURIComponent(session)}`, {
    method: 'GET',
  });
}

async function handleRemoteScan(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const session = sanitizeSession(url.searchParams.get('session'));

  if (!session || session.length < 4) {
    return jsonResponse({ error: 'Kode sesi tidak valid.' }, 400);
  }

  if (request.method === 'POST') {
    try {
      const body = (await request.json()) as Partial<RemoteScanPayload>;
      if (
        !body.imageDataUrl ||
        typeof body.imageDataUrl !== 'string' ||
        !body.imageDataUrl.startsWith('data:image/')
      ) {
        return jsonResponse({ error: 'Data gambar tidak valid.' }, 400);
      }
      if (body.imageDataUrl.length > 4_500_000) {
        return jsonResponse({ error: 'Ukuran gambar terlalu besar.' }, 413);
      }

      const payload: RemoteScanPayload = {
        id:
          typeof body.id === 'string' && body.id
            ? body.id
            : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        docType: body.docType === 'kk' ? 'kk' : 'ktp',
        imageDataUrl: body.imageDataUrl,
        sentAt: Date.now(),
      };

      const serialized = JSON.stringify(payload);
      if (env.REMOTE_SCAN_KV) {
        await env.REMOTE_SCAN_KV.put(`relay:${session}`, serialized, {
          expirationTtl: MAX_AGE_SEC,
        });
      } else {
        const cache = (caches as unknown as { default: Cache }).default;
        await cache.put(
          getCacheKey(url.origin, session),
          new Response(serialized, {
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': `public, max-age=${MAX_AGE_SEC}`,
            },
          })
        );
      }

      return jsonResponse({ ok: true, id: payload.id });
    } catch (err) {
      return jsonResponse(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Gagal menyimpan foto sementara.',
        },
        500
      );
    }
  }

  if (request.method === 'GET') {
    const afterId = url.searchParams.get('afterId') || '';
    try {
      let raw: string | null = null;
      if (env.REMOTE_SCAN_KV) {
        raw = await env.REMOTE_SCAN_KV.get(`relay:${session}`);
      } else {
        const cache = (caches as unknown as { default: Cache }).default;
        const hit = await cache.match(getCacheKey(url.origin, session));
        if (hit) raw = await hit.text();
      }

      if (!raw) {
        return jsonResponse({ hasPhoto: false });
      }

      const payload = JSON.parse(raw) as RemoteScanPayload;
      if (!payload?.imageDataUrl || payload.id === afterId) {
        return jsonResponse({ hasPhoto: false });
      }

      if (env.REMOTE_SCAN_KV) {
        await env.REMOTE_SCAN_KV.delete(`relay:${session}`);
      } else {
        const cache = (caches as unknown as { default: Cache }).default;
        await cache.delete(getCacheKey(url.origin, session));
      }

      return jsonResponse({
        hasPhoto: true,
        id: payload.id,
        docType: payload.docType,
        imageDataUrl: payload.imageDataUrl,
        sentAt: payload.sentAt,
      });
    } catch {
      return jsonResponse({ hasPhoto: false });
    }
  }

  return jsonResponse({ error: 'Method tidak didukung.' }, 405);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/remote-scan') {
      return handleRemoteScan(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
