<script lang="ts">
  import { filteredConversations, selectedConversation } from './stores';
  import type { Conversation } from './types';

  function selectConversation(conversationId: string) {
    selectedConversation.set(conversationId);
  }

  function getInitials(name: string): string {
    return name
      .split(' ')
      .map(word => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  }

  function formatTime(isoTime: string): string {
    const date = new Date(isoTime);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  }

  function getLastMessage(conv: Conversation): string {
    if (conv.messages.length === 0) return '';
    const last = conv.messages[conv.messages.length - 1];
    return last.content || 'sent media';
  }

  function handleConversationKeydown(e: KeyboardEvent, conversationId: string) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectConversation(conversationId);
    }
  }
</script>

<div class="conversation-list">
  {#if $filteredConversations.length === 0}
    <div class="empty-state">
      <div class="empty-icon">💬</div>
      <div class="empty-text">No conversations found</div>
    </div>
  {:else}
    {#each $filteredConversations as conv (conv.id)}
      <div
        class="conversation-item"
        class:selected={$selectedConversation === conv.id}
        role="button"
        tabindex="0"
        on:click={() => selectConversation(conv.id)}
        on:keydown={(e) => handleConversationKeydown(e, conv.id)}
      >
        <div class="avatar">{getInitials(conv.name)}</div>
        <div class="conversation-info">
          <div class="conversation-header">
            <span class="conversation-name">{conv.name}</span>
            <span class="conversation-time">{formatTime(conv.lastMessageTime)}</span>
          </div>
          <div class="conversation-preview">
            {getLastMessage(conv)}
            {#if conv.mediaCount > 0}
              <span class="media-badge">📎 {conv.mediaCount}</span>
            {/if}
          </div>
        </div>
      </div>
    {/each}
  {/if}
</div>

<style>
  .conversation-list {
    width: 320px;
    border-right: 1px solid var(--divider, #3E4042);
    overflow-y: auto;
    flex-shrink: 0;
  }

  .conversation-list::-webkit-scrollbar {
    width: 8px;
  }

  .conversation-list::-webkit-scrollbar-track {
    background: transparent;
  }

  .conversation-list::-webkit-scrollbar-thumb {
    background: var(--divider, #3E4042);
    border-radius: 4px;
  }

  .conversation-list::-webkit-scrollbar-thumb:hover {
    background: var(--secondary-text, #B0B3B8);
  }

  .conversation-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    cursor: pointer;
    transition: background 0.2s;
    border-left: 3px solid transparent;
  }

  .conversation-item:hover {
    background: var(--hover-overlay, rgba(255, 255, 255, 0.1));
  }

  .conversation-item.selected {
    background: var(--hover-overlay, rgba(255, 255, 255, 0.1));
    border-left-color: var(--accent, hsl(214, 100%, 59%));
  }

  .avatar {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: var(--accent, hsl(214, 100%, 59%));
    display: flex;
    align-items: center;
    justify-content: center;
    color: white;
    font-weight: 600;
    font-size: 16px;
    flex-shrink: 0;
  }

  .conversation-info {
    flex: 1;
    min-width: 0;
  }

  .conversation-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
  }

  .conversation-name {
    color: var(--primary-text, white);
    font-weight: 600;
    font-size: 15px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .conversation-time {
    color: var(--secondary-text, #B0B3B8);
    font-size: 12px;
    flex-shrink: 0;
  }

  .conversation-preview {
    color: var(--secondary-text, #B0B3B8);
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .media-badge {
    background: var(--popover-background, #3E4042);
    padding: 2px 6px;
    border-radius: 10px;
    font-size: 11px;
    flex-shrink: 0;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 60px 20px;
    text-align: center;
  }

  .empty-icon {
    font-size: 48px;
    margin-bottom: 12px;
    opacity: 0.5;
  }

  .empty-text {
    color: var(--secondary-text, #B0B3B8);
    font-size: 16px;
  }

  @media (max-width: 768px) {
    .conversation-list {
      width: 100%;
      border-right: none;
      border-bottom: 1px solid var(--divider, #3E4042);
      max-height: 40%;
    }
  }
</style>
