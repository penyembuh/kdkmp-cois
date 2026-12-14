interface RemoteScanPayload {
  id: string;
  docType: 'ktp' | 'kk';
  imageDataUrl: string;
  sentAt: number;
}

interface Env {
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

interface CfContext {
  request: Request;
  env: Env;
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

export async function onRequestPost(context: CfContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const session = sanitizeSession(url.searchParams.get('session'));

  if (!session || session.length < 4) {
    return jsonResponse({ error: 'Kode sesi tidak valid.' }, 400);
  }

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
      const cacheKey = getCacheKey(url.origin, session);
      await cache.put(
        cacheKey,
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

export async function onRequestGet(context: CfContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const session = sanitizeSession(url.searchParams.get('session'));
  const afterId = url.searchParams.get('afterId') || '';

  if (!session || session.length < 4) {
    return jsonResponse({ error: 'Kode sesi tidak valid.' }, 400);
  }

  try {
    let raw: string | null = null;

    if (env.REMOTE_SCAN_KV) {
      raw = await env.REMOTE_SCAN_KV.get(`relay:${session}`);
    } else {
      const cache = (caches as unknown as { default: Cache }).default;
      const cacheKey = getCacheKey(url.origin, session);
      const hit = await cache.match(cacheKey);
      if (hit) {
        raw = await hit.text();
      }
    }

    if (!raw) {
      return jsonResponse({ hasPhoto: false });
    }

    const payload = JSON.parse(raw) as RemoteScanPayload;
    if (!payload?.imageDataUrl || payload.id === afterId) {
      return jsonResponse({ hasPhoto: false });
    }

    // Immediately delete after delivery for KTP/KK privacy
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
