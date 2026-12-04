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
let birthdaySongBufferPromise;

const blowThreshold = 0.06;
const blowDuration = 180;
const birthdaySongDelay = 1000;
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

function handleCelebrationMusicError(error, music) {
  if (error && error.name === "NotAllowedError") {
    setStatus("Tap or press a key to restart the birthday song.");
    const retryPlayback = () => {
      document.removeEventListener("pointerdown", retryPlayback);
      document.removeEventListener("keydown", retryPlayback);
      music.muted = false;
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
}

function playCelebrationMusic() {
  const music = document.querySelector("#birthday-music");
  music.muted = false;
  music.currentTime = 0;
  music.play().catch((error) => handleCelebrationMusicError(error, music));
}

function loadBirthdaySongBuffer(context) {
  if (!birthdaySongBufferPromise) {
    birthdaySongBufferPromise = fetch("./maligayang%20bati.mp3")
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Could not load the birthday song (${response.status}).`);
        }
        return response.arrayBuffer();
      })
      .then((audioData) => context.decodeAudioData(audioData))
      .catch((error) => {
        console.error("Could not prepare the birthday song for microphone playback.", error);
        return null;
      });
  }
  return birthdaySongBufferPromise;
}

function scheduleCelebrationMusic(userInitiated = false) {
  const music = document.querySelector("#birthday-music");
  if (!userInitiated) {
    const context = audioContext;
    if (
      context &&
      context.state === "running" &&
      birthdaySongBufferPromise
    ) {
      const startedAt = performance.now();
      birthdaySongBufferPromise.then((buffer) => {
        const remainingDelay = Math.max(
          0,
          birthdaySongDelay - (performance.now() - startedAt),
        );
        if (!buffer) {
          window.setTimeout(playCelebrationMusic, remainingDelay);
          return;
        }

        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        source.start(context.currentTime + remainingDelay / 1000);
      }).catch((error) => {
        console.error("Could not play the birthday song through the microphone audio context.", error);
        const remainingDelay = Math.max(
          0,
          birthdaySongDelay - (performance.now() - startedAt),
        );
        window.setTimeout(playCelebrationMusic, remainingDelay);
      });
      return;
    }

    window.setTimeout(playCelebrationMusic, birthdaySongDelay);
    return;
  }

  const startedAt = performance.now();
  music.muted = true;
  music.currentTime = 0;
  music.play().then(() => {
    const remainingDelay = Math.max(
      0,
      birthdaySongDelay - (performance.now() - startedAt),
    );
    window.setTimeout(() => {
      music.currentTime = 0;
      music.muted = false;
    }, remainingDelay);
  }).catch((error) => {
    music.muted = false;
    handleCelebrationMusicError(error, music);
  });
}

function showRandomBirthdayGif() {
  const gif = document.querySelector("#birthday-gif");
  const copy = document.querySelector(".letter-copy");

  function moveGif() {
    const margin = 22;
    const copyRect = copy.getBoundingClientRect();
    const mobile = window.innerWidth <= 600;
    const sizes = mobile
      ? [160, 140, 120, 108, 96, 84, 72, 60, 52, 44, 36]
      : [300, 280, 260, 240, 220, 200, 180];
    const placements = [];

    for (const candidateSize of sizes) {
      const size = Math.min(candidateSize, window.innerWidth - margin * 2);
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
        placements.push({
          size,
          left: region.leftMin + Math.random() * Math.max(0, region.leftMax - region.leftMin),
          top: region.topMin + Math.random() * Math.max(0, region.topMax - region.topMin),
        });
      }
    }

    if (placements.length === 0) {
      gif.classList.remove("is-visible");
      return;
    }

    const choicePool = placements.slice(0, Math.min(3, placements.length));
    const choice = choicePool[Math.floor(Math.random() * choicePool.length)];
    const wasVisible = gif.classList.contains("is-visible");
    gif.classList.remove("is-visible", "is-flipped");
    gif.style.width = `${choice.size}px`;
    gif.style.left = `${choice.left}px`;
    gif.style.top = `${choice.top}px`;
    if (Math.random() > 0.5) gif.classList.add("is-flipped");

    if (wasVisible) {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => gif.classList.add("is-visible"));
      });
    } else {
      gif.classList.add("is-visible");
    }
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

function blowOutCandle(event) {
  if (extinguished) return;
  stopMicrophone(true);
  extinguished = true;
  rememberBirthdaySongStarted();
  setStatus("The flames are out. Make your wish!");
  scheduleCelebrationMusic(Boolean(event && event.isTrusted));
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
    loadBirthdaySongBuffer(audioContext);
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
  scheduleCelebrationMusic();
}

requestMicrophone().then((granted) => {
  if (granted) startListening();
});
