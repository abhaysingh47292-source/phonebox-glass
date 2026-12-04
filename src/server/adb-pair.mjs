import os from 'node:os';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import QRCode from 'qrcode';

const execFileAsync = promisify(execFile);

const CANDIDATE_ADB_PATHS = [
  'adb',
  '/usr/bin/adb',
  '/usr/local/bin/adb',
  process.env.HOME ? `${process.env.HOME}/Android/Sdk/platform-tools/adb` : '',
  'C:\\Users\\LENOVO\\Downloads\\platform-tools-latest-windows\\platform-tools\\adb.exe',
  'C:\\platform-tools\\adb.exe',
  `${process.env.LOCALAPPDATA || ''}\\Android\\Sdk\\platform-tools\\adb.exe`
];

export async function findAdbPath() {
  for (const p of CANDIDATE_ADB_PATHS) {
    if (!p) continue;
    if (p !== 'adb' && !fs.existsSync(p)) continue;
    try {
      await execFileAsync(p, ['version'], { timeout: 2500 });
      return p;
    } catch {
      // try next
    }
  }
  return null;
}

export async function getAdbStatus(port) {
  const adb = await findAdbPath();
  if (!adb) {
    return { available: false, path: null, devices: [], reversed: false };
  }
  try {
    const { stdout } = await execFileAsync(adb, ['devices', '-l'], { timeout: 3000 });
    const lines = stdout.split(/\r?\n/).slice(1).map(s => s.trim()).filter(Boolean);
    const devices = lines.map(line => {
      const parts = line.split(/\s+/);
      const serial = parts[0];
      const state = parts[1] || 'unknown';
      const modelMatch = line.match(/model:(\S+)/);
      return {
        serial,
        state,
        model: modelMatch ? modelMatch[1].replace(/_/g, ' ') : serial
      };
    });
    let reversed = false;
    if (devices.some(d => d.state === 'device')) {
      try {
        const rev = await execFileAsync(adb, ['reverse', '--list'], { timeout: 2500 });
        reversed = rev.stdout.includes(`tcp:${port}`);
      } catch {
        // ignore
      }
    }
    return { available: true, path: adb, devices, reversed };
  } catch (err) {
    return { available: true, path: adb, devices: [], reversed: false, error: err.message };
  }
}

export async function setupAdbReverse(port, launchOnPhone = false) {
  const adb = await findAdbPath();
  if (!adb) return { ok: false, error: 'adb.exe not found on PATH or platform-tools.' };
  const status = await getAdbStatus(port);
  const ready = status.devices.find(d => d.state === 'device');
  if (!ready) {
    return { ok: false, error: 'No authorized Android USB device detected. Enable USB debugging and plug in a data cable.' };
  }
  try {
    await execFileAsync(adb, ['-s', ready.serial, 'reverse', `tcp:${port}`, `tcp:${port}`], { timeout: 4000 });
    if (launchOnPhone) {
      await execFileAsync(
        adb,
        ['-s', ready.serial, 'shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', `http://127.0.0.1:${port}/`],
        { timeout: 4000 }
      ).catch(() => {});
    }
    return { ok: true, serial: ready.serial, model: ready.model, url: `http://127.0.0.1:${port}/` };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export function getLanAddresses(port, token) {
  const nets = os.networkInterfaces();
  const urls = [];
  for (const [iface, addrs] of Object.entries(nets)) {
    for (const addr of addrs || []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        urls.push({
          iface,
          ip: addr.address,
          url: `http://${addr.address}:${port}/?pair=${encodeURIComponent(token)}`
        });
      }
    }
  }
  return urls;
}

export async function getPairingInfo(port, pairing) {
  const lan = getLanAddresses(port, pairing.token);
  const primaryUrl = lan[0]?.url || `http://127.0.0.1:${port}/?pair=${encodeURIComponent(pairing.token)}`;
  const qrSvg = await QRCode.toString(primaryUrl, {
    type: 'svg',
    margin: 1,
    color: { dark: '#f8fafc', light: '#00000000' }
  });
  return {
    code: pairing.code,
    token: pairing.token,
    usbUrl: `http://127.0.0.1:${port}/`,
    primaryUrl,
    lan,
    qrSvg
  };
}
