const $ = (id) => document.getElementById(id);

const controls = {
  Cd: $("Cd"),
  A0: $("A0"),
  mass: $("mass"),
  k: $("k"),
  damping: $("damping"),
  Ps: $("Ps"),
  signalType: $("signalType"),
  amp: $("amp"),
  freq: $("freq"),
  bias: $("bias")
};

const outputs = {
  x: $("xOut"), dp: $("dpOut"), q: $("qOut"), re: $("reOut")
};

const waveCanvas = $("waveCanvas");
const valveCanvas = $("valveCanvas");
const fluentCanvas = $("fluentCanvas");
const wctx = waveCanvas.getContext("2d");
const vctx = valveCanvas.getContext("2d");
const fctx = fluentCanvas.getContext("2d");

let running = false;
let t = 0;
let x = 0;
let xDot = 0;
const dt = 0.02;
const history = [];
const flowParticles = Array.from({ length: 80 }, (_, i) => ({
  x: (i % 20) / 20,
  y: Math.random(),
  speed: 0.6 + Math.random() * 0.8
}));

function bindRanges() {
  ["Cd", "A0", "mass", "k", "damping", "Ps"].forEach((key) => {
    controls[key].addEventListener("input", () => {
      $(`${key}Val`).textContent = Number(controls[key].value).toFixed(key === "Ps" ? 1 : (key === "Cd" || key === "mass" ? 2 : 0));
    });
  });
}

function inputSignal(time) {
  const amp = Number(controls.amp.value);
  const f = Number(controls.freq.value);
  const b = Number(controls.bias.value);
  const type = controls.signalType.value;
  if (type === "step") return time > 0.6 ? amp + b : b;
  if (type === "sine") return b + amp * (0.5 + 0.5 * Math.sin(2 * Math.PI * f * time));
  if (type === "ramp") return Math.min(amp + b, b + amp * time / 4);
  const period = 1 / Math.max(f, 0.1);
  return (time % period) < period * 0.35 ? amp + b : b;
}

function simulateStep() {
  const Cd = Number(controls.Cd.value);
  const A0 = Number(controls.A0.value) * 1e-6;
  const m = Number(controls.mass.value);
  const k = Number(controls.k.value);
  const c = Number(controls.damping.value);
  const Ps = Number(controls.Ps.value) * 1e6;

  const u = inputSignal(t) / 100;
  const area = A0 * Math.max(0.05, x * 650 + 0.25);
  const rho = 850;
  const dp = Math.max(5e4, Ps * (0.15 + 0.85 * u));
  const q = Cd * area * Math.sqrt(2 * dp / rho);

  const hydraulicForce = 18 * u - 2.5 * q * 1e3;
  const xDDot = (hydraulicForce - c * xDot - k * x) / m;

  xDot += xDDot * dt;
  x += xDot * dt;
  x = Math.min(0.0024, Math.max(-0.0002, x));

  const nu = 4.6e-5;
  const diameter = Math.sqrt(4 * area / Math.PI);
  const velocity = q / Math.max(area, 1e-8);
  const re = Math.max(1, (velocity * diameter) / nu);

  history.push({ t, u: u * 100, x: x * 1e3, q: q * 60000, dp: dp / 1e6, re });
  if (history.length > 420) history.shift();

  outputs.x.textContent = `${(x * 1e3).toFixed(3)} mm`;
  outputs.dp.textContent = `${(dp / 1e6).toFixed(2)} MPa`;
  outputs.q.textContent = `${(q * 60000).toFixed(2)} L/min`;
  outputs.re.textContent = re.toFixed(0);

  t += dt;
}

