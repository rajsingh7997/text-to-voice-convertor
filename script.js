// Elements
const textInput = document.querySelector("textarea");
const voiceSelect = document.querySelector("#voice-select");
const playBtn = document.querySelector("#play-btn");
const pauseBtn = document.querySelector("#pause-btn");
const stopBtn = document.querySelector("#stop-btn");
const rateSlider = document.getElementById("rate");
const pitchSlider = document.getElementById("pitch");
const rateValue = document.getElementById("rate-value");
const pitchValue = document.getElementById("pitch-value");
const statusDiv = document.getElementById("status");

let synth = window.speechSynthesis;
let utterance = null;
let voices = [];

// Helper to update status (aria-live region)
function updateStatus(msg) {
  statusDiv.textContent = msg;
}

// Centralized control state
function setControls({ playing = false, paused = false } = {}) {
  playBtn.disabled = playing && !paused;
  pauseBtn.disabled = !playing;
  stopBtn.disabled = !(playing || paused);
  // Update pause button label & aria-label appropriately
  if (paused) {
    pauseBtn.textContent = "▶ Resume";
    pauseBtn.setAttribute("aria-label", "Resume speech");
  } else {
    pauseBtn.textContent = "⏸ Pause";
    pauseBtn.setAttribute("aria-label", "Pause speech");
  }
}

// Populate voice dropdown (only English voices, sorted)
function populateVoices() {
  voices = synth.getVoices()
    .filter(voice => voice.lang.toLowerCase().startsWith("en")) // Only English
    .sort((a, b) => a.name.localeCompare(b.name));
  
  voiceSelect.innerHTML = "";

  if (voices.length === 0) {
    const opt = new Option("No English voices available", "");
    opt.disabled = true;
    voiceSelect.append(opt);
    return;
  }

  voices.forEach((voice, i) => {
    const label = `${voice.name} (${voice.lang})${voice.default ? " — default" : ""}`;
    const opt = new Option(label, i);
    voiceSelect.add(opt);
  });

  const defaultIndex = voices.findIndex(v => v.default);
  voiceSelect.value = defaultIndex >= 0 ? defaultIndex : 0;
}

// Wait for voices to load (with fallback)
function ensureVoicesLoaded() {
  return new Promise((resolve) => {
    populateVoices();
    if (voices.length) return resolve();
    let attempts = 0;
    const iv = setInterval(() => {
      populateVoices();
      if (voices.length || ++attempts >= 10) {
        clearInterval(iv);
        resolve();
      }
    }, 150);
  });
}

// Initial button state
setControls({ playing: false, paused: false });

// Hook into voice changes if available
if (speechSynthesis.onvoiceschanged !== undefined) {
  speechSynthesis.onvoiceschanged = () => {
    populateVoices();
  };
}
ensureVoicesLoaded(); // fire & populate early

// Voice selector change during speaking: restart to apply
voiceSelect.addEventListener("change", () => {
  if (utterance && synth.speaking && !synth.paused) {
    // Restart with new voice
    stop();
    speak();
  }
});

// Speak function (awaits voice load)
async function speak() {
  // If paused, resume instead of creating new utterance
  if (synth.paused) {
    synth.resume();
    updateStatus("Resumed.");
    setControls({ playing: true, paused: false });
    return;
  }

  await ensureVoicesLoaded();
  if (voices.length === 0) {
    updateStatus("No English voices available in this browser.");
    return;
  }

  const text = textInput.value.trim();
  if (!text) {
    updateStatus("Please type something to speak.");
    return;
  }

  if (synth.speaking) {
    updateStatus("Already speaking. Please stop or wait.");
    return;
  }

  // Create new utterance
  utterance = new SpeechSynthesisUtterance(text);

  const selectedIndex = parseInt(voiceSelect.value, 10);
  if (!isNaN(selectedIndex) && voices[selectedIndex]) {
    utterance.voice = voices[selectedIndex];
  }

  utterance.rate = parseFloat(rateSlider?.value || 1);
  utterance.pitch = parseFloat(pitchSlider?.value || 1);

  utterance.onstart = () => {
    updateStatus("Speaking...");
    setControls({ playing: true, paused: false });
  };

  utterance.onend = () => {
    updateStatus("Finished.");
    setControls({ playing: false, paused: false });
    utterance = null;
  };

  utterance.onerror = (e) => {
    updateStatus(`Error during speech synthesis${e.error ? `: ${e.error}` : ""}`);
    console.error("SpeechSynthesis error event:", e);
    setControls({ playing: false, paused: false });
    utterance = null;
  };

  synth.speak(utterance);
}

// Pause/resume toggle
function pauseOrResume() {
  if (!synth.speaking && !synth.paused) return;

  if (synth.paused) {
    synth.resume();
    updateStatus("Resumed.");
    setControls({ playing: true, paused: false });
  } else {
    synth.pause();
    updateStatus("Paused.");
    setControls({ playing: true, paused: true });
  }
}

// Stop speech entirely
function stop() {
  if (synth.speaking || synth.paused) {
    synth.cancel();
    updateStatus("Stopped.");
    setControls({ playing: false, paused: false });
    utterance = null;
  }
}

// Event listeners
playBtn.addEventListener("click", speak);
pauseBtn.addEventListener("click", pauseOrResume);
stopBtn.addEventListener("click", stop);

// Update visible slider values
rateSlider?.addEventListener("input", () => {
  rateValue.textContent = rateSlider.value;
});
pitchSlider?.addEventListener("input", () => {
  pitchValue.textContent = pitchSlider.value;
});

// Keyboard shortcut: Ctrl/Cmd + Enter to speak/resume
textInput.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    speak();
  }
});
