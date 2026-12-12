export async function downloadArchiveFile(
  endpoint: '/api/download-website' | '/api/download-project',
  filename: string
): Promise<void> {
  const response = await fetch(endpoint, {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });

  if (!response.ok) {
    let message = `Download failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore non-JSON error
    }
    throw new Error(message);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    throw new Error('Preview session expired. Open the app in a full browser tab and try downloading again.');
  }

  const buffer = await response.arrayBuffer();
  const blob = new Blob([buffer], { type: 'application/zip' });
  const blobUrl = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 15000);
}
