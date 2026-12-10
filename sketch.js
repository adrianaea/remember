// ==========================================
// CONFIGURATION
// ==========================================
const IMAGE_PLAYBACK_MS = 5000;
const SEQUENCE_LENGTH = 5;
const LAYOUT_WIDTH = 960;
const LAYOUT_HEIGHT = 720;
const SLOT_START_X = 60;
const SLOT_WIDTH = 158;
const SLOT_GAP = 12;
const SLOT_HIT_Y = 194;
const BUBBLE_RADIUS = 80;
const BUBBLE_HIT_RADIUS = 58;
const PIN_X = 480;
const PIN_Y = 600;
const PIN_RADIUS = 24;
const MEMORYHALL_VOLUME = 0.3;
const SEQUENCE_MUSIC_PATHS = [
  "assets/memoryhall.wav",
  "assets/remember.wav",
  "assets/shimmer.wav",
];
const MEMORY_EFFECTS = [
  { name: "choppy" },
  { name: "dull", overlay: [128, 128, 128, 155] }, //original: 135
  { name: "bright", overlay: [255, 255, 255, 130] }, //original: 95
  { name: "saturated" },
  { name: "dark", overlay: [0, 0, 0, 115] },
  { name: "warm", overlay: [255, 125, 35, 120] }, //original: 80
  { name: "cool", overlay: [35, 105, 255, 100] }, //original: 55
  { name: "blur" },
  { name: "vignette" },
];
const CHOPPY_FRAME_MS = 250;
const MIC_QUIET_LEVEL = 0.015;
const MIC_LOUD_LEVEL = 0.18;
const CLIP_PLACEHOLDER_COLORS = [
  "#c2d4cd",
  "#d8c7b5",
  "#c6c9dc",
  "#d8d3ad",
  "#c9d2d5",
];

// ==========================================
// GLOBAL STATE
// ==========================================
let chosen = [];
let replacementQueue = [];
let bubbleY = [];
let bubbleVelocity = [];
let bubbleX = [];
let bubbleVelocityX = [];
let bubbleFloatTime = [];
let bubbleWanderX = [];
let bubbleWanderY = [];
let popEffects = [];
let slots = Array(SEQUENCE_LENGTH).fill(null);
let dragging = null;
let pinDragging = false;
let playbackSequence = null;
let playbackIndex = 0;
let clipStartedAt = 0;
let sequencePlaybackStarted = false;
let finished = false;
let playbackError = null;
let playbackTab = false;
let music = null;
let sharedSequenceMusic = null;
let musicState = "idle";
let musicAttempt = 0;
let activeVideo = null;
let activeVideoId = null;
let sequenceEffect = null;
let heldVideoFrame = null;
let heldVideoFrameAt = 0;
let saturatedFrame = null;
let blurredFrame = null;
let blurBuffer = null;
let microphoneState = "idle";
let microphoneStream = null;
let microphoneContext = null;
let microphoneAnalyser = null;
let microphoneSamples = null;
let microphoneLevel = 0;
let microphoneUpdatedAt = 0;
let microphonePageClosed = false;

// ==========================================
// CLIP ASSET REGISTRY
// ==========================================
const videoPaths = [
  "assets/1980_5drive.mp4",
  "assets/1980_5hide.mp4",
  "assets/1980_5kitty.mp4",
  "assets/1981_1bday.mp4",
  "assets/1981_1farm.mp4",
  "assets/1981_3feeding.mp4",
  "assets/1981_3fire.mp4",
  "assets/1981_3geese.mp4",
  "assets/1981_7car.mp4",
  "assets/1981_7sled.mp4",
  "assets/1983_6cats.mp4",
  "assets/1983_6leaves.mp4",
  "assets/1983_6trees.mp4",
];
const CLIP_COUNT = videoPaths.length;
const clipAssets = videoPaths.map((videoPath, i) => ({
  // Image fallback for clips that do not yet have a video.
  path: `assets/thumbs/img${i}.jpg`,
  videoPath,
  image: null,
}));

// ==========================================
// SETUP
// ==========================================
function setup() {
  const canvas = createCanvas(windowWidth, windowHeight);
  canvas.style("display", "block");
  // Helps reduce unnecessary high-resolution rendering
  pixelDensity(1);
  textFont("Arial");
  // Determine whether this is the composer or playback window
  playbackTab = new URLSearchParams(window.location.search).has("sequence");

  // ------------------------------------------
  // PLAYBACK MODE
  // ------------------------------------------
  if (playbackTab) {
    const ids = new URLSearchParams(window.location.search)
      .get("sequence")
      .split(",")
      .map(Number);
    playbackSequence = ids
      .filter((id) => Number.isInteger(id) && id >= 0 && id < CLIP_COUNT)
      .slice(0, SEQUENCE_LENGTH);
    sequenceEffect = getSequenceEffect(playbackSequence);
    loadPlaybackImages();
    startMicrophone();
    clipStartedAt = millis();
    // Playback needs continuous drawing
    loop();
  }

  else {
    resetComposer();
  }
  setupMusic();
}

// ==========================================
// RESET COMPOSER
// ==========================================
function resetComposer() {
  const shuffledIds = shuffle(Array.from({ length: CLIP_COUNT }, (_, i) => i));
  chosen = shuffledIds.slice(0, SEQUENCE_LENGTH);
  replacementQueue = shuffledIds.slice(SEQUENCE_LENGTH);
  slots = Array(SEQUENCE_LENGTH).fill(null);
  dragging = null;
  pinDragging = false;
  popEffects = [];
  loadClipAssets(chosen);
  bubbleY = chosen.map((_, i) => random(100, 400));
  bubbleVelocity = chosen.map(() => 0);
  bubbleX = chosen.map(() => random(80, 850));
  bubbleVelocityX = chosen.map(() => 0);
  bubbleFloatTime = chosen.map(() => random(TWO_PI));
  bubbleWanderX = chosen.map(() => random(-1, 1));
  bubbleWanderY = chosen.map(() => random(-1, 1));
  loop();
}

