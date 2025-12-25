# Claude Tasks Runner

A Chrome extension that integrates Google Tasks with Claude Code. Run your tasks with AI-powered automation.

## Features

- **One-click task execution**: Click the Claude button on any task to copy it for Claude Code
- **Subtask support**: Tasks with subtasks are automatically formatted as steps
- **Clean UI**: Designed to match Claude's visual language
- **Activity tracking**: View recent task activity in the popup
- **Dark mode**: System-aware dark mode support

## Installation

### From Source (Developer Mode)

1. Clone this repository:
   ```bash
   git clone <repository-url>
   cd AgentTasks
   ```

2. Generate icons (requires Python 3 with Pillow):
   ```bash
   pip install Pillow
   python scripts/generate_icons.py
   ```

3. Load in Chrome:
   - Open Chrome and go to `chrome://extensions/`
   - Enable "Developer mode" (toggle in top right)
   - Click "Load unpacked"
   - Select the `AgentTasks` folder

## Usage

1. Navigate to [Google Tasks](https://tasks.google.com) or Google Calendar
2. Each task will have a Claude button (orange play icon)
3. Click the button to copy the task to your clipboard
4. Paste in Claude Code to execute the task

### Task Format

When you click the Claude button, tasks are formatted like this:

```markdown
# Task: Your Task Title

## Steps:
1. First subtask
2. Second subtask
3. Third subtask

Please complete this task following the steps above.
```

## Extension Popup

Click the extension icon in Chrome's toolbar to:

- **Run All Tasks**: Copy all visible tasks at once
- **Refresh**: Update task statistics
- **View Activity**: See recently copied tasks
- **Settings**: Configure preferences

## Settings

- **Auto-run tasks**: (Coming soon) Automatically open Claude Code
- **Show notifications**: Display system notifications when tasks are copied
- **Dark mode**: Toggle dark theme

## Project Structure

```
AgentTasks/
├── manifest.json          # Chrome extension manifest
├── src/
│   ├── content.js         # Injects buttons into Google Tasks
│   ├── content.css        # Styles for injected elements
│   ├── popup.html         # Extension popup UI
│   ├── popup.css          # Popup styles
│   ├── popup.js           # Popup functionality
│   └── background.js      # Service worker
├── icons/
│   ├── icon16.png
│   ├── icon32.png
│   ├── icon48.png
│   └── icon128.png
└── scripts/
    └── generate_icons.py  # Icon generation script
```

## Development

### Prerequisites

- Chrome browser
- Python 3 (for icon generation)
- Pillow library (`pip install Pillow`)

### Making Changes

1. Edit source files in `src/`
2. Go to `chrome://extensions/`
3. Click the refresh icon on the Claude Tasks Runner card
4. Test your changes on Google Tasks

## Permissions

This extension requires:

- `activeTab`: Access the current tab to detect and modify Google Tasks
- `storage`: Save settings and activity history
- `clipboardWrite`: Copy task data to clipboard
- Host permissions for `tasks.google.com` and `calendar.google.com`

## License

MIT License - See LICENSE file for details
