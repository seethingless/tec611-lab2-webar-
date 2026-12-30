'use strict';
const $ = id => document.getElementById(id);
const broker = 'wss://broker.emqx.io:8084/mqtt';
let client = null;
let highDemo = false;
let statusColor = '#888888';

function status(text) { $('status').textContent = text; }
function stop() { const old = client; client = null; if (old) old.end(true); }

// Recolour the glowing parts of the battery model (material named "Status")
function paintBattery(hex) {
  statusColor = hex;
  const model = $('battery') && $('battery').getObject3D('mesh');
  if (!model) return;
  model.traverse(node => {
    if (!node.isMesh) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    mats.forEach(m => {
      if (m && m.name === 'Status') {
        m.color.set(hex);
        if (m.emissive) m.emissive.set(hex);
        m.needsUpdate = true;
      }
    });
  });
}

function display(data, source) {
  window.__lastData = [data, source];
  const t = data.temperature, v = data.voltage;
  if (!Number.isFinite(t) || !Number.isFinite(v)) return;
  const high = t >= 35;
  const text = `${t} C | ${v.toFixed(1)} V | ${high ? 'HIGH' : 'NORMAL'}`;
  $('reading').textContent = source + ': ' + text;
  paintBattery(high ? '#dc2626' : '#16a34a');
  $('label') && $('label').setAttribute('value', text);
}

$('connect').onclick = () => {
  const group = $('group').value.trim();
  if (!/^[a-zA-Z0-9_-]{6,40}$/.test(group)) { status('Enter a unique 6-40 character group code (letters, numbers, _ or -).'); return; }
  stop();
  if (typeof mqtt === 'undefined') { status('MQTT library failed to load'); return; }
  const topic = `tec611/lab9c/${group}/sensor`;
  $('reading').textContent = 'Waiting for data';
  status('Connecting...');
  const c = mqtt.connect(broker, {clientId: 'sub_' + Math.random().toString(16).slice(2), connectTimeout: 10000, reconnectPeriod: 0});
  client = c;
  c.on('connect', () => {
    if (client !== c) return;
    status('Connected. Subscribing...');
    c.subscribe(topic, {qos: 1}, (err, granted) => {
      if (client !== c) return;
      if (err || !granted || !granted.length || granted[0].qos >= 128) { status('Subscribe failed: ' + (err ? err.message : 'Broker rejected topic')); return; }
      status('Subscribed: ' + topic);
    });
  });
  c.on('message', (name, msg) => {
    if (client !== c || name !== topic) return;
    try { display(JSON.parse(msg.toString()), 'MQTT'); } catch (e) { status('Invalid data: ' + e.message); }
  });
  c.on('error', e => { if (client === c) status('MQTT error: ' + e.message); });
  c.on('close', () => { if (client === c && !$('status').textContent.startsWith('MQTT error')) status('Disconnected. Click Connect MQTT to retry.'); });
};

$('demo').onclick = () => {
  stop(); highDemo = !highDemo;
  status('LOCAL TEST (no MQTT)');
  display({temperature: highDemo ? 40 : 28, voltage: 5}, 'LOCAL');
};

// Auto-connect: fill in the shared group code and connect as soon as the page opens
const DEFAULT_GROUP = 'tec611-x7k2pq';
window.addEventListener('load', () => {
  if (!$('group').value) $('group').value = DEFAULT_GROUP;
  $('connect').click();
});

// Camera status line, so problems with the phone camera are visible on the panel
(() => {
  const line = document.createElement('div');
  line.id = 'camera';
  line.textContent = 'Camera: tap Start AR camera';
  document.getElementById('panel').appendChild(line);
  window.addEventListener('camera-init', () => { line.textContent = 'Camera: on (point at the HIRO marker)'; });
  window.addEventListener('camera-error', e => {
    const err = e.detail && e.detail.error;
    line.textContent = 'Camera error: ' + (err ? (err.name + ' ' + (err.message || '')) : 'unknown') +
      ' - open in Chrome and allow camera for this site';
  });
  if (!window.isSecureContext) line.textContent = 'Camera error: page is not HTTPS';
  else if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
    line.textContent = 'Camera error: this browser does not allow camera here - open in Chrome';
})();


// Start the AR camera only after a tap (iPhone Safari needs a tap before the camera can start)
function startAR() {
  if (document.querySelector('a-scene')) return;
  document.body.appendChild(document.getElementById('arScene').content.cloneNode(true));
  $('startAR').disabled = true;
  $('startAR').textContent = 'AR camera started';
  const cam = $('camera');
  if (cam) cam.textContent = 'Camera: starting...';
  const bat = $('battery');
  if (bat) bat.addEventListener('model-loaded', () => paintBattery(statusColor));
  document.querySelector('a-scene').addEventListener('loaded', () => {
    if (window.__lastData) display(...window.__lastData);
  });
}
$('startAR').onclick = startAR;
