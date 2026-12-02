// ==========================================
// CONFIGURATION
// ==========================================
const CLIP_COUNT = 10;
const IMAGE_PLAYBACK_MS = 5000;
const VIDEO_PLAYBACK_MS = 10000;
const SEQUENCE_LENGTH = 5;
const LAYOUT_WIDTH = 960;
const LAYOUT_HEIGHT = 720;

// ==========================================
// GLOBAL STATE
// ==========================================
let clips = [];
let chosen = [];
let replacementQueue = [];
let poppedCount = 0;
let bubbleY = [];
let bubbleVelocity = [];
let popEffects = [];
let slots = Array(SEQUENCE_LENGTH).fill(null);
let dragging = null;
let playbackSequence = null;
let playbackStartedAt = 0;
let finished = false;
let playbackTab = false;
let activeVideo = null;
let activeVideoId = null;

// ==========================================
// CLIP ASSET REGISTRY
// ==========================================
const clipAssets = Array.from({ length: CLIP_COUNT }, (_, i) => ({
  id: i,
  name: `Clip ${String(i).padStart(2, "0")}`,
  // Keep the originals as source files; the UI only downloads these small previews.
  path: `assets/thumbs/img${i}.jpg`,
  // Set a path here when this clip has a video. Videos are only created in playback mode.
  videoPath: null,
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
    loadPlaybackImages();
    playbackStartedAt = millis();
    // Playback needs continuous drawing
    loop();
  }

  // ------------------------------------------
  // COMPOSER MODE
  // ------------------------------------------
  else {
    loadClipAssets();
    // Randomly select 5 unique clips from the 10
    const shuffledIds = shuffle(Array.from({ length: CLIP_COUNT }, (_, i) => i));
    chosen = shuffledIds.slice(0, SEQUENCE_LENGTH);
    replacementQueue = shuffledIds.slice(SEQUENCE_LENGTH);
    bubbleY = chosen.map((_, i) => -80 - i * 88);
    bubbleVelocity = chosen.map(() => 0);
    // The composer does NOT need to redraw constantly.
    // It will redraw only when something changes.
    loop();
  }
}

// ==========================================
// LOAD CLIP ASSETS
// ==========================================
function loadClipAssets() {
  for (const asset of clipAssets) {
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
}

// Playback loads only selected image previews. Video files are requested only
// when their clip becomes active in the playback window.
function loadPlaybackImages() {
  for (const id of playbackSequence) {
    const asset = clipAssets[id];
    if (!asset || asset.videoPath || asset.image) continue;
    loadImage(asset.path, (loaded) => {
      asset.image = loaded;
      redraw();
    }, () => console.warn(`Could not load clip preview: ${asset.path}`));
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
    drawPlayback();
    return;
  }

  // ------------------------------------------
  // COMPOSER MODE
  // ------------------------------------------
  // The composer normally runs with noLoop().
  // It only redraws when the interface changes.
  background("#f7f5f0");
  drawComposer();
}

// ==========================================
// DRAW COMPOSER
// ==========================================
function drawComposer() {
  const bubblesMoving = animateMemoryBubbles();
  textAlign(LEFT, TOP);

  fill("#e9e6de");
  rect(42, 145, 876, 230, 14);
  textSize(12);
  fill("#77796f");
  text("RECOLLECTION TABLE · ARRANGE YOUR MEMORIES", 60, 163);

  const slotW = 158;
  const gap = 12;
  const startX = 60;
  const slotY = 194;

  for (let i = 0; i < SEQUENCE_LENGTH; i++) {
    const x = startX + i * (slotW + gap);
    fill("#f7f5f0");
    stroke("#d3d0c7");
    strokeWeight(1);
    rect(x, slotY, slotW, 148, 9);
    noStroke();
    fill("#99998f");
    textAlign(LEFT, TOP);
    textSize(11);
    text(`0${i + 1}`, x + 10, slotY + 9);

    if (
      slots[i] !== null &&
      !(dragging && dragging.source === "slot" && dragging.index === i)
    ) {
      drawClip(slots[i], x + 7, slotY + 28, slotW - 14, 92);
    } else {
      noFill();
      stroke("#c7c4bb");
      drawingDashedRect(x + 9, slotY + 31, slotW - 18, 106, 6);
      noStroke();
      fill("#aaa99f");
      textAlign(CENTER, CENTER);
      textSize(12);
      text("Drop a clip here", x + slotW / 2, slotY + 83);
    }
  }

  textAlign(LEFT, TOP);
  fill("#77796f");
  textSize(12);
  text("MEMORY BUBBLES", 42, 405);
  textAlign(RIGHT, TOP);
  text(`${2 - poppedCount} POP${poppedCount === 1 ? "" : "S"} LEFT`, 918, 405);

  for (let i = 0; i < chosen.length; i++) {
    const id = chosen[i];
    const cx = 126 + i * 174;
    const cy = bubbleY[i] ?? 474;
    const used = slots.includes(id) || (dragging && dragging.id === id);

    if (used) continue;
    drawMemoryBubble(id, cx, cy, 58);
    noStroke();
    fill(poppedCount < 2 ? "#252823" : "#aaa99f");
    if (cy >= 473) rect(cx - 43, 542, 86, 28, 14);
    fill("#ffffff");
    textAlign(CENTER, CENTER);
    textSize(11);
    if (cy >= 473) text("📌 POP", cx, 556);
  }

  fill("#77796f");
  textSize(12);
  textAlign(LEFT, TOP);
  const count = slots.filter((v) => v !== null).length;
  text(`${count} OF ${SEQUENCE_LENGTH} PLACED · DOUBLE-CLICK A BUBBLE OR USE ITS PIN TO POP IT`, 42, 664);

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
  if (!bubblesMoving && popEffects.length === 0 && !dragging) noLoop();
}

function animateMemoryBubbles() {
  let moving = false;
  for (let i = 0; i < chosen.length; i++) {
    if (slots.includes(chosen[i]) || (dragging && dragging.id === chosen[i])) continue;
    if (bubbleY[i] < 474 || bubbleVelocity[i] !== 0) {
      bubbleVelocity[i] += 0.48;
      bubbleY[i] += bubbleVelocity[i];
      if (bubbleY[i] >= 474) {
        bubbleY[i] = 474;
        bubbleVelocity[i] *= -0.38;
        if (abs(bubbleVelocity[i]) < 1.1) bubbleVelocity[i] = 0;
      }
      moving ||= bubbleY[i] < 474 || bubbleVelocity[i] !== 0;
    }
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
    fill(["#c2d4cd", "#d8c7b5", "#c6c9dc", "#d8d3ad", "#c9d2d5"][id % 5]);
    rect(x, y, w, h, 6);
  }
  noFill();
  stroke("#25282322");
  rect(x, y, w, h, 6);
  pop();
}

function drawMemoryBubble(id, cx, cy, radius) {
  push();
  const asset = clipAssets[id];
  drawingContext.save();
  drawingContext.beginPath();
  drawingContext.arc(cx, cy, radius, 0, Math.PI * 2);
  drawingContext.clip();
  if (asset?.image) image(asset.image, cx - radius, cy - radius, radius * 2, radius * 2);
  else {
    noStroke();
    fill(["#c2d4cd", "#d8c7b5", "#c6c9dc", "#d8d3ad", "#c9d2d5"][id % 5]);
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

function popMemory(index) {
  if (poppedCount >= 2 || index < 0 || index >= chosen.length) return;
  const oldId = chosen[index];
  if (slots.includes(oldId) || replacementQueue.length === 0) return;
  const cx = 126 + index * 174;
  const cy = bubbleY[index] ?? 474;
  const bits = Array.from({ length: 14 }, () => {
    const angle = random(TWO_PI);
    const speed = random(2, 7);
    return { x: cx, y: cy, vx: cos(angle) * speed, vy: sin(angle) * speed, size: random(4, 9) };
  });
  popEffects.push({ x: cx, y: cy, frame: 0, bits });
  chosen[index] = replacementQueue.shift();
  bubbleY[index] = -70;
  bubbleVelocity[index] = 0;
  poppedCount++;
  loop();
}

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

function mousePressed() {
  if (playbackTab) return;
  loop();

  const pointerX = mouseX - (width - LAYOUT_WIDTH) / 2;
  const pointerY = mouseY - (height - LAYOUT_HEIGHT) / 2;
  const slotW = 158;
  const gap = 12;
  const slotY = 194;

  for (let i = 0; i < SEQUENCE_LENGTH; i++) {
    const x = 60 + i * (slotW + gap);
    if (
      slots[i] !== null &&
      pointerX >= x &&
      pointerX <= x + slotW &&
      pointerY >= slotY &&
      pointerY <= slotY + 148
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

  // Pin button below each unplaced memory bubble.
  for (let i = 0; i < chosen.length; i++) {
    const id = chosen[i];
    const cx = 126 + i * 174;
    const cy = bubbleY[i] ?? 474;
    const used = slots.includes(id);
    if (!used && cy >= 473 && pointerX >= cx - 43 && pointerX <= cx + 43 && pointerY >= 542 && pointerY <= 570) {
      popMemory(i);
      return;
    }
  }

  for (let i = 0; i < chosen.length; i++) {
    const id = chosen[i];
    const cx = 126 + i * 174;
    const cy = bubbleY[i] ?? 474;
    const dx = pointerX - cx;
    const dy = pointerY - cy;
    if (
      !slots.includes(id) &&
      cy >= 473 &&
      dx * dx + dy * dy <= 58 * 58
    ) {
      dragging = {
        id: id,
        source: "tray",
        index: i,
      };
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
    const playbackWindow = window.open(url, "sequencePlayback", "popup,width=1000,height=700");
    noLoop();
    if (!playbackWindow) {
      alert("Please allow pop-ups to play your sequence.");
      return;
    }
    playbackWindow.focus();
    window.location.reload();
    return;
  }
}

function doubleClicked() {
  if (playbackTab || poppedCount >= 2) return false;
  const pointerX = mouseX - (width - LAYOUT_WIDTH) / 2;
  const pointerY = mouseY - (height - LAYOUT_HEIGHT) / 2;
  for (let i = 0; i < chosen.length; i++) {
    const id = chosen[i];
    const cx = 126 + i * 174;
    const cy = bubbleY[i] ?? 474;
    const dx = pointerX - cx;
    const dy = pointerY - cy;
    if (!slots.includes(id) && cy >= 473 && dx * dx + dy * dy <= 58 * 58) {
      dragging = null;
      popMemory(i);
      return false;
    }
  }
  return false;
}

function mouseReleased() {
  if (playbackTab) return;
  if (!dragging) {
    loop();
    return;
  }
  const pointerX = mouseX - (width - LAYOUT_WIDTH) / 2;
  const pointerY = mouseY - (height - LAYOUT_HEIGHT) / 2;
  const slotW = 158;
  const gap = 12;
  const slotY = 194;

  const index = floor((pointerX - 60) / (slotW + gap));
  const inTarget =
    index >= 0 &&
    index < SEQUENCE_LENGTH &&
    pointerX <= 60 + index * (slotW + gap) + slotW &&
    pointerY >= slotY &&
    pointerY <= slotY + 148;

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

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function drawPlayback() {
  const elapsed = max(0, millis() - playbackStartedAt);
  const durations = playbackSequence.map((id) =>
    clipAssets[id]?.videoPath ? VIDEO_PLAYBACK_MS : IMAGE_PLAYBACK_MS,
  );
  const totalDuration = durations.reduce((sum, duration) => sum + duration, 0);
  let index = 0;
  let clipStart = 0;
  while (index < durations.length - 1 && elapsed >= clipStart + durations[index]) {
    clipStart += durations[index];
    index++;
  }

  if (index >= playbackSequence.length) {
    finished = true;
    stopPlaybackVideo();
  }

  if (!finished) {
    const id = playbackSequence[index];
    const asset = clipAssets[id];
    const margin = min(96, width / 4);
    const clipWidth = max(0, min(width - margin * 2, (height * 700) / 380));
    const clipHeight = (clipWidth * 380) / 700;
    const x = (LAYOUT_WIDTH - clipWidth) / 2;
    const y = (LAYOUT_HEIGHT - clipHeight) / 2;
    if (asset?.videoPath) {
      drawPlaybackVideo(id, asset.videoPath, x, y, clipWidth, clipHeight);
    } else {
      stopPlaybackVideo();
      drawClip(id, x, y, clipWidth, clipHeight);
    }
  }

  if (totalDuration === 0) return;

  const progress = min(elapsed, totalDuration) / totalDuration;
  const barWidth = max(0, min(700, width - 48));
  const barX = (LAYOUT_WIDTH - barWidth) / 2;
  const barY = (LAYOUT_HEIGHT + height) / 2 - 30;
  const formatTime = (ms) => {
    const seconds = floor(ms / 1000);
    return `${floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  };

  push();
  noStroke();
  fill("#77796f");
  rect(barX, barY, barWidth, 6, 3);
  fill("#ffffff");
  if (progress > 0) rect(barX, barY, barWidth * progress, 6, 3);
  pop();
}

function drawPlaybackVideo(id, path, x, y, w, h) {
  if (activeVideoId !== id) {
    stopPlaybackVideo();
    activeVideoId = id;
    activeVideo = createVideo(path);
    activeVideo.hide();
    activeVideo.elt.muted = true;
    activeVideo.elt.playsInline = true;
    activeVideo.elt.play().catch((error) => console.warn("Video playback could not start:", error));
  }
  if (activeVideo?.elt?.readyState >= 2) image(activeVideo, x, y, w, h);
  else {
    noStroke();
    fill("#252823");
    rect(x, y, w, h, 6);
  }
}

function stopPlaybackVideo() {
  if (!activeVideo) return;
  activeVideo.stop();
  activeVideo.remove();
  activeVideo = null;
  activeVideoId = null;
}
