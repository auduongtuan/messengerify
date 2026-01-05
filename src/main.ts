import { app, BrowserWindow, screen, shell, Menu, clipboard, dialog, ipcMain } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { checkForUpdates, downloadUpdate } from './updater';
import { getMessageDetectorScript } from './scripts/message-detector';
import { getPhotoDetectorScript } from './scripts/photo-detector';
import { initializeDownloadHandler, startDownloadPolling } from './download-handler';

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

// IPC handler for opening downloaded files
ipcMain.handle('open-file', async (event, filePath) => {
  if (fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
    return { success: true };
  } else {
    return { success: false, error: 'File not found' };
  }
});

// Function to read Svelte bundle
function getSvelteBrowserScript(): string {
  const bundlePath = path.join(__dirname, 'bundles/message-browser.bundle.js');
  const bundleCode = fs.readFileSync(bundlePath, 'utf-8');

  // Log that we're about to inject
  console.log('[Messengerify] Bundle loaded, size:', bundleCode.length, 'bytes');

  return bundleCode;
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
    // Load and inject combined CSS
    const combinedCSS = fs.readFileSync(
      path.join(__dirname, 'styles/combined.css'),
      'utf-8'
    );
    win.webContents.insertCSS(combinedCSS);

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

    // Inject message detection script
    win.webContents.executeJavaScript(getMessageDetectorScript());

    // Inject photo detection script
    win.webContents.executeJavaScript(getPhotoDetectorScript());

    // Inject Svelte message browser
    console.log('[Messengerify] Injecting message browser bundle...');
    win.webContents.executeJavaScript(getSvelteBrowserScript())
      .then(() => {
        console.log('[Messengerify] Message browser bundle injected successfully');
      })
      .catch(err => {
        console.error('[Messengerify] Failed to inject Svelte bundle:', err);
        console.error('[Messengerify] Error details:', err.message);
      });
  });

  // Initialize download handler
  initializeDownloadHandler(win);

  // Start polling for download requests
  const downloadPollingInterval = startDownloadPolling(win);

  // Clean up on window close
  win.on('closed', () => {
    clearInterval(downloadPollingInterval);
  });

  // Open dev tools with F12 or Cmd+Option+I (Ctrl+Shift+I on Windows/Linux)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12' ||
        (input.key === 'i' && input.meta && input.alt) ||
        (input.key === 'I' && input.control && input.shift)) {
      win.webContents.toggleDevTools();
    }
  });

  // Open dev tools to debug bundle injection
  win.webContents.openDevTools();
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
