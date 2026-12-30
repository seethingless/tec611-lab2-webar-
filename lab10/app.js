'use strict';

const $ = id => document.getElementById(id);
const broker = 'wss://broker.emqx.io:8084/mqtt';
const topicPrefix = 'tec611/motor/';
const monitor = document.body.dataset.page === 'monitor';
let client = null;
let current = null;

function decide(t) {
  if (t >= 80) return { state: 'Critical', color: 'red', action: 'Request inspection / stop assessment' };
  if (t >= 60) return { state: 'Warning', color: 'orange', action: 'Inspect cooling' };
  return { state: 'Normal', color: 'green', action: 'Continue monitoring' };
}

function input() {
  return { temperature: Number($('temp').value) };
}

function show(data, mode) {
  if (!data || !Number.isFinite(data.temperature)) return;
  const { temperature } = data;
  const { state, color, action } = decide(temperature);
  current = { color, label: temperature + ' °C | ' + state };
  $('state').textContent = state;
  $('state').dataset.state = state.toLowerCase();
  $('reading').textContent = temperature + ' °C · ' + mode;
  $('action').textContent = action;
  updateMotor();
}

function updateMotor() {
  if (!current || !$('motor')) return;
  $('motor').setAttribute('color', current.color);
  $('label').setAttribute('value', current.label);
}

function sliderChanged() {
  $('temp-out').value = $('temp').value + ' °C';
  if (monitor) show(input(), 'Local');
}

function stop() {
  const old = client;
  client = null;
  if (old) old.end(true);
}

function localMode() {
  stop();
  $('temp').disabled = false;
  $('network').textContent = 'Local mode · no network transmission';
  sliderChanged();
}

function connect() {
  const group = $('group').value.trim();
  if (!/^[a-zA-Z0-9_-]{6,40}$/.test(group)) {
    $('network').textContent = 'Use 6–40 letters, numbers, hyphens, or underscores.';
    return;
  }
  if (typeof mqtt === 'undefined') {
    $('network').textContent = 'MQTT library failed to load.';
    return;
  }
  stop();
  if (monitor) $('temp').disabled = true;
  else $('send').disabled = true;
  const topic = topicPrefix + group;
  $('network').textContent = 'Connecting…';
  const connection = mqtt.connect(broker, { reconnectPeriod: 0, connectTimeout: 10000 });
  client = connection;
  connection.on('connect', () => {
    if (client !== connection) return;
    if (!monitor) {
      $('send').disabled = false;
      $('network').textContent = 'Connected · ' + topic;
      return;
    }
    connection.subscribe(topic, { qos: 1 }, (error, granted) => {
      if (client !== connection) return;
      const accepted = !error && granted?.[0]?.qos < 128;
      $('network').textContent = accepted ? 'Subscribed · ' + topic : 'Subscription failed · use Local mode to test.';
    });
  });
  if (monitor) {
    connection.on('message', (name, message) => {
      if (client !== connection || name !== topic) return;
      try { show(JSON.parse(message.toString()), 'MQTT'); }
      catch { $('network').textContent = 'Invalid MQTT message'; }
    });
  } else {
    $('send').onclick = () => {
      if (client !== connection || !connection.connected) return;
      const payload = JSON.stringify(input());
      connection.publish(topic, payload, { qos: 1, retain: false }, error => {
        if (client !== connection) return;
        $('network').textContent = error ? 'Publish failed · ' + error.message : 'Published · ' + topic;
        if (!error) $('payload').textContent = payload;
      });
    };
  }
  connection.on('error', error => {
    if (client !== connection) return;
    if (!monitor) $('send').disabled = true;
    $('network').textContent = 'MQTT error · ' + error.message;
  });
  connection.on('close', () => {
    if (client !== connection) return;
    if (!monitor) $('send').disabled = true;
    if (!$('network').textContent.startsWith('MQTT error')) $('network').textContent = 'Disconnected · retry or use Local mode.';
  });
}

$('temp').addEventListener('input', sliderChanged);
$('connect').addEventListener('click', connect);
if (monitor) {
  $('local').addEventListener('click', localMode);
  $('camera').addEventListener('click', () => {
    const status = $('camera-status');
    if (!window.isSecureContext || !navigator.mediaDevices || !window.AFRAME?.systems?.arjs) {
      status.textContent = 'Camera requires HTTPS and the AR libraries.';
      return;
    }
    document.body.append($('camera-scene').content.cloneNode(true));
    document.body.classList.add('camera-active');
    $('camera').disabled = true;
    status.textContent = 'Point the camera at the HIRO marker.';
    $('marker').addEventListener('markerFound', () => { status.textContent = 'HIRO marker detected'; });
    $('marker').addEventListener('markerLost', () => { status.textContent = 'Point the camera at the HIRO marker.'; });
    updateMotor();
  });
  localMode();
} else {
  sliderChanged();
}

