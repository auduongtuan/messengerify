import { app, BrowserWindow, dialog, Notification } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import electronDl from 'electron-dl';

/**
 * Photo download metadata stored temporarily
 */
interface PhotoDownloadMetadata {
  person: string;
  timestamp: string;
}

// Store metadata for downloads in progress
const downloadMetadata = new Map<string, PhotoDownloadMetadata>();

/**
 * Initialize download handler with electron-dl
 */
export function initializeDownloadHandler(window: BrowserWindow): void {
  // Set up electron-dl with custom options
  electronDl({
    directory: path.join(app.getPath('downloads'), 'Messengerify'),
    saveAs: false, // Don't show save dialog
    openFolderWhenDone: false,
  });

  // Listen for download events
  window.webContents.session.on('will-download', (event, item, webContents) => {
    const url = item.getURL();

    console.log('[Messengerify] Download starting:', url);

    // Check if we have metadata for this download
    const metadata = downloadMetadata.get(url);

    if (metadata) {
      // Use custom filename from metadata
      const filename = `${metadata.person}-${metadata.timestamp}.jpg`;
      const downloadPath = path.join(app.getPath('downloads'), 'Messengerify');

      // Ensure directory exists
      if (!fs.existsSync(downloadPath)) {
        fs.mkdirSync(downloadPath, { recursive: true });
      }

      // Set custom save path
      const fullPath = path.join(downloadPath, filename);
      item.setSavePath(fullPath);

      console.log('[Messengerify] Saving to:', fullPath);

      // Clean up metadata
      downloadMetadata.delete(url);

      // Handle download completion
      item.once('done', (event, state) => {
        if (state === 'completed') {
          console.log('[Messengerify] ✅ Download completed:', filename);

          // Show notification
          if (Notification.isSupported()) {
            new Notification({
              title: 'Photo Downloaded',
              body: `Downloaded photo from ${metadata.person}`,
            }).show();
          }
        } else {
          console.error('[Messengerify] ❌ Download failed:', state);

          // Show error notification
          if (Notification.isSupported()) {
            new Notification({
              title: 'Download Failed',
              body: `Failed to download photo from ${metadata.person}`,
            }).show();
          }
        }
      });
    } else {
      // No metadata - regular download, use default filename
      console.log('[Messengerify] Regular download (no metadata)');
    }
  });

  console.log('[Messengerify] Download handler initialized');
}

/**
 * Trigger photo download from renderer process
 * This is called periodically to check for download requests
 */
export async function checkForDownloadRequests(window: BrowserWindow): Promise<void> {
  try {
    // Execute JavaScript to check for pending download requests
    const request = await window.webContents.executeJavaScript(`
      (function() {
        if (window.__messengerifyDownloadQueue && window.__messengerifyDownloadQueue.length > 0) {
          const request = window.__messengerifyDownloadQueue.shift();
          return request;
        }
        return null;
      })();
    `);

    if (request) {
      console.log('[Messengerify] Download request received:', request);

      // Store metadata
      downloadMetadata.set(request.url, {
        person: request.person,
        timestamp: request.timestamp,
      });

      // Trigger download
      window.webContents.downloadURL(request.url);
    }
  } catch (error) {
    console.error('[Messengerify] Error checking download requests:', error);
  }
}

/**
 * Start polling for download requests
 */
export function startDownloadPolling(window: BrowserWindow): NodeJS.Timeout {
  // Poll every second for download requests
  return setInterval(() => {
    checkForDownloadRequests(window);
  }, 1000);
}
