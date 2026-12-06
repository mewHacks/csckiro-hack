// The only bridge between Mochi's windows and the main process. Renderers get window.mochi and nothing else.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("mochi", {
  toggle: () => ipcRenderer.send("toggle"), // show/hide the chat panel
  show: () => ipcRenderer.send("show"),
  hide: () => ipcRenderer.send("hide"),
  mood: (m) => ipcRenderer.send("mood", m), // "idle" | "working" | "excited"; forwarded to the mascot window
  onMood: (fn) => ipcRenderer.on("mood", (_e, m) => fn(m)),
  dragStart: (offsetX, offsetY) => ipcRenderer.send("drag-start", offsetX, offsetY), // cursor offset inside the mascot window
  dragEnd: () => ipcRenderer.send("drag-end"),
  menu: () => ipcRenderer.send("menu"), // right-click menu on the mascot
  openDashboard: () => ipcRenderer.send("open-dashboard"),
  shortcut: process.platform === "darwin" ? "⌘⇧Space" : "Ctrl+Shift+Space",
});
