// ==========================================
// CONFIGURATION
// ==========================================
const CLIP_COUNT = 10;
const PLAYBACK_MS = 5000; // Placeholder: each image plays for 5 seconds
const SEQUENCE_LENGTH = 5;
const LAYOUT_WIDTH = 960;
const LAYOUT_HEIGHT = 720;

// ==========================================
// GLOBAL STATE
// ==========================================
let clips = [];
let chosen = [];
let slots = Array(SEQUENCE_LENGTH).fill(null);
let dragging = null;
let playbackSequence = null;
let playbackStartedAt = 0;
let finished = false;
let playbackTab = false;

// ==========================================
// CLIP ASSET REGISTRY
// ==========================================
const clipAssets = Array.from({ length: CLIP_COUNT }, (_, i) => ({
  id: i,
  name: `Clip ${String(i).padStart(2, "0")}`,
  path: `assets/img${i}.png`,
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
  // Load images for both composer and playback
  loadClipAssets();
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
    playbackStartedAt = millis();
    // Playback needs continuous drawing
    loop();
  }

  // ------------------------------------------
  // COMPOSER MODE
  // ------------------------------------------
  else {
    // Randomly select 5 unique clips from the 10
    chosen = shuffle(Array.from({ length: CLIP_COUNT }, (_, i) => i)).slice(
      0,
      SEQUENCE_LENGTH,
    );
    // The composer does NOT need to redraw constantly.
    // It will redraw only when something changes.
    noLoop();
    redraw();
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
        // Resize the source image to reduce memory usage.
        // 640px wide is enough for the current prototype.
        image.resize(640, 0);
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
  textAlign(LEFT, TOP);

  fill("#e9e6de");
  rect(42, 145, 876, 230, 14);
  textSize(12);
  fill("#77796f");
  text("YOUR SEQUENCE", 60, 163);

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
  text("CLIP BANK", 42, 405);

  for (let i = 0; i < chosen.length; i++) {
    const id = chosen[i];
    const x = 42 + i * 174;
    const y = 430;
    const used = slots.includes(id) || (dragging && dragging.id === id);

    if (used) continue;
    drawClip(id, x, y, 160, 120);
  }

  fill("#77796f");
  textSize(12);
  textAlign(LEFT, TOP);
  const count = slots.filter((v) => v !== null).length;
  text(`${count} OF ${SEQUENCE_LENGTH} PLACED`, 42, 664);

  const ready = count === SEQUENCE_LENGTH;
  noStroke();
  fill(ready ? "#252823" : "#d4d2cb");
  rect(764, 644, 154, 46, 10);
  fill(ready ? "#ffffff" : "#8e8e86");
  textAlign(CENTER, CENTER);
  textSize(14);
  text("Play sequence  →", 841, 667);

  if (dragging) {
    drawClip(
      dragging.id,
      mouseX - (width - LAYOUT_WIDTH) / 2 - 72,
      mouseY - (height - LAYOUT_HEIGHT) / 2 - 48,
      144,
      92,
    );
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

  for (let i = 0; i < chosen.length; i++) {
    const id = chosen[i];
    const x = 42 + i * 174;
    if (
      !slots.includes(id) &&
      pointerX >= x &&
      pointerX <= x + 160 &&
      pointerY >= 430 &&
      pointerY <= 550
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

function mouseReleased() {
  if (playbackTab) return;
  if (!dragging) {
    noLoop();
    redraw();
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
  noLoop();
  redraw();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function drawPlayback() {
  const elapsed = max(0, millis() - playbackStartedAt);
  const index = floor(elapsed / PLAYBACK_MS);
  const totalDuration = playbackSequence.length * PLAYBACK_MS;

  if (index >= playbackSequence.length) {
    finished = true;
  }

  if (!finished) {
    const id = playbackSequence[index];
    const margin = min(96, width / 4);
    const clipWidth = max(0, min(width - margin * 2, (height * 700) / 380));
    const clipHeight = (clipWidth * 380) / 700;
    drawClip(
      id,
      (LAYOUT_WIDTH - clipWidth) / 2,
      (LAYOUT_HEIGHT - clipHeight) / 2,
      clipWidth,
      clipHeight,
    );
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
