/**
 * Claude Tasks Runner - Content Script
 * Injects Claude Code run buttons into Google Tasks
 */

(function() {
  'use strict';

  // Claude's signature orange/terracotta color
  const CLAUDE_COLOR = '#da7756';
  const CLAUDE_HOVER = '#c56a4a';

  // SVG icon for the Claude run button (play icon with Claude styling)
  const CLAUDE_ICON_SVG = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M8 5.14v14.72a1 1 0 001.5.86l11.5-7.36a1 1 0 000-1.72L9.5 4.28a1 1 0 00-1.5.86z" fill="currentColor"/>
    </svg>
  `;

  // Claude logo SVG for branding
  const CLAUDE_LOGO_SVG = `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none"/>
      <path d="M12 6v6l4 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>
  `;

  // Track processed tasks to avoid duplicates
  const processedTasks = new WeakSet();

  /**
   * Get the current task list name
   */
  function getTaskListName() {
    // Try multiple selectors for task list name
    const selectors = [
      '[data-list-name]',
      '.list-title',
      '[role="heading"]',
      'h1',
      '[data-testid="list-title"]'
    ];

    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el) {
        const name = el.textContent?.trim() || el.getAttribute('data-list-name');
        if (name && name !== 'Tasks') {
          return name;
        }
      }
    }

    // Try to get from URL or page title
    const urlMatch = window.location.href.match(/list\/([^/]+)/);
    if (urlMatch) {
      return decodeURIComponent(urlMatch[1]);
    }

    // Fallback to document title
    const title = document.title.replace(' - Google Tasks', '').trim();
    if (title && title !== 'Google Tasks') {
      return title;
    }

    return 'My Tasks';
  }

  /**
   * Create the Claude run button element
   */
  function createClaudeButton(taskElement) {
    const button = document.createElement('button');
    button.className = 'claude-task-runner-btn';
    button.innerHTML = CLAUDE_ICON_SVG;
    button.title = 'Run with Claude Code';
    button.setAttribute('data-claude-runner', 'true');

    // Add click handler
    button.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();

      const taskData = extractTaskData(taskElement);
      handleTaskRun(taskData, button);
    });

    return button;
  }

  /**
   * Extract task data from a task element
   */
  function extractTaskData(taskElement) {
    const data = {
      title: '',
      subtasks: [],
      notes: '',
      taskListName: getTaskListName()
    };

    // Try multiple selectors for Google Tasks (handles different views)
    // Main task title selectors
    const titleSelectors = [
      '[data-text="true"]',
      '.tasks-task-title',
      '[role="treeitem"] [contenteditable="true"]',
      '.task-title',
      '[data-taskid] [contenteditable]'
    ];

    for (const selector of titleSelectors) {
      const titleEl = taskElement.querySelector(selector);
      if (titleEl && titleEl.textContent.trim()) {
        data.title = titleEl.textContent.trim();
        break;
      }
    }

    // If no title found, try the element's text content
    if (!data.title) {
      const textContent = taskElement.textContent.trim();
      // Take first line as title
      data.title = textContent.split('\n')[0].trim();
    }

    // Extract subtasks - look for nested items
    const parentContainer = taskElement.closest('[role="tree"]') || taskElement.parentElement;
    if (parentContainer) {
      const allItems = parentContainer.querySelectorAll('[role="treeitem"]');
      let foundMainTask = false;
      let mainTaskLevel = taskElement.getAttribute('aria-level') || '1';

      for (const item of allItems) {
        if (item === taskElement) {
          foundMainTask = true;
          continue;
        }

        if (foundMainTask) {
          // Check if this is a subtask (level > main task level)
          const level = item.getAttribute('aria-level') || '1';
          if (parseInt(level) > parseInt(mainTaskLevel)) {
            // This is a subtask
            const subtaskText = item.textContent.trim().split('\n')[0];
            if (subtaskText && !item.querySelector('[data-claude-runner]')) {
              data.subtasks.push(subtaskText);
            }
          } else {
            // We've hit another main-level task, stop collecting
            break;
          }
        }
      }
    }

    return data;
  }

  /**
   * Handle the task run action
   */
  async function handleTaskRun(taskData, button) {
    // Visual feedback - loading state
    button.classList.add('claude-btn-loading');
    button.innerHTML = `
      <svg class="claude-spinner" width="16" height="16" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none" stroke-dasharray="60" stroke-linecap="round"/>
      </svg>
    `;

    try {
      // Format the task for Claude Code
      const prompt = formatTaskForClaude(taskData);

      // Send to background script for native messaging
      const response = await chrome.runtime.sendMessage({
        type: 'RUN_TASK',
        task: taskData,
        taskListName: taskData.taskListName,
        prompt: prompt
      });

      if (response.success) {
        if (response.fallback) {
          // Native host not available, copy to clipboard
          await navigator.clipboard.writeText(prompt);
          showNotification('Task copied! Paste in Claude Code to run.', 'success');
        } else {
          // Native host handled it
          showNotification(`Task sent to Claude Code in "${taskData.taskListName}"`, 'success');
        }

        // Success state
        button.classList.remove('claude-btn-loading');
        button.classList.add('claude-btn-success');
        button.innerHTML = `
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        `;
      } else {
        throw new Error(response.error || 'Unknown error');
      }

      // Reset after delay
      setTimeout(() => {
        button.classList.remove('claude-btn-success');
        button.innerHTML = CLAUDE_ICON_SVG;
      }, 2000);

    } catch (error) {
      console.error('Claude Tasks Runner: Error', error);

      // Try clipboard fallback
      try {
        const prompt = formatTaskForClaude(taskData);
        await navigator.clipboard.writeText(prompt);
        showNotification('Task copied! Paste in Claude Code to run.', 'success');

        button.classList.remove('claude-btn-loading');
        button.classList.add('claude-btn-success');
        button.innerHTML = `
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        `;

        setTimeout(() => {
          button.classList.remove('claude-btn-success');
          button.innerHTML = CLAUDE_ICON_SVG;
        }, 2000);

      } catch (clipboardError) {
        showNotification('Failed to run task. Please try again.', 'error');
        button.classList.remove('claude-btn-loading');
        button.innerHTML = CLAUDE_ICON_SVG;
      }
    }
  }

  /**
   * Format task data as a Claude Code prompt
   */
  function formatTaskForClaude(taskData) {
    let prompt = `# Task: ${taskData.title}\n\n`;

    if (taskData.taskListName && taskData.taskListName !== 'My Tasks') {
      prompt += `**Project:** ${taskData.taskListName}\n\n`;
    }

    if (taskData.subtasks.length > 0) {
      prompt += `## Steps:\n`;
      taskData.subtasks.forEach((subtask, index) => {
        prompt += `${index + 1}. ${subtask}\n`;
      });
      prompt += '\n';
    }

    if (taskData.notes) {
      prompt += `## Notes:\n${taskData.notes}\n\n`;
    }

    prompt += `Please complete this task following the steps above. Mark each step as complete when done.`;

    return prompt;
  }

  /**
   * Show a notification toast
   */
  function showNotification(message, type = 'info') {
    // Remove any existing notifications
    const existing = document.querySelector('.claude-notification');
    if (existing) {
      existing.remove();
    }

    const notification = document.createElement('div');
    notification.className = `claude-notification claude-notification-${type}`;
    notification.innerHTML = `
      <span class="claude-notification-icon">${CLAUDE_LOGO_SVG}</span>
      <span class="claude-notification-message">${message}</span>
    `;

    document.body.appendChild(notification);

    // Animate in
    requestAnimationFrame(() => {
      notification.classList.add('claude-notification-show');
    });

    // Remove after delay
    setTimeout(() => {
      notification.classList.remove('claude-notification-show');
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }

  /**
   * Find and process task elements
   */
  function processTaskElements() {
    // Selectors for task items in Google Tasks
    const taskSelectors = [
      '[role="treeitem"][aria-level="1"]',
      '[role="treeitem"]:not([aria-level="2"]):not([aria-level="3"])',
      '.tasks-task',
      '[data-taskid]',
      '.task-item'
    ];

    for (const selector of taskSelectors) {
      const tasks = document.querySelectorAll(selector);

      tasks.forEach(taskElement => {
        // Skip if already processed
        if (processedTasks.has(taskElement)) {
          return;
        }

        // Skip if it's a subtask (level > 1)
        const level = taskElement.getAttribute('aria-level');
        if (level && parseInt(level) > 1) {
          return;
        }

        // Skip if already has our button
        if (taskElement.querySelector('[data-claude-runner]')) {
          return;
        }

        // Find a suitable place to inject the button
        const targetContainer = findButtonContainer(taskElement);
        if (targetContainer) {
          const button = createClaudeButton(taskElement);
          targetContainer.appendChild(button);
          processedTasks.add(taskElement);
        }
      });
    }
  }

  /**
   * Find the best container to inject our button
   */
  function findButtonContainer(taskElement) {
    // Look for existing action buttons container
    const actionContainers = [
      taskElement.querySelector('[role="toolbar"]'),
      taskElement.querySelector('.task-actions'),
      taskElement.querySelector('[data-action-area]')
    ];

    for (const container of actionContainers) {
      if (container) {
        return container;
      }
    }

    // Create our own container if needed
    const wrapper = document.createElement('div');
    wrapper.className = 'claude-btn-wrapper';

    // Try to append to the task element
    taskElement.appendChild(wrapper);
    return wrapper;
  }

  /**
   * Initialize the extension
   */
  function init() {
    console.log('Claude Tasks Runner: Initializing...');

    // Initial processing
    processTaskElements();

    // Watch for DOM changes (Google Tasks loads content dynamically)
    const observer = new MutationObserver((mutations) => {
      let shouldProcess = false;

      for (const mutation of mutations) {
        if (mutation.addedNodes.length > 0) {
          shouldProcess = true;
          break;
        }
      }

      if (shouldProcess) {
        // Debounce processing
        clearTimeout(observer._timeout);
        observer._timeout = setTimeout(processTaskElements, 100);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    console.log('Claude Tasks Runner: Ready!');
  }

  // Wait for DOM to be ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
