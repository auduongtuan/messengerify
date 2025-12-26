import { app, BrowserWindow, screen, shell, Menu, clipboard, dialog } from 'electron';
import * as path from 'path';
import { checkForUpdates, downloadUpdate } from './updater';

// Enable hot reload in development
try {
  require('electron-reloader')(module);
} catch (_) {}

// Use separate userData directory for development to avoid conflicts
if (!app.isPackaged) {
  const userDataPath = app.getPath('userData');
  app.setPath('userData', `${userDataPath}-dev`);
  console.log('Development mode: Using separate userData directory');
}

// Single instance lock - prevent multiple instances from running
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  console.log('Another instance is already running. Quitting...');
  app.quit();
} else {
  app.on('second-instance', (event, commandLine, workingDirectory) => {
    // Someone tried to run a second instance, focus our window instead
    const windows = BrowserWindow.getAllWindows();
    if (windows.length > 0) {
      const mainWindow = windows[0];
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function createWindow(): void {
  // Get screen size and calculate window dimensions
  const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize;

  // Set window to 80% of screen size with min/max constraints
  const windowWidth = Math.min(Math.max(Math.floor(screenWidth * 0.8), 1000), 1600);
  const windowHeight = Math.min(Math.max(Math.floor(screenHeight * 0.85), 700), 1200);

  const win = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    frame: false,
    titleBarStyle: 'hidden',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '../assets/icon.icns'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      partition: 'persist:messenger'
    }
  });

  // Log userData path for debugging
  console.log('userData path:', app.getPath('userData'));
  console.log('Session persist path:', app.getPath('sessionData'));

  // Force enable notification permissions
  win.webContents.session.setPermissionRequestHandler((webContents, permission, callback) => {
    if (permission === 'notifications') {
      console.log('[Messengerify] Notification permission requested - auto-granting');
      callback(true);
    } else {
      console.log('[Messengerify] Permission requested:', permission);
      callback(false);
    }
  });

  // Check login state before loading URL
  win.webContents.session.cookies.get({ name: 'c_user' }).then(cookies => {
    const isLoggedIn = cookies.length > 0;
    const url = isLoggedIn ? 'https://www.messenger.com' : 'https://www.messenger.com/login';
    console.log('[Messengerify] Initial load - Login state:', isLoggedIn ? 'LOGGED IN' : 'NOT LOGGED IN');
    console.log('[Messengerify] Loading URL:', url);
    win.loadURL(url);
  }).catch(error => {
    console.log('[Messengerify] Error checking initial login state:', error);
    // Fallback to login page on error
    win.loadURL('https://www.messenger.com/login');
  });

  // Cache login state for synchronous checks
  let userLoggedIn = false;

  // Helper function to check if user is logged in by checking c_user cookie
  const checkLoginState = async (): Promise<boolean> => {
    try {
      const cookies = await win.webContents.session.cookies.get({ name: 'c_user' });
      const loggedIn = cookies.length > 0;
      userLoggedIn = loggedIn;
      console.log('[Messengerify] Login state updated:', loggedIn ? 'LOGGED IN' : 'NOT LOGGED IN');
      if (loggedIn && cookies[0]) {
        console.log('[Messengerify] c_user cookie value:', cookies[0].value);
      }
      return loggedIn;
    } catch (error) {
      console.log('[Messengerify] Error checking login state:', error);
      userLoggedIn = false;
      return false;
    }
  };

  // Check login state initially after page loads
  win.webContents.on('did-finish-load', () => {
    console.log('[Messengerify] Page loaded, checking login state...');
    checkLoginState();
  });

  // Update login state when cookies change
  win.webContents.session.cookies.on('changed', (event, cookie) => {
    if (cookie.name === 'c_user') {
      console.log('[Messengerify] c_user cookie changed, rechecking login state...');
      checkLoginState();
    }
  });

  // Open external links in default browser (only when logged in)
  win.webContents.setWindowOpenHandler(({ url }) => {
    // If it's a messenger.com URL, allow it in the app
    if (url.startsWith('https://www.messenger.com') || url.startsWith('https://messenger.com')) {
      return { action: 'allow' };
    }

    // Allow Facebook auth domains during login flow
    if (!userLoggedIn && (
      url.startsWith('https://www.facebook.com') ||
      url.startsWith('https://facebook.com') ||
      url.startsWith('https://accountkit.com')
    )) {
      return { action: 'allow' };
    }

    // If logged in, open external links in default browser
    if (userLoggedIn) {
      shell.openExternal(url);
      return { action: 'deny' };
    }

    // If not logged in, allow (for login/signup flows)
    return { action: 'allow' };
  });

  // Handle navigation attempts (clicking links)
  win.webContents.on('will-navigate', (event, url) => {
    // Allow navigation within messenger.com
    if (url.startsWith('https://www.messenger.com') || url.startsWith('https://messenger.com')) {
      return;
    }

    // Allow Facebook auth domains during login flow
    if (!userLoggedIn && (
      url.startsWith('https://www.facebook.com') ||
      url.startsWith('https://facebook.com') ||
      url.startsWith('https://accountkit.com')
    )) {
      return;
    }

    // If logged in, prevent navigation to external sites
    // (target="_blank" links are already handled by setWindowOpenHandler)
    if (userLoggedIn) {
      event.preventDefault();
      console.log('[Messengerify] Prevented navigation to external URL:', url);
    }
    // If not logged in, allow navigation (for login/signup flows)
  });

  // Context menu handler
  win.webContents.on('context-menu', (event, params) => {
    const menuTemplate: Electron.MenuItemConstructorOptions[] = [];

    // Text selection menu items
    if (params.selectionText) {
      menuTemplate.push({
        label: 'Copy',
        accelerator: 'CmdOrCtrl+C',
        click: () => {
          clipboard.writeText(params.selectionText);
        }
      });

      menuTemplate.push({
        label: 'Search with Google',
        click: () => {
          const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(params.selectionText)}`;
          shell.openExternal(searchUrl);
        }
      });
    }

    // Image menu items
    if (params.mediaType === 'image') {
      if (menuTemplate.length > 0) {
        menuTemplate.push({ type: 'separator' });
      }

      menuTemplate.push({
        label: 'Copy Image',
        click: () => {
          win.webContents.copyImageAt(params.x, params.y);
        }
      });

      menuTemplate.push({
        label: 'Save Image',
        click: () => {
          win.webContents.downloadURL(params.srcURL);
        }
      });
    }

    // Input field menu items
    if (params.isEditable) {
      if (menuTemplate.length > 0) {
        menuTemplate.push({ type: 'separator' });
      }

      menuTemplate.push({
        label: 'Paste',
        accelerator: 'CmdOrCtrl+V',
        click: () => {
          win.webContents.paste();
        }
      });

      if (params.selectionText) {
        menuTemplate.push({
          label: 'Cut',
          accelerator: 'CmdOrCtrl+X',
          click: () => {
            win.webContents.cut();
          }
        });
      }

      menuTemplate.push({
        label: 'Select All',
        accelerator: 'CmdOrCtrl+A',
        click: () => {
          win.webContents.selectAll();
        }
      });
    }

    // Show context menu if there are items
    if (menuTemplate.length > 0) {
      const contextMenu = Menu.buildFromTemplate(menuTemplate);
      contextMenu.popup();
    }
  });

  // Add draggable area at the top and hide feed section
  win.webContents.on('did-finish-load', () => {
    // Add draggable area and margin to inbox switcher
    win.webContents.insertCSS(`
      body::before {
        content: '';
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        height: 32px;
        -webkit-app-region: drag;
        z-index: 9999;
        background: transparent;
      }

      [aria-label="Inbox switcher"][role="navigation"] {
        margin-top: 16px !important;
      }

      [aria-label="Inbox switcher"][role="navigation"] > div {
        margin-top: 0 !important;
      }

      div[aria-label="Media viewer"] div[aria-label="Close"] {
        margin-top: 24px;
      }
    `);

    // Hide feed section (parent parent parent of section[role="feed"]) and element before it
    win.webContents.executeJavaScript(`
      (function() {
        function hideElement() {
          const section = document.querySelector('section[role="feed"][aria-busy="false"]');
          if (section && section.parentElement && section.parentElement.parentElement && section.parentElement.parentElement.parentElement) {
            const targetElement = section.parentElement.parentElement.parentElement;

            // Hide the target element
            targetElement.style.display = 'none';

            // Hide the element right before it (previous sibling)
            if (targetElement.previousElementSibling) {
              targetElement.previousElementSibling.style.display = 'none';
            }

            return true;
          }
          return false;
        }

        // Try to hide immediately
        if (!hideElement()) {
          // If not found, observe for it to appear
          const observer = new MutationObserver(() => {
            if (hideElement()) {
              observer.disconnect();
            }
          });
          observer.observe(document.body, { childList: true, subtree: true });
        }
      })();
    `);

    // Detect new messages via DOM mutation observer
    // (Messenger.com no longer uses Web Notifications API)
    win.webContents.executeJavaScript(`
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

            // Create a unique identifier for this message
            const messageId = person + '|' + content + '|' + timeLabel;

            return {
              person,
              content,
              time: new Date().toISOString(),
              timeLabel,
              messageId
            };
          } catch (error) {
            console.error('[Messengerify] Error extracting message data:', error);
            return null;
          }
        }

        // Handle new message detection
        function handleNewMessage(conversationElement) {
          const messageData = extractMessageData(conversationElement);

          if (!messageData || !messageData.person || !messageData.content) {
            return; // Skip invalid messages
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
          console.log('[Messengerify] ========================================');

          // Save notification
          const notificationData = {
            person: messageData.person,
            content: messageData.content,
            time: messageData.time,
            timeLabel: messageData.timeLabel
          };

          saveNotification(notificationData);
          console.log('[Messengerify] Message saved to localStorage (total:', getStoredNotifications().length, ')');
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
    `);
  });

  // Open dev tools with F12 or Cmd+Option+I (Ctrl+Shift+I on Windows/Linux)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12' ||
        (input.key === 'i' && input.meta && input.alt) ||
        (input.key === 'I' && input.control && input.shift)) {
      win.webContents.toggleDevTools();
    }
  });

  // Uncomment to open dev tools by default
  // win.webContents.openDevTools();
}

app.whenReady().then(() => {
  createWindow();

  // Check for updates (only in production)
  if (app.isPackaged) {
    // Wait 5 seconds after startup before checking for updates
    setTimeout(async () => {
      try {
        console.log('Checking for updates...');
        const updateInfo = await checkForUpdates();

        if (updateInfo) {
          const { version, downloadUrl, fileName } = updateInfo;
          console.log(`Update available: ${version}`);

          // Download to temp directory
          const tempDir = app.getPath('temp');
          const filePath = path.join(tempDir, fileName);

          console.log(`Downloading update to ${filePath}...`);
          await downloadUpdate(downloadUrl, filePath);
          console.log('Download complete!');

          // Show dialog with installation instructions
          const response = await dialog.showMessageBox({
            type: 'info',
            title: 'Update Downloaded',
            message: `Messengerify ${version} is ready to install`,
            detail: 'Installation steps:\n\n1. Click "Install & Quit" below\n2. The installer will open\n3. Drag Messengerify to Applications folder (replace existing)\n4. Launch the updated app\n\nThe current app will quit to allow replacement.',
            buttons: ['Install & Quit', 'Later'],
            defaultId: 0,
            cancelId: 1
          });

          if (response.response === 0) {
            // Open the installer file
            shell.openPath(filePath);

            // Wait a moment for the file to open, then quit
            setTimeout(() => {
              app.quit();
            }, 1000);
          }
        }
      } catch (error) {
        console.error('Update check failed:', error);
      }
    }, 5000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
