const publicPath = '/250-inc-showreel.mp4';
const objectKey = '250-Inc-Showreel.mp4';

// This public endpoint serves one published object from the private CMS bucket.
export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== publicPath) return new Response(null, { status: 404 });
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const metadata = await env.MEDIA.head(objectKey);
    if (!metadata) return new Response(null, { status: 404 });
    const headers = new Headers({
      'Content-Type': 'video/mp4',
      'Content-Length': String(metadata.size),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=3600',
      ETag: metadata.httpEtag,
    });
    if (request.headers.get('If-None-Match') === metadata.httpEtag) {
      headers.delete('Content-Length');
      return new Response(null, { status: 304, headers });
    }
    if (request.method === 'HEAD') return new Response(null, { headers });

    const range = request.headers.get('Range');
    const ifRange = request.headers.get('If-Range');
    let part;
    if (range && (!ifRange || ifRange === metadata.httpEtag)) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match && (match[1] || match[2])) {
        const start = match[1] ? Number(match[1]) : Math.max(0, metadata.size - Number(match[2]));
        const end = match[1] && match[2] ? Math.min(Number(match[2]), metadata.size - 1) : metadata.size - 1;
        if (start > end || start >= metadata.size) {
          return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + metadata.size } });
        }
        part = { offset: start, length: end - start + 1 };
        headers.set('Content-Range', `bytes ${start}-${end}/${metadata.size}`);
        headers.set('Content-Length', String(part.length));
      }
    }
    const object = await env.MEDIA.get(objectKey, part ? { range: part } : {});
    if (!object) return new Response(null, { status: 404 });
    return new Response(object.body, { status: part ? 206 : 200, headers });
  },
};
