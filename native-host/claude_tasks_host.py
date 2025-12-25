#!/usr/bin/env python3
"""
Claude Tasks Runner - Native Messaging Host

This script receives messages from the Chrome extension and runs Claude Code
with the task data. The task list name is used as the repository/project name.
"""

import json
import os
import struct
import subprocess
import sys
import tempfile
from pathlib import Path


def get_message():
    """Read a message from stdin (Chrome native messaging protocol)."""
    raw_length = sys.stdin.buffer.read(4)
    if not raw_length:
        return None
    message_length = struct.unpack('=I', raw_length)[0]
    message = sys.stdin.buffer.read(message_length).decode('utf-8')
    return json.loads(message)


def send_message(message):
    """Send a message to stdout (Chrome native messaging protocol)."""
    encoded = json.dumps(message).encode('utf-8')
    sys.stdout.buffer.write(struct.pack('=I', len(encoded)))
    sys.stdout.buffer.write(encoded)
    sys.stdout.buffer.flush()


def get_workspace_dir():
    """Get the workspace directory for Claude tasks projects."""
    # Default to ~/claude-tasks-projects
    workspace = os.environ.get(
        'CLAUDE_TASKS_WORKSPACE',
        os.path.expanduser('~/claude-tasks-projects')
    )
    Path(workspace).mkdir(parents=True, exist_ok=True)
    return workspace


def sanitize_name(name):
    """Sanitize a name for use as a directory name."""
    # Replace invalid characters with dashes
    invalid_chars = '<>:"/\\|?*'
    for char in invalid_chars:
        name = name.replace(char, '-')
    # Remove leading/trailing spaces and dots
    name = name.strip(' .')
    # Replace multiple spaces/dashes with single dash
    while '  ' in name:
        name = name.replace('  ', ' ')
    name = name.replace(' ', '-')
    while '--' in name:
        name = name.replace('--', '-')
    return name.lower() or 'default-project'


def get_or_create_repo(task_list_name):
    """Get or create a repository for the task list."""
    workspace = get_workspace_dir()
    repo_name = sanitize_name(task_list_name)
    repo_path = os.path.join(workspace, repo_name)

    if not os.path.exists(repo_path):
        os.makedirs(repo_path)
        # Initialize git repo
        subprocess.run(
            ['git', 'init'],
            cwd=repo_path,
            capture_output=True
        )
        # Create initial README
        readme_path = os.path.join(repo_path, 'README.md')
        with open(readme_path, 'w') as f:
            f.write(f'# {task_list_name}\n\n')
            f.write('Project managed by Claude Tasks Runner.\n')
        # Initial commit
        subprocess.run(
            ['git', 'add', '.'],
            cwd=repo_path,
            capture_output=True
        )
        subprocess.run(
            ['git', 'commit', '-m', 'Initial commit'],
            cwd=repo_path,
            capture_output=True
        )

    return repo_path


def format_task_prompt(task_data):
    """Format task data into a Claude Code prompt."""
    title = task_data.get('title', 'Untitled Task')
    subtasks = task_data.get('subtasks', [])
    notes = task_data.get('notes', '')

    prompt = f"# Task: {title}\n\n"

    if subtasks:
        prompt += "## Steps:\n"
        for i, subtask in enumerate(subtasks, 1):
            prompt += f"{i}. {subtask}\n"
        prompt += "\n"

    if notes:
        prompt += f"## Notes:\n{notes}\n\n"

    prompt += "Please complete this task following the steps above. "
    prompt += "Mark each step as complete when done."

    return prompt


def run_claude_code(repo_path, prompt, run_mode='interactive'):
    """Run Claude Code with the given prompt in the specified repo."""
    try:
        # Check if claude is available
        result = subprocess.run(
            ['which', 'claude'],
            capture_output=True,
            text=True
        )

        if result.returncode != 0:
            return {
                'success': False,
                'error': 'Claude Code CLI not found. Please install it first.',
                'install_url': 'https://docs.anthropic.com/claude-code'
            }

        # Create a temporary file for the prompt
        prompt_file = os.path.join(repo_path, '.claude-task-prompt.md')
        with open(prompt_file, 'w') as f:
            f.write(prompt)

        if run_mode == 'interactive':
            # Open in a new terminal window
            terminal_cmd = get_terminal_command(repo_path, prompt)

            if terminal_cmd:
                subprocess.Popen(
                    terminal_cmd,
                    shell=True,
                    start_new_session=True
                )
                return {
                    'success': True,
                    'message': 'Claude Code opened in new terminal',
                    'repo_path': repo_path
                }
            else:
                return {
                    'success': False,
                    'error': 'Could not detect terminal emulator',
                    'prompt': prompt,
                    'repo_path': repo_path
                }

        elif run_mode == 'headless':
            # Run claude in print mode (non-interactive)
            result = subprocess.run(
                ['claude', '-p', prompt],
                cwd=repo_path,
                capture_output=True,
                text=True,
                timeout=300  # 5 minute timeout
            )

            return {
                'success': result.returncode == 0,
                'output': result.stdout,
                'error': result.stderr if result.returncode != 0 else None,
                'repo_path': repo_path
            }

    except subprocess.TimeoutExpired:
        return {
            'success': False,
            'error': 'Claude Code timed out after 5 minutes',
            'repo_path': repo_path
        }
    except Exception as e:
        return {
            'success': False,
            'error': str(e),
            'repo_path': repo_path
        }


