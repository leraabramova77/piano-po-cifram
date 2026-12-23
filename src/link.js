// Разбор ссылки на песню: YouTube, Spotify или прямая ссылка на звуковой файл.

export function parseLink(raw) {
  let url;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  if (host === 'youtu.be') return { kind: 'youtube', id: url.pathname.slice(1, 12), url: url.href };
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const v = url.searchParams.get('v');
    const m = url.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{11})/);
    const id = v || (m && m[1]);
    if (id) return { kind: 'youtube', id, url: url.href };
  }
  if (host === 'open.spotify.com') {
    const m = url.pathname.match(/\/(track|album|playlist)\/(\w+)/);
    if (m) return { kind: 'spotify', type: m[1], id: m[2], url: url.href };
  }
  if (/\.(mp3|wav|ogg|oga|m4a|aac|flac|webm)$/i.test(url.pathname))
    return { kind: 'file', url: url.href, name: decodeURIComponent(url.pathname.split('/').pop()) };
  return { kind: 'other', url: url.href };
}

/** Название песни по ссылке (если сервис его отдаёт). */
export async function fetchTitle(link) {
  const tries = [
    link.kind === 'youtube' &&
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link.url)}`,
    link.kind === 'spotify' && `https://open.spotify.com/oembed?url=${encodeURIComponent(link.url)}`,
    `https://noembed.com/embed?url=${encodeURIComponent(link.url)}`,
  ].filter(Boolean);
  for (const u of tries) {
    try {
      const r = await fetch(u);
      if (!r.ok) continue;
      const j = await r.json();
      if (j.title) return j.title;
    } catch {}
  }
  return link.name || '';
}
