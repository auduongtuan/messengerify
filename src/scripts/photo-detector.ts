/**
 * Photo Detection and Download Script
 *
 * This script listens for new messages and automatically downloads photos
 * when detected.
 */

export function getPhotoDetectorScript(): string {
  return `
(function() {
  console.log('[Messengerify] Photo detector initialized');

  // Patterns to detect photo messages
  const photoPatterns = [
    /sent (a photo|an image)/i,
    /sent \\d+ photos?/i,
    /shared (a photo|an image)/i,
    /gửi (một hình ảnh|ảnh)/i  // Vietnamese
  ];

  // Check if message content indicates a photo
  function isPhotoMessage(content) {
    return photoPatterns.some(pattern => pattern.test(content));
  }

  // Wait for an element to appear in the DOM
  function waitForElement(selector, timeout = 5000) {
    return new Promise((resolve, reject) => {
      const startTime = Date.now();

      const checkElement = () => {
        const element = document.querySelector(selector);
        if (element) {
          resolve(element);
        } else if (Date.now() - startTime > timeout) {
          reject(new Error(\`Element \${selector} not found within \${timeout}ms\`));
        } else {
          setTimeout(checkElement, 100);
        }
      };

      checkElement();
    });
  }

  // Navigate to a conversation by clicking it
  async function navigateToConversation(conversationElement) {
    try {
      console.log('[Messengerify] 📂 Navigating to conversation...');
      const link = conversationElement.querySelector('[role="link"]');

      if (!link) {
        console.error('[Messengerify] ❌ No clickable link found in conversation');
        return false;
      }

      link.click();

      // Wait for the conversation to load
      await waitForElement('[role="main"]', 3000);
      console.log('[Messengerify] ✅ Conversation loaded');
      return true;
    } catch (error) {
      console.error('[Messengerify] ❌ Error navigating to conversation:', error);
      return false;
    }
  }

  // Find and extract image URL from the conversation
  async function findLatestImage() {
    try {
      console.log('[Messengerify] 🔍 Looking for images in conversation...');

      // Wait a bit for images to load
      await new Promise(resolve => setTimeout(resolve, 1500));

      // Look specifically for message photos (they have alt="Open photo")
      const messagePhotos = Array.from(document.querySelectorAll('[role="main"] img[alt="Open photo"]'));

      if (messagePhotos.length > 0) {
        console.log(\`[Messengerify] Found \${messagePhotos.length} message photo(s)\`);
        // Get the last (latest) photo
        const latestImage = messagePhotos[messagePhotos.length - 1];
        const imageUrl = latestImage.src || latestImage.getAttribute('src');
        console.log('[Messengerify] ✅ Found message photo:', imageUrl);
        return imageUrl;
      }

      // Fallback: look for large images (excluding avatars)
      console.log('[Messengerify] No images with alt="Open photo", trying fallback...');
      const allImages = Array.from(document.querySelectorAll('[role="main"] img[src*="fbcdn"]'));

      const largeImages = allImages.filter(img => {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        // Message photos are usually 480x480 or larger
        return width >= 200 && height >= 200;
      });

      if (largeImages.length > 0) {
        console.log(\`[Messengerify] Found \${largeImages.length} large image(s) via fallback\`);
        const latestImage = largeImages[largeImages.length - 1];
        const imageUrl = latestImage.src || latestImage.getAttribute('src');
        console.log('[Messengerify] ✅ Found image:', imageUrl);
        return imageUrl;
      }

      console.error('[Messengerify] ❌ No message images found');
      return null;
    } catch (error) {
      console.error('[Messengerify] ❌ Error finding image:', error);
      return null;
    }
  }

  // Handle media message detection
  function handleMediaMessage(messageData) {
    console.log('[Messengerify] ========================================');
    console.log('[Messengerify] 📸 MEDIA MESSAGE DETECTED');
    console.log('[Messengerify] From:', messageData.person);
    console.log('[Messengerify] Message ID:', messageData.messageId);
    console.log('[Messengerify] Media items:', messageData.media ? messageData.media.length : 0);
    console.log('[Messengerify] ========================================');

    try {
      // Initialize download queue if it doesn't exist
      if (!window.__messengerifyDownloadQueue) {
        window.__messengerifyDownloadQueue = [];
      }

      // Queue downloads for each media item
      messageData.media.forEach((item, index) => {
        if (item.type === 'photo' || item.type === 'video') {
          // Create a sanitized timestamp
          const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
          const sanitizedPerson = messageData.person.replace(/[^a-zA-Z0-9]/g, '');

          // Add to download queue with message linkage
          window.__messengerifyDownloadQueue.push({
            url: item.url,
            messageId: messageData.messageId,
            mediaIndex: index,
            person: sanitizedPerson,
            timestamp: timestamp,
            type: item.type
          });

          console.log(\`[Messengerify] 📥 Queued \${item.type} download (index: \${index})\`);
        }
      });

      console.log('[Messengerify] ✅ All media downloads queued');
      console.log('[Messengerify] Queue length:', window.__messengerifyDownloadQueue.length);
    } catch (error) {
      console.error('[Messengerify] ❌ Error handling media message:', error);
    }
  }

  // Listen for new messages
  window.addEventListener('messengerify:message', (event) => {
    const messageData = event.detail;

    // Check if message has media
    if (messageData.media && messageData.media.length > 0) {
      handleMediaMessage(messageData);
    }
    // Fallback: check if this is a photo message by content
    else if (isPhotoMessage(messageData.content)) {
      console.log('[Messengerify] ⚠️  Photo message detected by content but no media found');
      console.log('[Messengerify] This may indicate media detection failed');
    }
  });

  console.log('[Messengerify] 🎯 Photo detector active');
})();
  `.trim();
}
