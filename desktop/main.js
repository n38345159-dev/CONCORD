// Concord desktop app: opens the Concord website in its own window.
// If the internet is down it falls back to the copy of Concord bundled inside the app.
const { app, BrowserWindow, shell, dialog, session, desktopCapturer } = require('electron');
const path = require('path');

const SITE = 'https://n38345159-dev.github.io/CONCORD/';
const LOCAL = path.join(__dirname, 'concord.html');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 420, minHeight: 520,
    backgroundColor: '#1e1f22', autoHideMenuBar: true, title: 'Concord',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });

  win.loadURL(SITE);
  win.webContents.on('did-fail-load', (_e, code, _desc, url, isMain) => {
    if (isMain && code !== -3 && !String(url).startsWith('file:')) win.loadFile(LOCAL);
  });

  // links to other websites open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(SITE) && !url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); }
  });

  // the page asks "are you sure?" before closing: show that as a real dialog
  win.webContents.on('will-prevent-unload', e => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question', buttons: ['Close', 'Stay'], defaultId: 0, cancelId: 1,
      title: 'Close Concord?', message: 'Are you sure you want to close Concord?', detail: 'Unsaved items may be lost.'
    });
    if (choice === 0) e.preventDefault();
  });
}

app.whenReady().then(() => {
  // allow the microphone for voice calls, nothing else special
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(['media', 'notifications', 'clipboard-sanitized-write'].includes(perm)));
  // screen share in voice calls: let the person pick a screen or window
  session.defaultSession.setDisplayMediaRequestHandler(async (req, cb) => {
    try {
      const sources = (await desktopCapturer.getSources({ types: ['screen', 'window'] })).filter(s => s.name).slice(0, 9);
      if (!sources.length) return cb({});
      const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
      const labels = sources.map(s => (s.id.startsWith('screen') ? '🖥️ ' : '🪟 ') + s.name.slice(0, 40));
      const { response } = await dialog.showMessageBox(win, { type: 'question', title: 'Share your screen', message: 'What do you want to share?', buttons: [...labels, 'Cancel'], cancelId: labels.length, defaultId: 0, noLink: true });
      cb(response < sources.length ? { video: sources[response] } : {});
    } catch (e) { cb({}); }
  }, { useSystemPicker: true });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
