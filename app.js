"use strict";

// ── Constants ───────────────────────────────────────────────────────────────
const SIZE = 512;
const IS_MOBILE = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

// ── DOM refs ────────────────────────────────────────────────────────────────
const fileInput = document.getElementById("fileInput");
const pickFileBtn = document.getElementById("pickFileBtn");
const dropzone = document.getElementById("dropzone");
const outputCanvas = document.getElementById("outputCanvas");
const ctx = outputCanvas.getContext("2d");
const statusBar = document.getElementById("statusBar");
const canvasHint = document.getElementById("canvasHint");

const paddingRange = document.getElementById("paddingRange");
const scaleRange = document.getElementById("scaleRange");
const offsetXRange = document.getElementById("offsetXRange");
const offsetYRange = document.getElementById("offsetYRange");
const rotationRange = document.getElementById("rotationRange");
const paddingVal = document.getElementById("paddingVal");
const scaleVal = document.getElementById("scaleVal");
const offsetXVal = document.getElementById("offsetXVal");
const offsetYVal = document.getElementById("offsetYVal");
const rotationVal = document.getElementById("rotationVal");

const flipHBtn = document.getElementById("flipHBtn");
const flipVBtn = document.getElementById("flipVBtn");

const outlineSizeRange = document.getElementById("outlineSizeRange");
const outlineSizeVal = document.getElementById("outlineSizeVal");
const outlineColor = document.getElementById("outlineColor");

const swatches = document.querySelectorAll(".sw:not(.sw-pick)");
const customBg = document.getElementById("customBg");

const downloadPngBtn = document.getElementById("downloadPngBtn");
const downloadWebpBtn = document.getElementById("downloadWebpBtn");
const addToPackBtn = document.getElementById("addToPackBtn");
const sendWaBtn = document.getElementById("sendWaBtn");
const resetBtn = document.getElementById("resetBtn");
const downloadZipBtn = document.getElementById("downloadZipBtn");
const clearPackBtn = document.getElementById("clearPackBtn");
const packGrid = document.getElementById("packGrid");
const packCount = document.getElementById("packCount");

// How-to blocks — show relevant one
const howMobile = document.getElementById("howMobile");
const howDesktop = document.getElementById("howDesktop");
if (IS_MOBILE) {
  howDesktop.style.display = "none";
} else {
  howMobile.style.display = "none";
}

// ── State ────────────────────────────────────────────────────────────────────
const state = {
  image: null,
  fileName: "sticker",
  padding: 36,
  scale: 100,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  outlineSize: 0,
  outlineColor: "#ffffff",
  background: "transparent",
  pack: [], // { blob, url, name }[]
};

// ── Status ───────────────────────────────────────────────────────────────────
function setStatus(msg, tone = "") {
  statusBar.textContent = msg;
  statusBar.className = "status-card" + (tone ? " " + tone : "");
}

// ── Label sync ───────────────────────────────────────────────────────────────
function syncLabels() {
  paddingVal.textContent = paddingRange.value;
  scaleVal.textContent = scaleRange.value;
  offsetXVal.textContent = offsetXRange.value;
  offsetYVal.textContent = offsetYRange.value;
  rotationVal.textContent = rotationRange.value;
  outlineSizeVal.textContent = outlineSizeRange.value;
}

// ── Outline builder ──────────────────────────────────────────────────────────
// Draws the image at (dx,dy,dw,dh) on a temp canvas, then copies it 24 times
// in a radial pattern to produce a coloured silhouette `size` px larger.
function buildOutlineCanvas(img, dx, dy, dw, dh, size, color) {
  const temp = document.createElement("canvas");
  temp.width = temp.height = SIZE;
  temp.getContext("2d").drawImage(img, dx, dy, dw, dh);

  const out = document.createElement("canvas");
  out.width = out.height = SIZE;
  const oCtx = out.getContext("2d");

  const STEPS = 24;
  for (let i = 0; i < STEPS; i++) {
    const angle = (i / STEPS) * 2 * Math.PI;
    oCtx.drawImage(temp, Math.cos(angle) * size, Math.sin(angle) * size);
  }

  // Tint every visible pixel with the chosen colour
  oCtx.globalCompositeOperation = "source-in";
  oCtx.fillStyle = color;
  oCtx.fillRect(0, 0, SIZE, SIZE);

  return out;
}