// ==========================================
// MUSIC SETUP AND CONTROL
// ==========================================
function setupMusic() {
  let sharedMusic = null;
  const isReload =
    playbackTab &&
    window.performance?.getEntriesByType("navigation")[0]?.type === "reload";
  if (playbackTab) {
    try {
      if (isReload) {
        const previous = window.opener?.lastSequenceMusicState;
        if (previous && window.opener.restoreSequenceMusic?.(previous)) {
          sharedMusic = previous;
        }
      } else {
        sharedMusic = window.opener?.sequenceMusicState;
      }
    } catch (error) {
      if (error.name !== "SecurityError") throw error;
      console.warn("Could not access sequence music from the composer:", error);
    }
  }
  const path = playbackTab
    ? sharedMusic?.path || random(SEQUENCE_MUSIC_PATHS)
    : "assets/backgroundmusic.wav";
  if (sharedMusic) sharedMusic.closed = false;
  sharedSequenceMusic = sharedMusic;
  music = sharedMusic ? sharedMusic.audio : new Audio(path);
  if (playbackTab) setSequenceMusicVolume(music, path);
  music.preload = "auto";
  music.loop = !playbackTab;
  const onMusicEnded = () => {
    musicState = "ended";
    redraw();
  };
  const onMusicError = () => {
    musicAttempt++;
    musicState = "error";
    console.warn(`Could not load music: ${path}`, music.error);
    redraw();
  };
  music.addEventListener("ended", onMusicEnded);
  music.addEventListener("error", onMusicError);

  if (!playbackTab) {
    window.addEventListener("blur", () => {
      if (musicState !== "playing" && musicState !== "pending") return;
      musicAttempt++;
      music.pause();
      musicState = "paused";
      redraw();
    });
    window.addEventListener("focus", startMusic);
    startMusic();
  } else {
    window.addEventListener("blur", () => {
      music.muted = true;
    });
    window.addEventListener("focus", updateSequenceMusicMute);
    document.addEventListener("visibilitychange", updateSequenceMusicMute);
    window.addEventListener("pagehide", () => {
      music.removeEventListener("ended", onMusicEnded);
      music.removeEventListener("error", onMusicError);
      handleSequencePageHide();
    });
    updateSequenceMusicMute();
    if (microphoneState === "pending") {
      music.pause();
      musicState = "paused";
      if (sharedMusic && isReload) music.currentTime = 0;
    } else if (sharedMusic && isReload) {
      music.currentTime = 0;
      startMusic();
    } else if (sharedMusic) {
      const attempt = ++musicAttempt;
      musicState = "pending";
      sharedMusic.started.then((error) => finishMusicAttempt(attempt, error));
    } else {
      startMusic();
    }
  }
}

function startMusic() {
  if (
    !music ||
    ["pending", "playing", "ended", "error", "stopped"].includes(musicState)
  )
    return;
  if (playbackTab && musicState === "blocked") return;
  const sequenceAudio = window.sequenceMusicState?.audio;
  if (
    !playbackTab &&
    (!document.hasFocus() || (sequenceAudio && !sequenceAudio.muted && !sequenceAudio.paused))
  ) return;
  const attempt = ++musicAttempt;
  musicState = "pending";
  music.play().then(
    () => finishMusicAttempt(attempt, null),
    (error) => finishMusicAttempt(attempt, error),
  );
}

function retrySequenceMusic() {
  if (
    !playbackTab ||
    microphoneState === "pending" ||
    !music ||
    ["pending", "ended", "stopped"].includes(musicState) ||
    (musicState === "playing" && !music.paused)
  ) return;
  if (musicState === "error" && music.error) music.load();
  musicState = "paused";
  startMusic();
}

function finishMusicAttempt(attempt, error) {
  if (attempt !== musicAttempt) return;
  if (!error) {
    musicState = "playing";
  } else {
    musicState = error.name === "NotAllowedError" ? "blocked" : "error";
    if (playbackTab || musicState === "error")
      console.warn("Could not start music:", error);
  }
  redraw();
}

function setSequenceMusicVolume(audio, path) {
  if (path === "assets/memoryhall.wav") audio.volume = MEMORYHALL_VOLUME;
}

// ==========================================
// SEQUENCE MUSIC LIFECYCLE
// ==========================================
function startSequenceMusic() {
  musicAttempt++;
  music.pause();
  musicState = "paused";

  const path = random(SEQUENCE_MUSIC_PATHS);
  const audio = new Audio(path);
  setSequenceMusicVolume(audio, path);
  audio.preload = "auto";
  audio.muted = true;
  const started = audio.play().then(
    () => null,
    (error) => error,
  );
  const state = { audio, started, path, closed: false };
  window.sequenceMusicState = state;
  audio.addEventListener("volumechange", () => {
    if (window.sequenceMusicState?.audio === audio && audio.muted) startMusic();
  });
  audio.addEventListener("ended", () => releaseSequenceMusic(audio), { once: true });
  audio.addEventListener("error", () => {
    if (!state.closed) return;
    console.warn(`Could not load music: ${path}`, audio.error);
    releaseSequenceMusic(audio);
  });
  started.then((error) => {
    if (error && state.closed) releaseSequenceMusic(audio);
  });
}

function releaseSequenceMusic(audio) {
  if (window.sequenceMusicState?.audio !== audio) return;
  window.sequenceMusicState = null;
  startMusic();
}

function restoreSequenceMusic(state) {
  if (
    window.lastSequenceMusicState !== state ||
    (window.sequenceMusicState && window.sequenceMusicState !== state)
  ) return false;
  if (!window.sequenceMusicState) {
    window.sequenceMusicState = state;
    state.audio.addEventListener("ended", () => releaseSequenceMusic(state.audio), { once: true });
  }
  state.closed = false;
  return true;
}

function stopSequenceMusic() {
  if (!music) return;
  musicAttempt++;
  music.pause();
  musicState = "stopped";
  try {
    window.opener?.releaseSequenceMusic?.(music);
  } catch (error) {
    if (error.name !== "SecurityError") throw error;
    console.warn("Could not notify the composer that playback ended:", error);
  }
}

function handleSequencePageHide() {
  if (music) music.muted = true;
  if (!sharedSequenceMusic) {
    stopSequenceMusic();
    return;
  }
  sharedSequenceMusic.closed = true;
  if (musicState === "blocked" || musicState === "error") stopSequenceMusic();
}

function updateSequenceMusicMute() {
  if (music) music.muted = document.hidden || !document.hasFocus();
}

