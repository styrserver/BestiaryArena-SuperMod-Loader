# Mod API

The `api` object mods receive as `context.api`, and the UI it can build.

- [Client API](#client-api)
- [UI Components and Management](#ui-components-and-management)

## Client API

The Client API is exposed through the `api` object available in the mod context. All API methods and properties are accessible through this object.

```javascript
// Example of accessing the API
const api = context.api;
api.showModal({ title: 'Hello', content: 'World' });
```

### Core Features

#### Modal Dialogs

```javascript
// Show a modal dialog
api.showModal({
  title: 'Modal Title',
  content: 'Modal content text or HTML element',
  buttons: [
    {
      text: 'OK',
      primary: true,
      onClick: (e) => console.log('OK clicked'),
      closeOnClick: true // Default: true
    },
    {
      text: 'Cancel',
      primary: false
    }
  ]
});
```

The modal will automatically use the game's styling if UI Components are loaded, or fall back to a basic styled version if not.

#### DOM Manipulation

```javascript
// Query elements in the game's DOM
const element = api.queryGame('.game-element');

// Click elements in the game's DOM
api.clickGame('#game-button');
```

#### Game Display Helpers

```javascript
// Show a grid overlay on the game
api.showGrid({
  rows: 10,           // Number of rows
  cols: 10,           // Number of columns
  color: 'rgba(255, 0, 0, 0.3)', // Grid color
  thickness: 1        // Line thickness
});

// Hide the grid overlay
api.hideGrid();

// Skip animations to speed up the game
api.skipAnimations(true);  // Enable animation skipping
api.skipAnimations(false); // Disable animation skipping
```

#### Entity Rendering

```javascript
// Render a game entity (if the game's render function is available)
const entityElement = api.renderEntity('monster', {
  id: 21,
  level: 50,
  tier: 3
});
```

### Service API

The Service API provides methods for interacting with the mod loader system.

Add, enable and remove remote mods from the extension popup. `registerScript`, `toggleScript` and `removeScript` are no longer available to page scripts: they resolve with `{ success: false }`.

```javascript
// Get all active scripts
api.service.getActiveScripts().then(scripts => {
  console.log('Active scripts:', scripts);
});

// Update a script's configuration
api.service.updateScriptConfig('scriptHash', {
  enabled: true,
  options: { /* updated options */ }
});
```

### Internationalization

The API includes internationalization support:

```javascript
// Translate a key to the current locale
const translatedText = api.i18n.t('key.to.translate');

// Fill the {placeholders} of the text (never chain .replace(): a name containing $ would corrupt the text)
api.i18n.t('mods.yourMod.sold', { count: 3, gold: api.i18n.formatNumber(1200) });

// Get the current locale
const currentLocale = api.i18n.getLocale();

// Get supported locales
const supportedLocales = api.i18n.getSupportedLocales();

// Format a number for display in the game language
api.i18n.formatNumber(29677);  // '29,677' (English), '29.677' (Portuguese)
api.i18n.formatNumber(1.7, 1); // '1.7' / '1,7': a number as second argument means exactly that many decimals
api.i18n.formatNumber(1.234, { maximumFractionDigits: 2 }); // or any Intl.NumberFormat options
```

`t` returns the key itself when a text is missing, so a `|| 'English'` fallback never runs. Mods define one helper,
`const t = (key, params) => api.i18n.t(key, params);`, and reuse the shared `common.*` texts before adding a key.

Game text components (`skill.TooltipContent`, `EffectComponent`) render in English when mounted with
`state.utils.createUIComponent`. Pass `window.BAGameText.localize(Component)` instead to show them in the page language.

Use `formatNumber` for every number a player sees. Bare `toLocaleString()` follows the browser's language and
`toFixed()` always writes a dot. Never parse the result back, store it or put it in CSS; logs keep plain numbers.
Text that is not in the game language (such as the English sent to the phone page) passes its locale as the third
argument. Badges beside native item counts use `api.util.formatItemCount`, which copies the game's own format.

### Utility API

```javascript
// Safely tear down a game-state subscription regardless of its shape.
// globalThis.state.X.subscribe() returns { unsubscribe }, but
// X.select(fn).subscribe() and world emitters return a bare function.
const sub = globalThis.state.board.subscribe(onChange);
// ...later, in cleanup():
api.util.unsubscribe(sub); // null-safe; returns true if it tore something down

// Format an item count like the game's inventory badges (use this, don't hand-roll it).
api.util.formatItemCount(44);    // '44'
api.util.formatItemCount(4561);  // '4,6K'  (1000-9999: rounded, one decimal)
api.util.formatItemCount(11972); // '11K'   (10000+: floored to whole K)

// Game-reported season and version (globalThis.state.CURRENT_SEASON / GAME_VERSION).
api.util.getCurrentSeason(); // 2   (number, or null until game state is ready)
api.util.getGameVersion();   // '3' (string, or null until game state is ready)
```

#### `api.util.unsubscribe(sub)`

The game's stores are inconsistent about what `.subscribe()` returns:
`globalThis.state.{board,player,game,gameTimer,daily}.subscribe()` returns an
`{ unsubscribe }` **object**, while `state.X.select(fn).subscribe()` and the world event
emitters (`world.onGameEnd.subscribe`, `world.grid.onActor*.subscribe`) return a bare
**function**. A teardown that only handles one shape silently leaks the other. In your
`cleanup()`, always:

```javascript
const sub = globalThis.state.board.select(s => s.context.floor).subscribe(onFloor);
// …later, in cleanup():
api.util.unsubscribe(sub);   // handles both shapes, null-safe
```

#### `api.util.sleep(ms)`, `api.util.escapeHtml(text)`, `api.util.debounce(fn, ms)`

Shared one-liners every mod used to define for itself. `sleep` resolves after `ms`; `escapeHtml` escapes `& < > "`
for HTML text and double-quoted attributes; `debounce` returns `fn` delayed until `ms` (default 250) after its last
call, with `.cancel()` for `cleanup()`. Use them in new code and swap a mod's own copy for them when you touch it.

#### `api.util.formatItemCount(count)`

Formats an item count exactly like the game's inventory badges: below 1000 as-is,
1000–9999 rounded to one decimal with a comma (`4561` → `4,6K`), 10000+ floored to whole
thousands (`11972` → `11K`). Use it for any badge that sits next to a native item count
instead of hand-rolling `toFixed`/`Math.floor` — the rounding differs by size, and
getting it wrong makes the mod's number disagree with the game's.

#### Board and name utilities (`api.utility`)

`serializeBoard`, `replay`, `forceSeed`, `removeSeed`, `configureBoard` and the name/ID maps are available once the
`utility-api-ready` document event has fired. See [Utility Functions](game_state.md#utility-functions).

### Hook API

The Hook API allows intercepting and modifying game methods:

```javascript
// Hook into a method
api.hook.method(targetObject, 'methodName', ({ args, callOriginal, originalMethod, thisValue }) => {
  console.log('Method called with arguments:', args);
  
  // Modify arguments if needed
  args[0] = 'modified value';
  
  // Call the original method with modified args
  return callOriginal();
});

// Remove a hook
api.hook.unhook(targetObject, 'methodName');
```

## UI Components and Management

### Accessing UI Components

UI components are available through the `api.ui.components` object in your mod:

```javascript
// Example: Creating a modal
api.ui.components.createModal({
  title: 'My Modal',
  content: 'Hello World',
  buttons: [{ text: 'OK', primary: true }]
});
```

### Available Components

#### Modals

Modals are dialog windows that appear on top of the game interface.

##### `createModal(options)`

Creates a styled modal dialog.

**Parameters:**

- `options` (Object):
  - `title` (String): The title of the modal
  - `width` (Number|String, optional): Width in pixels or CSS value. Without `width` and `height` the modal is at most 300px wide
  - `height` (Number|String, optional): Height in pixels or CSS value, default: fits the content
  - `content` (String|HTMLElement): The content to display
  - `buttons` (Array, optional): Array of button configurations. Without it, a single **Close** button is added
    - `text` (String): Button text
    - `onClick` (Function, optional): Click handler, receives the click event
    - `closeOnClick` (Boolean, optional): Whether to close the modal when clicked, default: true
  - `onClose` (Function, optional): Called once, however the modal is closed

All modal buttons use the same style; `primary` has no effect here. Clicking outside the modal or pressing Escape closes it. Opening a modal closes any other mod modal.

A given `width` or `height` is applied as is, with no viewport limit. When `height` is a number, the body flex-fills so content can use `height: 100%` / flex children. For larger modals, clamp the size yourself (see [Mod Development Guide](mod_development_guide.md#responsive-modals)).

**Returns:**

- A handle: a function that closes the modal, which also has:
  - `close()` (Function): Closes the modal. To add cleanup, wrap it; every way of closing calls `close`
  - `element` (HTMLElement): The dialog element

**Example:**

```javascript
const closeModal = api.ui.components.createModal({
  title: 'Important Information',
  width: 400,
  content: '<p>This is important information for the user.</p>',
  buttons: [
    {
      text: 'Proceed',
      onClick: () => console.log('User clicked Proceed')
    },
    { text: 'Cancel' }
  ]
});

// You can programmatically close the modal (closeModal() does the same)
setTimeout(() => closeModal.close(), 5000); // Close after 5 seconds
```

For mod **settings** dialogs, use `api.ui.createConfigPanel()` instead — shared **350×800** desktop max (configurable), viewport clamping, internal scroll, and resize handling are built in.

#### Scrollable Containers

Scrollable containers provide a way to display content that exceeds the available space.

##### `createScrollContainer(options)`

Creates a styled scrollable container.

**Parameters:**

- `options` (Object):
  - `height` (Number|String, optional): Height in pixels or CSS value, default: 300px
  - `padding` (Boolean, optional): Whether to add padding, default: true
  - `content` (String|HTMLElement|Array, optional): Initial content

**Returns:**

- Object with:
  - `element` (HTMLElement): The container DOM element
  - `scrollView` (HTMLElement): The scrolling element; use it to set the scroll position
  - `contentContainer` (HTMLElement): The element that holds the content
  - `addContent(content)` (Function): Adds an HTML string or element
  - `clear()` (Function): Removes all content

**Example:**

```javascript
const scrollContainer = api.ui.components.createScrollContainer({
  height: 300,
  padding: true,
  content: '<p>Initial content</p>'
});

// Add more content
scrollContainer.addContent('<p>More content</p>');
scrollContainer.addContent(document.createElement('div'));

// Clear all content
scrollContainer.clear();

// Scroll to top
scrollContainer.scrollView.scrollTo({ top: 0, behavior: 'smooth' });

// Add the container to the DOM
document.body.appendChild(scrollContainer.element);
```

#### Monster Portraits

Monster portraits display game monsters with proper styling.

##### `createMonsterPortrait(options)`

Creates a styled monster portrait.

**Parameters:**

- `options` (Object):
  - `monsterId` (Number): The monster ID
  - `level` (Number, optional): The monster level, default: 1
  - `tier` (Number, optional): The monster tier (1-5), default: 1
  - `onClick` (Function, optional): Click handler

**Returns:**

- HTMLElement: The monster portrait element

**Example:**

```javascript
const monsterPortrait = api.ui.components.createMonsterPortrait({
  monsterId: 21, // Rat
  level: 50,
  tier: 4,
  onClick: () => showMonsterDetails(21)
});

// Add the portrait to the DOM
document.body.appendChild(monsterPortrait);
```

##### `createFullMonster(options)`

Creates a full monster display with background, level, and stars.

**Parameters:**

- `options` (Object):
  - `monsterId` (Number): The monster ID
  - `tier` (Number): The monster tier (1-5)
  - `starTier` (Number, optional): The star level (0-3), default: 0
  - `level` (Number): The monster level
  - `size` (String, optional): Size ('small', 'medium', 'large'), default: 'medium'
  - `spriteId` (Number, optional): Custom sprite ID, defaults to the monster's own sprite
  - `onClick` (Function, optional): Click handler

**Returns:**

- HTMLElement: The full monster element

**Example:**

```javascript
const fullMonster = api.ui.components.createFullMonster({
  monsterId: 21,
  tier: 3,
  starTier: 2,
  level: 50,
  size: 'medium'
});

// Add the monster to the DOM
document.body.appendChild(fullMonster);
```

#### Item Portraits

Item portraits display game items with proper styling.

##### `createItemPortrait(options)`

Creates a styled item portrait.

**Parameters:**

- `options` (Object):
  - `itemId` (Number): The item sprite ID
  - `stat` (String, optional): The stat icon ('ad', 'ap', 'hp', 'armor', 'mr'); no icon without it
  - `animated` (Boolean, optional): Animated sprite; `frames` (Number) sets its frame count
  - `tier` (Number, optional): The item tier (1-5), default: 1
  - `onClick` (Function, optional): Click handler

**Returns:**

- HTMLElement: The item portrait element

**Example:**

```javascript
const itemPortrait = api.ui.components.createItemPortrait({
  itemId: 3079, // Example item ID
  stat: 'ap',
  tier: 3,
  onClick: () => showItemDetails(3079)
});

// Add the portrait to the DOM
document.body.appendChild(itemPortrait);
```

##### `createFullItem(options)`

Creates a larger item display with a rarity background.

**Parameters:**

- `options` (Object):
  - `itemId` (Number): The item sprite ID
  - `tier` (Number, optional): The item tier (1-5), default: 1
  - `size` (String, optional): 'small' (48px), 'medium' (64px) or 'large' (96px), default: 'medium'
  - `stat` (String, optional): The stat icon ('ad', 'ap', 'hp', 'armor', 'mr'); no icon without it
  - `animated` (Boolean, optional): Animated sprite; `frames` (Number) sets its frame count
  - `onClick` (Function, optional): Click handler

**Returns:**

- HTMLElement: The item element

#### Room List Items

Room list items display game rooms with proper styling.

##### `createRoomListItem(options)`

Creates a room list item: the room thumbnail and its name.

**Parameters:**

- `options` (Object):
  - `roomId` (String): The room ID
  - `name` (String): The room name
  - `onClick` (Function, optional): Click handler

**Returns:**

- HTMLElement: The room list item element

**Example:**

```javascript
const roomItem = api.ui.components.createRoomListItem({
  roomId: 'rkswrs',
  name: 'Sewers',
  onClick: () => showRoomDetails('rkswrs')
});

// Add the room item to the DOM
document.body.appendChild(roomItem);
```

#### Navigation Breadcrumbs

Navigation breadcrumbs provide a way to show hierarchical navigation.

##### `createNavBreadcrumb(options)`

Creates a navigation breadcrumb component.

**Parameters:**

- `options` (Object):
  - `paths` (Array): Array of path names
  - `onBack` (Function, optional): Handler for back button click

**Returns:**

- HTMLElement: The navigation breadcrumb element

**Example:**

```javascript
const breadcrumb = api.ui.components.createNavBreadcrumb({
  paths: ['Home', 'Monsters', 'Rat'],
  onBack: () => navigateBack()
});

// Add the breadcrumb to the DOM
document.body.appendChild(breadcrumb);
```

### UI Management

#### Available APIs

The UI Management API is available via `api.ui` in your mod's context.

##### Button Management

###### Adding a Button

```javascript
const button = api.ui.addButton({
  id: 'my-mod-button',       // Unique ID for the button
  text: 'Click Me',          // Button text (required for text mode)
  modId: 'my-mod',           // ID of your mod (for grouping)
  primary: false,            // true = green (on), 'blue' = blue (partly on), false = normal
  icon: '⚙️',                // Icon character (required for icon mode)
  tooltip: 'Click to use',   // Tooltip (also used as text fallback if text is omitted)
  onClick: (e) => {          // Click handler
    // Button clicked
  }
});
```

###### Mod bar button labels (text and icons)

Mod buttons in the bottom-right mod bar support two display modes. Users choose between them in **Mod Settings → Interface → Mod bar button labels**:

- **Text** — shows each button's `text` value
- **Icons** — shows each button's `icon` value (or a built-in registry icon matched by button `id`)

**Always provide both `text` and `icon` when calling `addButton`.** If you only pass one, the other mode will look wrong (blank label, generic 🔧 icon, or tooltip text used as a fallback).

```javascript
api.ui.addButton({
  id: 'my-mod-button',
  text: t('mods.myMod.buttonText'),
  icon: '🎯',
  modId: 'my-mod',
  tooltip: t('mods.myMod.buttonTooltip'),
  onClick: openMyMod
});
```

Built-in mods should also add an entry for the button `id` in `MOD_BUTTON_ICON_REGISTRY` inside `content/client.js`, so icon mode stays consistent even when a mod omits `icon`.

When button text changes at runtime (for example enable/disable labels), update through the API instead of setting `button.textContent` directly:

```javascript
api.ui.updateButton('my-mod-button', {
  text: config.enabled ? 'Disable' : 'Enable',
  tooltip: 'Toggle my mod'
});
```

Direct DOM updates bypass the text/icon display mode and can leave cards blank in one mode.

To re-apply the user's display preference after bulk UI changes:

```javascript
api.ui.refreshModButtonLabels();
```

###### Updating a Button

```javascript
api.ui.updateButton('my-mod-button', {
  text: 'New Text',          // New button text
  primary: true,             // true, 'blue' or false; never paint button.style.background yourself
  tooltip: 'New tooltip',    // New tooltip
  badge: 'beastcoin'         // BANativeIcon name shown before the label in both display modes; null removes it
});
```

###### Removing a Button

```javascript
api.ui.removeButton('my-mod-button');
```

To remove every button a mod added (returns the number removed):

```javascript
api.ui.removeButtonsByModId('my-mod');
```

##### Config Sections and Rows

Build settings windows from sections and rows; both bring the game's look, so add no colours or borders of your own.

```javascript
const { body } = api.ui.createConfigSection({
  title: 'Display',
  sectionId: 'display',
  parent: contentDiv       // optional; otherwise append the returned `section` yourself
});

const enabled = Object.assign(document.createElement('input'), { type: 'checkbox', id: 'my-mod-enabled' });
const { row, warningIcon } = api.ui.createConfigRow({
  label: 'Enabled',        // a trailing colon is removed
  controls: [enabled],     // inputs, selects, buttons or short texts such as 'ms', shown on the right
  info: 'Tooltip text',    // optional info icon; `warning` adds a warning icon
  indent: false,           // true for a setting that belongs to the row above
  parent: body
});
```

Give each input an `id`, so that clicking the label works. Hide a row with `row.hidden = true`. Text below the sections can
use the classes `ba-cfg-muted` and `ba-cfg-warning`.

##### Configuration Panel Management

###### Creating a Configuration Panel

```javascript
const panel = api.ui.createConfigPanel({
  id: 'my-mod-config',         // Unique ID for the panel
  title: 'My Mod Settings',    // Panel title
  modId: 'my-mod',             // ID of your mod (for grouping)
  content: htmlElementOrString, // Content (HTML element, string, or function)
  buttons: [                   // Buttons at the bottom of the panel
    {
      text: 'Apply',
      primary: true,
      onClick: (button, panel) => {
        // Apply button clicked
        // button is the clicked element, panel is the panel element
      },
      disabled: false,         // Optional
      closeOnClick: true       // Whether to close the panel when clicked
    },
    {
      text: 'Cancel',
      primary: false,
      onClick: null,           // Optional click handler
      closeOnClick: true       // Defaults to true
    }
  ],
  footerNote: t('common.settingsAutoSave'), // Optional green text beside the buttons
  width: 350,                  // Optional max width (default 350)
  height: 800,                 // Optional max height (default 800)
  onOpen: () => {              // Optional callback when the panel opens
    // Refresh form fields from saved config
  },
  onChange: (field) => {       // Optional auto-save: runs after each changed field
    // Save. Number fields already hold a whole number within their min/max
  }
});
```

The window opens beside the mod bar, in the bar's screen corner, and never exceeds the screen. Tall content scrolls. Escape or a click outside closes it. The panel stays in the
document while hidden, so fields can be found by id. Remove it in your mod's `cleanup` with `removeConfigPanel`.

Content can be:
- An HTML string
- An HTML Element
- A function that receives the panel element and can modify it

###### Toggling a Configuration Panel

```javascript
api.ui.toggleConfigPanel('my-mod-config');
```

###### Hiding All Configuration Panels

```javascript
api.ui.hideAllConfigPanels();
```

###### Removing a Configuration Panel

```javascript
api.ui.removeConfigPanel('my-mod-config');
```

#### Example: Complete Mod with UI Management

Here's a complete example of a mod that uses the UI Management API:

```javascript
// Configuration
const defaultConfig = {
  enabled: false,
  intensity: 5
};

const config = Object.assign({}, defaultConfig, context.config);
const api = context.api;

// Constants
const MOD_ID = 'my-awesome-mod';
const BUTTON_ID = `${MOD_ID}-button`;
const CONFIG_BUTTON_ID = `${MOD_ID}-config-button`;
const CONFIG_PANEL_ID = `${MOD_ID}-config-panel`;

// Toggle main functionality
function toggleFeature() {
  config.enabled = !config.enabled;
  
  // Update button appearance
  api.ui.updateButton(BUTTON_ID, {
    text: config.enabled ? 'Disable Feature' : 'Enable Feature',
    primary: config.enabled
  });
  
  // Save configuration
  api.service.updateScriptConfig(context.hash, config);
  
  // Show feedback
  api.showModal({
    title: 'Feature Status',
    content: `Feature is now ${config.enabled ? 'enabled' : 'disabled'}!`,
    // Each modal button: { text, onClick?, closeOnClick? }
    buttons: [{ text: 'OK' }]
  });
}

// Create the configuration panel
function createConfigPanel() {
  // Create the content element
  const content = document.createElement('div');
  
  // Add an intensity slider
  const container = document.createElement('div');
  container.style.marginBottom = '10px';
  
  const label = document.createElement('label');
  label.htmlFor = 'intensity-input';
  label.textContent = 'Intensity: ';
  
  const input = document.createElement('input');
  input.type = 'range';
  input.id = 'intensity-input';
  input.min = '1';
  input.max = '10';
  input.value = config.intensity;
  input.style.width = '100%';
  
  container.appendChild(label);
  container.appendChild(input);
  content.appendChild(container);
  
  // Create the panel
  return api.ui.createConfigPanel({
    id: CONFIG_PANEL_ID,
    title: 'Feature Settings',
    modId: MOD_ID,
    content: content,
    buttons: [
      {
        text: 'Apply',
        primary: true,
        onClick: () => {
          // Update configuration
          config.intensity = parseInt(document.getElementById('intensity-input').value);
          api.service.updateScriptConfig(context.hash, config);
        }
      },
      { text: 'Cancel', primary: false }
    ]
  });
}

// Initialize the mod
function init() {
  console.log('My awesome mod initialized');
  
  // Add main feature button
  api.ui.addButton({
    id: BUTTON_ID,
    text: config.enabled ? 'Disable Feature' : 'Enable Feature',
    modId: MOD_ID,
    primary: config.enabled,
    onClick: toggleFeature
  });
  
  // Add configuration button
  api.ui.addButton({
    id: CONFIG_BUTTON_ID,
    icon: '⚙️',
    tooltip: 'Feature Settings',
    modId: MOD_ID,
    onClick: () => api.ui.toggleConfigPanel(CONFIG_PANEL_ID)
  });
  
  // Create config panel
  createConfigPanel();
}

// Start the mod
init();

// Export functionality
context.exports = {
  toggleFeature,
  updateConfig: (newConfig) => {
    Object.assign(config, newConfig);
    
    // Update UI as needed
    api.ui.updateButton(BUTTON_ID, {
      text: config.enabled ? 'Disable Feature' : 'Enable Feature',
      primary: config.enabled
    });
  }
};
```

#### Best Practices

1. Always use unique IDs for your UI elements, preferably prefixed with your mod ID
2. Group related buttons together by using a consistent `modId`
3. Use primary styling (green) only for the main action button
4. Always provide both `text` and `icon` on mod bar buttons so text and icon display modes work
5. Always provide tooltips on mod bar buttons (used on hover and as a text fallback)
6. Always clean up your UI elements if your mod is disabled or removed
7. Keep configuration panels simple and focused
8. Save settings automatically: pass `onChange` and `footerNote` to `createConfigPanel` instead of an Apply button
9. Update button text through `api.ui.updateButton`, not direct `textContent` changes

#### Troubleshooting

- If your buttons don't appear, check the console for errors
- If buttons overlap, you might be creating them manually instead of using the API
- If config panels don't open, make sure you're using the correct panel ID
- If UI elements remain after your mod is disabled, add cleanup code
