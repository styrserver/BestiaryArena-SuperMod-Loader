# Contributing to Bestiary Arena SuperMod Loader

Thank you for your interest in contributing to the Bestiary Arena SuperMod Loader! This document provides guidelines and instructions for contributing to this project.

## Table of Contents

- [Contributing to Bestiary Arena SuperMod Loader](#contributing-to-bestiary-arena-supermod-loader)
  - [Table of Contents](#table-of-contents)
  - [Code of Conduct](#code-of-conduct)
  - [Getting Started](#getting-started)
  - [Development Setup](#development-setup)
    - [Prerequisites](#prerequisites)
    - [Setting Up the Development Environment](#setting-up-the-development-environment)
    - [Workflow](#workflow)
  - [Project Structure](#project-structure)
  - [Contribution Guidelines](#contribution-guidelines)
    - [Creating Issues](#creating-issues)
    - [Pull Requests](#pull-requests)
    - [Code Style](#code-style)
  - [Building and Testing](#building-and-testing)
  - [Releasing](#releasing)
  - [Documentation](#documentation)
  - [Creating Mods](#creating-mods)
    - [Bundled mods that ship with the extension](#bundled-mods-that-ship-with-the-extension)
    - [Adding a mod that ships inside the extension](#adding-a-mod-that-ships-inside-the-extension)
    - [Best Practices for Mod Development](#best-practices-for-mod-development)
  - [Submitting Mods](#submitting-mods)

## Code of Conduct

We expect all contributors to be respectful and considerate of others. Any form of harassment or inappropriate behavior will not be tolerated. Our goal is to maintain a welcoming community for all contributors regardless of background or identity.

## Getting Started

If you're new to the project, we recommend starting with:

1. Install the extension following the instructions in the [README.md](README.md)
2. Try out the existing mods to get a feel for how they work
3. Read the [Mod Development Guide](docs/mod_development_guide.md) to understand the architecture

## Development Setup

### Prerequisites

- Git
- Node.js 18 or newer (only for the scripts in `tools/`, such as the drift checks)
- A Chromium-based browser (Chrome, Edge, Brave, etc.) and/or **Firefox** for loading the unpacked or temporary add-on
- Text editor or IDE (VS Code recommended)

### Setting Up the Development Environment

1. Fork the repository on GitHub
2. Clone your fork to your local machine (replace `YOUR_USERNAME`):
   ```
   git clone https://github.com/YOUR_USERNAME/BestiaryArena-SuperMod-Loader.git
   cd BestiaryArena-SuperMod-Loader
   ```
3. Load the extension for development:
   - **Chromium** (Chrome, Edge, Brave, etc.): open `chrome://extensions/`, enable **Developer mode**, click **Load unpacked**, and select the repository folder (the one that contains `manifest.json`).
   - **Firefox**: open `about:debugging`, choose **This Firefox**, click **Load Temporary Add-on**, and select `manifest_firefox.json` in the repository root. Temporary add-ons are removed when Firefox closes; load the manifest again in a new session.

### Workflow

1. Create a new branch for your feature or bugfix:
   ```
   git checkout -b feature/your-feature-name
   ```
2. Make your changes
3. Test your changes by reloading the extension (Chromium: **Reload** on `chrome://extensions/`; Firefox: **Reload** on the entry in `about:debugging` or load `manifest_firefox.json` again)
4. Commit your changes:
   ```
   git commit -m "Description of your changes"
   ```
5. Push your changes to your fork:
   ```
   git push origin feature/your-feature-name
   ```
6. Create a Pull Request on GitHub

## Project Structure

- `assets/` - Extension-bundled static assets (see [Extension `assets/`](#extension-assets)). Do not confuse with game-site `/assets/` URLs on bestiaryarena.com.
  - `icons/` - Extension toolbar icons and language flags
  - `locales/` - Internationalization JSON
  - `ot/` - Guilds / Depot / equipment / skill images for OT mods
  - `quests/` - Quest mod JSON data and item/NPC images
- `content/` - Content scripts that are injected into the game page
  - `ba-logger.js` - Global console controller and Error Log capture; loaded first in every context
  - `ba-shared.js` - Shared page helpers (`window.BAAssets`, `BAWait`, `BAToast` and others)
  - `ba-combat.js` - Creature ability-constant parser and live overrides
  - `extension-url.js` - Encodes extension resource URLs and maps logical mod paths to on-disk paths (Orion iOS / WebKit); injected into page context first
  - `platform.js` - Desktop vs mobile loader detection (`window.BestiaryPlatform`); injected into page context before `client.js`
  - `client.js` - Main client-side API and functionality
  - `injector.js` - Main content script: injects `platform.js`, then page context scripts (client, mods, databases) at `document_start`; collects loader errors for the popup Error Log
  - `mod-coordination.mjs` - Global mod coordination system for managing mod states, priorities, and resource control
  - `local-mods.js` - Manages local mods
  - `mod-registry.js` - Central lists of database, official, super, and OT mod filenames (loaded by the background, popup and game page)
  - `custom-battles.js` - Custom battle runtime (`CustomBattle`) for configurable fights (used by mods such as Challenges)
  - `event-competition.js` - Config-driven community event leaderboard framework (`window.EventCompetition`) for Firebase-backed floor/rank competitions (used by Better Highscores for Tibia Ball League)
  - `ba-sandbox-utils.mjs` - Sandbox utility functions
- `docs/` - Mod developer guides, API references (game state, client, UI, raids, mod databases), the [release procedure](docs/release.md), the best-runs fetch tool, and [`patch-notes.json`](docs/patch-notes.json) (version metadata used by the extension popup patch notes UI)
- `database/` - Static game data and lookup helpers exposed to mods as `window.*` globals (see [`docs/game_internals.md`](docs/game_internals.md#game-mechanics-and-mod-databases))
  - `welcome.js` - Welcome screen data
  - `inventory-database.js` - Inventory tooltip data
  - `creature-database.js` - Creature reference data (lists, map boss stats, shiny/gazer helpers)
  - `equipment-database.js` - Equipment reference data (slot grouping, boosted-map overrides shared with Cyclopedia)
  - `maps-database.js` - Maps reference data
  - `firebase-admins.js` - Firebase admin allowlist for privileged mod features
  - `tool-runs.js` - When each drift check last ran (written by `tools/`)
- `mods/` - Local mod files, organized as follows:
  - `Official_Mods/` - Core mods that provide essential gameplay enhancements and are included by default.
  - `Super_Mods/` - Advanced mods with comprehensive features, included by default (see below for details).
  - `OT_Mods/` - Community and social mods, included by default (see below for details).
- `popup/` - Extension popup UI
- `tools/` - Node scripts for checks, packaging and releases
- `background.js` - Background script for the extension
- `manifest.json` - Extension manifest (Chromium store / unpacked load)
- `manifest_firefox.json` - Firefox manifest for sideloading via `about:debugging`
- [`privacy_policy.md`](privacy_policy.md) - Privacy policy text used for store listings and compliance

### Extension `assets/`

Static files shipped with the SuperMod Loader extension and listed in `web_accessible_resources`.

**Do not confuse** this folder with game-site paths such as `https://bestiaryarena.com/assets/...` or page-relative `/assets/icons/...` used by mods when injected into the game page. Those resolve on the live site and are not files in this repo.

| Path | Purpose |
|------|---------|
| `icons/` | Extension toolbar icons (`icon-16` … `icon-128`) and popup language flags |
| `locales/` | `en-US.json`, `pt-BR.json` |
| `ot/` | OT-mod art: `Depot_Chest.gif`, `Guild_Coin.png`, `equipment/`, `skills/` |
| `quests/` | Quest mod JSON (`missions`, `items`, …) plus flat item/NPC media |

- Prefer game CDN / hashed `_next/static/media/` frames for UI chrome; do not re-copy game frames into this tree.
- Quest media filenames are referenced from `quests/*.json` (and some Quests.js hardcodes). Keep extensions lowercase (`.png`, `.gif`).
- After adding or moving files, update `manifest.json` and `manifest_firefox.json` `web_accessible_resources` as needed.

## Contribution Guidelines

### Creating Issues

When creating a new issue, please:

1. Check if a similar issue already exists
2. Use a descriptive title
3. Provide detailed information about the issue:
   - For bugs: Steps to reproduce, expected behavior, actual behavior, browser version
   - For features: Description of the feature, use cases, proposed implementation

### Pull Requests

When submitting a Pull Request:

1. Reference any related issues
2. Provide a clear description of the changes
3. Include screenshots if the changes affect the UI
4. Run `node tools/check-syntax.mjs` locally (it also reports undefined names once you run `npm install --no-save --no-package-lock eslint@10 globals`; the PR workflow runs it too, and also rejects any change to `version` in the manifests), then manually verify behavior: reload the extension, exercise affected UI, and test with mods on or off when relevant
5. Keep PRs focused on a single change to facilitate review

### Code Style

Please follow these guidelines for code style:

- Use 2-space indentation
- Match the style of surrounding files (semicolons, naming, and patterns already used in each part of the codebase)
- Use meaningful variable and function names
- Include comments for complex logic
- Keep functions small and focused on a single task
- Avoid deep nesting of conditionals

## Building and Testing

The extension doesn't require a traditional build process, but you should:

1. Test by reloading the extension in the browser(s) that matter for your change (use both Chromium and Firefox if the change could affect either)
2. Test with different mods enabled/disabled
3. Test on the latest version of Bestiary Arena
4. Verify that your changes don't break existing functionality
5. After changing `manifest.json` or `manifest_firefox.json` permissions, confirm [`README.md`](README.md) and [`privacy_policy.md`](privacy_policy.md) still describe the permission set accurately
6. If you touch remote mod loading, test Gist import with GitHub optional permissions both granted and denied (popup should prompt on open or import)

## Releasing

Releases are done by the maintainer: `node tools/release.mjs` checks, pushes to GitHub and submits to the Chrome Web
Store and Firefox AMO. **Contributors: do not change `version` in `manifest.json` or `manifest_firefox.json`.** A
change to that version on `main` publishes to both stores. Describe player-visible changes in your PR and the
maintainer adds the [`docs/patch-notes.json`](docs/patch-notes.json) entry. Procedure, setup and gotchas:
[`docs/release.md`](docs/release.md).

## Documentation

If you're adding new features or changing existing ones, please update the documentation:

1. Update the relevant file in `docs/` (index: [README](README.md#documentation)); prefer extending a file over adding one
2. Keep code examples up-to-date
3. Add screenshots if they help explain the feature
4. Follow the existing documentation style
5. If you add or change extension permissions or network hosts, update [`privacy_policy.md`](privacy_policy.md), [`README.md`](README.md), and [`Wikitext.wikitext`](Wikitext.wikitext) so store/wiki copy stays accurate
6. If you change Quest mod content under `assets/quests/`, see [Quest mod data](assets/quests/README.md) for the JSON layout, reward field conventions, and new-mission checklist

## Creating Mods

If you want to contribute by creating mods:

1. Follow the [Mod Development Guide](docs/mod_development_guide.md)
2. Use the standardized UI components for consistent styling
3. Implement proper error handling
4. Test your mod thoroughly
5. Consider internationalization support

### Bundled mods that ship with the extension

If you add or rename an official, Super, OT, or database script under `mods/` or `database/` so it ships inside the extension, keep several places in sync (browser limits on modules and service workers). Follow the checklist in [Adding a mod that ships inside the extension](#adding-a-mod-that-ships-inside-the-extension) and the walkthrough [Adding a New Built-in Mod to the Extension](docs/mod_development_guide.md#adding-a-new-built-in-mod-to-the-extension) in the Mod Development Guide.

### Adding a mod that ships inside the extension

For a longer explanation with examples, see [Adding a New Built-in Mod to the Extension](docs/mod_development_guide.md#adding-a-new-built-in-mod-to-the-extension) in the Mod Development Guide.

When you add or rename an official, super, OT, or database script under `mods/` or `database/`:

1. Update [`content/mod-registry.js`](content/mod-registry.js): add the filename to `DATABASE_MODS`, `OFFICIAL_MODS`, `SUPER_MODS`, or `OT_MODS`. This is the only copy of the lists.
2. Unless the mod is hidden, add its one-line description under `popup.modDescriptions` in both `assets/locales/en-US.json` and `pt-BR.json`. `node tools/check-mod-lists.mjs` checks files and descriptions.
3. For database scripts, add the path to [`manifest_firefox.json`](manifest_firefox.json) `web_accessible_resources` if the file must load in page context.

### Best Practices for Mod Development

- Use ES6+ features responsibly
- Follow the principle of least privilege
- Avoid excessive DOM manipulation
- Use the provided API methods instead of direct DOM access
- Cache DOM queries for better performance
- Clean up event listeners and timeouts when they're no longer needed

## Submitting Mods

If you've created a mod that you'd like to share:

1. Host your mod on GitHub Gist
2. Test it thoroughly with different game versions
3. Create documentation for your mod
4. Open a GitHub issue for mod submission. Use the **Mod Submission** label if it exists on the repository; otherwise include **Mod submission** in the title so maintainers can find it. Include:
   - Gist URL
   - Description of the mod
   - Screenshots (if applicable)
   - Any special instructions

For exceptional mods, we may consider including them as built-in examples with proper attribution.

---

Thank you for contributing to the Bestiary Arena SuperMod Loader! Your efforts help improve the experience for all players.
