const file = document.getElementById("file"); // file uploader
const audio = document.getElementById("audio"); // you play audio through this
const canvas = document.getElementById("canvas"); // the tag we draw our visualizer to
const ctx = canvas.getContext("2d"); // allows us to draw to the canvas

const POINTS = 180;
const WAVE_INTERVAL = 120;
const WAVE_LIFETIME = 2000;
const MIN_VOLUME = 0.02;

let audioCtx; // lets us interact with the browser's audio
let analyzer; // the audio analyzer!
let data; // waveform data

const css = getComputedStyle(document.documentElement);
const color1 = css.getPropertyValue("--viz-1").trim();
const color2 = css.getPropertyValue("--viz-2").trim();
const dpr = window.devicePixelRatio || 1;
let gradient;
let freq;
let bass = 0;

function resize() {
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
    gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, color1);
    gradient.addColorStop(1, color2);
}
new ResizeObserver(resize).observe(canvas);
resize();

const waves = [];
let lastWaveTime = 0;

file.onchange = () => { // makes the function run whenever you upload a file
    if (!file.files.length) return; // only run if a file was selected

    audio.src = URL.createObjectURL(file.files[0]); // turn your audio into usable data for your script
};

audio.onplay = () => { // upon playing the song
    if (!audioCtx) { // make sure everything is only initialized once
        audioCtx = new AudioContext(); // if the browser-audio connection doesn't exist, create it!

        const source = audioCtx.createMediaElementSource(audio); // audio source
        analyzer = audioCtx.createAnalyser();

        source.connect(analyzer); // connect analyzer to the audio
        analyzer.connect(audioCtx.destination); // send to your speakers

        analyzer.fftSize = 2048;
        data = new Uint8Array(analyzer.frequencyBinCount);
        freq = new Uint8Array(analyzer.frequencyBinCount);

        draw();
    }

    audioCtx.resume();
};


function getShape() {
    const shape = [];
    const half = POINTS / 2;
    for (let i = 0; i < POINTS; i++) {
        const mirrored = i <= half ? i : POINTS - i;
        const index = Math.floor((mirrored / half) * (data.length - 1));
        shape.push((data[index] - 128) / 128);
    }
    const smoothness = 3;
    return shape.map((_, i) => {
    let sum = 0;
    for (let j = -smoothness; j <= smoothness; j++) {
        sum += shape[(i + j + POINTS) % POINTS];
    }
    return sum / (smoothness * 2 + 1);
});
}

function drawRing(shape, radius, amplitude, glow, alpha) {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    ctx.beginPath();
    for (let i = 0; i < POINTS; i++) {
        const angle = (i / POINTS) * Math.PI * 2 - Math.PI / 2;
        const r = Math.max(0, radius + shape[i] * amplitude);
        ctx.lineTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
    }
    ctx.closePath();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = gradient;
    ctx.shadowColor = color1;
    ctx.shadowBlur = glow * dpr;
    ctx.stroke();
    ctx.globalAlpha = 1;
}

function draw() {
    analyzer.getByteTimeDomainData(data);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const now = performance.now();
    const maxRadius = Math.min(canvas.width, canvas.height) / 2;
    const amplitude = maxRadius * 0.2;
    const shape = getShape();
    const volume = Math.max(...shape.map(Math.abs));
    
    ctx.lineWidth = 2 * dpr;

    analyzer.getByteFrequencyData(freq);
    const level = freq.slice(1, 9).reduce((a, b) => a + b, 0) / 8 / 255;
    bass += (level - bass) * 0.2;

    const baseRadius = maxRadius * (0.2 + bass * 0.12);

    if (volume > MIN_VOLUME && now - lastWaveTime > WAVE_INTERVAL) {
        waves.push({ shape, start: now });
        lastWaveTime = now;
    }

    while (waves.length && now - waves[0].start > WAVE_LIFETIME) {
        waves.shift();
    }

    for (const wave of waves) {
        const progress = (now - wave.start) / WAVE_LIFETIME;
        const radius = baseRadius + (maxRadius - baseRadius) * progress;
        drawRing(wave.shape, radius, amplitude, 0, (1 - progress) * 0.6);
    }
    drawRing(shape, baseRadius, amplitude, 10 + bass * 30, 1); 

    requestAnimationFrame(draw);
}