# Claude Tasks Runner

A Chrome extension that integrates Google Tasks with Claude Code. Run your tasks with AI-powered automation directly from your browser.

## Features

- **Direct Claude Code Integration**: Click a task and Claude Code opens automatically in a terminal
- **Task List as Project**: Each Google Tasks list becomes a project folder
- **Subtask Support**: Tasks with subtasks are automatically formatted as steps
- **Clean UI**: Designed to match Claude's visual language
- **Activity tracking**: View recent task activity in the popup
- **Fallback Mode**: Works with clipboard if native host isn't installed

## How It Works

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  Google Tasks   │────▶│ Chrome Extension │────▶│  Claude Code    │
│                 │     │  (Native Msg)    │     │   (Terminal)    │
│  "My Project"   │     │                  │     │                 │
│  └─ Task 1      │     │  Extracts task   │     │  Opens in:      │
│     └─ Step A   │     │  + subtasks      │     │  ~/claude-tasks │
│     └─ Step B   │     │  + list name     │     │  /my-project/   │
└─────────────────┘     └──────────────────┘     └─────────────────┘
```

## Installation

### 1. Install Claude Code CLI

Make sure you have Claude Code installed:
```bash
# Check if installed
claude --version

# If not, install from:
# https://docs.anthropic.com/claude-code
```

### 2. Install the Extension

```bash
# Clone the repository
git clone <repository-url>
cd AgentTasks

# Generate icons (requires Python 3)
pip install Pillow
python scripts/generate_icons.py

# Run the installation script
chmod +x install.sh
./install.sh
```

### 3. Load in Chrome

1. Go to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top right)
3. Click "Load unpacked"
4. Select the `AgentTasks` folder
5. Copy the extension ID shown
6. Run: `./install.sh --update-id <your-extension-id>`

## Usage

### Running a Single Task

1. Navigate to [Google Tasks](https://tasks.google.com)
2. Each task shows a Claude button (orange play icon)
3. Click the button → Claude Code opens in a new terminal

### Task List = Project Folder

Your Google Tasks lists become project folders:

```
~/claude-tasks-projects/
├── my-project/          ← "My Project" task list
│   ├── .git/
│   └── README.md
├── website-redesign/    ← "Website Redesign" task list
│   ├── .git/
│   └── ...
└── api-development/     ← "API Development" task list
    └── ...
```

### Task Format

When you click the Claude button, tasks are sent as:

```markdown
# Task: Build authentication module

**Project:** API Development

## Steps:
1. Create user model
2. Add login endpoint
3. Implement JWT tokens

Please complete this task following the steps above.
```

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Chrome Extension                         │
├─────────────────────────────────────────────────────────────────┤
│  content.js          │  background.js       │  popup.html       │
│  - Injects buttons   │  - Native messaging  │  - Stats & UI     │
│  - Extracts tasks    │  - Message routing   │  - Settings       │
│  - Shows toasts      │  - Activity logging  │  - Run all        │
└──────────┬───────────┴──────────┬───────────┴───────────────────┘
           │                      │
           │   Chrome Native Messaging API
           │                      │
           ▼                      ▼
┌─────────────────────────────────────────────────────────────────┐
│                     Native Host (Python)                        │
├─────────────────────────────────────────────────────────────────┤
│  claude_tasks_host.py                                           │
│  - Receives task data                                           │
│  - Creates/finds project folder                                 │
│  - Opens terminal with Claude Code                              │
│  - Runs: claude -p "<task prompt>"                              │
└─────────────────────────────────────────────────────────────────┘
```

## Project Structure

```
AgentTasks/
├── manifest.json              # Chrome extension manifest v3
├── install.sh                 # Installation script
├── src/
│   ├── content.js             # Injects buttons into Google Tasks
│   ├── content.css            # Styles for injected elements
│   ├── popup.html             # Extension popup UI
│   ├── popup.css              # Popup styles
│   ├── popup.js               # Popup functionality
│   └── background.js          # Service worker + native messaging
├── native-host/
│   ├── claude_tasks_host.py   # Native messaging host script
│   └── com.anthropic.claude_tasks.json  # Host manifest template
├── icons/
│   └── icon{16,32,48,128}.png
└── scripts/
    └── generate_icons.py      # Icon generation script
```

## Configuration

### Environment Variables

```bash
# Custom workspace directory (default: ~/claude-tasks-projects)
export CLAUDE_TASKS_WORKSPACE="/path/to/your/projects"
```

### Extension Settings

Open the extension popup to configure:
- **Auto-run tasks**: Automatically start when clicking
- **Show notifications**: System notifications for task status
- **Dark mode**: Toggle dark theme
- **Run mode**: Interactive (terminal) or headless

## Permissions

This extension requires:

| Permission | Purpose |
|------------|---------|
| `activeTab` | Access Google Tasks page content |
| `storage` | Save settings and activity history |
| `clipboardWrite` | Fallback: copy task to clipboard |
| `nativeMessaging` | Communicate with Claude Code |
| `scripting` | Inject task buttons |

## Troubleshooting

### Native host not connecting

1. Check the host is installed:
   ```bash
   ls ~/.config/google-chrome/NativeMessagingHosts/
   ```

2. Check the logs:
   ```bash
   cat ~/.claude-tasks-runner/native-host.log
   ```

3. Verify the extension ID matches:
   ```bash
   cat ~/.config/google-chrome/NativeMessagingHosts/com.anthropic.claude_tasks.json
   ```

### Claude Code not found

Make sure Claude Code CLI is in your PATH:
```bash
which claude
# Should output: /usr/local/bin/claude or similar
```

### Tasks not detected

Google Tasks uses dynamic loading. Try:
1. Refresh the page
2. Wait for tasks to fully load
3. Check browser console for errors

## Development

### Making Changes

1. Edit source files in `src/`
2. Go to `chrome://extensions/`
3. Click the refresh icon on the extension card
4. Test on Google Tasks

### Testing Native Host

```bash
# Test the host directly
echo '{"action":"ping"}' | python native-host/claude_tasks_host.py
```

## License

MIT License - See LICENSE file for details

## Credits

Inspired by [Claude for Chrome](https://www.anthropic.com/news/claude-for-chrome) by Anthropic.
