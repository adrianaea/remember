//⋆｡‧˚ʚ🎬ɞ˚‧｡⋆ MON Sequence Study

// Configuration
const CLIP_COUNT = 10;
const PLAYBACK_MS = 5000;
const SEQUENCE_LENGTH = 5;

// Global state
let clips = [];
let chosen = [];
let slots = Array(SEQUENCE_LENGTH).fill(null);
let dragging = null;
let playbackSequence = null;
let playbackStartedAt = 0;
let finished = false;
let playbackTab = false;

// Clip asset registry
const clipAssets = Array.from({ length: CLIP_COUNT }, (_, i) => ({
  id: i,
  name: `Clip ${String(i).padStart(2, "0")}`,
  path: `assets/img${i}.png`,
  image: null,
}));

function setup() {
  createCanvas(960, 720);
  pixelDensity(1);
  textFont("Arial");

  // Always load clip assets (needed for both modes)
  loadClipAssets();

  playbackTab = new URLSearchParams(window.location.search).has("sequence");

  if (playbackTab) {
    // Playback mode: parse sequence from URL
    const ids = new URLSearchParams(window.location.search)
      .get("sequence")
      .split(",")
      .map(Number);
    playbackSequence = ids
      .filter((id) => Number.isInteger(id) && id >= 0 && id < CLIP_COUNT)
      .slice(0, SEQUENCE_LENGTH);
    playbackStartedAt = millis();
  } else {
    // Selection mode: choose 5 random clips
    chosen = shuffle(Array.from({ length: CLIP_COUNT }, (_, i) => i)).slice(
      0,
      SEQUENCE_LENGTH,
    );
  }
}

function loadClipAssets() {
  for (const asset of clipAssets) {
    loadImage(
      asset.path,
      (image) => {
        asset.image = image;
      },
      () => console.warn(`Could not load clip image: ${asset.path}`),
    );
  }
}

function draw() {
  background("#f7f5f0");
  if (playbackTab) drawPlayback();
  else drawComposer();
}

function drawComposer() {
  noStroke();
  fill("#252823");
  textAlign(LEFT, TOP);
  textSize(30);
  fill("#252823");
  text("Build a sequence", 42, 56);
  textSize(14);
  fill("#77796f");
  text(
    "Drag each clip into a slot. Rearrange them until the order feels right.",
    42,
    98,
  );

  fill("#e9e6de");
  rect(42, 145, 876, 230, 14);
  textSize(12);
  fill("#77796f");
  text("YOUR SEQUENCE", 60, 163);
  const slotW = 158,
    gap = 12,
    startX = 60,
    slotY = 194;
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
      fill("#34372f");
      textSize(11);
      text(
        `CLIP ${String(slots[i] + 1).padStart(2, "0")}`,
        x + 10,
        slotY + 124,
      );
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
  text("SELECTED CLIPS  ·  DRAG TO ORDER", 42, 405);
  for (let i = 0; i < chosen.length; i++) {
    const id = chosen[i],
      x = 42 + i * 174,
      y = 430,
      used = slots.includes(id) || (dragging && dragging.id === id);
    if (used) continue;
    drawClip(id, x, y, 160, 120);
    fill("#34372f");
    textSize(12);
    textAlign(LEFT, TOP);
    text(`CLIP ${String(id + 1).padStart(2, "0")}`, x, y + 128);
    fill("#99998f");
    textSize(10);
    text("IMAGE PLACEHOLDER", x, y + 146);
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
    drawClip(dragging.id, mouseX - 72, mouseY - 48, 144, 92);
    noStroke();
    fill("#252823");
    textAlign(CENTER, TOP);
    textSize(11);
    text(
      `CLIP ${String(dragging.id + 1).padStart(2, "0")}`,
      mouseX,
      mouseY + 48,
    );
  }
}

