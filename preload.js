"use strict";

/**
 * Smartfind — Electron preload bridge (Phase 1).
 * Only exposes a small, explicit surface to the renderer.
 * No direct fs/path/Node access leaks into the page.
 */

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("smartfindAPI", {
  selectFolder: () => ipcRenderer.invoke("smartfind:select-folder"),
  readFiles: (folderPath) => ipcRenderer.invoke("smartfind:read-files", folderPath),
  openFile: (filePath) => ipcRenderer.invoke("smartfind:open-file", filePath),
  extractInvoiceData: (payload) =>
    ipcRenderer.invoke("smartfind:extract-invoice", payload),
});
