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
const birthdaySongStartedKey = "birthday-song-started";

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
  music.pause();
  music.currentTime = 0;
  music.play().catch((error) => {
    if (error && error.name === "NotAllowedError") {
      setStatus("Tap or press a key to restart the birthday song.");
      const retryPlayback = () => {
        document.removeEventListener("pointerdown", retryPlayback);
        document.removeEventListener("keydown", retryPlayback);
        music.currentTime = 0;
        music.play().catch((retryError) => {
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

function showRandomBirthdayGif() {
  const gif = document.querySelector("#birthday-gif");
  const copy = document.querySelector(".letter-copy");
  let previousPosition;

  function moveGif() {
    const margin = 28;
    const copyRect = copy.getBoundingClientRect();
    const mobile = window.innerWidth <= 600;
    const sizes = mobile ? [100, 84, 68, 52, 36] : [170, 150, 130];
    let position;
    let size;

    for (const candidateSize of sizes) {
      size = Math.min(candidateSize, window.innerWidth - margin * 2);
      const height = size * (gif.naturalHeight / gif.naturalWidth || 1);
      const maxLeft = window.innerWidth - size - margin;
      const maxTop = window.innerHeight - height - margin;
      const regions = [];
      const topEnd = copyRect.top - height - margin;
      const bottomStart = copyRect.bottom + margin;
      const leftEnd = copyRect.left - size - margin;
      const rightStart = copyRect.right + margin;

      if (topEnd >= margin) {
        regions.push({ leftMin: margin, leftMax: maxLeft, topMin: margin, topMax: Math.min(maxTop, topEnd) });
      }
      if (bottomStart <= maxTop) {
        regions.push({ leftMin: margin, leftMax: maxLeft, topMin: bottomStart, topMax: maxTop });
      }
      if (leftEnd >= margin) {
        regions.push({ leftMin: margin, leftMax: leftEnd, topMin: margin, topMax: maxTop });
      }
      if (rightStart <= maxLeft) {
        regions.push({ leftMin: rightStart, leftMax: maxLeft, topMin: margin, topMax: maxTop });
      }

      if (regions.length > 0) {
        const region = regions[Math.floor(Math.random() * regions.length)];
        position = {
          left: region.leftMin + Math.random() * Math.max(0, region.leftMax - region.leftMin),
          top: region.topMin + Math.random() * Math.max(0, region.topMax - region.topMin),
          height,
        };
        break;
      }
    }

    if (!position) {
      gif.classList.remove("is-visible");
      return;
    }

    const distanceMoved = previousPosition
      ? Math.abs(position.left - previousPosition.left) + Math.abs(position.top - previousPosition.top)
      : 0;
    previousPosition = position;

    gif.classList.remove("is-flipped", "is-bouncing", "is-wandering");
    void gif.offsetWidth;
    gif.style.width = `${size}px`;
    gif.style.left = `${position.left}px`;
    gif.style.top = `${position.top}px`;
    gif.style.setProperty("--gif-tilt", `${Math.round(Math.random() * 30 - 15)}deg`);
    gif.style.setProperty("--gif-scale", `${0.82 + Math.random() * 0.24}`);
    gif.style.setProperty("--gif-flip", Math.random() > 0.5 ? "-1" : "1");

    if (distanceMoved > 200) gif.classList.add("is-bouncing");
    if (Math.random() > 0.5) gif.classList.add("is-wandering");
    gif.classList.add("is-visible");
  }

  moveGif();
  if (!birthdayGifTimer) {
    birthdayGifTimer = window.setInterval(moveGif, 2800);
  }
  window.addEventListener("resize", moveGif);
}

function rememberBirthdaySongStarted() {
  try {
    sessionStorage.setItem(birthdaySongStartedKey, "true");
  } catch (error) {
    console.error("Could not save the birthday song state.", error);
  }
}

function shouldRestartBirthdaySong() {
  try {
    return sessionStorage.getItem(birthdaySongStartedKey) === "true";
  } catch (error) {
    console.error("Could not restore the birthday song state.", error);
    return false;
  }
}

function blowOutCandle() {
  if (extinguished) return;
  stopMicrophone(true);
  extinguished = true;
  rememberBirthdaySongStarted();
  setStatus("The flames are out. Make your wish!");
  playCelebrationMusic();
  candle.classList.add("is-extinguished");
  document.body.classList.add("letter-open");
  document.querySelector(".letter-page").setAttribute("aria-hidden", "false");
  document.querySelector(".candle-page").setAttribute("aria-hidden", "true");
  throwConfetti();
  showRandomBirthdayGif();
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

if (shouldRestartBirthdaySong()) {
  playCelebrationMusic();
}

requestMicrophone().then((granted) => {
  if (granted) startListening();
});
