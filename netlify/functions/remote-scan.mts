import { getStore } from '@netlify/blobs';
import type { Config, Context } from '@netlify/functions';

interface RemoteScanPayload {
  id: string;
  docType: 'ktp' | 'kk';
  imageDataUrl: string;
  sentAt: number;
}

const MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes max retention

function sanitizeSession(raw: string | null): string {
  if (!raw) return '';
  return raw.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
}

export default async (req: Request, _context: Context) => {
  const url = new URL(req.url);
  const session = sanitizeSession(url.searchParams.get('session'));

  if (!session || session.length < 4) {
    return Response.json(
      { error: 'Kode sesi tidak valid.' },
      { status: 400 }
    );
  }

  const store = getStore({
    name: 'remote-scan-relay',
    consistency: 'strong',
  });

  if (req.method === 'POST') {
    try {
      const body = (await req.json()) as Partial<RemoteScanPayload>;
      if (
        !body.imageDataUrl ||
        typeof body.imageDataUrl !== 'string' ||
        !body.imageDataUrl.startsWith('data:image/')
      ) {
        return Response.json(
          { error: 'Data gambar tidak valid.' },
          { status: 400 }
        );
      }

      if (body.imageDataUrl.length > 4_500_000) {
        return Response.json(
          { error: 'Ukuran gambar terlalu besar.' },
          { status: 413 }
        );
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

      await store.setJSON(session, payload, {
        metadata: { expiration: Date.now() + MAX_AGE_MS },
      });

      return Response.json({ ok: true, id: payload.id });
    } catch (err) {
      return Response.json(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Gagal menyimpan foto sementara.',
        },
        { status: 500 }
      );
    }
  }

  if (req.method === 'GET') {
    const afterId = url.searchParams.get('afterId') || '';
    try {
      const entry = await store.getWithMetadata(session, { type: 'json' });
      if (entry === null) {
        return Response.json({ hasPhoto: false });
      }

      const exp = Number(entry.metadata?.expiration || 0);
      if (exp && Date.now() > exp) {
        await store.delete(session);
        return Response.json({ hasPhoto: false });
      }

      const payload = entry.data as RemoteScanPayload | null;
      if (!payload || !payload.imageDataUrl || payload.id === afterId) {
        return Response.json({ hasPhoto: false });
      }

      // Immediately delete after delivery for citizen KTP/KK privacy!
      await store.delete(session);

      return Response.json({
        hasPhoto: true,
        id: payload.id,
        docType: payload.docType,
        imageDataUrl: payload.imageDataUrl,
        sentAt: payload.sentAt,
      });
    } catch {
      return Response.json({ hasPhoto: false });
    }
  }

  return Response.json({ error: 'Method tidak didukung.' }, { status: 405 });
};

export const config: Config = {
  path: '/api/remote-scan',
};
