<script lang="ts">
  import { selectedMessages, selectedConversation, filteredConversations, deleteMessage, clearAllMessages } from './stores';
  import type { Message, MediaItem } from './types';

  $: selectedConv = $filteredConversations.find(c => c.id === $selectedConversation);
  $: conversationName = selectedConv?.name || '';

  function handleDelete(messageId: string) {
    if (confirm('Delete this message?')) {
      deleteMessage(messageId);
    }
  }

  function handleClearAll() {
    if (confirm('Clear all messages? This cannot be undone.')) {
      clearAllMessages();
    }
  }

  function formatTime(isoTime: string): string {
    const date = new Date(isoTime);
    return date.toLocaleString();
  }

  function openFile(filePath: string) {
    // This will be implemented via IPC
    console.log('[Messengerify] Opening file:', filePath);
    // For now, just log - we'll add IPC handler in main.ts
  }
</script>

<div class="message-panel">
  {#if !$selectedConversation}
    <div class="empty-state">
      <div class="empty-icon">💬</div>
      <div class="empty-text">Select a conversation to view messages</div>
    </div>
  {:else}
    <div class="message-list">
      {#each $selectedMessages as message (message.messageId)}
        <div class="message-item">
          <div class="message-header">
            <span class="message-person">{message.person}</span>
            <span class="message-time">{formatTime(message.time)}</span>
            <button
              class="delete-btn"
              on:click={() => handleDelete(message.messageId)}
              title="Delete message"
            >
              🗑️
            </button>
          </div>

          <div class="message-content">{message.content}</div>

          {#if message.media && message.media.length > 0}
            <div class="media-container">
              {#each message.media as item, index}
                <div class="media-item">
                  <span class="media-icon">
                    {item.type === 'photo' ? '📷' : '🎥'}
                  </span>
                  <span class="media-type">{item.type}</span>

                  {#if item.downloadPath}
                    <button
                      class="media-action"
                      on:click={() => openFile(item.downloadPath)}
                    >
                      Open
                    </button>
                  {:else}
                    <span class="media-status">Downloading...</span>
                  {/if}
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {/each}
    </div>

    <div class="message-footer">
      <span class="message-count">
        {$selectedMessages.length} {$selectedMessages.length === 1 ? 'message' : 'messages'}
      </span>
      <button class="clear-all-btn" on:click={handleClearAll}>
        Clear All
      </button>
    </div>
  {/if}
</div>

<style>
  .message-panel {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .message-list {
    flex: 1;
    overflow-y: auto;
    padding: 16px;
  }

  .message-list::-webkit-scrollbar {
    width: 8px;
  }

  .message-list::-webkit-scrollbar-track {
    background: transparent;
  }

  .message-list::-webkit-scrollbar-thumb {
    background: var(--divider, #3E4042);
    border-radius: 4px;
  }

  .message-list::-webkit-scrollbar-thumb:hover {
    background: var(--secondary-text, #B0B3B8);
  }

  .message-item {
    margin-bottom: 16px;
    padding: 12px;
    background: var(--popover-background, #3E4042);
    border-radius: 8px;
    position: relative;
  }

  .message-item:hover .delete-btn {
    opacity: 1;
  }

  .message-header {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-bottom: 8px;
  }

  .message-person {
    color: var(--primary-text, white);
    font-weight: 600;
    font-size: 14px;
  }

  .message-time {
    color: var(--secondary-text, #B0B3B8);
    font-size: 12px;
  }

  .delete-btn {
    background: transparent;
    border: none;
    font-size: 18px;
    cursor: pointer;
    padding: 4px;
    border-radius: 4px;
    opacity: 0;
    transition: all 0.2s;
    margin-left: auto;
  }

  .delete-btn:hover {
    background: var(--hover-overlay, rgba(255, 255, 255, 0.1));
  }

  .message-content {
    color: var(--primary-text, white);
    font-size: 14px;
    line-height: 1.4;
    word-wrap: break-word;
  }

  .media-container {
    margin-top: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .media-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    background: var(--card-background, #242526);
    border-radius: 6px;
  }

  .media-icon {
    font-size: 20px;
  }

  .media-type {
    color: var(--secondary-text, #B0B3B8);
    font-size: 13px;
    text-transform: capitalize;
  }

  .media-action {
    margin-left: auto;
    background: var(--primary-button-background, #2374E1);
    color: white;
    border: none;
    padding: 6px 12px;
    border-radius: 6px;
    font-size: 13px;
    cursor: pointer;
    transition: opacity 0.2s;
  }

  .media-action:hover {
    opacity: 0.9;
  }

  .media-status {
    margin-left: auto;
    color: var(--secondary-text, #B0B3B8);
    font-size: 12px;
    font-style: italic;
  }

  .message-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 20px;
    border-top: 1px solid var(--divider, #3E4042);
  }

  .message-count {
    color: var(--secondary-text, #B0B3B8);
    font-size: 13px;
  }

  .clear-all-btn {
    background: transparent;
    border: 1px solid var(--divider, #3E4042);
    color: var(--primary-text, white);
    padding: 8px 16px;
    border-radius: 6px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
  }

  .clear-all-btn:hover {
    background: var(--hover-overlay, rgba(255, 255, 255, 0.1));
    border-color: var(--secondary-text, #B0B3B8);
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100%;
    padding: 60px 20px;
    text-align: center;
  }

  .empty-icon {
    font-size: 64px;
    margin-bottom: 16px;
    opacity: 0.5;
  }

  .empty-text {
    color: var(--secondary-text, #B0B3B8);
    font-size: 18px;
  }

  @media (max-width: 768px) {
    .message-panel {
      display: none;
    }

    .message-panel:has(.message-list) {
      display: flex;
    }
  }
</style>
