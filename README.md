# HubAI

**All your Claude, ChatGPT and Gemini accounts in a single window.**

HubAI is a desktop app for Windows that keeps every account in its own isolated session, so you can switch between them without signing out.

HubAI currently runs on Windows only. macOS and Linux versions are coming later.

## Features

- **Multiple accounts** per service, each with a separate session
- **Tabs and pinned accounts**, reordered by drag and drop
- **Continue on another account:** carry the current conversation into a new chat. The button appears when a usage limit is detected, or from the account’s right-click menu
- **Obsidian-friendly backups:** chats are saved as Markdown files
- **Quick switcher (`Ctrl` + `K`):** jump to an account or tab, or search your saved chats
- **Side by side:** compare two accounts, for example Claude and ChatGPT
- **Write once, compare:** one box fills both side-by-side chats
- **Restores your session** on startup
- **Countdown** and a suggested free account when a limit is reached
- **Notifications** when a limited account should be available again, while HubAI is running
- **Five languages:** English, Italian, Russian, Chinese and French
- **Christmas theme** with optional snow
- **Automatic updates** from GitHub Releases

## Installation

1. Download `HubAI-Setup-x.y.z.exe` from the [latest release](https://github.com/hubai-app/HubAi/releases/latest).
2. Run it.

The installer is not code-signed, so Windows SmartScreen may show a warning. Only run installers downloaded from this repository.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl` + `1`…`9` | Open an account |
| `Ctrl` + `W` | Close the current tab |
| `Ctrl` + `K` | Switch account or search saved chats |
| `Ctrl` + `B` | Show or hide the sidebar |

## Privacy

- HubAI has no servers of its own and collects no analytics.
- You sign in directly on each provider’s website. Sessions are stored on your computer.
- Saved chats are **plain, unencrypted text files** in your vault. Auto-save can be turned off in Settings.
- “Continue on another account” sends the conversation to the provider of the account you choose, once you press Enter. The text is also copied to your clipboard.

## Responsible use

Using several accounts, or moving to another one after reaching a usage limit, may be restricted by a provider’s terms of service. Check the terms of each service you use; you are responsible for complying with them.

## Build from source

Requires [Node.js LTS](https://nodejs.org).

```bash
npm ci
npm start
```

To build the Windows installer, run `npm run dist`.

## Disclaimer

HubAI is an independent project. It is not affiliated with, endorsed by or sponsored by Anthropic, OpenAI or Google. All names and logos belong to their respective owners.
