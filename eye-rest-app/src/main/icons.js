const { nativeImage } = require('electron');
const { STATUS_COLORS, createEyePngBuffer } = require('./iconPng');

const iconCache = new Map();

function getTrayIcon(status = 'running') {
  const key = `tray:${status}`;
  if (!iconCache.has(key)) {
    const color = STATUS_COLORS[status] || STATUS_COLORS.running;
    const png = createEyePngBuffer(32, color);
    iconCache.set(key, nativeImage.createFromBuffer(png));
  }
  return iconCache.get(key);
}

function getAppIcon() {
  if (!iconCache.has('app')) {
    const png = createEyePngBuffer(64, STATUS_COLORS.running);
    iconCache.set('app', nativeImage.createFromBuffer(png));
  }
  return iconCache.get('app');
}

module.exports = {
  getTrayIcon,
  getAppIcon
};
