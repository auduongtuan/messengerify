/**
 * Initialization script for MessageBrowser Svelte component
 */

import MessageBrowser from './MessageBrowser.svelte';

console.log('[Messengerify] Init script starting...');

// Create a container for the message browser
const container = document.createElement('div');
container.id = 'messengerify-message-browser';
document.body.appendChild(container);

// Mount the Svelte component and keep reference
const messageBrowser = new MessageBrowser({
  target: container
});

console.log('[Messengerify] Message browser component mounted');

// Create the toggle button
function injectToggleButton() {
  console.log('[Messengerify] Creating toggle button...');

  // Check if button already exists
  if (document.getElementById('messengerify-toggle-button')) {
    console.log('[Messengerify] Button already exists');
    return;
  }

  // Create the toggle button
  const toggleButton = document.createElement('button');
  toggleButton.id = 'messengerify-toggle-button';
  toggleButton.innerHTML = '📬';
  toggleButton.title = 'Open Messengerify (Ctrl+Shift+M)';
  toggleButton.style.cssText = `
    position: fixed;
    top: 16px;
    right: 16px;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: hsl(214, 100%, 59%);
    border: none;
    color: white;
    font-size: 24px;
    cursor: pointer;
    z-index: 999998;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
    transition: transform 0.2s, box-shadow 0.2s;
    display: flex;
    align-items: center;
    justify-content: center;
  `;

  // Add hover effect
  toggleButton.addEventListener('mouseenter', () => {
    toggleButton.style.transform = 'scale(1.1)';
    toggleButton.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.4)';
  });

  toggleButton.addEventListener('mouseleave', () => {
    toggleButton.style.transform = 'scale(1)';
    toggleButton.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.3)';
  });

  // Toggle the message browser when clicked
  toggleButton.addEventListener('click', () => {
    console.log('[Messengerify] Button clicked, toggling modal');
    messageBrowser.toggle();
  });

  // Append the button
  document.body.appendChild(toggleButton);

  console.log('[Messengerify] Toggle button injected successfully');
}

// Try to inject immediately if DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectToggleButton);
} else {
  injectToggleButton();
}

// Also try after a delay to ensure page is fully loaded
setTimeout(injectToggleButton, 1000);

console.log('[Messengerify] Init script completed');