// ── Canvas render ────────────────────────────────────────────────────────────
function drawCanvas() {
  ctx.clearRect(0, 0, SIZE, SIZE);

  if (state.background && state.background !== "transparent") {
    ctx.fillStyle = state.background;
    ctx.fillRect(0, 0, SIZE, SIZE);
  }

  if (!state.image) {
    drawPlaceholder();
    return;
  }

  const padding = state.padding;
  const zoom = state.scale / 100;
  const avail = SIZE - padding * 2;
  const nw = state.image.naturalWidth;
  const nh = state.image.naturalHeight;
  const fit = Math.min(avail / nw, avail / nh);
  const dw = nw * fit * zoom;
  const dh = nh * fit * zoom;
  const dx = (SIZE - dw) / 2 + state.offsetX;
  const dy = (SIZE - dh) / 2 + state.offsetY;

  // Apply rotation + flip around canvas centre
  ctx.save();
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.rotate((state.rotation * Math.PI) / 180);
  ctx.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
  ctx.translate(-SIZE / 2, -SIZE / 2);

  // Outline sits behind the image
  if (state.outlineSize > 0) {
    ctx.drawImage(
      buildOutlineCanvas(
        state.image,
        dx,
        dy,
        dw,
        dh,
        state.outlineSize,
        state.outlineColor,
      ),
      0,
      0,
    );
  }

  ctx.drawImage(state.image, dx, dy, dw, dh);
  ctx.restore();
}

function drawPlaceholder() {
  ctx.save();
  ctx.fillStyle = "rgba(226,232,240,0.6)";
  ctx.fillRect(20, 20, SIZE - 40, SIZE - 40);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 22px Inter, system-ui, sans-serif";
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("512 × 512", SIZE / 2, SIZE / 2 - 16);
  ctx.font = "400 14px Inter, system-ui, sans-serif";
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText("Glisse ou colle ton sticker TikTok", SIZE / 2, SIZE / 2 + 16);
  ctx.restore();
}

// ── File loading ─────────────────────────────────────────────────────────────
function loadFile(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    setStatus(
      "Ce fichier n'est pas une image valide (PNG, JPG ou WEBP).",
      "error",
    );
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      state.image = img;
      state.fileName =
        (file.name || "sticker").replace(/\.[^.]+$/, "") || "sticker";
      canvasHint.textContent = `${img.naturalWidth} × ${img.naturalHeight} px`;
      drawCanvas();
      setStatus(
        `✓ "${state.fileName}" chargé — ajuste puis envoie sur WhatsApp !`,
        "success",
      );
    };
    img.onerror = () =>
      setStatus("Impossible de charger cette image.", "error");
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

// ── Controls ─────────────────────────────────────────────────────────────────
function applyControls() {
  state.padding = Number(paddingRange.value);
  state.scale = Number(scaleRange.value);
  state.offsetX = Number(offsetXRange.value);
  state.offsetY = Number(offsetYRange.value);
  state.rotation = Number(rotationRange.value);
  state.outlineSize = Number(outlineSizeRange.value);
  state.outlineColor = outlineColor.value;
  syncLabels();
  drawCanvas();
}

[
  paddingRange,
  scaleRange,
  offsetXRange,
  offsetYRange,
  rotationRange,
  outlineSizeRange,
  outlineColor,
].forEach((el) => {
  el.addEventListener("input", applyControls);
});

// Flip toggles
flipHBtn.addEventListener("click", () => {
  state.flipH = !state.flipH;
  flipHBtn.classList.toggle("flipped", state.flipH);
  drawCanvas();
});

flipVBtn.addEventListener("click", () => {
  state.flipV = !state.flipV;
  flipVBtn.classList.toggle("flipped", state.flipV);
  drawCanvas();
});

// Background swatches
swatches.forEach((sw) => {
  sw.addEventListener("click", () => {
    document
      .querySelectorAll(".sw")
      .forEach((s) => s.classList.remove("active"));
    sw.classList.add("active");
    state.background = sw.dataset.bg;
    drawCanvas();
  });
});