// ==========================================
// MICROPHONE INPUT
// ==========================================
async function startMicrophone() {
  microphoneState = "pending";
  window.addEventListener("pagehide", () => {
    microphonePageClosed = true;
    stopMicrophone();
  }, { once: true });

  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Microphone access requires a secure connection and a supported browser.");
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (microphonePageClosed) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    microphoneStream = stream;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) throw new Error("Audio analysis is not supported in this browser.");
    microphoneContext = new AudioContext();
    microphoneAnalyser = microphoneContext.createAnalyser();
    microphoneAnalyser.fftSize = 1024;
    microphoneSamples = new Float32Array(microphoneAnalyser.fftSize);
    microphoneContext.createMediaStreamSource(stream).connect(microphoneAnalyser);
    stream.getAudioTracks().forEach((track) => {
      track.addEventListener("ended", () => {
        console.warn("Microphone input ended; using the normal sequence effect.");
        stopMicrophone();
        microphoneState = "unavailable";
      }, { once: true });
    });
    microphoneState = "ready";
    resumeMicrophone();
  } catch (error) {
    if (microphonePageClosed) return;
    console.warn("Microphone unavailable; using the normal sequence effect:", error);
    stopMicrophone();
    microphoneState = "unavailable";
  }
  startMusic();
}

function resumeMicrophone() {
  if (microphoneContext?.state === "suspended") {
    microphoneContext.resume().catch((error) => {
      console.warn("Could not start microphone analysis:", error);
    });
  }
}

function stopMicrophone() {
  if (microphoneStream) microphoneStream.getTracks().forEach((track) => track.stop());
  if (microphoneContext && microphoneContext.state !== "closed") {
    microphoneContext.close().catch((error) => {
      console.warn("Could not close microphone analysis:", error);
    });
  }
  microphoneStream = null;
  microphoneContext = null;
  microphoneAnalyser = null;
  microphoneSamples = null;
  microphoneLevel = 0;
  microphoneUpdatedAt = 0;
  microphoneState = "stopped";
}

function getEffectStrength() {
  if (microphoneState !== "ready" || microphoneContext.state !== "running") return 1;
  microphoneAnalyser.getFloatTimeDomainData(microphoneSamples);
  let sum = 0;
  for (const sample of microphoneSamples) sum += sample * sample;
  const level = Math.sqrt(sum / microphoneSamples.length);
  const target = Math.max(0, Math.min(1,
    (level - MIC_QUIET_LEVEL) / (MIC_LOUD_LEVEL - MIC_QUIET_LEVEL),
  ));
  const now = millis();
  const elapsed = microphoneUpdatedAt ? Math.min(now - microphoneUpdatedAt, 1000) : 0;
  microphoneUpdatedAt = now;
  const smoothing = target > microphoneLevel ? 120 : 450;
  microphoneLevel += (target - microphoneLevel) * (1 - Math.exp(-elapsed / smoothing));
  return 1 - microphoneLevel;
}

function drawMicrophoneStatus() {
  if (microphoneState !== "unavailable" &&
      !(microphoneState === "ready" && microphoneContext.state !== "running")) return;
  push();
  noStroke();
  fill("#ffffff");
  textAlign(CENTER, CENTER);
  textSize(12);
  text(
    microphoneState === "unavailable"
      ? "MICROPHONE UNAVAILABLE · USING NORMAL EFFECT"
      : "CLICK OR PRESS A KEY TO ENABLE MICROPHONE",
    LAYOUT_WIDTH / 2,
    (LAYOUT_HEIGHT + height) / 2 - 75,
  );
  pop();
}

// ==========================================
// MUSIC STATUS MESSAGE
// ==========================================
function drawMusicStatus() {
  const pausedPlayback = playbackTab && musicState === "playing" && music.paused && !music.ended;
  if (musicState !== "blocked" && musicState !== "error" && !pausedPlayback) return;
  push();
  noStroke();
  fill(playbackTab ? "#ffffff" : "#77796f");
  textAlign(CENTER, CENTER);
  textSize(12);
  text(
    playbackTab
      ? "MUSIC UNAVAILABLE · CLICK OR PRESS A KEY TO RETRY"
      : musicState === "blocked"
        ? "CLICK OR PRESS A KEY TO ENABLE MUSIC"
        : "MUSIC UNAVAILABLE · CHECK THE CONSOLE",
    LAYOUT_WIDTH / 2,
    playbackTab ? (LAYOUT_HEIGHT + height) / 2 - 55 : 100,
  );
  pop();
}

// ==========================================
// LOAD CLIP ASSETS
// ==========================================
function loadClipAssets(ids) {
  const videoAssets = new Map();
  for (const id of ids) {
    const asset = clipAssets[id];
    if (asset.image) continue;
    if (asset.videoPath) {
      if (!videoAssets.has(asset.videoPath))
        videoAssets.set(asset.videoPath, []);
      videoAssets.get(asset.videoPath).push(asset);
      continue;
    }

    loadImage(
      asset.path,
      (image) => {
        asset.image = image;

        // Update the screen once the image has loaded
        redraw();
      },

      () => {
        console.warn(`Could not load clip image: ${asset.path}`);
      },
    );
  }

  for (const [path, assets] of videoAssets) {
    loadVideoThumbnail(path, assets);
  }
}

// ==========================================
// VIDEO THUMBNAILS
// ==========================================
function loadVideoThumbnail(path, assets) {
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;

  const releaseVideo = () => {
    video.removeAttribute("src");
    video.load();
  };
  const captureFrame = () => {
    if (!video.videoWidth || !video.videoHeight) {
      console.warn(`Could not capture video thumbnail: ${path}`);
      releaseVideo();
      return;
    }
    const thumbnailWidth = min(320, video.videoWidth);
    const thumbnailHeight = max(
      1,
      round((thumbnailWidth * video.videoHeight) / video.videoWidth),
    );
    const thumbnail = createImage(thumbnailWidth, thumbnailHeight);
    thumbnail.drawingContext.drawImage(
      video,
      0,
      0,
      thumbnailWidth,
      thumbnailHeight,
    );
    for (const asset of assets) asset.image = thumbnail;
    releaseVideo();
    redraw();
  };

  video.addEventListener(
    "error",
    () => {
      console.warn(`Could not load video thumbnail: ${path}`, video.error);
      releaseVideo();
    },
    { once: true },
  );
  video.addEventListener(
    "loadedmetadata",
    () => {
      // Seek to a consistent frame without playing the clip.
      const previewTime = Number.isFinite(video.duration)
        ? min(1, video.duration / 2)
        : 0;
      if (previewTime > 0) {
        video.addEventListener("seeked", captureFrame, { once: true });
        video.currentTime = previewTime;
      } else {
        video.addEventListener("loadeddata", captureFrame, { once: true });
      }
    },
    { once: true },
  );
  video.src = path;
  video.load();
}

