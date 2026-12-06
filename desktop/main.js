// Mochi's main process: a floating mascot window, a chat panel, a tray icon and a global shortcut.
const { app, BrowserWindow, Menu, Tray, globalShortcut, ipcMain, nativeImage, nativeTheme, screen, shell } = require("electron");
const path = require("node:path");

// ponytail: shares the web app's mascot files; copy into desktop/ when packaging
const ASSETS = path.join(__dirname, "..", "public");
const PRELOAD = path.join(__dirname, "preload.js");
const DASHBOARD_URL = process.env.TOOLPRINT_URL || "http://localhost:3000/dashboard";
const SHORTCUT = "CommandOrControl+Shift+Space";
const MASCOT_SIZE = 128;
const PANEL = { width: 380, height: 580 };
const GAP = 8;
const MOODS = new Set(["idle", "working", "excited"]);

let mascot, panel, tray, menu, dragTimer;

if (!app.requestSingleInstanceLock()) app.quit();

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

function createMascot() {
  const { workArea } = screen.getPrimaryDisplay();
  mascot = new BrowserWindow({
    width: MASCOT_SIZE,
    height: MASCOT_SIZE,
    x: workArea.x + workArea.width - MASCOT_SIZE - 24,
    y: workArea.y + workArea.height - MASCOT_SIZE - 24,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    resizable: false,
    skipTaskbar: true,
    fullscreenable: false,
    webPreferences: { preload: PRELOAD },
  });
  mascot.setAlwaysOnTop(true, "floating");
  mascot.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mascot.loadFile(path.join(__dirname, "src", "mascot.html"));
  mascot.on("move", () => {
    if (panel?.isVisible()) placePanel();
  });
}

function createPanel() {
  panel = new BrowserWindow({
    ...PANEL,
    show: false,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    fullscreenable: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#1b1724" : "#fbf9fe",
    webPreferences: { preload: PRELOAD },
  });
  panel.loadFile(path.join(__dirname, "src", "panel.html"));
}

// Above the mascot, right-aligned with it; below if there's no room above. Kept on screen.
function placePanel() {
  const m = mascot.getBounds();
  const { workArea: w } = screen.getDisplayMatching(m);
  let y = m.y - PANEL.height - GAP;
  if (y < w.y) y = m.y + m.height + GAP;
  const x = clamp(m.x + m.width - PANEL.width, w.x + GAP, w.x + w.width - PANEL.width - GAP);
  y = clamp(y, w.y + GAP, w.y + w.height - PANEL.height - GAP);
  panel.setPosition(Math.round(x), Math.round(y));
}

function show() {
  placePanel();
  panel.show();
  panel.focus();
}
const hide = () => panel.hide();
const toggle = () => (panel.isVisible() ? hide() : show());

function createTray() {
  const icon = nativeImage.createFromPath(path.join(ASSETS, "mascot.png")).resize({ width: 18, height: 18 });
  tray = new Tray(icon);
  tray.setToolTip("Mochi");
  menu = Menu.buildFromTemplate([
    { label: "Show or hide Mochi", accelerator: SHORTCUT, click: toggle },
    { label: "Open web dashboard", click: () => shell.openExternal(DASHBOARD_URL) },
    { type: "separator" },
    { label: "Quit Mochi", role: "quit" },
  ]);
  tray.setContextMenu(menu);
  tray.on("click", toggle); // Windows: left-click toggles; macOS opens the menu
}

ipcMain.on("toggle", toggle);
ipcMain.on("show", show);
ipcMain.on("hide", hide);
ipcMain.on("mood", (_e, m) => {
  if (MOODS.has(m)) mascot.webContents.send("mood", m);
});
ipcMain.on("drag-start", (_e, ox, oy) => {
  if (!Number.isFinite(ox) || !Number.isFinite(oy)) return;
  clearInterval(dragTimer);
  dragTimer = setInterval(() => {
    const c = screen.getCursorScreenPoint();
    mascot.setPosition(Math.round(c.x - ox), Math.round(c.y - oy));
  }, 16);
});
ipcMain.on("drag-end", () => clearInterval(dragTimer));
ipcMain.on("menu", () => menu.popup({ window: mascot }));
ipcMain.on("open-dashboard", () => shell.openExternal(DASHBOARD_URL)); // fixed URL only, never renderer-supplied

app.whenReady().then(() => {
  if (process.platform === "darwin") app.dock.hide();
  createMascot();
  createPanel();
  createTray();
  globalShortcut.register(SHORTCUT, toggle);
});

app.on("second-instance", show);
app.on("will-quit", () => globalShortcut.unregisterAll());