customBg.addEventListener("input", () => {
  document.querySelectorAll(".sw").forEach((s) => s.classList.remove("active"));
  customBg.classList.add("active");
  state.background = customBg.value;
  drawCanvas();
});

// ── Capture ──────────────────────────────────────────────────────────────────
function captureBlob(mimeType, quality) {
  return new Promise((resolve) => {
    drawCanvas();
    outputCanvas.toBlob(resolve, mimeType, quality);
  });
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Download PNG / WebP ──────────────────────────────────────────────────────
async function downloadFile(mimeType, ext) {
  if (!state.image) {
    setStatus("Importe une image avant de télécharger.", "warning");
    return;
  }
  const blob = await captureBlob(
    mimeType,
    mimeType === "image/webp" ? 0.95 : undefined,
  );
  if (!blob) {
    setStatus("Erreur lors de la génération du fichier.", "error");
    return;
  }
  triggerDownload(blob, `${state.fileName}-stickerflow.${ext}`);
  setStatus(`✓ Sticker téléchargé en ${ext.toUpperCase()}.`, "success");
}

downloadPngBtn.addEventListener("click", () =>
  downloadFile("image/png", "png"),
);
downloadWebpBtn.addEventListener("click", () =>
  downloadFile("image/webp", "webp"),
);

// ── Send to WhatsApp ─────────────────────────────────────────────────────────
// Mobile : Web Share API → système affiche les apps disponibles (WhatsApp inclus).
// Desktop : téléchargement automatique + ouverture de WhatsApp Web pour que
//           l'utilisateur glisse-dépose l'image dans une conversation.
sendWaBtn.addEventListener("click", async () => {
  if (!state.image) {
    setStatus("Importe un sticker avant de l'envoyer.", "warning");
    return;
  }

  const blob = await captureBlob("image/webp", 0.95);
  if (!blob) {
    setStatus("Impossible de préparer le fichier.", "error");
    return;
  }

  const file = new File([blob], `${state.fileName}-stickerflow.webp`, {
    type: "image/webp",
  });

  // ── Chemin 1 : Web Share API (mobile / navigateurs supportés) ──
  if (
    navigator.share &&
    navigator.canShare &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file], title: "Mon sticker WhatsApp" });
      setStatus("✓ Partage effectué depuis ton appareil !", "success");
    } catch (err) {
      if (err.name !== "AbortError") {
        // Partage refusé → fallback download
        triggerDownload(blob, `${state.fileName}-stickerflow.webp`);
        setStatus("Partage annulé — fichier téléchargé à la place.", "warning");
      }
    }
    return;
  }

  // ── Chemin 2 : Desktop fallback ──
  // Télécharge le fichier + ouvre WhatsApp Web automatiquement.
  triggerDownload(blob, `${state.fileName}-stickerflow.webp`);
  setTimeout(() => window.open("https://web.whatsapp.com", "_blank"), 500);
  setStatus(
    "📥 Fichier téléchargé + WhatsApp Web ouvert. Glisse l'image dans une conversation !",
    "success",
  );
});

// ── Pack management ──────────────────────────────────────────────────────────
function renderPack() {
  packCount.textContent = `${state.pack.length} / 30`;

  if (state.pack.length === 0) {
    packGrid.innerHTML =
      '<div class="pack-empty">Ajoute des stickers pour créer un pack</div>';
    return;
  }

  packGrid.innerHTML = "";
  state.pack.forEach((item, idx) => {
    const div = document.createElement("div");
    div.className = "pack-item";

    const img = document.createElement("img");
    img.src = item.url;
    img.alt = `Sticker ${idx + 1}`;

    const overlay = document.createElement("div");
    overlay.className = "pack-remove";
    overlay.textContent = "✕";
    overlay.title = "Retirer du pack";
    overlay.addEventListener("click", (e) => {
      e.stopPropagation();
      URL.revokeObjectURL(item.url);
      state.pack.splice(idx, 1);
      renderPack();
      setStatus(`Sticker #${idx + 1} retiré du pack.`);
    });

    div.append(img, overlay);
    packGrid.appendChild(div);
  });
}

