const RELEASES_API = 'https://api.github.com/repos/velmourcnikita/architella-emu/releases/latest';
const FALLBACK = 'https://github.com/velmourcnikita/architella-emu/releases/latest';

const button = document.getElementById('download');
const meta = document.getElementById('release-meta');

async function loadLatestRelease() {
  try {
    const response = await fetch(RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`);

    const release = await response.json();
    const asset =
      release.assets?.find((item) => item.name === 'architella-emu-win64.zip') ??
      release.assets?.find((item) => item.name === 'architella-emu-win64.zip');

    button.textContent = asset ? `Download ${release.tag_name}` : `Open ${release.tag_name}`;
    button.href = asset?.browser_download_url ?? release.html_url ?? FALLBACK;

    const size = asset?.size ? ` · ${(asset.size / 1048576).toFixed(1)} MiB` : '';
    meta.textContent = `${release.tag_name}${size} · ${release.published_at?.slice(0, 10) ?? ''} · GitHub Releases`;
  } catch (error) {
    button.textContent = 'Download latest release';
    button.href = FALLBACK;
    meta.textContent = `Release API unavailable (${error.message}). Open GitHub Releases instead.`;
  }
}

loadLatestRelease();
