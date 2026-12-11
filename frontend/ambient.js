/* ═══════════════════════════════════════════════════════════════════════════
   CLIMATE DIGITAL TWIN — AMBIENT WEATHER ENGINE (DISABLED PER USER REQUEST)
   All ambient sound, thunder effects, flame videos, and screen-edge canvas
   animations have been completely removed and disabled.
═══════════════════════════════════════════════════════════════════════════ */

let ambientCanvasLeft = null;
let ambientCanvasRight = null;
let ctxLeft = null;
let ctxRight = null;
let ambientParticlesLeft = [];
let ambientParticlesRight = [];
let activeAmbientMode = "none";
let ambientIntensity = 0;
let ambientSoundMuted = true;
let thunderAudioCtx = null;

function initAmbientEngine() {
  ambientSoundMuted = true;
  const thunderAudio = document.getElementById("ambient-thunder-audio");
  if (thunderAudio) {
    try {
      thunderAudio.pause();
      thunderAudio.muted = true;
      thunderAudio.removeAttribute("src");
      thunderAudio.load();
    } catch (e) {}
  }
  const flameLeft = document.getElementById("ambient-flame-left");
  const flameRight = document.getElementById("ambient-flame-right");
  if (flameLeft) flameLeft.style.display = "none";
  if (flameRight) flameRight.style.display = "none";

  const canvasLeft = document.getElementById("ambient-canvas-left");
  const canvasRight = document.getElementById("ambient-canvas-right");
  if (canvasLeft) canvasLeft.style.display = "none";
  if (canvasRight) canvasRight.style.display = "none";

  const soundBtn = document.getElementById("sound-toggle-btn");
  if (soundBtn) soundBtn.style.display = "none";
}

function initThunderAudioCtx() {}
function resizeAmbientCanvases() {}
function toggleAmbientSound() {
  ambientSoundMuted = true;
}
function triggerThunderAudio(intensity = 1.0) {}
function updateAmbientWeatherState(maxTemp, minTemp, rainfall) {
  activeAmbientMode = "none";
  ambientIntensity = 0;
}
function spawnAmbientParticles(w, h) {}
function ambientAnimationLoop(timestamp) {}
function drawNaturalEdgeFlames() {}
function drawHeavySnowfall() {}
function drawAmbientRain() {}
function triggerLightningFlash() {}

document.addEventListener("DOMContentLoaded", () => {
  initAmbientEngine();
});