// ==========================================
// PLAYBACK IMAGE FALLBACK
// ==========================================
function loadPlaybackImages() {
  for (const id of playbackSequence) {
    const asset = clipAssets[id];
    if (!asset || asset.videoPath || asset.image) continue;
    loadImage(
      asset.path,
      (loaded) => {
        asset.image = loaded;
        redraw();
      },
      () => console.warn(`Could not load clip preview: ${asset.path}`),
    );
  }
}

// ==========================================
// MAIN DRAW LOOP
// ==========================================
function draw() {
  translate((width - LAYOUT_WIDTH) / 2, (height - LAYOUT_HEIGHT) / 2);
  // ------------------------------------------
  // PLAYBACK MODE
  // ------------------------------------------
  if (playbackTab) {
    background("#000000");
    if (!sequencePlaybackStarted &&
        (microphoneState === "pending" || musicState === "idle" || musicState === "pending")) {
      clipStartedAt = millis();
      push();
      fill("#ffffff");
      noStroke();
      textAlign(CENTER, CENTER);
      textSize(16);
      text(
        microphoneState === "pending" ? "Waiting for microphone permission..." : "Loading music...",
        LAYOUT_WIDTH / 2,
        LAYOUT_HEIGHT / 2,
      );
      pop();
      return;
    }
    if (!sequencePlaybackStarted) clipStartedAt = millis();
    sequencePlaybackStarted = true;
    drawPlayback();
    drawMusicStatus();
    drawMicrophoneStatus();
    return;
  }

  // It only redraws when the interface changes.
  background("#f7f5f0");
  drawComposer();
  drawMusicStatus();
}

// ==========================================
// DRAW COMPOSER
// ==========================================
function drawComposer() {
  const bubblesMoving = animateMemoryBubbles();
  textAlign(LEFT, TOP);

  fill("#e9e6de");
  rect(42, 115, 876, 220, 14);
  textSize(12);
  fill("#77796f");
  text("RE · MEMBER", 60, 133);

  const slotY = 164;

  for (let i = 0; i < SEQUENCE_LENGTH; i++) {
    const x = slotX(i);
    fill("#f7f5f0");
    stroke("#d3d0c7");
    strokeWeight(1);
    rect(x, slotY, SLOT_WIDTH, 148, 9);
    noStroke();
    fill("#99998f");
    textAlign(LEFT, TOP);
    textSize(11);
    text(`0${i + 1}`, x + 10, slotY + 9);

    if (
      slots[i] !== null &&
      !(dragging && dragging.source === "slot" && dragging.index === i)
    ) {
      drawClip(slots[i], x + 7, slotY + 28, SLOT_WIDTH - 14, 92);
    } else {
      noFill();
      stroke("#c7c4bb");
      drawingDashedRect(x + 9, slotY + 31, SLOT_WIDTH - 18, 106, 6);
      noStroke();
      fill("#aaa99f");
      textAlign(CENTER, CENTER);
      textSize(12);
      text("Drop a clip here", x + SLOT_WIDTH / 2, slotY + 83);
    }
  }

  for (let i = 0; i < chosen.length; i++) {
    const id = chosen[i];
    const cx = bubbleX[i] ?? (126 + i * 174);
    const cy = bubbleY[i] ?? 474;
    const used = slots.includes(id) || (dragging && dragging.id === id);

    if (used) continue;
    drawMemoryBubble(id, cx, cy, BUBBLE_RADIUS);
  }

  drawPopPin();
  fill("#77796f");
  textSize(12);
  textAlign(LEFT, TOP);
  const count = slots.filter((v) => v !== null).length;
  text(
    `${count} OF ${SEQUENCE_LENGTH} PLACED · DRAG THE PIN OR DOUBLE-CLICK A BUBBLE TO POP`,
    42,
    664,
  );

  const ready = count === SEQUENCE_LENGTH;
  noStroke();
  fill(ready ? "#252823" : "#d4d2cb");
  rect(764, 644, 154, 46, 10);
  fill(ready ? "#ffffff" : "#8e8e86");
  textAlign(CENTER, CENTER);
  textSize(14);
  text("Play sequence  →", 841, 667);

  if (dragging) {
    drawMemoryBubble(
      dragging.id,
      mouseX - (width - LAYOUT_WIDTH) / 2,
      mouseY - (height - LAYOUT_HEIGHT) / 2,
      58,
    );
  }
  drawPopEffects();
  if (!bubblesMoving && popEffects.length === 0 && !dragging && !pinDragging) noLoop();
}

// ==========================================
// PIN AND BUBBLE ANIMATION
// ==========================================
function drawPopPin() {
  const x = pinDragging ? mouseX - (width - LAYOUT_WIDTH) / 2 : PIN_X;
  const y = pinDragging ? mouseY - (height - LAYOUT_HEIGHT) / 2 : PIN_Y;
  push();
  noStroke();
  fill("#252823");
  ellipse(x, y, PIN_RADIUS * 2);
  textAlign(CENTER, CENTER);
  textSize(25);
  text("📌", x, y);
  fill("#77796f");
  textSize(11);
  text("DRAG PIN TO POP", PIN_X, PIN_Y + 38);
  pop();
}

