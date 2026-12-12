const path = require('node:path');
const {
  app,
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  ipcMain,
  powerMonitor,
  screen
} = require('electron');

const { INTERVAL_PRESETS_MINUTES, SettingsStore } = require('./settings');
const { TimerEngine } = require('./timerEngine');
const { getAppIcon, getTrayIcon } = require('./icons');

let mainWindow = null;
let breakWindows = [];
let tray = null;
let settingsStore = null;
let timerEngine = null;
let tickInterval = null;
let isQuitting = false;
let lastTrayMenuKey = '';
let lastTrayStatus = '';

function formatDuration(totalSeconds) {
  const secs = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getPreloadPath() {
  return path.join(__dirname, '..', 'preload', 'preload.js');
}

function broadcast(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
  for (const win of breakWindows) {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }
}

function applyLoginItemSettings(enabled) {
  if (!app.isPackaged) {
    return;
  }
  try {
    app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
  } catch {
    // Ignore OS-specific login item errors in restricted environments
  }
}

function createMainWindow(settings) {
  mainWindow = new BrowserWindow({
    width: 820,
    height: 670,
    minWidth: 700,
    minHeight: 580,
    show: !settings.startMinimizedToTray,
    title: 'EyeRest — 20-20-20 Reminder',
    icon: getAppIcon(),
    backgroundColor: settings.theme === 'light' ? '#f3f7f6' : '#0b141a',
    autoHideMenuBar: true,
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.on('close', (event) => {
    const currentSettings = settingsStore.get();
    if (!isQuitting && currentSettings.minimizeToTrayOnClose) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow(settingsStore.get());
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

function closeBreakWindows() {
  const existing = breakWindows;
  breakWindows = [];
  for (const win of existing) {
    if (win && !win.isDestroyed()) {
      win.destroy();
    }
  }
}

function openBreakWindows() {
  closeBreakWindows();

  const settings = settingsStore.get();
  const cursorPoint = screen.getCursorScreenPoint();
  const activeDisplay = screen.getDisplayNearestPoint(cursorPoint);

  if (settings.popupStyle === 'fullscreen') {
    const displays = settings.fullscreenAllDisplays
      ? screen.getAllDisplays()
      : [activeDisplay];

    for (const display of displays) {
      const { x, y, width, height } = display.bounds;
      const win = new BrowserWindow({
        x,
        y,
        width,
        height,
        frame: false,
        transparent: false,
        backgroundColor: '#071117',
        opacity: 0.96,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        focusable: true,
        show: false,
        webPreferences: {
          preload: getPreloadPath(),
          contextIsolation: true,
          nodeIntegration: false
        }
      });

      win.setAlwaysOnTop(true, 'screen-saver');
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      win.loadFile(path.join(__dirname, '..', 'renderer', 'break.html'), {
        query: { mode: 'fullscreen' }
      });
      win.once('ready-to-show', () => {
        if (!win.isDestroyed()) {
          win.show();
          if (display.id === activeDisplay.id) {
            win.focus();
          }
        }
      });
      breakWindows.push(win);
    }
  } else {
    const winWidth = 500;
    const winHeight = 430;
    const { x, y, width, height } = activeDisplay.workArea;
    const posX = Math.round(x + (width - winWidth) / 2);
    const posY = Math.round(y + (height - winHeight) / 2);

    const win = new BrowserWindow({
      x: posX,
      y: posY,
      width: winWidth,
      height: winHeight,
      frame: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      backgroundColor: '#0d1a22',
      icon: getAppIcon(),
      show: false,
      webPreferences: {
        preload: getPreloadPath(),
        contextIsolation: true,
        nodeIntegration: false
      }
    });

    win.setAlwaysOnTop(true, 'screen-saver');
    win.loadFile(path.join(__dirname, '..', 'renderer', 'break.html'), {
      query: { mode: 'floating' }
    });
    win.once('ready-to-show', () => {
      if (!win.isDestroyed()) {
        win.show();
        win.focus();
      }
    });
    breakWindows.push(win);
  }
}

function updateTray(state, forceMenuRefresh = false) {
  if (!tray) return;

  const settings = settingsStore.get();
  if (state.status !== lastTrayStatus) {
    lastTrayStatus = state.status;
    tray.setImage(getTrayIcon(state.status));
  }

  let tooltip = 'EyeRest';
  if (state.status === 'on_break') {
    tooltip = `EyeRest — Look away (${state.remainingBreakSeconds}s left)`;
  } else if (state.status === 'paused') {
    tooltip = 'EyeRest — Timer paused';
  } else if (state.status === 'idle_paused') {
    tooltip = 'EyeRest — Auto-paused (idle)';
  } else {
    const prefix = state.isSnoozed ? 'Snoozed' : 'Next break in';
    tooltip = `EyeRest — ${prefix} ${formatDuration(state.remainingWorkSeconds)}`;
  }
  tray.setToolTip(tooltip);

  const menuKey = `${state.status}|${state.isSnoozed}|${settings.intervalMinutes}`;
  if (!forceMenuRefresh && menuKey === lastTrayMenuKey) {
    return;
  }
  lastTrayMenuKey = menuKey;

  const statusLabel =
    state.status === 'on_break'
      ? 'Status: Taking a break'
      : state.status === 'paused'
        ? 'Status: Paused'
        : state.status === 'idle_paused'
          ? 'Status: Auto-paused (idle)'
          : state.isSnoozed
            ? `Status: Snoozed (${settings.snoozeMinutes}m)`
            : `Status: Active (${settings.intervalMinutes}m rule)`;

  const isPaused = state.status === 'paused' || state.status === 'idle_paused';

  const contextMenu = Menu.buildFromTemplate([
    { label: statusLabel, enabled: false },
    { type: 'separator' },
    { label: 'Open Settings & Dashboard', click: () => showMainWindow() },
    {
      label: 'Take Break Now',
      enabled: state.status !== 'on_break',
      click: () => timerEngine.triggerBreakNow()
    },
    {
      label: isPaused ? 'Resume Timer' : 'Pause Timer',
      enabled: state.status !== 'on_break',
      click: () => timerEngine.togglePause()
    },
    {
      label: 'Reset Timer',
      enabled: state.status !== 'on_break',
      click: () => timerEngine.reset()
    },
    { type: 'separator' },
    {
      label: 'Quick Interval',
      submenu: INTERVAL_PRESETS_MINUTES.map((mins) => ({
        label: mins === 20 ? '20 min (20-20-20)' : `${mins} min`,
        type: 'radio',
        checked: settings.intervalMinutes === mins,
        click: () => applySettingsUpdate({ intervalMinutes: mins })
      }))
    },
    { type: 'separator' },
    {
      label: 'Quit EyeRest',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);
}

function createTray(initialState) {
  tray = new Tray(getTrayIcon(initialState.status));
  tray.on('click', () => {
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      showMainWindow();
    }
  });
  updateTray(initialState, true);
}

function applySettingsUpdate(partial) {
  const prev = settingsStore.get();
  const next = settingsStore.update(partial);

  if (prev.launchAtStartup !== next.launchAtStartup) {
    applyLoginItemSettings(next.launchAtStartup);
  }

  timerEngine.updateSettings(next, {
    resetWorkTimer: prev.intervalMinutes !== next.intervalMinutes
  });

  broadcast('settings:changed', next);
  updateTray(timerEngine.getState(), true);
  return next;
}

function setupIpc() {
  ipcMain.handle('app:get-bootstrap', () => ({
    settings: settingsStore.get(),
    state: timerEngine.getState()
  }));

  ipcMain.handle('settings:update', (_event, partial) => applySettingsUpdate(partial));

  ipcMain.handle('timer:toggle-pause', () => {
    timerEngine.togglePause();
    return timerEngine.getState();
  });

  ipcMain.handle('timer:reset', () => {
    timerEngine.reset();
    return timerEngine.getState();
  });

  ipcMain.handle('timer:break-now', () => {
    timerEngine.triggerBreakNow();
    return timerEngine.getState();
  });

  ipcMain.handle('break:snooze', (_event, minutes) => {
    const ok = timerEngine.snooze(minutes);
    return { ok, state: timerEngine.getState() };
  });

  ipcMain.handle('break:skip', () => {
    const ok = timerEngine.skipBreak();
    return { ok, state: timerEngine.getState() };
  });

  ipcMain.handle('window:hide-to-tray', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.hide();
    }
  });

  ipcMain.handle('app:quit', () => {
    isQuitting = true;
    app.quit();
  });
}

function wireEngineEvents() {
  timerEngine.on('state', (state) => {
    broadcast('timer:state', state);
    updateTray(state);
  });

  timerEngine.on('break:warning', (state) => {
    if (Notification.isSupported()) {
      const note = new Notification({
        title: 'EyeRest — Break in 15 seconds',
        body: `Get ready to look 20 feet away for ${state.totalBreakSeconds} seconds.`,
        silent: true
      });
      note.show();
    }
  });

  timerEngine.on('break:start', () => {
    openBreakWindows();
    if (settingsStore.get().soundEnabled) {
      broadcast('sound:play', { type: 'start' });
    }
  });

  timerEngine.on('break:end', ({ outcome }) => {
    closeBreakWindows();
    if (outcome === 'completed' || outcome === 'skipped') {
      const updated = settingsStore.recordBreakOutcome(outcome);
      broadcast('settings:changed', updated);
    }
    if (outcome === 'completed' && settingsStore.get().soundEnabled) {
      broadcast('sound:play', { type: 'end' });
    }
  });
}

const isSmokeTest = process.argv.includes('--smoke-test');
const gotSingleInstanceLock = isSmokeTest ? true : app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('com.eyerest.reminder');

    const settingsPath = isSmokeTest
      ? path.join(app.getPath('temp'), `eyerest-smoke-${Date.now()}.json`)
      : path.join(app.getPath('userData'), 'settings.json');
    settingsStore = new SettingsStore(settingsPath);
    const initialSettings = settingsStore.load();
    applyLoginItemSettings(initialSettings.launchAtStartup);

    timerEngine = new TimerEngine(initialSettings);
    wireEngineEvents();
    setupIpc();

    createMainWindow(initialSettings);
    createTray(timerEngine.getState());

    if (isSmokeTest) {
      mainWindow.webContents.once('did-finish-load', () => {
        timerEngine.triggerBreakNow();
        setTimeout(() => {
          closeBreakWindows();
          isQuitting = true;
          app.quit();
        }, 600);
      });
      return;
    }

    tickInterval = setInterval(() => {
      try {
        const idleSeconds = powerMonitor.getSystemIdleTime();
        timerEngine.handleSystemIdle(idleSeconds);
      } catch {
        // Ignore if idle check is unavailable
      }
      timerEngine.tick();
    }, 1000);
  });

  app.on('window-all-closed', () => {
    // Keep app running in system tray on Windows/Linux unless user explicitly quits
    if (isQuitting) {
      app.quit();
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (tickInterval) {
      clearInterval(tickInterval);
      tickInterval = null;
    }
    closeBreakWindows();
    if (tray) {
      tray.destroy();
      tray = null;
    }
  });
}
