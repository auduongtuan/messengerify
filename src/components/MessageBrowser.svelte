<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { messages, searchQuery, selectedConversation, filteredConversations, initializeMessages } from './stores';
  import ConversationList from './ConversationList.svelte';
  import MessagePanel from './MessagePanel.svelte';

  let isOpen = false;

  function toggle() {
    isOpen = !isOpen;
  }

  function close() {
    isOpen = false;
  }

  function handleKeydown(e: KeyboardEvent) {
    // Close on Escape
    if (e.key === 'Escape' && isOpen) {
      close();
    }
    // Toggle on Cmd/Ctrl+Shift+M
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'M') {
      e.preventDefault();
      toggle();
    }
  }

  function handleBackdropClick(e: MouseEvent) {
    if (e.target === e.currentTarget) {
      close();
    }
  }

  function handleBackdropKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      close();
    }
  }

  // Expose toggle function for external access
  export { toggle };

  onMount(() => {
    // Load messages from localStorage
    initializeMessages();

    // Listen for new messages
    window.addEventListener('messengerify:message', handleNewMessage);

    // Listen for media downloads
    window.addEventListener('messengerify:media-downloaded', handleMediaDownloaded);

    // Add keyboard listener
    document.addEventListener('keydown', handleKeydown);

    console.log('[Messengerify] Message browser initialized');
  });

  onDestroy(() => {
    window.removeEventListener('messengerify:message', handleNewMessage);
    window.removeEventListener('messengerify:media-downloaded', handleMediaDownloaded);
    document.removeEventListener('keydown', handleKeydown);
  });

  function handleNewMessage(event: any) {
    // Reload messages when new message arrives
    initializeMessages();
  }

  function handleMediaDownloaded(event: any) {
    // Reload messages when media download completes
    initializeMessages();
  }
</script>

{#if isOpen}
  <div
    class="messengerify-backdrop"
    role="button"
    tabindex="0"
    on:click={handleBackdropClick}
    on:keydown={handleBackdropKeydown}
  >
    <div
      class="messengerify-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="messengerify-title"
      tabindex="-1"
      on:click|stopPropagation
      on:keydown={(e) => e.key === 'Escape' && close()}
    >
      <div class="messengerify-header">
        <h2 id="messengerify-title" class="messengerify-title">Messages</h2>
        <input
          class="messengerify-search"
          type="text"
          placeholder="Search conversations..."
          bind:value={$searchQuery}
        />
        <button class="messengerify-close" on:click={close}>×</button>
      </div>

      <div class="messengerify-content">
        <ConversationList />
        <MessagePanel />
      </div>
    </div>
  </div>
{/if}

<style>
  .messengerify-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.7);
    backdrop-filter: blur(8px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 999999;
    animation: fadeIn 0.2s ease-out;
  }

  .messengerify-modal {
    background: var(--card-background, #242526);
    border-radius: 12px;
    width: 90%;
    max-width: 1200px;
    height: 80vh;
    display: flex;
    flex-direction: column;
    box-shadow: var(--shadow-elevated, 0 8px 20px 0 rgba(0, 0, 0, 0.2));
    animation: slideUp 0.3s ease-out;
  }

  .messengerify-header {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 16px 20px;
    border-bottom: 1px solid var(--divider, #3E4042);
  }

  .messengerify-title {
    color: var(--primary-text, white);
    font-size: 20px;
    font-weight: 600;
    margin: 0;
  }

  .messengerify-search {
    flex: 1;
    background: var(--popover-background, #3E4042);
    border: 1px solid transparent;
    border-radius: 20px;
    padding: 10px 16px;
    color: var(--primary-text, white);
    font-size: 14px;
    outline: none;
    transition: border-color 0.2s;
  }

  .messengerify-search::placeholder {
    color: var(--secondary-text, #B0B3B8);
  }

  .messengerify-search:focus {
    border-color: var(--accent, hsl(214, 100%, 59%));
  }

  .messengerify-close {
    background: transparent;
    border: none;
    color: var(--primary-text, white);
    font-size: 32px;
    line-height: 1;
    cursor: pointer;
    padding: 4px 8px;
    border-radius: 6px;
    transition: background 0.2s;
  }

  .messengerify-close:hover {
    background: var(--hover-overlay, rgba(255, 255, 255, 0.1));
  }

  .messengerify-content {
    flex: 1;
    display: flex;
    overflow: hidden;
  }

  @keyframes fadeIn {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes slideUp {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @media (max-width: 768px) {
    .messengerify-modal {
      width: 95%;
      height: 90vh;
    }
  }
</style>
