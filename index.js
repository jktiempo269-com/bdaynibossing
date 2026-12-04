const candle = document.querySelector(".candle");
const statusMessage = document.querySelector("#mic-status");

let stream;
let audioContext;
let analyser;
let animationFrame;
let loudSince = null;
let listening = false;
let starting = false;
let requesting = false;
let extinguished = false;
let birthdayGifTimer;

const blowThreshold = 0.06;
const blowDuration = 180;
const celebrationStorageKey = "birthday-candle-extinguished";

function setStatus(message) {
  statusMessage.textContent = message;
}

function stopMicrophone(keepAudioContext = false) {
  listening = false;
  if (animationFrame !== undefined) {
    cancelAnimationFrame(animationFrame);
    animationFrame = undefined;
  }
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
    stream = undefined;
  }
  analyser = undefined;
  if (!keepAudioContext && audioContext && audioContext.state !== "closed") {
    const context = audioContext;
    audioContext = undefined;
    context.close().catch((error) => {
      console.error("Could not close the microphone audio context.", error);
    });
  }
}

function throwConfetti() {
  const colors = ["#f3c969", "#f47782", "#fff1d2", "#a52e42", "#df9ac0"];
  const burst = document.createElement("div");
  burst.className = "confetti-burst";
  burst.setAttribute("aria-hidden", "true");

  for (let index = 0; index < 70; index += 1) {
    const piece = document.createElement("span");
    piece.className = "confetti-piece";
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.backgroundColor = colors[index % colors.length];
    piece.style.setProperty("--drift", `${Math.round(Math.random() * 240 - 120)}px`);
    piece.style.setProperty("--spin", `${Math.round(Math.random() * 900 - 450)}deg`);
    piece.style.setProperty("--duration", `${3 + Math.random() * 2}s`);
    piece.style.setProperty("--delay", `${Math.random() * 0.6}s`);
    burst.append(piece);
  }

  document.body.append(burst);
  window.setTimeout(() => burst.remove(), 6000);
}

function playCelebrationMusic() {
  const music = document.querySelector("#birthday-music");
  music.currentTime = 0;
  music.play().catch((error) => {
    if (error && error.name === "NotAllowedError") {
      setStatus("Tap or press a key to restart the birthday song.");
      const retryPlayback = () => {
        document.removeEventListener("pointerdown", retryPlayback);
        document.removeEventListener("keydown", retryPlayback);
        music.currentTime = 0;
        music.play().then(() => {
          setStatus("The flames are out. Make your wish!");
        }).catch((retryError) => {
          console.error("Could not play the birthday song.", retryError);
          setStatus("Could not play the birthday song.");
        });
      };

      document.addEventListener("pointerdown", retryPlayback);
      document.addEventListener("keydown", retryPlayback);
      return;
    }

    console.error("Could not play the birthday song.", error);
    setStatus("Could not play the birthday song.");
  });
}

function revealLetter() {
  candle.classList.add("is-extinguished");
  document.body.classList.add("letter-open");
  document.querySelector(".letter-page").setAttribute("aria-hidden", "false");
  document.querySelector(".candle-page").setAttribute("aria-hidden", "true");
  showRandomBirthdayGif();
}

function hasSavedCelebration() {
  try {
    return sessionStorage.getItem(celebrationStorageKey) === "true";
  } catch (error) {
    console.error("Could not restore the birthday celebration state.", error);
    return false;
  }
}

function showRandomBirthdayGif() {
  const gif = document.querySelector("#birthday-gif");
  const copy = document.querySelector(".letter-copy");
  let previousLeft = 0;
  let previousTop = 0;

  function moveGif() {
    const margin = 24;
    const copyRect = copy.getBoundingClientRect();
    const safeWidth = window.innerWidth <= 600 ? 130 : 190;
    const safeHeight = 180;
    const maxLeft = Math.max(margin, window.innerWidth - safeWidth - margin);
    const maxTop = Math.max(margin, window.innerHeight - safeHeight - margin);
    let left = margin;
    let top = margin;

    for (let attempt = 0; attempt < 80; attempt += 1) {
      const candidateLeft = margin + Math.random() * (maxLeft - margin);
      const candidateTop = margin + Math.random() * (maxTop - margin);
      const candidateRect = {
        left: candidateLeft - 12,
        right: candidateLeft + safeWidth + 12,
        top: candidateTop - 12,
        bottom: candidateTop + safeHeight + 12,
      };
      const overlapsCopy =
        candidateRect.right > copyRect.left &&
        candidateRect.left < copyRect.right &&
        candidateRect.bottom > copyRect.top &&
        candidateRect.top < copyRect.bottom;

      if (!overlapsCopy) {
        left = candidateLeft;
        top = candidateTop;
        break;
      }
    }

    const distanceMoved = Math.abs(left - previousLeft) + Math.abs(top - previousTop);
    previousLeft = left;
    previousTop = top;

    gif.classList.remove("is-flipped", "is-bouncing", "is-wandering");
    void gif.offsetWidth;
    gif.style.width = `${safeWidth}px`;
    gif.style.left = `${left}px`;
    gif.style.top = `${top}px`;
    gif.style.setProperty("--gif-tilt", `${Math.round(Math.random() * 30 - 15)}deg`);
    gif.style.setProperty("--gif-scale", `${0.82 + Math.random() * 0.24}`);

    if (Math.random() > 0.5) gif.classList.add("is-flipped");
    if (distanceMoved > 200) gif.classList.add("is-bouncing");
    if (Math.random() > 0.55) gif.classList.add("is-wandering");
    gif.classList.add("is-visible");
  }

  moveGif();
  if (!birthdayGifTimer) {
    birthdayGifTimer = window.setInterval(moveGif, 2800);
  }
  window.addEventListener("resize", moveGif);
}