function animateMemoryBubbles() {
  let moving = false;
  for (let i = 0; i < chosen.length; i++) {
    if (slots.includes(chosen[i]) || (dragging && dragging.id === chosen[i]))
      continue;
    
    // Update wander direction randomly
    bubbleWanderX[i] += random(-0.1, 0.1);
    bubbleWanderY[i] += random(-0.1, 0.1);
    
    // Constrain wander speed
    bubbleWanderX[i] = constrain(bubbleWanderX[i], -2, 2);
    bubbleWanderY[i] = constrain(bubbleWanderY[i], -2, 2);
    
    // Update position with wandering
    bubbleX[i] += bubbleWanderX[i];
    bubbleY[i] += bubbleWanderY[i];
    
    // Keep bubbles within bounds with gentle bounce-back
    if (bubbleX[i] < 20) {
      bubbleX[i] = 20;
      bubbleWanderX[i] = abs(bubbleWanderX[i]);
    }
    if (bubbleX[i] > 900) {
      bubbleX[i] = 900;
      bubbleWanderX[i] = -abs(bubbleWanderX[i]);
    }
    if (bubbleY[i] < 50) {
      bubbleY[i] = 50;
      bubbleWanderY[i] = abs(bubbleWanderY[i]);
    }
    if (bubbleY[i] > 500) {
      bubbleY[i] = 500;
      bubbleWanderY[i] = -abs(bubbleWanderY[i]);
    }
    
    moving = true;
  }
  return moving;
}

function drawPopEffects() {
  for (let i = popEffects.length - 1; i >= 0; i--) {
    const effect = popEffects[i];
    effect.frame++;
    const progress = effect.frame / 24;
    noFill();
    stroke(255, 255 * (1 - progress));
    strokeWeight(4 * (1 - progress) + 1);
    ellipse(effect.x, effect.y, 116 + progress * 100);
    noStroke();
    for (const bit of effect.bits) {
      bit.x += bit.vx;
      bit.y += bit.vy;
      bit.vy += 0.18;
      fill(255, 255 * (1 - progress));
      ellipse(bit.x, bit.y, bit.size * (1 - progress));
    }
    if (effect.frame >= 24) popEffects.splice(i, 1);
  }
}

// ==========================================
// DRAW CLIP
// ==========================================
function drawClip(id, x, y, w, h) {
  push();
  const asset = clipAssets[id];
  if (asset && asset.image) {
    image(asset.image, x, y, w, h);
  } else {
    noStroke();
    fill(CLIP_PLACEHOLDER_COLORS[id % CLIP_PLACEHOLDER_COLORS.length]);
    rect(x, y, w, h, 6);
  }
  noFill();
  stroke("#25282322");
  rect(x, y, w, h, 6);
  pop();
}

// ==========================================
// MEMORY BUBBLES
// ==========================================
function drawMemoryBubble(id, cx, cy, radius) {
  push();
  const asset = clipAssets[id];
  drawingContext.save();
  drawingContext.beginPath();
  drawingContext.arc(cx, cy, radius, 0, Math.PI * 2);
  drawingContext.clip();
  if (asset?.image)
    image(asset.image, cx - radius, cy - radius, radius * 2, radius * 2);
  else {
    noStroke();
    fill(CLIP_PLACEHOLDER_COLORS[id % CLIP_PLACEHOLDER_COLORS.length]);
    ellipse(cx, cy, radius * 2, radius * 2);
  }
  drawingContext.restore();
  noFill();
  stroke("#ffffff");
  strokeWeight(3);
  ellipse(cx, cy, radius * 2 + 2, radius * 2 + 2);
  stroke("#25282333");
  strokeWeight(1);
  ellipse(cx, cy, radius * 2 + 6, radius * 2 + 6);
  pop();
}

// ==========================================
// POP AND REPLACE MEMORY
// ==========================================
function popMemory(index) {
  if (index < 0 || index >= chosen.length) return;
  const oldId = chosen[index];
  if (slots.includes(oldId) || replacementQueue.length === 0) return;
  const cx = bubbleX[index] ?? (126 + index * 174);
  const cy = bubbleY[index] ?? 474;
  const bits = Array.from({ length: 14 }, () => {
    const angle = random(TWO_PI);
    const speed = random(2, 7);
    return {
      x: cx,
      y: cy,
      vx: cos(angle) * speed,
      vy: sin(angle) * speed,
      size: random(4, 9),
    };
  });
  popEffects.push({ x: cx, y: cy, frame: 0, bits });
  chosen[index] = replacementQueue.shift();
  replacementQueue.push(oldId);
  loadClipAssets([chosen[index]]);
  bubbleY[index] = -70;
  bubbleVelocity[index] = 0;
  loop();
}

// ==========================================
// DRAWING AND HIT-TEST HELPERS
// ==========================================
function drawingDashedRect(x, y, w, h, r) {
  drawingDashLine(x + r, y, x + w - r, y);
  drawingDashLine(x + w, y + r, x + w, y + h - r);
  drawingDashLine(x + w - r, y + h, x + r, y + h);
  drawingDashLine(x, y + h - r, x, y + r);
}

function drawingDashLine(x1, y1, x2, y2) {
  const distance = dist(x1, y1, x2, y2);
  const pieces = floor(distance / 8);
  for (let i = 0; i < pieces; i += 2) {
    line(
      lerp(x1, x2, i / pieces),
      lerp(y1, y2, i / pieces),
      lerp(x1, x2, min(i + 1, pieces) / pieces),
      lerp(y1, y2, min(i + 1, pieces) / pieces),
    );
  }
}

function slotX(index) {
  return SLOT_START_X + index * (SLOT_WIDTH + SLOT_GAP);
}

function isInsideBubble(pointerX, pointerY, cx, cy, radius = BUBBLE_HIT_RADIUS) {
  const dx = pointerX - cx;
  const dy = pointerY - cy;
  return dx * dx + dy * dy <= radius * radius;
}

