import { app, BrowserWindow, dialog, Notification } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import electronDl from 'electron-dl';

/**
 * Media download metadata stored temporarily
 */
interface MediaDownloadMetadata {
  person: string;
  timestamp: string;
  messageId: string;      // Link to message in localStorage
  mediaIndex: number;     // Index in media array
  type: 'photo' | 'video';
}

// Store metadata for downloads in progress
const downloadMetadata = new Map<string, MediaDownloadMetadata>();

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
      const extension = metadata.type === 'video' ? 'mp4' : 'jpg';
      const filename = `${metadata.person}-${metadata.timestamp}.${extension}`;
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
      item.once('done', async (event, state) => {
        if (state === 'completed') {
          console.log('[Messengerify] ✅ Download completed:', filename);

          // Update localStorage with download path
          try {
            await window.webContents.executeJavaScript(`
              (function() {
                try {
                  const messages = JSON.parse(localStorage.getItem('messengerify_notifications') || '[]');
                  const message = messages.find(m => m.messageId === '${metadata.messageId}');

                  if (message && message.media && message.media[${metadata.mediaIndex}]) {
                    message.media[${metadata.mediaIndex}].downloadPath = '${fullPath.replace(/\\/g, '\\\\')}';
                    localStorage.setItem('messengerify_notifications', JSON.stringify(messages));

                    // Emit event for UI update
                    window.dispatchEvent(new CustomEvent('messengerify:media-downloaded', {
                      detail: {
                        messageId: '${metadata.messageId}',
                        mediaIndex: ${metadata.mediaIndex},
                        filePath: '${fullPath.replace(/\\/g, '\\\\')}'
                      }
                    }));

                    console.log('[Messengerify] ✅ Updated localStorage with download path');
                  } else {
                    console.error('[Messengerify] ❌ Message not found in localStorage:', '${metadata.messageId}');
                  }
                } catch (error) {
                  console.error('[Messengerify] ❌ Error updating localStorage:', error);
                }
              })();
            `);
          } catch (error) {
            console.error('[Messengerify] ❌ Error executing localStorage update:', error);
          }

          // Show notification
          if (Notification.isSupported()) {
            const mediaType = metadata.type === 'video' ? 'Video' : 'Photo';
            new Notification({
              title: `${mediaType} Downloaded`,
              body: `Downloaded ${metadata.type} from ${metadata.person}`,
            }).show();
          }
        } else {
          console.error('[Messengerify] ❌ Download failed:', state);

          // Show error notification
          if (Notification.isSupported()) {
            const mediaType = metadata.type === 'video' ? 'video' : 'photo';
            new Notification({
              title: 'Download Failed',
              body: `Failed to download ${mediaType} from ${metadata.person}`,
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
        messageId: request.messageId,
        mediaIndex: request.mediaIndex,
        type: request.type || 'photo',  // Default to photo for backwards compat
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