function drawWaves() {
  const { width, height } = waveCanvas;
  wctx.clearRect(0, 0, width, height);
  wctx.strokeStyle = "#334155";
  wctx.lineWidth = 1;
  for (let i = 0; i <= 5; i++) {
    const y = (height / 5) * i;
    wctx.beginPath(); wctx.moveTo(0, y); wctx.lineTo(width, y); wctx.stroke();
  }

  const drawLine = (color, mapper) => {
    wctx.strokeStyle = color;
    wctx.lineWidth = 2;
    wctx.beginPath();
    history.forEach((d, i) => {
      const px = (i / Math.max(1, history.length - 1)) * width;
      const py = mapper(d);
      if (i === 0) wctx.moveTo(px, py); else wctx.lineTo(px, py);
    });
    wctx.stroke();
  };

  drawLine("#22d3ee", (d) => height - (d.u / 120) * height);
  drawLine("#f59e0b", (d) => height - ((d.x + 0.3) / 3) * height);
  drawLine("#34d399", (d) => height - Math.min(1, d.q / 220) * height);
}

function drawValve() {
  const { width, height } = valveCanvas;
  vctx.clearRect(0, 0, width, height);
  const centerY = height / 2;
  const offset = Math.max(-24, Math.min(60, x * 28000));

  vctx.fillStyle = "#1e293b";
  vctx.fillRect(30, centerY - 44, width - 60, 88);

  const gradient = vctx.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, "#0ea5e9");
  gradient.addColorStop(0.5, "#67e8f9");
  gradient.addColorStop(1, "#0ea5e9");
  vctx.fillStyle = gradient;
  vctx.fillRect(60, centerY - 20, width - 120, 40);

  vctx.fillStyle = "#94a3b8";
  vctx.fillRect(width / 2 - 18 + offset, centerY - 55, 36, 110);
  vctx.fillStyle = "#cbd5e1";
  vctx.fillRect(width / 2 - 8 + offset, centerY - 75, 16, 20);

  vctx.strokeStyle = "#22d3ee";
  vctx.lineWidth = 2;
  flowParticles.forEach((p) => {
    p.x += (running ? dt * p.speed * (1.8 + Math.max(0, x * 1000)) : 0.001);
    if (p.x > 1) p.x = 0;
    const px = 64 + p.x * (width - 128);
    const py = centerY - 18 + p.y * 36;
    vctx.beginPath();
    vctx.arc(px, py, 2.3, 0, Math.PI * 2);
    vctx.stroke();
  });

  vctx.fillStyle = "#e2e8f0";
  vctx.font = "14px sans-serif";
  vctx.fillText("P口", 16, centerY - 54);
  vctx.fillText("A口", width - 36, centerY - 54);
  vctx.fillText(`阀芯开度: ${(x * 1e3).toFixed(3)} mm`, 16, height - 20);
}

function drawFluent() {
  const { width, height } = fluentCanvas;
  const q = history.length ? history[history.length - 1].q : 0;
  const intensity = Math.min(1, q / 200);

  const image = fctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let xPix = 0; xPix < width; xPix++) {
      const nx = xPix / width;
      const ny = y / height;
      const jet = Math.exp(-Math.pow((ny - 0.5) * (5 - 3 * intensity), 2)) * (0.3 + 1.7 * intensity);
      const wave = 0.2 * Math.sin(18 * nx + 10 * ny + t * 5);
      const v = Math.min(1, Math.max(0, nx * jet + wave + 0.15));

      const idx = (y * width + xPix) * 4;
      image.data[idx] = Math.floor(255 * v);
      image.data[idx + 1] = Math.floor(140 * (1 - Math.abs(v - 0.5) * 2));
      image.data[idx + 2] = Math.floor(255 * (1 - v));
      image.data[idx + 3] = 255;
    }
  }
  fctx.putImageData(image, 0, 0);
  fctx.fillStyle = "rgba(0,0,0,0.45)";
  fctx.fillRect(6, 6, 250, 46);
  fctx.fillStyle = "#fff";
  fctx.font = "14px sans-serif";
  fctx.fillText("Fluent风格云图（速度近似）", 14, 24);
  fctx.fillText(`流量强度系数: ${(intensity * 100).toFixed(1)}%`, 14, 44);
}

function loop() {
  if (running) simulateStep();
  drawWaves();
  drawValve();
  drawFluent();
  requestAnimationFrame(loop);
}

$("startBtn").addEventListener("click", () => running = true);
$("stopBtn").addEventListener("click", () => running = false);
$("resetBtn").addEventListener("click", () => {
  running = false; t = 0; x = 0; xDot = 0; history.length = 0;
});

bindRanges();
loop();