// ==========================================
// MOUSE AND KEYBOARD INTERACTION
// ==========================================
function mousePressed() {
  if (playbackTab) {
    retrySequenceMusic();
    resumeMicrophone();
  }
  else startMusic();
  if (playbackTab) {
    if (typeof handleEffectPreviewClick === "function") handleEffectPreviewClick();
    return;
  }
  loop();

  const pointerX = mouseX - (width - LAYOUT_WIDTH) / 2;
  const pointerY = mouseY - (height - LAYOUT_HEIGHT) / 2;
  const pinDx = pointerX - PIN_X;
  const pinDy = pointerY - PIN_Y;
  if (pinDx * pinDx + pinDy * pinDy <= PIN_RADIUS * PIN_RADIUS) {
    pinDragging = true;
    return;
  }

  for (let i = chosen.length - 1; i >= 0; i--) {
    const id = chosen[i];
    const cx = bubbleX[i] ?? (126 + i * 174);
    const cy = bubbleY[i] ?? 474;
    if (!slots.includes(id) && isInsideBubble(pointerX, pointerY, cx, cy, BUBBLE_RADIUS)) {
      dragging = {
        id: id,
        source: "tray",
        index: i,
      };
      return;
    }
  }

  for (let i = 0; i < SEQUENCE_LENGTH; i++) {
    const x = slotX(i);
    if (
      slots[i] !== null &&
      pointerX >= x &&
      pointerX <= x + SLOT_WIDTH &&
      pointerY >= SLOT_HIT_Y &&
      pointerY <= SLOT_HIT_Y + 148
    ) {
      dragging = {
        id: slots[i],
        source: "slot",
        index: i,
      };
      slots[i] = null;
      return;
    }
  }

  if (
    pointerX >= 764 &&
    pointerX <= 918 &&
    pointerY >= 644 &&
    pointerY <= 690 &&
    slots.every((v) => v !== null)
  ) {
    const url = `playback.html?sequence=${slots.join(",")}`;
    const previousSequenceMusic = window.sequenceMusicState;
    startSequenceMusic();
    const playbackWindow = window.open(
      url,
      "sequencePlayback",
      "popup,width=1000,height=700",
    );
    if (!playbackWindow) {
      const audio = window.sequenceMusicState.audio;
      audio.pause();
      if (previousSequenceMusic && !previousSequenceMusic.audio.ended) {
        window.sequenceMusicState = previousSequenceMusic;
      } else {
        releaseSequenceMusic(audio);
      }
      alert("Please allow pop-ups to play your sequence.");
      return;
    }
    if (previousSequenceMusic) previousSequenceMusic.audio.pause();
    window.lastSequenceMusicState = window.sequenceMusicState;
    playbackWindow.focus();
    resetComposer();
    return;
  }
}

function keyPressed() {
  if (playbackTab) {
    retrySequenceMusic();
    resumeMicrophone();
  }
  else startMusic();
}

function doubleClicked() {
  if (playbackTab) return false;
  const pointerX = mouseX - (width - LAYOUT_WIDTH) / 2;
  const pointerY = mouseY - (height - LAYOUT_HEIGHT) / 2;
  for (let i = 0; i < chosen.length; i++) {
    const id = chosen[i];
    const cx = bubbleX[i] ?? (126 + i * 174);
    const cy = bubbleY[i] ?? 474;
    if (!slots.includes(id) && isInsideBubble(pointerX, pointerY, cx, cy)) {
      dragging = null;
      popMemory(i);
      return false;
    }
  }
  return false;
}

function mouseReleased() {
  if (playbackTab) return;
  if (pinDragging) {
    pinDragging = false;
    const pointerX = mouseX - (width - LAYOUT_WIDTH) / 2;
    const pointerY = mouseY - (height - LAYOUT_HEIGHT) / 2;
    for (let i = 0; i < chosen.length; i++) {
      const cx = bubbleX[i] ?? (126 + i * 174);
      const cy = bubbleY[i] ?? 474;
      if (!slots.includes(chosen[i]) && isInsideBubble(pointerX, pointerY, cx, cy)) {
        popMemory(i);
        break;
      }
    }
    loop();
    return;
  }
  if (!dragging) {
    loop();
    return;
  }
  const pointerX = mouseX - (width - LAYOUT_WIDTH) / 2;
  const pointerY = mouseY - (height - LAYOUT_HEIGHT) / 2;
  const index = floor((pointerX - SLOT_START_X) / (SLOT_WIDTH + SLOT_GAP));
  const inTarget =
    index >= 0 &&
    index < SEQUENCE_LENGTH &&
    pointerX <= slotX(index) + SLOT_WIDTH &&
    pointerY >= SLOT_HIT_Y &&
    pointerY <= SLOT_HIT_Y + 148;

  if (inTarget) {
    const displaced = slots[index];
    slots[index] = dragging.id;
    if (displaced !== null) {
      if (dragging.source === "slot") {
        slots[dragging.index] = displaced;
      }
    }
  } else if (dragging.source === "slot") {
    slots[dragging.index] = dragging.id;
  }
  dragging = null;
  loop();
}

// ==========================================
// WINDOW RESIZING
// ==========================================
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

// ==========================================
// SEQUENCE EFFECT SELECTION
// ==========================================
function getSequenceEffect(sequence) {
  const effectIndex = sequence.reduce(
    (hash, id) => (hash * 31 + id + 1) % MEMORY_EFFECTS.length,
    0,
  );
  return MEMORY_EFFECTS[effectIndex];
}

function getActiveEffect() {
  return typeof getPreviewEffect === "function"
    ? getPreviewEffect()
    : sequenceEffect;
}

