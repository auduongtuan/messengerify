/**
 * Message Detection Script
 *
 * This script is injected into the Messenger web page to detect new messages
 * using DOM mutation observers since Messenger no longer uses the Web Notifications API.
 */

export function getMessageDetectorScript(): string {
  return `
(function() {
  console.log('[Messengerify] ========================================');
  console.log('[Messengerify] Message detection system initialized');
  console.log('[Messengerify] Using DOM mutation observer (Messenger no longer uses Notification API)');
  console.log('[Messengerify] ========================================');

  // Load existing notifications from localStorage
  function getStoredNotifications() {
    try {
      const key = 'messengerify_notifications';
      const stored = localStorage.getItem(key);
      console.log('[Messengerify] 🔍 Reading from localStorage key:', key);
      console.log('[Messengerify] 🔍 Raw stored value:', stored);
      const parsed = stored ? JSON.parse(stored) : [];
      console.log('[Messengerify] 🔍 Parsed notifications count:', parsed.length);
      return parsed;
    } catch (e) {
      console.error('[Messengerify] ❌ Error loading notifications:', e);
      return [];
    }
  }

  // Save notification to localStorage
  function saveNotification(notification) {
    try {
      const key = 'messengerify_notifications';
      console.log('[Messengerify] 💾 Saving notification:', notification);

      const notifications = getStoredNotifications();
      console.log('[Messengerify] 💾 Current count before save:', notifications.length);

      notifications.push(notification);
      console.log('[Messengerify] 💾 New count after push:', notifications.length);

      // Keep only the last 1000 notifications to avoid storage issues
      if (notifications.length > 1000) {
        notifications.shift();
      }

      const serialized = JSON.stringify(notifications);
      console.log('[Messengerify] 💾 Serialized data length:', serialized.length);

      localStorage.setItem(key, serialized);
      console.log('[Messengerify] ✅ Notification saved to localStorage');

      // Verify it was saved
      const verification = localStorage.getItem(key);
      console.log('[Messengerify] 🔍 Verification read:', verification ? 'SUCCESS' : 'FAILED');
    } catch (e) {
      console.error('[Messengerify] ❌ Error saving notification:', e);
    }
  }

  // Track already-seen messages to avoid duplicates
  const seenMessages = new Set();

  // Extract conversation ID from conversation element
  function extractConversationId(conversationElement, personName) {
    try {
      // Method 1: Try to extract from link URL
      const link = conversationElement.querySelector('a[href*="/t/"]');
      if (link && link.href) {
        const match = link.href.match(/\/t\/([^/?]+)/);
        if (match && match[1]) {
          console.log('[Messengerify] 🔍 Conversation ID from URL:', match[1]);
          return match[1];
        }
      }

      // Method 2: Try data attributes
      const patterns = ['data-thread-id', 'data-conversation-id', 'data-message-thread-id', 'data-id'];
      for (const pattern of patterns) {
        const value = conversationElement.getAttribute(pattern);
        if (value) {
          console.log('[Messengerify] 🔍 Conversation ID from', pattern + ':', value);
          return value;
        }
      }

      // Check child elements for data attributes
      const childWithData = conversationElement.querySelector('[data-thread-id], [data-conversation-id]');
      if (childWithData) {
        const dataId = childWithData.getAttribute('data-thread-id') ||
                       childWithData.getAttribute('data-conversation-id');
        if (dataId) {
          console.log('[Messengerify] 🔍 Conversation ID from child element:', dataId);
          return dataId;
        }
      }

      // Method 3: Fallback - generate from person name
      const fallbackId = 'person-' + personName.toLowerCase().replace(/\s+/g, '-');
      console.log('[Messengerify] 🔍 Conversation ID (fallback):', fallbackId);
      return fallbackId;
    } catch (error) {
      console.error('[Messengerify] Error extracting conversation ID:', error);
      return 'person-' + personName.toLowerCase().replace(/\s+/g, '-');
    }
  }

  // Detect media (photos/videos) in conversation element
  function detectMediaInMessage(conversationElement) {
    try {
      const media = [];

      // Detect photos - look for images with "Open photo" alt attribute
      const photos = conversationElement.querySelectorAll('img[alt="Open photo"]');
      photos.forEach(img => {
        media.push({
          type: 'photo',
          url: img.src || img.getAttribute('src'),
          timestamp: new Date().toISOString()
        });
      });

      // Detect videos
      const videos = conversationElement.querySelectorAll('video');
      videos.forEach(video => {
        const url = video.src || video.querySelector('source')?.src;
        if (url) {
          media.push({
            type: 'video',
            url: url,
            timestamp: new Date().toISOString()
          });
        }
      });

      if (media.length > 0) {
        console.log('[Messengerify] 📷 Detected', media.length, 'media item(s):', media);
      }

      return media.length > 0 ? media : undefined;
    } catch (error) {
      console.error('[Messengerify] Error detecting media:', error);
      return undefined;
    }
  }

  // Extract message data from conversation element
  function extractMessageData(conversationElement) {
    try {
      // Try to find the sender name
      const nameElement = conversationElement.querySelector('[role="link"] span[dir="auto"]') ||
                          conversationElement.querySelector('span[dir="auto"]');
      const person = nameElement ? nameElement.textContent.trim() : 'Unknown';

      // Try to find the message content
      const messageElement = conversationElement.querySelector('span[dir="auto"]:not([role="link"] span)') ||
                             conversationElement.querySelectorAll('span[dir="auto"]')[1];
      const content = messageElement ? messageElement.textContent.trim() : '';

      // Try to find the timestamp
      const timeElement = conversationElement.querySelector('span[aria-label]');
      const timeLabel = timeElement ? timeElement.getAttribute('aria-label') : '';

      // Extract conversation ID
      const conversationId = extractConversationId(conversationElement, person);

      // Generate unique message ID
      const timestamp = new Date().toISOString();
      const randomPart = Math.random().toString(36).substr(2, 9);
      const messageId = 'msg-' + timestamp + '-' + randomPart;

      // Detect media
      const media = detectMediaInMessage(conversationElement);

      return {
        person,
        content,
        time: timestamp,
        timeLabel,
        conversationId,
        conversationName: person,
        messageId,
        media,
        element: conversationElement
      };
    } catch (error) {
      console.error('[Messengerify] Error extracting message data:', error);
      return null;
    }
  }

  // Validate message content
  function isValidMessageContent(content) {
    if (!content || content.trim().length === 0) {
      return false;
    }

    // Filter out messages with only special characters/symbols
    const onlySpecialChars = /^[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF\u4E00-\u9FFF\u3040-\u309F\u30A0-\u30FF]+$/.test(content);
    if (onlySpecialChars) {
      return false;
    }

    // Filter out very short messages (likely UI artifacts)
    if (content.trim().length < 2) {
      return false;
    }

    return true;
  }

  // Handle new message detection
  function handleNewMessage(conversationElement) {
    const messageData = extractMessageData(conversationElement);

    if (!messageData || !messageData.person || !messageData.content) {
      return; // Skip invalid messages
    }

    // Validate message content
    if (!isValidMessageContent(messageData.content)) {
      console.log('[Messengerify] ⏭️  Skipping invalid content:', messageData.content);
      return;
    }

    // Skip if we've already seen this message
    if (seenMessages.has(messageData.messageId)) {
      return;
    }

    seenMessages.add(messageData.messageId);

    // Keep seenMessages set from growing too large
    if (seenMessages.size > 500) {
      const firstItem = seenMessages.values().next().value;
      seenMessages.delete(firstItem);
    }

    console.log('[Messengerify] ========================================');
    console.log('[Messengerify] 🔔 NEW MESSAGE DETECTED');
    console.log('[Messengerify] Person:', messageData.person);
    console.log('[Messengerify] Content:', messageData.content);
    console.log('[Messengerify] Time:', messageData.timeLabel);
    console.log('[Messengerify] Conversation ID:', messageData.conversationId);
    console.log('[Messengerify] Message ID:', messageData.messageId);
    if (messageData.media) {
      console.log('[Messengerify] Media:', messageData.media.length, 'item(s)');
    }
    console.log('[Messengerify] ========================================');

    // Save notification with new structure
    const notificationData = {
      person: messageData.person,
      content: messageData.content,
      time: messageData.time,
      timeLabel: messageData.timeLabel,
      conversationId: messageData.conversationId,
      conversationName: messageData.conversationName,
      messageId: messageData.messageId,
      media: messageData.media
    };

    saveNotification(notificationData);
    console.log('[Messengerify] Message saved to localStorage (total:', getStoredNotifications().length, ')');

    // Emit custom event for photo detection and UI updates
    const event = new CustomEvent('messengerify:message', {
      detail: {
        ...notificationData,
        element: messageData.element
      }
    });
    window.dispatchEvent(event);
  }

  // Set up mutation observer to watch for new messages
  function setupMessageObserver() {
    // Find the conversation list container
    const findConversationList = () => {
      // Try multiple selectors for the conversation list
      return document.querySelector('[role="navigation"] [role="grid"]') ||
             document.querySelector('[aria-label*="Chats"] [role="grid"]') ||
             document.querySelector('[role="grid"]');
    };

    const conversationList = findConversationList();

    if (!conversationList) {
      console.log('[Messengerify] Conversation list not found yet, will retry...');
      setTimeout(setupMessageObserver, 2000);
      return;
    }

    console.log('[Messengerify] ✅ Found conversation list, starting observer');

    // Store previous first conversation to detect reordering
    let previousFirstConversation = null;
    let previousFirstMessageText = '';

    const observer = new MutationObserver((mutations) => {
      console.log('[Messengerify] 🔍 Observer triggered, mutations:', mutations.length);

      // Get the first conversation in the list
      const firstConversation = conversationList.querySelector('[role="row"]');

      if (!firstConversation) {
        console.log('[Messengerify] ⚠️  No first conversation found');
        return;
      }

      // Get current message text from first conversation
      const messageElements = firstConversation.querySelectorAll('span[dir="auto"]');
      const currentMessageText = messageElements.length > 1 ? messageElements[1].textContent : '';

      // Check if a new conversation appeared at the top (indicates new message)
      if (previousFirstConversation && firstConversation !== previousFirstConversation) {
        console.log('[Messengerify] 📬 Conversation reordered - new message detected');
        handleNewMessage(firstConversation);
        previousFirstMessageText = currentMessageText;
      }
      // Check if the message text changed (new message in same conversation)
      else if (previousFirstConversation && currentMessageText !== previousFirstMessageText && previousFirstMessageText !== '') {
        console.log('[Messengerify] 📬 Message text changed - new message detected');
        console.log('[Messengerify] Old text:', previousFirstMessageText);
        console.log('[Messengerify] New text:', currentMessageText);
        handleNewMessage(firstConversation);
        previousFirstMessageText = currentMessageText;
      }
      else if (previousFirstConversation) {
        console.log('[Messengerify] 👀 First conversation unchanged');
      } else {
        // First run - initialize
        previousFirstMessageText = currentMessageText;
      }

      previousFirstConversation = firstConversation;

      // Also check for new conversations added
      let addedCount = 0;
      mutations.forEach(mutation => {
        mutation.addedNodes.forEach(node => {
          if (node.nodeType === 1 && node.getAttribute('role') === 'row') {
            addedCount++;
            console.log('[Messengerify] 📬 New conversation element added');
            handleNewMessage(node);
          }
        });
      });

      if (addedCount === 0) {
        console.log('[Messengerify] No new row elements detected in mutations');
      }
    });

    observer.observe(conversationList, {
      childList: true,
      subtree: true,
      characterData: true,
      characterDataOldValue: true
    });

    console.log('[Messengerify] 🎯 Message observer active');

    // Expose function to manually check for messages
    window.forceCheckMessages = function() {
      console.log('[Messengerify] 🔍 Manually checking for new messages...');
      const firstConv = conversationList.querySelector('[role="row"]');
      if (firstConv) {
        handleNewMessage(firstConv);
      } else {
        console.log('[Messengerify] ❌ No conversations found');
      }
    };
  }

  // Start observing after a delay to let the page load
  setTimeout(setupMessageObserver, 3000);

  // Expose utility function to view stored notifications
  window.viewNotifications = function() {
    console.log('[Messengerify] ========================================');
    console.log('[Messengerify] 📋 VIEWING STORED NOTIFICATIONS');
    console.log('[Messengerify] 🔍 Checking localStorage directly...');
    const direct = localStorage.getItem('messengerify_notifications');
    console.log('[Messengerify] 🔍 Direct localStorage read:', direct);
    const notifications = getStoredNotifications();
    console.log('[Messengerify] Total count:', notifications.length);
    console.log('[Messengerify] ========================================');
    console.table(notifications);
    return notifications;
  };

  // Expose utility function to clear stored notifications
  window.clearNotifications = function() {
    const count = getStoredNotifications().length;
    localStorage.removeItem('messengerify_notifications');
    console.log('[Messengerify] ========================================');
    console.log('[Messengerify] 🗑️  CLEARED', count, 'NOTIFICATIONS');
    console.log('[Messengerify] ========================================');
  };

  // Expose test function to inspect the conversation list
  window.testMessageDetection = function() {
    console.log('[Messengerify] ========================================');
    console.log('[Messengerify] 🧪 TESTING MESSAGE DETECTION');
    console.log('[Messengerify] ========================================');

    const conversationList = document.querySelector('[role="navigation"] [role="grid"]') ||
                             document.querySelector('[aria-label*="Chats"] [role="grid"]') ||
                             document.querySelector('[role="grid"]');

    if (!conversationList) {
      console.error('[Messengerify] ❌ Conversation list not found');
      return;
    }

    console.log('[Messengerify] ✅ Conversation list found:', conversationList);

    const conversations = conversationList.querySelectorAll('[role="row"]');
    console.log('[Messengerify] Found', conversations.length, 'conversations');

    if (conversations.length > 0) {
      console.log('[Messengerify] First conversation data:');
      const firstConv = conversations[0];
      const data = extractMessageData(firstConv);
      console.table(data);
    }
  };

  // Expose test function to manually save a test notification
  window.testNotification = function() {
    console.log('[Messengerify] ========================================');
    console.log('[Messengerify] 🧪 SAVING TEST NOTIFICATION');
    console.log('[Messengerify] ========================================');

    const testData = {
      person: 'Test User',
      content: 'This is a test notification message',
      time: new Date().toISOString(),
      timeLabel: 'Just now'
    };

    saveNotification(testData);
    console.log('[Messengerify] ✅ Test notification saved (total:', getStoredNotifications().length, ')');
  };

  console.log('[Messengerify] ========================================');
  console.log('[Messengerify] 📌 Available commands:');
  console.log('[Messengerify]   - testMessageDetection() - Check if conversation list is detected');
  console.log('[Messengerify]   - forceCheckMessages() - Manually check and capture the first message');
  console.log('[Messengerify]   - testNotification() - Save a test notification to localStorage');
  console.log('[Messengerify]   - viewNotifications() - View all stored notifications');
  console.log('[Messengerify]   - clearNotifications() - Clear all stored notifications');
  console.log('[Messengerify] ========================================');
})();
  `.trim();
}
