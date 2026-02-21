/**
 * Claude Tasks Runner - Popup Script
 */

document.addEventListener('DOMContentLoaded', async () => {
  // Elements
  const statusIndicator = document.getElementById('statusIndicator');
  const statusDot = statusIndicator.querySelector('.status-dot');
  const statusText = statusIndicator.querySelector('.status-text');
  const runAllBtn = document.getElementById('runAllBtn');
  const refreshBtn = document.getElementById('refreshBtn');
  const totalTasksEl = document.getElementById('totalTasks');
  const withSubtasksEl = document.getElementById('withSubtasks');
  const activityList = document.getElementById('activityList');
  const settingsLink = document.getElementById('settingsLink');
  const settingsModal = document.getElementById('settingsModal');
  const closeSettings = document.getElementById('closeSettings');
  const saveSettings = document.getElementById('saveSettings');

  // Settings elements
  const autoRunCheckbox = document.getElementById('autoRun');
  const showNotificationsCheckbox = document.getElementById('showNotifications');
  const darkModeCheckbox = document.getElementById('darkMode');

  // Initialize
  await init();

  /**
   * Initialize the popup
   */
  async function init() {
    // Load settings
    await loadSettings();

    // Check if we're on Google Tasks
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const isGoogleTasks = tab?.url?.includes('tasks.google.com') || tab?.url?.includes('calendar.google.com');

    if (isGoogleTasks) {
      updateStatus('connected', 'Connected to Google Tasks');
      await fetchTaskStats();
    } else {
      updateStatus('error', 'Not on Google Tasks page');
      runAllBtn.disabled = true;
      refreshBtn.disabled = true;
    }

    // Load activity history
    await loadActivityHistory();
  }

  /**
   * Update connection status
   */
  function updateStatus(status, message) {
    statusDot.className = 'status-dot ' + status;
    statusText.textContent = message;
  }

  /**
   * Fetch task statistics from the page
   */
  async function fetchTaskStats() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          // Count tasks on the page
          const taskSelectors = [
            '[role="treeitem"][aria-level="1"]',
            '[role="treeitem"]:not([aria-level="2"])',
            '.tasks-task',
            '[data-taskid]'
          ];

          let totalTasks = 0;
          let tasksWithSubtasks = 0;

          for (const selector of taskSelectors) {
            const tasks = document.querySelectorAll(selector);
            if (tasks.length > 0) {
              totalTasks = tasks.length;

              // Count tasks with subtasks
              tasks.forEach(task => {
                const level = task.getAttribute('aria-level');
                if (!level || parseInt(level) === 1) {
                  // Check for nested subtasks
                  const parent = task.closest('[role="tree"]');
                  if (parent) {
                    const subtasks = parent.querySelectorAll('[aria-level="2"]');
                    if (subtasks.length > 0) {
                      tasksWithSubtasks++;
                    }
                  }
                }
              });

              break;
            }
          }

          return { totalTasks, tasksWithSubtasks };
        }
      });

      const stats = results[0]?.result || { totalTasks: 0, tasksWithSubtasks: 0 };
      totalTasksEl.textContent = stats.totalTasks;
      withSubtasksEl.textContent = stats.tasksWithSubtasks;

    } catch (error) {
      console.error('Error fetching task stats:', error);
      totalTasksEl.textContent = '?';
      withSubtasksEl.textContent = '?';
    }
  }

  /**
   * Load activity history from storage
   */
  async function loadActivityHistory() {
    try {
      const { activities = [] } = await chrome.storage.local.get('activities');

      if (activities.length === 0) {
        activityList.innerHTML = `
          <div class="activity-empty">
            <p>No recent activity</p>
          </div>
        `;
        return;
      }

      activityList.innerHTML = activities.slice(0, 5).map(activity => `
        <div class="activity-item">
          <div class="activity-icon">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div class="activity-content">
            <div class="activity-title">${escapeHtml(activity.title)}</div>
            <div class="activity-time">${formatTime(activity.timestamp)}</div>
          </div>
        </div>
      `).join('');

    } catch (error) {
      console.error('Error loading activity:', error);
    }
  }

  /**
   * Load settings from storage
   */
  async function loadSettings() {
    try {
      const settings = await chrome.storage.sync.get({
        autoRun: false,
        showNotifications: true,
        darkMode: false
      });

      autoRunCheckbox.checked = settings.autoRun;
      showNotificationsCheckbox.checked = settings.showNotifications;
      darkModeCheckbox.checked = settings.darkMode;

      if (settings.darkMode) {
        document.body.classList.add('dark-mode');
      }
    } catch (error) {
      console.error('Error loading settings:', error);
    }
  }

  /**
   * Save settings to storage
   */
  async function saveSettingsToStorage() {
    try {
      await chrome.storage.sync.set({
        autoRun: autoRunCheckbox.checked,
        showNotifications: showNotificationsCheckbox.checked,
        darkMode: darkModeCheckbox.checked
      });

      // Apply dark mode immediately
      if (darkModeCheckbox.checked) {
        document.body.classList.add('dark-mode');
      } else {
        document.body.classList.remove('dark-mode');
      }

      settingsModal.classList.remove('active');
    } catch (error) {
      console.error('Error saving settings:', error);
    }
  }

  /**
   * Run all tasks
   */
  async function runAllTasks() {
    try {
      runAllBtn.disabled = true;
      runAllBtn.innerHTML = `
        <svg class="spinner" width="16" height="16" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2" fill="none" stroke-dasharray="60" stroke-linecap="round"/>
        </svg>
        Running...
      `;

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          // Collect all tasks
          const tasks = [];
          const taskElements = document.querySelectorAll('[role="treeitem"][aria-level="1"]');

          taskElements.forEach(el => {
            const title = el.textContent.trim().split('\n')[0];
            if (title) {
              tasks.push({ title, subtasks: [] });
            }
          });

          return tasks;
        }
      });

      const tasks = results[0]?.result || [];

      if (tasks.length > 0) {
        // Format all tasks for Claude Code
        let prompt = '# Tasks to Complete\n\n';
        tasks.forEach((task, index) => {
          prompt += `## ${index + 1}. ${task.title}\n`;
          if (task.subtasks.length > 0) {
            prompt += 'Steps:\n';
            task.subtasks.forEach((sub, i) => {
              prompt += `  ${i + 1}. ${sub}\n`;
            });
          }
          prompt += '\n';
        });
        prompt += '\nPlease complete these tasks in order.';

        // Copy to clipboard
        await navigator.clipboard.writeText(prompt);

        // Add to activity
        await addActivity('Copied all tasks', tasks.length + ' tasks');

        // Show success
        runAllBtn.innerHTML = `
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          Copied!
        `;

        setTimeout(() => {
          runAllBtn.disabled = false;
          runAllBtn.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M8 5.14v14.72a1 1 0 001.5.86l11.5-7.36a1 1 0 000-1.72L9.5 4.28a1 1 0 00-1.5.86z" fill="currentColor"/>
            </svg>
            Run All Tasks
          `;
        }, 2000);
      }

    } catch (error) {
      console.error('Error running all tasks:', error);
      runAllBtn.disabled = false;
      runAllBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
          <path d="M8 5.14v14.72a1 1 0 001.5.86l11.5-7.36a1 1 0 000-1.72L9.5 4.28a1 1 0 00-1.5.86z" fill="currentColor"/>
        </svg>
        Run All Tasks
      `;
    }
  }

  /**
   * Add activity to history
   */
  async function addActivity(title, details) {
    try {
      const { activities = [] } = await chrome.storage.local.get('activities');

      activities.unshift({
        title,
        details,
        timestamp: Date.now()
      });

      // Keep only last 20 activities
      await chrome.storage.local.set({
        activities: activities.slice(0, 20)
      });

      await loadActivityHistory();
    } catch (error) {
      console.error('Error adding activity:', error);
    }
  }

  /**
   * Escape HTML special characters
   */
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  /**
   * Format timestamp to relative time
   */
  function formatTime(timestamp) {
    const diff = Date.now() - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
  }

  // Event Listeners
  runAllBtn.addEventListener('click', runAllTasks);

  refreshBtn.addEventListener('click', async () => {
    refreshBtn.disabled = true;
    await fetchTaskStats();
    await loadActivityHistory();
    refreshBtn.disabled = false;
  });

  settingsLink.addEventListener('click', (e) => {
    e.preventDefault();
    settingsModal.classList.add('active');
  });

  closeSettings.addEventListener('click', () => {
    settingsModal.classList.remove('active');
  });

  saveSettings.addEventListener('click', saveSettingsToStorage);

  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) {
      settingsModal.classList.remove('active');
    }
  });

  // Listen for messages from content script
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'TASK_RUN') {
      addActivity(message.task.title, message.task.subtasks.length + ' steps');
      loadActivityHistory();
    }
  });
});