// ==========================================
// SEQUENCE PLAYBACK
// ==========================================
function drawPlayback() {
  if (!finished && playbackIndex < playbackSequence.length) {
    const id = playbackSequence[playbackIndex];
    const asset = clipAssets[id];
    const videoEnded =
      asset.videoPath && activeVideoId === id && activeVideo?.elt.ended;
    const imageEnded =
      !asset.videoPath && millis() - clipStartedAt >= IMAGE_PLAYBACK_MS;
    if (videoEnded || imageEnded) {
      stopPlaybackVideo();
      playbackIndex++;
      clipStartedAt = millis();
    }
  }

  finished = playbackIndex >= playbackSequence.length;
  if (finished && microphoneState === "ready") stopMicrophone();
  if (!finished) {
    const id = playbackSequence[playbackIndex];
    const asset = clipAssets[id];
    const margin = min(96, width / 4);
    const clipWidth = max(0, min(width - margin * 2, (height * 700) / 380));
    const clipHeight = (clipWidth * 380) / 700;
    const x = (LAYOUT_WIDTH - clipWidth) / 2;
    const y = (LAYOUT_HEIGHT - clipHeight) / 2;
    const effect = getActiveEffect();
    const strength = getEffectStrength();
    if (asset?.videoPath) {
      drawPlaybackVideo(id, asset.videoPath, x, y, clipWidth, clipHeight, effect, strength);
    } else {
      stopPlaybackVideo();
      if (effect.name === "saturated" && asset?.image) {
        drawSaturatedFrame(
          asset.image.canvas,
          asset.image.width,
          asset.image.height,
          x,
          y,
          clipWidth,
          clipHeight,
        );
      } else if (effect.name === "blur" && asset?.image) {
        drawBlurredFrame(
          asset.image.canvas,
          asset.image.width,
          asset.image.height,
          x,
          y,
          clipWidth,
          clipHeight,
        );
      } else {
        drawClip(id, x, y, clipWidth, clipHeight);
      }
      if ((effect.name === "saturated" || effect.name === "blur") && asset?.image && strength < 1) {
        drawingContext.save();
        drawingContext.globalAlpha *= 1 - strength;
        image(asset.image, x, y, clipWidth, clipHeight);
        drawingContext.restore();
      }
    }
    if (effect.overlay) {
      push();
      noStroke();
      fill(...effect.overlay.slice(0, 3), effect.overlay[3] * strength);
      rect(x, y, clipWidth, clipHeight);
      pop();
    }
    if (effect.name === "vignette") drawVignette(x, y, clipWidth, clipHeight, strength);
  }

  if (playbackSequence.length === 0) return;
  let clipProgress = 0;
  if (!finished) {
    const asset = clipAssets[playbackSequence[playbackIndex]];
    if (
      asset.videoPath &&
      activeVideo &&
      Number.isFinite(activeVideo.elt.duration) &&
      activeVideo.elt.duration > 0
    ) {
      clipProgress = min(
        1,
        activeVideo.elt.currentTime / activeVideo.elt.duration,
      );
    } else if (!asset.videoPath) {
      clipProgress = min(
        1,
        max(0, millis() - clipStartedAt) / IMAGE_PLAYBACK_MS,
      );
    }
  }
  const progress = finished
    ? 1
    : (playbackIndex + clipProgress) / playbackSequence.length;
  const barWidth = max(0, min(700, width - 48));
  const barX = (LAYOUT_WIDTH - barWidth) / 2;
  const barY = (LAYOUT_HEIGHT + height) / 2 - 30;

  push();
  if (finished || playbackError) {
    fill("#ffffff");
    textAlign(CENTER, CENTER);
    textSize(16);
    text(
      playbackError || "",
      LAYOUT_WIDTH / 2,
      LAYOUT_HEIGHT / 2,
    );
  }
  noStroke();
  fill("#77796f");
  rect(barX, barY, barWidth, 6, 3);
  fill("#ffffff");
  if (progress > 0) rect(barX, barY, barWidth * progress, 6, 3);
  pop();
  if (typeof drawEffectButtons === "function") drawEffectButtons();
}

// ==========================================
// VIDEO PLAYBACK
// ==========================================
function drawPlaybackVideo(id, path, x, y, w, h, effect, strength) {
  if (activeVideoId !== id) {
    stopPlaybackVideo();
    activeVideoId = id;
    activeVideo = createVideo(path);
    const video = activeVideo;
    video.hide();
    video.elt.muted = true;
    video.elt.playsInline = true;
    video.elt.addEventListener(
      "error",
      () => {
        if (activeVideo !== video) return;
        playbackError =
          "Could not load this video. Please check the file and reload.";
        console.warn(`Could not load video: ${path}`, video.elt.error);
      },
      { once: true },
    );
    video.elt.play().catch((error) => {
      if (activeVideo !== video) return;
      playbackError =
        "Could not start video playback. Please reload and try again.";
      console.warn("Video playback could not start:", error);
    });
  }
  if (activeVideo?.elt?.readyState >= 2) {
    if (effect.name === "choppy") {
      const now = millis();
      if (!heldVideoFrame) {
        heldVideoFrame = createImage(
          activeVideo.elt.videoWidth,
          activeVideo.elt.videoHeight,
        );
        heldVideoFrameAt = now - CHOPPY_FRAME_MS;
      }
      if (now - heldVideoFrameAt >= CHOPPY_FRAME_MS) {
        heldVideoFrame.drawingContext.drawImage(activeVideo.elt, 0, 0);
        heldVideoFrameAt = now;
      }
      image(heldVideoFrame, x, y, w, h);
    } else if (effect.name === "saturated") {
      drawSaturatedFrame(
        activeVideo.elt,
        activeVideo.elt.videoWidth,
        activeVideo.elt.videoHeight,
        x,
        y,
        w,
        h,
      );
    } else if (effect.name === "blur") {
      drawBlurredFrame(
        activeVideo.elt,
        activeVideo.elt.videoWidth,
        activeVideo.elt.videoHeight,
        x,
        y,
        w,
        h,
      );
    } else {
      image(activeVideo, x, y, w, h);
    }
    if (["choppy", "saturated", "blur"].includes(effect.name) && strength < 1) {
      drawingContext.save();
      drawingContext.globalAlpha *= 1 - strength;
      image(activeVideo, x, y, w, h);
      drawingContext.restore();
    }
  } else {
    noStroke();
    fill("#252823");
    rect(x, y, w, h, 6);
  }
}

// ==========================================
// VIDEO EFFECTS
// ==========================================
function drawSaturatedFrame(source, sourceWidth, sourceHeight, x, y, w, h) {
  const frameWidth = min(640, sourceWidth);
  const frameHeight = max(1, round((frameWidth * sourceHeight) / sourceWidth));
  if (
    !saturatedFrame ||
    saturatedFrame.width !== frameWidth ||
    saturatedFrame.height !== frameHeight
  ) {
    saturatedFrame = createImage(frameWidth, frameHeight);
  }
  const context = saturatedFrame.drawingContext;
  context.drawImage(source, 0, 0, frameWidth, frameHeight);
  const pixels = context.getImageData(0, 0, frameWidth, frameHeight);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const red = pixels.data[i];
    const green = pixels.data[i + 1];
    const blue = pixels.data[i + 2];
    const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    pixels.data[i] = luminance + (red - luminance) * 2;
    pixels.data[i + 1] = luminance + (green - luminance) * 2;
    pixels.data[i + 2] = luminance + (blue - luminance) * 2;
  }
  context.putImageData(pixels, 0, 0);
  image(saturatedFrame, x, y, w, h);
}

