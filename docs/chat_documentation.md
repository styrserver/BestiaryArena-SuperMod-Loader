# VIP List Chat Documentation

## Overview

The VIP List mod includes a chat feature that allows players to send messages to each other. The chat system includes:
- **Private Chat**: Encrypted one-on-one messages between players
- **All Chat**: Public channel for community-wide messaging
- **Message encryption** for private chats (see [Security and Privacy](#security-and-privacy))
- **Username encryption** for additional privacy protection
- **Read status encryption** for message read status privacy
- **Username hashing** for secure Firebase paths
- **Chat requests and privileges** for access control
- **Message filtering** to control who can message you
- **Replay link support** for sharing board configurations
- **Tab-based interface** for managing multiple conversations

The Firebase Realtime Database is already configured and ready to use. You just need to enable the chat feature in Mod Settings.

### Firebase Database
- **Database URL**: `https://vip-list-messages-default-rtdb.europe-west1.firebasedatabase.app`
- **Database Type**: Realtime Database
- **Status**: Pre-configured and ready to use

## Getting Started

### Enable Chat Feature

1. **Open Mod Settings**
   - Access the Mod Settings from the game interface

2. **Enable VIP List Chat**
   - Find the "Enable VIP List Chat" option
   - Toggle it to `true` or `enabled`
   - Your chat status will automatically sync to Firebase

3. **Configure Message Filter (Optional)**
   - Choose who can message you:
     - `'all'` (default): Receive messages from everyone
     - `'friends'`: Only receive messages from players in your VIP list
   - Set via `vipListMessageFilter` in Mod Settings

That's it! The chat feature is now enabled and ready to use.

### Verify Chat is Working

1. **Check browser console** (F12)
   - Look for: `[VIP List] Chat enabled status synced to Firebase: true`
   - If you see 401 errors, the Firebase rules may need adjustment (contact mod developer)

2. **Test chat functionality**
   - Try requesting chat with another player
   - Send a test message
   - Verify messages are received

## Chat Features

### Chat Requests
- Players must request chat privileges before messaging new players
- Recipients can accept or decline requests
- TestPlayer auto-accepts requests for testing purposes
- Requests are checked frequently (every 1 second) when a panel is open with a pending request

### Chat Privileges
- Once granted, privileges work both ways
- Privileges persist until manually revoked
- Players can see their chat history even after closing the panel

### Blocking Players
- Players can block other players to prevent them from messaging or requesting chat
- Blocked players cannot send messages or request chat privileges
- Block/unblock option available in the VIP list dropdown menu and chat panel header
- Blocking is one-way (if Player A blocks Player B, Player B cannot message Player A, but Player A can still message Player B if they have privileges)

### Replay Links
- Messages can contain replay links in the format: `$replay({"region":"RegionName","map":"MapName"})`
- Replay links are automatically detected and converted to clickable links
- Clicking a replay link copies the replay code to clipboard
- Useful for sharing board configurations with other players

### All Chat (Public Channel)
- **Public messaging channel** accessible to all players with chat enabled
- Messages are **not encrypted** (plain text) since it's a public channel
- All Chat panel includes a tab-based interface
- Private conversations open as **tabs within the All Chat panel**
- Each tab represents a conversation with a different player
- "All Chat" tab is always available for public messages
- Message filter applies to All Chat (can filter to VIP list only)
- Blocked players' messages are automatically filtered out

### Tab-Based Interface
- Private chats open as **tabs** in the All Chat panel (not separate panels)
- Each tab shows the player name and unread message count badge
- Click a tab to switch between conversations
- Close button (✕) on each tab to close that conversation
- Tab positions and active tab are saved and restored on page refresh
- All Chat tab cannot be closed (always available)

### Minimized Chats
- Chat panels can be minimized to a sidebar
- Minimized chats show player name and unread message count badge
- Click minimized chat to restore the full panel
- Minimized chats persist across page refreshes (saved to localStorage)
- Close button (✕) appears on hover to remove minimized chat
- Sidebar automatically positions next to the main game content area

### Message Length Limit
- Maximum message length: **1000 characters**
- Character counter shows current length and limit
- Messages exceeding the limit cannot be sent
- Counter turns red when approaching/exceeding limit

## Configuration Options

The chat feature can be configured in Mod Settings:

### Enable VIP List Chat
- **Setting**: `enableVipListChat`
- **Type**: Boolean (true/false)
- **Default**: `false`
- **Description**: Enable or disable the chat feature
- **When enabled**: Your chat status is synced to Firebase so other players know you're available

### Message Filter
- **Setting**: `vipListMessageFilter`
- **Type**: String
- **Options**: 
  - `'all'` (default): Receive messages from everyone
  - `'friends'`: Only receive messages from players in your VIP list
- **Description**: Control who can send you messages
- **Note**: Filter is applied to incoming messages and notifications

## Message Delivery System

### Polling-Based Updates
- Uses **polling** to check for new messages at regular intervals
- Adaptive polling intervals based on panel state for efficiency
- Automatically adjusts frequency based on user activity

### Update Frequency
- **No panels open**: Polling every **30 seconds** (efficient background checking)
- **Panels open**: Polling every **5 seconds** (more frequent updates for active conversations)
- **Pending requests**: Checked every 1 second for accepted requests
- All Chat messages are checked when the All Chat panel is open

## Security and Privacy

Private chat encrypts content with AES-GCM; keys are derived with PBKDF2 from the two player names and fixed salts in
the mod's public source. This hides data from casual browsing of the database, but it is **not** secure end-to-end
encryption: anyone who knows or guesses both names can derive the keys.

- **Message text, read status and the `from` / `to` fields** are encrypted, each with its own key and salt.
- **Database paths** use SHA-256 hashes of usernames (for example `/messages/{hashed-username}/`).
- **Hash hints** (`fromHash`) identify the sender without trying every key.
- **Backward compatibility:** unencrypted old data and non-hashed paths are still read.
- **All Chat** is public and stored as plain text.

## Troubleshooting

### 401 Unauthorized Errors

If you see 401 errors in the browser console, it means the Firebase security rules are blocking access. This is a server-side configuration issue that needs to be fixed by the mod developer.

**What to do:**
1. **Report the issue** to the mod developer
2. **Check browser console** (F12) for error messages
3. **Note the specific error** - it will help identify which Firebase path is blocked

**Common causes:**
- Firebase security rules not properly configured
- Database access restrictions
- Network/firewall blocking Firebase requests

### Other Common Issues

#### Chat Not Working
- **Check if chat is enabled** in Mod Settings
- **Verify browser console** for error messages
- **Try refreshing the page** (hard refresh: `Ctrl+Shift+R` or `Cmd+Shift+R`)

#### Messages Not Received
- **Check message filter setting** - if set to `'friends'`, you'll only receive messages from VIP list players
- **Verify recipient has chat enabled** in their Mod Settings
- **Check if you have chat privileges** with the sender (may need to accept a chat request)

#### Chat Requests Not Working
- **Ensure both players have chat enabled** in Mod Settings
- **Check if player is blocked** - blocked players cannot send requests
- **Verify Firebase rules** allow chat-requests access (contact mod developer if 401 errors)

### Common Error Codes

- **401 Unauthorized**: Firebase security rules are blocking access (contact mod developer)
- **403 Forbidden**: Database access issue (contact mod developer)
- **404 Not Found**: Database path doesn't exist (usually temporary, should resolve automatically)

## Additional Notes

- Chat panels are draggable and resizable; positions are restored on page refresh.
- Unread counts show as badges on the VIP List menu item and minimized chats.
- The chat sidebar repositions when the window is resized.
- Conversation history persists and can be deleted from the chat panel header.

## How It Works

The chat system uses Firebase Realtime Database with the following structure:

- **`/messages`**: Stores encrypted private chat messages between players (usernames are hashed in paths and encrypted in message bodies)
- **`/all-chat`**: Stores public All Chat messages (plain text, no encryption)
- **`/chat-enabled`**: Tracks which players have chat enabled in their mod settings (usernames are hashed in paths)
- **`/chat-requests`**: Stores pending chat privilege requests (usernames are hashed in paths and encrypted in request bodies)
- **`/chat-privileges`**: Stores granted chat privileges between players
- **`/blocked-players`**: Stores blocked players list (prevents blocked players from messaging or requesting chat)

All data is stored in Firebase and synchronized across all players using the mod. Usernames are protected through encryption and hashing for enhanced privacy.

## Maintainers: indexes, retention and moderation

To keep Realtime Database download usage low, the mod uses **incremental queries** instead of downloading full message trees on every poll.

### Required database indexes

Add these under your Realtime Database rules (Firebase Console → Realtime Database → Rules), inside the root `"rules"` object as needed for your layout:

```json
{
  "rules": {
    "messages": {
      "$player": {
        ".indexOn": ["timestamp"]
      }
    },
    "all-chat": {
      ".indexOn": ["timestamp"]
    }
  }
}
```

Give `.write` to single entries (for example `all-chat/$messageId`), never to a whole collection: with a collection-level `.write`, one request can delete everything below it. The `.indexOn` entries are required for:

- **Private inbox polling**: `orderBy="timestamp"` with `startAt` / `limitToLast` on `/messages/{hashedPlayer}` — index must be on **`messages/$player`**, not on `messages` itself (inbox messages are grandchildren of `messages`)
- **All Chat polling**: `orderBy="timestamp"` with `startAt` / `limitToLast` on `/all-chat` — index on `all-chat` is correct (messages are direct children)

If an index is missing, the client falls back to a larger full fetch and logs a one-time warning in the browser console.

### All Chat retention

Old All Chat messages are **not** deleted on every client at startup (that would download the entire channel for all users). Retention cleanup runs automatically when VIP List loads and your in-game name is listed in Firebase **`config/admins`**: messages older than **30 days** are deleted.

**Recommended long-term**: a scheduled **Firebase Cloud Function** or Admin SDK job to delete messages older than 30 days (not included in this mod repo).

### Admin list (`config/admins`)

Maintainers for **All Chat cleanup** (VIP List) and **global guild skill reset** (Mod Settings → Advanced) are loaded from Firebase, not hardcoded in the mod.

**Data shape** (Realtime Database):

```json
{
  "config": {
    "admins": {
      "muhamad": true,
      "othername": true
    }
  }
}
```

Use **lowercase** in-game names as keys. Values must be `true` (or `1`).

**Rules:** everyone may **read** `config/admins`; clients must **not** be allowed to **write** it (edit only in Firebase Console or Admin SDK). See rules snippet below.

The mod caches the list for 5 minutes (`database/firebase-admins.js`).

### Firebase admins API

Source: `database/firebase-admins.js`. Exposed as `window.FirebaseAdminsAPI` (ready at load).

`refreshAdminList()`, `isPlayerAdmin(name)` (sync, uses the cache), `isPlayerAdminAsync(name)`
(refreshes first), `getAdminNames()`. List is cached for 5 minutes.

### Chat moderation (`chat-moderation`)

Firebase admins (names in `config/admins`) can **right-click** a chat message to open a moderation menu:

- **Delete Message** — removes that message from All Chat or Guild Chat
- **Mute** — 1h / 24h / 7d / permanent; muted players cannot send All Chat or Guild Chat
- **Ban** — blocks All Chat, Guild Chat, and private VIP List chat
- **Delete All From Player** — removes every All Chat message from that player (All Chat tab only)

Stored under Realtime Database:

```json
{
  "chat-moderation": {
    "muted": {
      "playername": { "muted": true, "name": "PlayerName", "by": "Admin", "at": 0, "until": null }
    },
    "banned": {
      "playername": { "banned": true, "name": "PlayerName", "by": "Admin", "at": 0 }
    }
  }
}
```

Mute/ban checks are enforced client-side when sending (same trust model as other admin tools).

**Required Realtime Database rules** (Firebase Console → Realtime Database → Rules). Add this sibling under the root `"rules"` object (alongside `all-chat`, `messages`, etc.):

```json
"chat-moderation": {
  ".read": true,
  "muted": { "$player": { ".write": "auth != null && root.child('admin-uids').child(auth.uid).val() === true" } },
  "banned": { "$player": { ".write": "auth != null && root.child('admin-uids').child(auth.uid).val() === true" } }
}
```

Everyone can read the records (clients check them before sending). Mute, unmute, ban and unban need a signed-in Firebase admin account; without it the menu action shows a sign-in message.
