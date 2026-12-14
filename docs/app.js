const RELEASES_API = 'https://api.github.com/repos/velmourcnikita/architella-emu/releases/latest';
const FALLBACK = 'https://github.com/velmourcnikita/architella-emu/releases/latest';
const ASSET_NAME = 'architella-emu-win64.zip';
const CACHE_KEY = 'architella-last-release';

const button = document.getElementById('download');
const meta = document.getElementById('release-meta');

function readCachedRelease() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY));
  } catch {
    return null;
  }
}

function cacheRelease(release, asset) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      tag: release.tag_name,
      url: asset?.browser_download_url ?? release.html_url ?? FALLBACK,
      size: asset?.size ?? 0,
      publishedAt: release.published_at ?? '',
    }));
  } catch {
    // Storage unavailable (private mode, quota) — live rendering is enough.
  }
}

function applyRelease({ tag, url, size, publishedAt }) {
  button.textContent = `Download ${tag}`;
  button.href = url;
  const sizeLabel = size ? ` · ${(size / 1048576).toFixed(1)} MiB` : '';
  meta.textContent = `${tag}${sizeLabel} · ${publishedAt.slice(0, 10)} · GitHub Releases`;
}

function showFallback(message) {
  button.textContent = 'Download latest release';
  button.href = FALLBACK;
  meta.textContent = message;
}

function loadCachedRelease() {
  const cached = readCachedRelease();
  if (!cached?.tag) return false;
  applyRelease({ ...cached, publishedAt: cached.publishedAt ?? '' });
  return true;
}

async function loadLatestRelease() {
  if (loadCachedRelease()) {
    meta.textContent += ' (cached)';
  } else {
    showFallback('Latest release from GitHub Releases.');
  }

  try {
    const response = await fetch(RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`);

    const release = await response.json();
    const asset = release.assets?.find((item) => item.name === ASSET_NAME);
    cacheRelease(release, asset);
    applyRelease({
      tag: release.tag_name,
      url: asset?.browser_download_url ?? release.html_url ?? FALLBACK,
      size: asset?.size ?? 0,
      publishedAt: release.published_at ?? '',
    });
  } catch (error) {
    // Keep the cached (or placeholder) button live and explain the stale source.
    meta.textContent = `Showing cached release info — release API unavailable (${error.message}).`;
  }
}

// Theme toggle: flips the scheme, persists the choice, keeps the icon in sync.
const themeToggle = document.getElementById('theme-toggle');
if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('architella-theme', next); } catch { /* storage unavailable */ }
  });
}

loadLatestRelease();