function drawBlurredFrame(source, sourceWidth, sourceHeight, x, y, w, h) {
  const frameWidth = min(320, sourceWidth);
  const frameHeight = max(1, round((frameWidth * sourceHeight) / sourceWidth));
  if (
    !blurredFrame ||
    blurredFrame.width !== frameWidth ||
    blurredFrame.height !== frameHeight
  ) {
    blurredFrame = createImage(frameWidth, frameHeight);
    blurBuffer = new Uint8ClampedArray(frameWidth * frameHeight * 4);
  }
  const context = blurredFrame.drawingContext;
  context.drawImage(source, 0, 0, frameWidth, frameHeight);
  context.save();
  if ("filter" in context) context.filter = "blur(4px)";
  if (context.filter === "blur(4px)") {
    context.drawImage(source, 0, 0, frameWidth, frameHeight);
  } else {
    const pixels = context.getImageData(0, 0, frameWidth, frameHeight);
    blurPixels(pixels.data, blurBuffer, frameWidth, frameHeight, 4);
    context.putImageData(pixels, 0, 0);
  }
  context.restore();
  drawingContext.save();
  drawingContext.imageSmoothingEnabled = true;
  image(blurredFrame, x, y, w, h);
  drawingContext.restore();
}

function blurPixels(pixels, buffer, frameWidth, frameHeight, radius) {
  const diameter = radius * 2 + 1;
  for (let channel = 0; channel < 4; channel++) {
    for (let y = 0; y < frameHeight; y++) {
      const row = y * frameWidth;
      let sum = 0;
      for (let offset = -radius; offset <= radius; offset++) {
        const x =
          offset < 0 ? 0 : offset >= frameWidth ? frameWidth - 1 : offset;
        sum += pixels[(row + x) * 4 + channel];
      }
      for (let x = 0; x < frameWidth; x++) {
        buffer[(row + x) * 4 + channel] = sum / diameter;
        const leaving = x > radius ? x - radius : 0;
        const entering =
          x + radius + 1 < frameWidth ? x + radius + 1 : frameWidth - 1;
        sum +=
          pixels[(row + entering) * 4 + channel] -
          pixels[(row + leaving) * 4 + channel];
      }
    }

    for (let x = 0; x < frameWidth; x++) {
      let sum = 0;
      for (let offset = -radius; offset <= radius; offset++) {
        const y =
          offset < 0 ? 0 : offset >= frameHeight ? frameHeight - 1 : offset;
        sum += buffer[(y * frameWidth + x) * 4 + channel];
      }
      for (let y = 0; y < frameHeight; y++) {
        pixels[(y * frameWidth + x) * 4 + channel] = sum / diameter;
        const leaving = y > radius ? y - radius : 0;
        const entering =
          y + radius + 1 < frameHeight ? y + radius + 1 : frameHeight - 1;
        sum +=
          buffer[(entering * frameWidth + x) * 4 + channel] -
          buffer[(leaving * frameWidth + x) * 4 + channel];
      }
    }
  }
}

function drawVignette(x, y, w, h, strength) {
  if (w <= 0 || h <= 0) return;
  drawingContext.save();
  drawingContext.globalAlpha *= strength;
  drawingContext.translate(x + w / 2, y + h / 2);
  drawingContext.scale(w / 2, h / 2);
  const gradient = drawingContext.createRadialGradient(0, 0, 0, 0, 0, 1.42);
  gradient.addColorStop(0, "rgba(0, 0, 0, 0.1)");
  gradient.addColorStop(0.35, "rgba(0, 0, 0, 0.3)");
  gradient.addColorStop(0.72, "rgba(0, 0, 0, 0.6)");
  gradient.addColorStop(1, "rgba(0, 0, 0, 0.9)");
  drawingContext.fillStyle = gradient;
  drawingContext.fillRect(-1, -1, 2, 2);
  drawingContext.restore();
}

// ==========================================
// STOP PLAYBACK VIDEO
// ==========================================
function stopPlaybackVideo() {
  if (!activeVideo) return;
  activeVideo.stop();
  activeVideo.remove();
  activeVideo = null;
  activeVideoId = null;
  heldVideoFrame = null;
}

/*
// Commented out to disable the preview effect controls.
// ==========================================
// EFFECT PREVIEW CONTROLS
// ==========================================
let previewEffect = null;

function getPreviewEffect() {
  return previewEffect || sequenceEffect;
}

function handleEffectPreviewClick() {
  const pointerX = mouseX - (width - LAYOUT_WIDTH) / 2;
  const pointerY = mouseY - (height - LAYOUT_HEIGHT) / 2;
  for (const button of getEffectButtons()) {
    if (
      pointerX >= button.x &&
      pointerX <= button.x + button.w &&
      pointerY >= button.y &&
      pointerY <= button.y + button.h
    ) {
      previewEffect = button.effect;
      heldVideoFrame = null;
      break;
    }
  }
}

function getEffectButtons() {
  const gap = 8;
  const columns = 5;
  const buttonWidth = max(
    0,
    min(100, (width - 48 - gap * (columns - 1)) / columns),
  );
  const startX =
    (LAYOUT_WIDTH - (buttonWidth * columns + gap * (columns - 1))) / 2;
  const startY = (LAYOUT_HEIGHT - height) / 2 + 40;
  return [null, ...MEMORY_EFFECTS].map((effect, index) => ({
    effect,
    x: startX + (index % columns) * (buttonWidth + gap),
    y: startY + floor(index / columns) * 32,
    w: buttonWidth,
    h: 26,
  }));
}

function drawEffectButtons() {
  push();
  noStroke();
  textAlign(CENTER, CENTER);
  textSize(11);
  fill("#ffffff");
  text(
    `PREVIEW EFFECTS · AUTO: ${sequenceEffect.name.toUpperCase()}`,
    LAYOUT_WIDTH / 2,
    (LAYOUT_HEIGHT - height) / 2 + 22,
  );
  for (const button of getEffectButtons()) {
    const selected = previewEffect === button.effect;
    fill(selected ? "#f7f5f0" : "#444640");
    rect(button.x, button.y, button.w, button.h, 6);
    fill(selected ? "#252823" : "#ffffff");
    text(
      button.effect ? button.effect.name.toUpperCase() : "AUTO",
      button.x + button.w / 2,
      button.y + button.h / 2,
    );
  }
  pop();
}
 */