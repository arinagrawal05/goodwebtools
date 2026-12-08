import { announceDownload } from '@/services/agent/agent-status';
import { track, getToolContext } from '@/lib/analytics';
import { fileExt, sizeBucket } from '@/lib/analytics-utils';

/** Report a finished download: extension + size bucket only — never the file name or contents. */
function trackDownload(blob: Blob, filename: string, method: string): void {
  track('File Downloaded', {
    tool_id: getToolContext()?.id,
    tool_category: getToolContext()?.category,
    file_extension: fileExt(filename) || undefined,
    mime_type: blob.type || undefined,
    size_bucket: sizeBucket(blob.size),
    size_bytes: blob.size,
    method,
  });
}

export interface BlobFile {
  blob: Blob;
  filename: string;
}

export class DownloadService {
  async download(blob: Blob, filename: string): Promise<void> {
    // Try File System Access API first
    if ('showSaveFilePicker' in window) {
      try {
        const handle = await (window as any).showSaveFilePicker({
          suggestedName: filename,
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        announceDownload(blob, filename);
        trackDownload(blob, filename, 'save_picker');
        return;
      } catch (error) {
        // User cancelled or API not available, fall through to blob URL
        if ((error as Error).name === 'AbortError') {
          return; // User cancelled
        }
      }
    }

    // Fallback to blob URL download.
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    // The anchor MUST be in the document for a synthetic click to trigger a
    // download on mobile browsers and Firefox — a detached <a>.click() is ignored.
    document.body.appendChild(link);
    link.click();
    announceDownload(blob, filename);
    trackDownload(blob, filename, 'blob_link');

    // Keep the object URL alive well past the click. Mobile browsers and large
    // blobs (e.g. a compressed video) hand off to the download manager
    // asynchronously; revoking too soon aborts the transfer and the file never
    // saves. Clean up on a long delay, and on page hide as a backstop.
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      URL.revokeObjectURL(url);
      link.remove();
      window.removeEventListener('pagehide', cleanup);
    };
    window.addEventListener('pagehide', cleanup);
    setTimeout(cleanup, 60_000);
  }

  async downloadZip(files: BlobFile[], zipName: string): Promise<void> {
    const { zip } = await import('fflate');

    const entries: Record<string, Uint8Array> = {};
    for (const { blob, filename } of files) {
      entries[filename] = new Uint8Array(await blob.arrayBuffer());
    }

    // level 0 (store) — the inputs (PNGs) are already compressed, so deflating
    // them again wastes CPU for no size win.
    const zipped = await new Promise<Uint8Array>((resolve, reject) =>
      zip(entries, { level: 0 }, (err, data) => (err ? reject(err) : resolve(data)))
    );

    await this.download(new Blob([zipped], { type: 'application/zip' }), zipName);
  }
}

// Singleton instance
export const downloadService = new DownloadService();
