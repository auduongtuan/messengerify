/**
 * Message Browser Modal
 *
 * A vanilla JavaScript modal to browse saved messages from Messenger
 * Uses Facebook's design system variables for styling
 */

export function getMessageBrowserScript(): string {
  return `
(function() {
  console.log('[Messengerify] Initializing message browser...');

  // Modal state
  let isOpen = false;
  let messages = [];
  let filteredMessages = [];

  // Get initials from name
  function getInitials(name) {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  }

  // Load messages from localStorage
  function loadMessages() {
    try {
      const stored = localStorage.getItem('messengerify_notifications');
      messages = stored ? JSON.parse(stored) : [];
      // Sort by time (newest first)
      messages.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
      filteredMessages = [...messages];
      console.log('[Messengerify] Loaded', messages.length, 'messages');
      return messages;
    } catch (e) {
      console.error('[Messengerify] Error loading messages:', e);
      return [];
    }
  }

  // Save messages to localStorage
  function saveMessages() {
    try {
      localStorage.setItem('messengerify_notifications', JSON.stringify(messages));
      console.log('[Messengerify] Saved', messages.length, 'messages');
    } catch (e) {
      console.error('[Messengerify] Error saving messages:', e);
    }
  }

  // Format time ago
  function timeAgo(isoString) {
    const date = new Date(isoString);
    const now = new Date();
    const seconds = Math.floor((now - date) / 1000);

    if (seconds < 60) return 'Just now';
    if (seconds < 3600) return Math.floor(seconds / 60) + 'm ago';
    if (seconds < 86400) return Math.floor(seconds / 3600) + 'h ago';
    if (seconds < 604800) return Math.floor(seconds / 86400) + 'd ago';
    return date.toLocaleDateString();
  }

  // Render message item
  function renderMessage(notification, index) {
    const hasPhoto = notification.content.toLowerCase().includes('sent a photo') ||
                      notification.content.toLowerCase().includes('sent an image');

    return \`
      <div class="messengerify-message-item" data-index="\${index}">
        <div class="messengerify-avatar">
          \${getInitials(notification.person)}
        </div>
        <div class="messengerify-message-content">
          <div class="messengerify-message-header">
            <span class="messengerify-person">\${notification.person}</span>
            <span class="messengerify-time">\${notification.timeLabel || timeAgo(notification.time)}</span>
          </div>
          <div class="messengerify-message-text">\${notification.content}</div>
          \${hasPhoto ? '<div class="messengerify-photo-indicator">📷 Photo message</div>' : ''}
        </div>
        <button class="messengerify-delete-btn" data-index="\${index}" aria-label="Delete message">
          ×
        </button>
      </div>
    \`;
  }

  // Render message list
  function renderMessages() {
    const messageList = document.querySelector('.messengerify-message-list');
    if (!messageList) return;

    if (filteredMessages.length === 0) {
      messageList.innerHTML = \`
        <div class="messengerify-empty-state">
          <div class="messengerify-empty-icon">💬</div>
          <div class="messengerify-empty-text">No messages yet</div>
        </div>
      \`;
      return;
    }

    messageList.innerHTML = filteredMessages.map((msg, idx) => renderMessage(msg, idx)).join('');
    updateMessageCount();
  }

  // Update message count
  function updateMessageCount() {
    const countEl = document.querySelector('.messengerify-message-count');
    if (countEl) {
      countEl.textContent = \`\${filteredMessages.length} message\${filteredMessages.length !== 1 ? 's' : ''}\`;
    }
  }

  // Search/filter messages
  function filterMessages(query) {
    const q = query.toLowerCase().trim();
    if (!q) {
      filteredMessages = [...messages];
    } else {
      filteredMessages = messages.filter(msg =>
        msg.person.toLowerCase().includes(q) ||
        msg.content.toLowerCase().includes(q)
      );
    }
    renderMessages();
  }

  // Delete message
  function deleteMessage(index) {
    if (confirm('Delete this message?')) {
      // Find the actual index in the original messages array
      const messageToDelete = filteredMessages[index];
      const actualIndex = messages.findIndex(m =>
        m.person === messageToDelete.person &&
        m.time === messageToDelete.time &&
        m.content === messageToDelete.content
      );

      if (actualIndex > -1) {
        messages.splice(actualIndex, 1);
        saveMessages();
        loadMessages();

        // Reapply current filter
        const searchInput = document.querySelector('.messengerify-search-input');
        if (searchInput && searchInput.value) {
          filterMessages(searchInput.value);
        } else {
          renderMessages();
        }

        console.log('[Messengerify] Message deleted');
      }
    }
  }

  // Clear all messages
  function clearAllMessages() {
    if (confirm(\`Delete all \${messages.length} messages?\`)) {
      messages = [];
      filteredMessages = [];
      saveMessages();
      renderMessages();
      console.log('[Messengerify] All messages cleared');
    }
  }

  // Create modal HTML
  function createModal() {
    const modal = document.createElement('div');
    modal.id = 'messengerify-browser';
    modal.className = 'messengerify-modal-backdrop';
    modal.style.display = 'none';

    modal.innerHTML = \`
      <div class="messengerify-modal">
        <div class="messengerify-modal-header">
          <h2 class="messengerify-modal-title">Saved Messages</h2>
          <button class="messengerify-close-btn" aria-label="Close">×</button>
        </div>

        <div class="messengerify-search-bar">
          <input
            type="text"
            class="messengerify-search-input"
            placeholder="Search messages..."
            aria-label="Search messages"
          />
        </div>

        <div class="messengerify-modal-content">
          <div class="messengerify-message-list">
            <!-- Messages rendered here -->
          </div>
        </div>

        <div class="messengerify-modal-footer">
          <span class="messengerify-message-count">0 messages</span>
          <button class="messengerify-clear-all-btn">Clear All</button>
        </div>
      </div>
    \`;

    return modal;
  }

  // Open modal
  function openModal() {
    const modal = document.getElementById('messengerify-browser');
    if (!modal) return;

    loadMessages();
    renderMessages();
    modal.style.display = 'flex';
    isOpen = true;

    // Focus search input
    setTimeout(() => {
      const searchInput = modal.querySelector('.messengerify-search-input');
      if (searchInput) searchInput.focus();
    }, 100);

    console.log('[Messengerify] Modal opened');
  }

  // Close modal
  function closeModal() {
    const modal = document.getElementById('messengerify-browser');
    if (!modal) return;

    modal.style.display = 'none';
    isOpen = false;

    // Clear search
    const searchInput = modal.querySelector('.messengerify-search-input');
    if (searchInput) searchInput.value = '';
    filteredMessages = [...messages];

    console.log('[Messengerify] Modal closed');
  }

  // Toggle modal
  function toggleModal() {
    if (isOpen) {
      closeModal();
    } else {
      openModal();
    }
  }

  // Initialize modal
  function init() {
    // Create and inject modal
    const modal = createModal();
    document.body.appendChild(modal);

    // Event listeners
    const closeBtn = modal.querySelector('.messengerify-close-btn');
    const clearAllBtn = modal.querySelector('.messengerify-clear-all-btn');
    const searchInput = modal.querySelector('.messengerify-search-input');
    const backdrop = modal.querySelector('.messengerify-modal-backdrop');

    if (closeBtn) {
      closeBtn.addEventListener('click', closeModal);
    }

    if (clearAllBtn) {
      clearAllBtn.addEventListener('click', clearAllMessages);
    }

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        filterMessages(e.target.value);
      });
    }

    // Close on backdrop click
    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          closeModal();
        }
      });
    }

    // Delete button clicks (event delegation)
    const messageList = modal.querySelector('.messengerify-message-list');
    if (messageList) {
      messageList.addEventListener('click', (e) => {
        const deleteBtn = e.target.closest('.messengerify-delete-btn');
        if (deleteBtn) {
          const index = parseInt(deleteBtn.dataset.index);
          deleteMessage(index);
        }
      });
    }

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      // Cmd/Ctrl+Shift+M to toggle modal
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        toggleModal();
      }

      // Escape to close modal
      if (e.key === 'Escape' && isOpen) {
        closeModal();
      }
    });

    // Listen for new messages
    window.addEventListener('messengerify:message', (event) => {
      if (isOpen) {
        loadMessages();
        const searchInput = modal.querySelector('.messengerify-search-input');
        if (searchInput && searchInput.value) {
          filterMessages(searchInput.value);
        } else {
          renderMessages();
        }
      }
    });

    // Expose toggle function globally
    window.toggleMessageBrowser = toggleModal;

    console.log('[Messengerify] Message browser initialized');
    console.log('[Messengerify] Press Cmd/Ctrl+Shift+M to open message browser');
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
  `.trim();
}
