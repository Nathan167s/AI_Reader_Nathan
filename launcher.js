import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const RUNTIME_DIR = path.join(ROOT, 'runtime');
const LOG_FILE = path.join(RUNTIME_DIR, 'launcher.log');
const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const noOpen = process.argv.includes('--no-open');
const WAIT_MS = 90_000;
const WAIT_INTERVAL_MS = 300;

fs.mkdirSync(RUNTIME_DIR, { recursive: true });

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}\n`;
  try {
    fs.appendFileSync(LOG_FILE, line, 'utf8');
  } catch {
    // Logging must never prevent startup.
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function deviceMismatch() {
  try {
    const deviceFile = path.join(ROOT, 'data', '.device');
    const installedFile = path.join(RUNTIME_DIR, 'installed.json');
    if (!fs.existsSync(deviceFile) || !fs.existsSync(installedFile)) return false;
    const device = fs.readFileSync(deviceFile, 'utf8').trim();
    const installed = JSON.parse(fs.readFileSync(installedFile, 'utf8'));
    if (!device || !installed?.machineId) return false;
    return device !== String(installed.machineId).trim();
  } catch {
    return false;
  }
}

async function isRunning() {
  try {
    const response = await fetch(`${BASE_URL}/api/health`, {
      signal: AbortSignal.timeout(1500),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function spawnDetached(command, args) {
  return new Promise((resolve) => {
    try {
      const child = spawn(command, args, {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.once('error', (error) => {
        log(`browser command failed: ${command} :: ${error.message}`);
        resolve(false);
      });
      child.once('spawn', () => {
        child.unref();
        resolve(true);
      });
    } catch (error) {
      log(`browser command threw: ${command} :: ${error.message}`);
      resolve(false);
    }
  });
}

function edgePath() {
  const roots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean);
  return roots
    .map((root) => path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
    .find((file) => fs.existsSync(file));
}

function chromePath() {
  const roots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
  return roots
    .map((root) => path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    .find((file) => fs.existsSync(file));
}

function focusBrowser() {
  const script = path.join(ROOT, 'focus-browser.ps1');
  if (!fs.existsSync(script)) return;
  spawnDetached('powershell.exe', [
    '-NoProfile',
    '-WindowStyle',
    'Hidden',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    script,
  ]);
}

async function openBrowser() {
  if (noOpen) return false;

  const methods = [];
  const opener = path.join(ROOT, 'open-browser.ps1');
  if (fs.existsSync(opener)) {
    methods.push([
      'powershell.exe',
      ['-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', opener],
    ]);
  }
  methods.push(['explorer.exe', [BASE_URL]]);
  const edge = edgePath();
  if (edge) {
    methods.push(['cmd.exe', ['/c', `start "" "${edge}" "${BASE_URL}"`]]);
  }
  const chrome = chromePath();
  if (chrome) {
    methods.push(['cmd.exe', ['/c', `start "" "${chrome}" "${BASE_URL}"`]]);
  }
  methods.push(
    ['cmd.exe', ['/c', 'start', '', BASE_URL]],
    ['rundll32.exe', ['url.dll,FileProtocolHandler', BASE_URL]],
  );

  for (const [command, args] of methods) {
    log(`trying browser: ${command}`);
    if (await spawnDetached(command, args)) {
      log(`browser opened via ${command}`);
      focusBrowser();
      return true;
    }
  }
  log('all browser launch methods failed');
  return false;
}

function showError(message) {
  log(`ERROR: ${message}`);
  console.error(message);
  try {
    const script = [
      'Add-Type -AssemblyName System.Windows.Forms',
      `[System.Windows.Forms.MessageBox]::Show('${message.replace(/'/g, "''")}', '页间启动失败', 'OK', 'Error') | Out-Null`,
    ].join('; ');
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref();
  } catch {
    // The log and console message remain available.
  }
}

function startServer() {
  const outFile = path.join(RUNTIME_DIR, 'server-out.log');
  const errFile = path.join(RUNTIME_DIR, 'server-err.log');
  let outFd;
  let errFd;
  try {
    outFd = fs.openSync(outFile, 'a');
    errFd = fs.openSync(errFile, 'a');
  } catch {
    outFd = 'ignore';
    errFd = 'ignore';
  }

  const entry = path.join(ROOT, 'server', 'index.js');
  log(`starting server: ${entry}`);
  const child = spawn(process.execPath, [entry], {
    cwd: ROOT,
    detached: true,
    stdio: ['ignore', outFd, errFd],
    windowsHide: true,
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
  });
  child.once('error', (error) => log(`server spawn error: ${error.message}`));
  child.once('exit', (code, signal) => log(`server exited: code=${code} signal=${signal}`));
  child.unref();
  return child;
}

async function main() {
  log(`launcher started; pid=${process.pid}; electron=${process.versions.electron || 'no'}`);

  if (deviceMismatch()) {
    log('new device detected; running bootstrap before startup');
    const bootstrap = path.join(ROOT, 'bootstrap', 'bootstrap.ps1');
    if (fs.existsSync(bootstrap)) {
      spawnDetached('powershell.exe', [
        '-NoProfile',
        '-WindowStyle',
        'Hidden',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        bootstrap,
      ]);
      return;
    }
  }

  if (await isRunning()) {
    log('server already running');
    const opened = await openBrowser();
    if (!opened && !noOpen) {
      showError(`服务已在运行，但浏览器没有自动打开。请手动访问：${BASE_URL}`);
    }
    return;
  }

  console.log('页间正在启动，首次开机可能需要多等一会儿…');
  console.log('请保留此窗口，服务就绪后会自动打开浏览器。');

  try {
    startServer();
  } catch (error) {
    showError(`无法启动本地服务：${error.message}`);
    process.exitCode = 1;
    return;
  }

  // Cold boot can be slow because antivirus scans node_modules and the disk
  // is still busy. Wait up to ~90 seconds instead of the old 12 seconds.
  const deadline = Date.now() + WAIT_MS;
  let lastLogAt = Date.now();
  while (Date.now() < deadline) {
    await sleep(WAIT_INTERVAL_MS);
    if (await isRunning()) {
      log(`server ready after ${((WAIT_MS - (deadline - Date.now())) / 1000).toFixed(1)}s`);
      console.log('服务已启动，正在打开浏览器…');
      const opened = await openBrowser();
      if (!opened && !noOpen) {
        showError(`服务已启动，但浏览器没有自动打开。请手动访问：${BASE_URL}`);
      }
      return;
    }
    if (Date.now() - lastLogAt >= 15_000) {
      log('still waiting for server');
      lastLogAt = Date.now();
    }
  }

  showError(
    `本地服务在 90 秒内没有启动。请稍后重试，或查看日志：${path.join(RUNTIME_DIR, 'server-err.log')}`,
  );
  process.exitCode = 1;
}

main().catch((error) => {
  showError(`启动器异常：${error.message}`);
  process.exitCode = 1;
});
