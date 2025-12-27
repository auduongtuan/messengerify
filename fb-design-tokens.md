# Facebook Design System Variables

CSS variables used by Messenger for dark mode theming.

```css
@media (prefers-color-scheme: dark) {
    :root {
        --fds-black: black;
        --fds-primary-icon: white;
        --fds-primary-text: white;
        --accent: hsl(214, 100%, 59%);
        --card-background: #242526;
        --primary-button-background: #2374E1;
        --divider: #3E4042;
        --secondary-text: #B0B3B8;
        --chat-incoming-message-bubble-background-color: #303030;
        --chat-outgoing-message-bubble-background-color: var(--accent);
        --hover-overlay: rgba(255, 255, 255, .1);
        --press-overlay: rgba(255, 255, 255, .2);
        --popover-background: #3E4042;
        --shadow-elevated: 0 8px 20px 0 rgba(0, 0, 0, .2), 0 2px 4px 0 rgba(0, 0, 0, .1);
        /* ... full list available in this file */
    }
}
```

See inline CSS for complete variable list.