addToPackBtn.addEventListener("click", async () => {
  if (!state.image) {
    setStatus("Importe une image avant d'ajouter au pack.", "warning");
    return;
  }
  if (state.pack.length >= 30) {
    setStatus("Le pack est plein (max 30 stickers).", "warning");
    return;
  }

  const blob = await captureBlob("image/webp", 0.92);
  if (!blob) {
    setStatus("Impossible de capturer le sticker.", "error");
    return;
  }

  const url = URL.createObjectURL(blob);
  state.pack.push({ blob, url, name: state.fileName });
  renderPack();

  // Pop-in animation sur le dernier item
  const items = packGrid.querySelectorAll(".pack-item");
  const newest = items[items.length - 1];
  if (newest) {
    newest.classList.add("new");
    newest.addEventListener(
      "animationend",
      () => newest.classList.remove("new"),
      { once: true },
    );
  }

  setStatus(`✓ Sticker ajouté au pack (${state.pack.length}/30).`, "success");
});

clearPackBtn.addEventListener("click", () => {
  if (!state.pack.length) return;
  state.pack.forEach((i) => URL.revokeObjectURL(i.url));
  state.pack = [];
  renderPack();
  setStatus("Pack vidé.");
});

// ── ZIP download ─────────────────────────────────────────────────────────────
downloadZipBtn.addEventListener("click", async () => {
  if (!state.pack.length) {
    setStatus("Ajoute des stickers au pack avant de télécharger.", "warning");
    return;
  }
  if (typeof JSZip === "undefined") {
    setStatus("JSZip non chargé — vérifie ta connexion.", "error");
    return;
  }

  setStatus("Génération du ZIP…");

  try {
    const zip = new JSZip();
    const folder = zip.folder("stickerflow-pack");

    state.pack.forEach((item, i) => {
      folder.file(
        `${item.name || "sticker"}-${String(i + 1).padStart(2, "0")}.webp`,
        item.blob,
      );
    });

    const zipBlob = await zip.generateAsync({
      type: "blob",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });

    triggerDownload(zipBlob, "stickerflow-pack.zip");
    setStatus(
      `✓ Pack de ${state.pack.length} sticker(s) téléchargé !`,
      "success",
    );
  } catch (err) {
    setStatus("Erreur ZIP : " + err.message, "error");
  }
});

// ── Reset ────────────────────────────────────────────────────────────────────
resetBtn.addEventListener("click", () => {
  state.image = null;
  state.fileName = "sticker";
  state.flipH = false;
  state.flipV = false;

  fileInput.value = "";
  paddingRange.value = 36;
  scaleRange.value = 100;
  offsetXRange.value = 0;
  offsetYRange.value = 0;
  rotationRange.value = 0;
  outlineSizeRange.value = 0;
  outlineColor.value = "#ffffff";

  flipHBtn.classList.remove("flipped");
  flipVBtn.classList.remove("flipped");

  document.querySelectorAll(".sw").forEach((s) => s.classList.remove("active"));
  document.querySelector('[data-bg="transparent"]').classList.add("active");
  state.background = "transparent";

  canvasHint.textContent = "Aucune image";
  syncLabels();
  drawCanvas();
  setStatus("Réinitialisé. Prêt pour un nouveau sticker !");
});

// ── Import events ────────────────────────────────────────────────────────────
pickFileBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  fileInput.click();
});
fileInput.addEventListener("change", (e) => loadFile(e.target.files[0]));

// Whole dropzone is clickable
dropzone.addEventListener("click", () => fileInput.click());

// Drag & drop
["dragenter", "dragover"].forEach((ev) => {
  dropzone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
});
["dragleave", "drop"].forEach((ev) => {
  dropzone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
  });
});
dropzone.addEventListener("drop", (e) => loadFile(e.dataTransfer.files[0]));

// Paste anywhere (Ctrl+V)
window.addEventListener("paste", (e) => {
  for (const item of e.clipboardData?.items ?? []) {
    if (item.type.startsWith("image/")) {
      loadFile(item.getAsFile());
      return;
    }
  }
});

// ── Init ─────────────────────────────────────────────────────────────────────
syncLabels();
drawCanvas();
renderPack();
