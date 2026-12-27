/**
 * Mengekstrak ID video YouTube (11 karakter) dari URL YouTube, YouTube Music,
 * youtu.be, shorts, embed, atau ID langsung secara aman.
 */
export function extractYouTubeId(raw: string): string | null {
  const input = raw.trim();
  if (!input) return null;

  // Direct 11-char video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) {
    return input;
  }

  try {
    const withProto = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    const url = new URL(withProto);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    const allowedHosts = [
      'youtube.com',
      'm.youtube.com',
      'music.youtube.com',
      'youtube-nocookie.com',
      'youtu.be',
    ];
    if (!allowedHosts.includes(host)) return null;

    if (host === 'youtu.be') {
      const seg = url.pathname.split('/').filter(Boolean)[0] ?? '';
      return /^[a-zA-Z0-9_-]{11}$/.test(seg) ? seg : null;
    }

    const vParam = url.searchParams.get('v');
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
      return vParam;
    }

    const parts = url.pathname.split('/').filter(Boolean);
    const markerIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live' || p === 'v');
    if (markerIdx >= 0 && parts[markerIdx + 1]) {
      const candidate = parts[markerIdx + 1];
      return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Mengekstrak ID playlist YouTube / YouTube Music (?list=...) secara aman.
 */
export function extractYouTubePlaylistId(raw: string): string | null {
  const input = raw.trim();
  if (!input) return null;
  try {
    const withProto = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    const url = new URL(withProto);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    const allowedHosts = [
      'youtube.com',
      'm.youtube.com',
      'music.youtube.com',
      'youtube-nocookie.com',
      'youtu.be',
    ];
    if (!allowedHosts.includes(host)) return null;
    const listParam = url.searchParams.get('list');
    if (listParam && /^[a-zA-Z0-9_-]{10,64}$/.test(listParam)) {
      return listParam;
    }
  } catch {
    return null;
  }
  return null;
}

export function buildYouTubePlaylistEmbedUrl(playlistId: string, autoplay = true): string {
  const safeId = /^[a-zA-Z0-9_-]{10,64}$/.test(playlistId) ? playlistId : '';
  if (!safeId) return '';
  return `https://www.youtube-nocookie.com/embed/videoseries?list=${safeId}&autoplay=${autoplay ? 1 : 0}&rel=0&modestbranding=1`;
}

export function buildYouTubeSearchUrl(query: string): string {
  const q = query.trim();
  return q
    ? `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
    : 'https://www.youtube.com';
}

export function buildYouTubeMusicUrl(youtubeId: string): string {
  const safeId = /^[a-zA-Z0-9_-]{11}$/.test(youtubeId) ? youtubeId : '';
  return safeId ? `https://music.youtube.com/watch?v=${safeId}` : 'https://music.youtube.com';
}

export function buildYouTubeEmbedUrl(youtubeId: string, autoplay = true): string {
  const safeId = /^[a-zA-Z0-9_-]{11}$/.test(youtubeId) ? youtubeId : '';
  if (!safeId) return '';
  return `https://www.youtube-nocookie.com/embed/${safeId}?autoplay=${autoplay ? 1 : 0}&rel=0&modestbranding=1`;
}

export function buildYouTubeThumbnailUrl(youtubeId: string): string {
  const safeId = /^[a-zA-Z0-9_-]{11}$/.test(youtubeId) ? youtubeId : '';
  return safeId ? `https://img.youtube.com/vi/${safeId}/hqdefault.jpg` : '';
}

export function buildYouTubeMusicSearchUrl(query: string): string {
  const q = query.trim();
  return q
    ? `https://music.youtube.com/search?q=${encodeURIComponent(q)}`
    : 'https://music.youtube.com';
}

/**
 * Mengambil judul & nama channel otomatis melalui endpoint oEmbed publik YouTube (tanpa API key).
 */
export async function fetchYouTubeOEmbed(
  youtubeId: string
): Promise<{ title?: string; author?: string } | null> {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(youtubeId)) return null;
  try {
    const watchUrl = `https://www.youtube.com/watch?v=${youtubeId}`;
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string; author_name?: string };
    return {
      title: typeof data.title === 'string' ? data.title.slice(0, 120) : undefined,
      author: typeof data.author_name === 'string' ? data.author_name.slice(0, 80) : undefined,
    };
  } catch {
    return null;
  }
}
