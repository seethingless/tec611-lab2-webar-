const $ = id => document.getElementById(id);
let client, timer;

function sample() {
  return { temperature: Math.round(25 + Math.random()*20),
    voltage: +(4.8 + Math.random()*0.4).toFixed(2) };
}

function display(data) {
  window.__lastData = [data];
  const t = data.temperature, v = data.voltage;
  if (!Number.isFinite(t) || !Number.isFinite(v)) return;
  const warning = t >= 35;
  const text = `${t} C | ${v} V | ${warning ? 'HIGH' : 'NORMAL'}`;
  $('reading').textContent = text;
  $('label') && $('label').setAttribute('value', text);
  $('device') && $('device').setAttribute('color', warning ? '#ff3333' : '#22aa55');
}

function stop() {
  clearInterval(timer);
  if (client) { client.end(true); client = null; }
}

$('connect').onclick = () => {
  const group = $('group').value.trim();
  if (!/^[a-zA-Z0-9_-]{6,40}$/.test(group)) {
    $('status').textContent = 'Enter a unique 6-40 character code';
    return;
  }
  stop();
  const topic = `tec611/lab9/${group}/sensor`;
  $('status').textContent = 'Connecting...';
  client = mqtt.connect('wss://broker.emqx.io:8084/mqtt',
    { connectTimeout: 10000, reconnectPeriod: 0 });
  const c = client;
  c.on('connect', () => {
    c.subscribe(topic, {qos: 0}, err => {
      if (client !== c) return;
      if (err) { $('status').textContent = 'Subscribe failed'; return; }
      $('status').textContent = 'MQTT connected: ' + topic;
      const send = () => c.publish(topic, JSON.stringify(sample()));
      send(); timer = setInterval(send, 2000);
    });
  });
  c.on('message', (name, payload) => {
    if (client !== c || name !== topic) return;
    try { display(JSON.parse(payload.toString())); } catch (e) {}
  });
  c.on('error', () => {
    if (client === c) $('status').textContent = 'MQTT error';
  });
  c.on('close', () => {
    if (client === c) {
      clearInterval(timer); $('status').textContent = 'Disconnected';
    }
  });
};

$('simulate').onclick = () => {
  stop(); $('status').textContent = 'LOCAL DEMO (no MQTT)';
  display(sample()); timer = setInterval(() => display(sample()), 2000);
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
