/**
 * Claude Tasks Runner - Background Service Worker
 * Handles messaging and cross-tab communication
 */

// Listen for installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('Claude Tasks Runner installed!');

    // Set default settings
    chrome.storage.sync.set({
      autoRun: false,
      showNotifications: true,
      darkMode: false
    });

    // Initialize activity log
    chrome.storage.local.set({
      activities: []
    });
  }
});

// Listen for messages from content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'RUN_TASK') {
    handleTaskRun(message.task, message.prompt, sender.tab);
    sendResponse({ success: true });
  }

  if (message.type === 'GET_SETTINGS') {
    chrome.storage.sync.get({
      autoRun: false,
      showNotifications: true,
      darkMode: false
    }).then(settings => {
      sendResponse(settings);
    });
    return true; // Keep channel open for async response
  }

  return true;
});

/**
 * Handle task run request
 */
async function handleTaskRun(task, prompt, tab) {
  try {
    // Log activity
    const { activities = [] } = await chrome.storage.local.get('activities');

    activities.unshift({
      title: task.title,
      details: `${task.subtasks?.length || 0} steps`,
      timestamp: Date.now(),
      tabId: tab?.id
    });

    // Keep only last 50 activities
    await chrome.storage.local.set({
      activities: activities.slice(0, 50)
    });

    // Check settings for notifications
    const { showNotifications } = await chrome.storage.sync.get({
      showNotifications: true
    });

    if (showNotifications && chrome.notifications) {
      // Show notification (requires notifications permission if we add it)
      try {
        await chrome.notifications.create({
          type: 'basic',
          iconUrl: '../icons/icon128.png',
          title: 'Task Copied',
          message: `"${task.title}" copied to clipboard. Paste in Claude Code to run.`
        });
      } catch (e) {
        // Notifications permission might not be granted
        console.log('Notification not shown:', e.message);
      }
    }

    console.log('Task run initiated:', task.title);

  } catch (error) {
    console.error('Error handling task run:', error);
  }
}

// Handle keyboard shortcuts (if defined in manifest)
chrome.commands?.onCommand?.addListener(async (command) => {
  if (command === 'run-current-task') {
    // Get the active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (tab?.url?.includes('tasks.google.com') || tab?.url?.includes('calendar.google.com')) {
      // Execute script to run the currently selected task
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          // Find the focused/selected task and click its Claude button
          const focusedTask = document.querySelector('[role="treeitem"][tabindex="0"]');
          if (focusedTask) {
            const claudeBtn = focusedTask.querySelector('[data-claude-runner]');
            if (claudeBtn) {
              claudeBtn.click();
            }
          }
        }
      });
    }
  }
});

// Handle tab updates to re-inject content script if needed
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' &&
      (tab.url?.includes('tasks.google.com') || tab.url?.includes('calendar.google.com'))) {
    // Content script should auto-inject based on manifest
    console.log('Google Tasks tab loaded:', tabId);
  }
});