function drawClip(id, x, y, w, h) {
  push();
  const asset = clipAssets[id];
  if (asset && asset.image) {
    image(asset.image, x, y, w, h);
  } else {
    // Fallback: solid color while loading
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
  const distance = dist(x1, y1, x2, y2),
    pieces = floor(distance / 8);
  for (let i = 0; i < pieces; i += 2)
    line(
      lerp(x1, x2, i / pieces),
      lerp(y1, y2, i / pieces),
      lerp(x1, x2, min(i + 1, pieces) / pieces),
      lerp(y1, y2, min(i + 1, pieces) / pieces),
    );
}

function mousePressed() {
  if (playbackTab) return;
  const slotW = 158,
    gap = 12,
    slotY = 194;
  for (let i = 0; i < SEQUENCE_LENGTH; i++) {
    const x = 60 + i * (slotW + gap);
    if (
      slots[i] !== null &&
      mouseX >= x &&
      mouseX <= x + slotW &&
      mouseY >= slotY &&
      mouseY <= slotY + 148
    ) {
      dragging = { id: slots[i], source: "slot", index: i };
      slots[i] = null;
      return;
    }
  }
  for (let i = 0; i < chosen.length; i++) {
    const id = chosen[i],
      x = 42 + i * 174;
    if (
      !slots.includes(id) &&
      mouseX >= x &&
      mouseX <= x + 160 &&
      mouseY >= 430 &&
      mouseY <= 550
    ) {
      dragging = { id, source: "tray", index: i };
      return;
    }
  }
  if (
    mouseX >= 764 &&
    mouseX <= 918 &&
    mouseY >= 644 &&
    mouseY <= 690 &&
    slots.every((v) => v !== null)
  ) {
    const url = `playback.html?sequence=${slots.join(",")}`;
    window.open(url, "_blank", "noopener");
  }
}

function mouseReleased() {
  if (!dragging) return;
  const slotW = 158,
    gap = 12,
    slotY = 194;
  const index = floor((mouseX - 60) / (slotW + gap));
  const inTarget =
    index >= 0 &&
    index < SEQUENCE_LENGTH &&
    mouseX <= 60 + index * (slotW + gap) + slotW &&
    mouseY >= slotY &&
    mouseY <= slotY + 148;
  if (inTarget) {
    const displaced = slots[index];
    slots[index] = dragging.id;
    if (displaced !== null) {
      if (dragging.source === "slot") slots[dragging.index] = displaced;
    }
  } else if (dragging.source === "slot") slots[dragging.index] = dragging.id;
  dragging = null;
}

function drawPlayback() {
  const elapsed = max(0, millis() - playbackStartedAt);
  const index = floor(elapsed / PLAYBACK_MS);
  if (index >= playbackSequence.length) finished = true;
  noStroke();
  fill("#77796f");
  textAlign(CENTER, TOP);
  textSize(13);
  if (finished || playbackSequence.length === 0) {
    fill("#252823");
    textSize(32);
    text(finished ? "Sequence complete" : "No clips to play", width / 2, 150);
    fill("#77796f");
    textSize(15);
    text("You have reached the end of this sequence.", width / 2, 200);
    return;
  }
  const id = playbackSequence[index],
    progress = (elapsed % PLAYBACK_MS) / PLAYBACK_MS;
  fill("#252823");
  textSize(28);
  text(`Clip ${index + 1} of ${playbackSequence.length}`, width / 2, 82);
  fill("#77796f");
  textSize(13);
  text(
    `SELECTED ORDER  ·  ${playbackSequence.map((n) => String(n + 1).padStart(2, "0")).join("  →  ")}`,
    width / 2,
    126,
  );
  drawClip(id, 180, 172, 600, 380);
  fill("#252823");
  textSize(14);
  text(
    `CLIP ${String(id + 1).padStart(2, "0")}  ·  IMAGE PLACEHOLDER`,
    width / 2,
    570,
  );
  noStroke();
  fill("#dedbd3");
  rect(180, 608, 600, 5, 3);
  fill("#6d786d");
  rect(180, 608, 600 * progress, 5, 3);
  fill("#77796f");
  textSize(12);
  text("PLAYING", width / 2, 628);
}
