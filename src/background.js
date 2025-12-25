/**
 * Claude Tasks Runner - Background Service Worker
 * Handles native messaging with Claude Code and cross-tab communication
 */

const NATIVE_HOST_NAME = 'com.anthropic.claude_tasks';

// Connection state
let nativePort = null;
let connectionAttempts = 0;
const MAX_CONNECTION_ATTEMPTS = 3;

/**
 * Connect to the native messaging host
 */
function connectToNativeHost() {
  try {
    nativePort = chrome.runtime.connectNative(NATIVE_HOST_NAME);

    nativePort.onMessage.addListener((message) => {
      console.log('Native host response:', message);
      handleNativeResponse(message);
    });

    nativePort.onDisconnect.addListener(() => {
      const error = chrome.runtime.lastError;
      console.log('Native host disconnected:', error?.message || 'Unknown reason');
      nativePort = null;

      // Reset connection attempts after successful connection
      connectionAttempts = 0;
    });

    console.log('Connected to native host');
    return true;

  } catch (error) {
    console.error('Failed to connect to native host:', error);
    nativePort = null;
    return false;
  }
}

/**
 * Send message to native host
 */
async function sendToNativeHost(message) {
  // Try to connect if not connected
  if (!nativePort) {
    if (connectionAttempts >= MAX_CONNECTION_ATTEMPTS) {
      return {
        success: false,
        error: 'Native host not available. Please run the installation script.',
        fallback: true
      };
    }

    connectionAttempts++;
    const connected = connectToNativeHost();

    if (!connected) {
      return {
        success: false,
        error: 'Could not connect to native host',
        fallback: true
      };
    }
  }

  return new Promise((resolve) => {
    // Set up one-time listener for response
    const responseHandler = (response) => {
      nativePort.onMessage.removeListener(responseHandler);
      resolve(response);
    };

    nativePort.onMessage.addListener(responseHandler);

    // Send the message
    try {
      nativePort.postMessage(message);
    } catch (error) {
      nativePort.onMessage.removeListener(responseHandler);
      resolve({
        success: false,
        error: error.message,
        fallback: true
      });
    }

    // Timeout after 10 seconds
    setTimeout(() => {
      nativePort.onMessage.removeListener(responseHandler);
      resolve({
        success: false,
        error: 'Native host timeout',
        fallback: true
      });
    }, 10000);
  });
}

/**
 * Handle response from native host
 */
function handleNativeResponse(message) {
  // Broadcast to popup if open
  chrome.runtime.sendMessage({
    type: 'NATIVE_RESPONSE',
    data: message
  }).catch(() => {
    // Popup might not be open, ignore
  });
}

/**
 * Check if native host is available
 */
async function checkNativeHost() {
  const response = await sendToNativeHost({ action: 'ping' });
  return response.success === true;
}

// Listen for installation
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('Claude Tasks Runner installed!');

    // Set default settings
    chrome.storage.sync.set({
      autoRun: false,
      showNotifications: true,
      darkMode: false,
      useNativeHost: true,  // Try native host by default
      runMode: 'interactive'  // 'interactive' or 'headless'
    });

    // Initialize activity log
    chrome.storage.local.set({
      activities: []
    });
  }
});

// Listen for messages from content scripts and popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Handle async responses
  handleMessage(message, sender).then(sendResponse);
  return true; // Keep channel open for async response
});

/**
 * Main message handler
 */
async function handleMessage(message, sender) {
  const { type } = message;

  switch (type) {
    case 'RUN_TASK':
      return handleRunTask(message, sender);

    case 'RUN_ALL_TASKS':
      return handleRunAllTasks(message);

    case 'CHECK_NATIVE_HOST':
      return { available: await checkNativeHost() };

    case 'GET_SETTINGS':
      return chrome.storage.sync.get({
        autoRun: false,
        showNotifications: true,
        darkMode: false,
        useNativeHost: true,
        runMode: 'interactive'
      });

    case 'GET_WORKSPACE':
      return sendToNativeHost({ action: 'get_workspace' });

    case 'LIST_PROJECTS':
      return sendToNativeHost({ action: 'list_projects' });

    default:
      return { success: false, error: 'Unknown message type' };
  }
}

/**
 * Handle running a single task
 */
async function handleRunTask(message, sender) {
  const { task, prompt, taskListName = 'My Tasks' } = message;

  // Get settings
  const settings = await chrome.storage.sync.get({
    useNativeHost: true,
    runMode: 'interactive',
    showNotifications: true
  });

  // Log activity
  await logActivity(task.title, task.subtasks?.length || 0, sender?.tab?.id);

  // Try native host first if enabled
  if (settings.useNativeHost) {
    const result = await sendToNativeHost({
      action: 'run_task',
      task: task,
      taskListName: taskListName,
      mode: settings.runMode
    });

    if (result.success) {
      // Show notification
      if (settings.showNotifications) {
        showNotification(
          'Task Started',
          `"${task.title}" is running in Claude Code`
        );
      }
      return result;
    }

    // If native host failed but not because it's unavailable, return error
    if (!result.fallback) {
      return result;
    }
  }

  // Fallback: Copy to clipboard
  return {
    success: true,
    fallback: true,
    message: 'Task copied to clipboard. Paste in Claude Code to run.',
    prompt: prompt
  };
}

/**
 * Handle running all tasks
 */
async function handleRunAllTasks(message) {
  const { tasks, taskListName = 'My Tasks' } = message;

  const settings = await chrome.storage.sync.get({
    useNativeHost: true,
    runMode: 'interactive'
  });

  if (settings.useNativeHost) {
    const result = await sendToNativeHost({
      action: 'run_all_tasks',
      tasks: tasks,
      taskListName: taskListName,
      mode: settings.runMode
    });

    if (result.success || !result.fallback) {
      return result;
    }
  }

  // Fallback
  return {
    success: true,
    fallback: true,
    message: 'Tasks copied to clipboard'
  };
}

/**
 * Log activity to storage
 */
async function logActivity(title, subtaskCount, tabId) {
  try {
    const { activities = [] } = await chrome.storage.local.get('activities');

    activities.unshift({
      title,
      details: `${subtaskCount} steps`,
      timestamp: Date.now(),
      tabId
    });

    // Keep only last 50 activities
    await chrome.storage.local.set({
      activities: activities.slice(0, 50)
    });
  } catch (error) {
    console.error('Error logging activity:', error);
  }
}

/**
 * Show a notification
 */
function showNotification(title, message) {
  // Chrome notifications API
  if (chrome.notifications) {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: '../icons/icon128.png',
      title: title,
      message: message
    }).catch(() => {
      // Notifications permission might not be granted
    });
  }
}

// Handle keyboard shortcuts
chrome.commands?.onCommand?.addListener(async (command) => {
  if (command === 'run-current-task') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (tab?.url?.includes('tasks.google.com') || tab?.url?.includes('calendar.google.com')) {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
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

// Handle tab updates
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' &&
      (tab.url?.includes('tasks.google.com') || tab.url?.includes('calendar.google.com'))) {
    console.log('Google Tasks tab loaded:', tabId);
  }
});

// Try to connect to native host on startup
connectToNativeHost();