function blowOutCandle() {
  if (extinguished) return;
  stopMicrophone(true);
  extinguished = true;
  try {
    sessionStorage.setItem(celebrationStorageKey, "true");
  } catch (error) {
    console.error("Could not save the birthday celebration state.", error);
  }
  revealLetter();
  throwConfetti();
  setStatus("The flames are out. Make your wish!");
  playCelebrationMusic();
}

candle.addEventListener("click", blowOutCandle);

function listenForBlow() {
  if (!listening || !analyser) return;

  const samples = new Float32Array(analyser.fftSize);
  function checkVolume() {
    if (!listening) return;

    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const sample of samples) {
      sum += sample * sample;
    }

    const volume = Math.sqrt(sum / samples.length);
    if (volume > blowThreshold) {
      if (loudSince === null) loudSince = performance.now();
      if (performance.now() - loudSince > blowDuration) {
        blowOutCandle();
        return;
      }
    } else {
      loudSince = null;
    }

    animationFrame = requestAnimationFrame(checkVolume);
  }

  checkVolume();
}

function beginListening() {
  if (listening || extinguished || !audioContext || !analyser) return;
  if (audioContext.state !== "running") {
    setStatus("Microphone ready. Interact with the page once if your browser pauses audio.");
    return;
  }

  loudSince = null;
  listening = true;
  setStatus("Listening — blow toward your microphone!");
  listenForBlow();
}

async function requestMicrophone() {
  if (requesting) return false;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setStatus("Microphone access requires a supported browser and a secure connection.");
    return false;
  }

  requesting = true;
  setStatus("Please allow microphone access in your browser.");

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    return true;
  } catch (error) {
    const errorName = error && typeof error === "object" ? error.name : "";
    if (errorName === "NotAllowedError" || errorName === "PermissionDeniedError") {
      setStatus("Microphone access was denied. Allow it in your browser settings, then reload.");
    } else if (errorName === "NotFoundError" || errorName === "DevicesNotFoundError") {
      setStatus("No microphone was found. Connect one and reload the page.");
    } else {
      console.error("Could not request microphone access.", error);
      setStatus("Could not access the microphone. Check your browser settings and reload.");
    }
    return false;
  } finally {
    requesting = false;
  }
}

async function startListening() {
  if (listening || starting || extinguished) return;
  if (!stream) {
    setStatus("Microphone is not ready. Allow access in your browser and reload.");
    return;
  }

  const AudioContextConstructor = window.AudioContext;
  if (!AudioContextConstructor) {
    setStatus("Your browser does not support microphone audio analysis.");
    return;
  }

  setStatus("Microphone ready. Listening for a blow...");
  starting = true;
  try {
    audioContext = new AudioContextConstructor();
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    audioContext.createMediaStreamSource(stream).connect(analyser);
    await audioContext.resume();
    beginListening();
  } catch (error) {
    console.error("Could not start microphone listening.", error);
    setStatus("Could not start listening. Check your microphone and reload.");
  } finally {
    starting = false;
  }
}

async function resumeListening() {
  if (!audioContext || !analyser || listening || extinguished) return;
  try {
    await audioContext.resume();
    beginListening();
  } catch (error) {
    console.error("Could not resume microphone listening.", error);
    setStatus("Could not resume listening. Check your browser audio settings.");
  }
}

document.addEventListener("pointerdown", resumeListening);
document.addEventListener("keydown", resumeListening);

if (hasSavedCelebration()) {
  extinguished = true;
  revealLetter();
  setStatus("The flames are out. Restarting the birthday song.");
  playCelebrationMusic();
} else {
  requestMicrophone().then((granted) => {
    if (granted) startListening();
  });
}