def get_terminal_command(repo_path, prompt):
    """Get the command to open Claude in a new terminal window."""
    # Escape the prompt for shell
    escaped_prompt = prompt.replace("'", "'\\''")

    # The claude command to run
    claude_cmd = f"cd '{repo_path}' && claude -p '{escaped_prompt}'"

    # Try different terminal emulators based on OS/environment
    if sys.platform == 'darwin':  # macOS
        return f'''osascript -e 'tell app "Terminal" to do script "{claude_cmd}"' '''

    elif sys.platform == 'linux':
        # Try common Linux terminals
        terminals = [
            ('gnome-terminal', f"gnome-terminal -- bash -c '{claude_cmd}; exec bash'"),
            ('konsole', f"konsole -e bash -c '{claude_cmd}; exec bash'"),
            ('xterm', f"xterm -e bash -c '{claude_cmd}; exec bash'"),
            ('alacritty', f"alacritty -e bash -c '{claude_cmd}; exec bash'"),
            ('kitty', f"kitty bash -c '{claude_cmd}; exec bash'"),
            ('wezterm', f"wezterm start -- bash -c '{claude_cmd}; exec bash'"),
        ]

        for term_name, term_cmd in terminals:
            result = subprocess.run(
                ['which', term_name],
                capture_output=True
            )
            if result.returncode == 0:
                return term_cmd

    elif sys.platform == 'win32':  # Windows
        return f'start cmd /k "cd /d {repo_path} && claude -p \\"{escaped_prompt}\\""'

    return None


def handle_message(message):
    """Process incoming message and return response."""
    action = message.get('action')

    if action == 'ping':
        return {'success': True, 'message': 'pong', 'version': '1.0.0'}

    elif action == 'run_task':
        task_data = message.get('task', {})
        task_list_name = message.get('taskListName', 'My Tasks')
        run_mode = message.get('mode', 'interactive')

        # Get or create the repo
        repo_path = get_or_create_repo(task_list_name)

        # Format the prompt
        prompt = format_task_prompt(task_data)

        # Run Claude Code
        result = run_claude_code(repo_path, prompt, run_mode)

        return result

    elif action == 'run_all_tasks':
        tasks = message.get('tasks', [])
        task_list_name = message.get('taskListName', 'My Tasks')
        run_mode = message.get('mode', 'interactive')

        # Get or create the repo
        repo_path = get_or_create_repo(task_list_name)

        # Format combined prompt
        prompt = f"# Tasks from: {task_list_name}\n\n"
        for i, task in enumerate(tasks, 1):
            prompt += f"## {i}. {task.get('title', 'Untitled')}\n"
            subtasks = task.get('subtasks', [])
            if subtasks:
                for j, subtask in enumerate(subtasks, 1):
                    prompt += f"   {j}. {subtask}\n"
            prompt += "\n"

        prompt += "\nPlease complete these tasks in order."

        # Run Claude Code
        result = run_claude_code(repo_path, prompt, run_mode)

        return result

    elif action == 'get_workspace':
        return {
            'success': True,
            'workspace': get_workspace_dir()
        }

    elif action == 'list_projects':
        workspace = get_workspace_dir()
        projects = []

        for item in os.listdir(workspace):
            item_path = os.path.join(workspace, item)
            if os.path.isdir(item_path):
                projects.append({
                    'name': item,
                    'path': item_path,
                    'hasGit': os.path.exists(os.path.join(item_path, '.git'))
                })

        return {
            'success': True,
            'projects': projects
        }

    else:
        return {
            'success': False,
            'error': f'Unknown action: {action}'
        }


def main():
    """Main entry point."""
    # Set up logging (to file since stdout is used for messaging)
    log_dir = os.path.expanduser('~/.claude-tasks-runner')
    os.makedirs(log_dir, exist_ok=True)
    log_file = os.path.join(log_dir, 'native-host.log')

    try:
        while True:
            message = get_message()
            if message is None:
                break

            # Log the message
            with open(log_file, 'a') as f:
                f.write(f"Received: {json.dumps(message)}\n")

            response = handle_message(message)

            # Log the response
            with open(log_file, 'a') as f:
                f.write(f"Sending: {json.dumps(response)}\n")

            send_message(response)

    except Exception as e:
        # Log errors
        with open(log_file, 'a') as f:
            f.write(f"Error: {str(e)}\n")

        send_message({
            'success': False,
            'error': str(e)
        })


if __name__ == '__main__':
    main()
