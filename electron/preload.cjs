const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("lyjyDesktop", {
  isDesktop: true,
  version: process.versions.electron,
});
