// Erkennt den runden, hellen Okular-Bereich auf schwarzem Hintergrund
// und bietet einen einfachen Ziehen-zum-Anpassen Crop-Editor auf Canvas-Basis.

const WORK_MAX_DIM = 1000; // Bilder werden intern auf max. diese Kantenlänge begrenzt

function loadFileToCanvas(file, maxDim = WORK_MAX_DIM) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas);
    };
    img.onerror = reject;
    img.src = url;
  });
}

function canvasToBlob(canvas, quality = 0.87) {
  return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
}

// Findet die Bounding Box des hellen (nicht-schwarzen) Bereichs im Bild.
function autoDetectRect(canvas) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const data = ctx.getImageData(0, 0, w, h).data;
  const threshold = 30;
  const stride = 2;
  const colCount = new Float32Array(w);
  const rowCount = new Float32Array(h);

  for (let y = 0; y < h; y += stride) {
    for (let x = 0; x < w; x += stride) {
      const i = (y * w + x) * 4;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum > threshold) {
        colCount[x]++;
        rowCount[y]++;
      }
    }
  }

  const colThresh = Math.max(2, (h / stride) * 0.03);
  const rowThresh = Math.max(2, (w / stride) * 0.03);

  let minX = 0, maxX = w - 1, minY = 0, maxY = h - 1;
  for (let x = 0; x < w; x++) if (colCount[x] >= colThresh) { minX = x; break; }
  for (let x = w - 1; x >= 0; x--) if (colCount[x] >= colThresh) { maxX = x; break; }
  for (let y = 0; y < h; y++) if (rowCount[y] >= rowThresh) { minY = y; break; }
  for (let y = h - 1; y >= 0; y--) if (rowCount[y] >= rowThresh) { maxY = y; break; }

  let rect = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };

  // Fallback: Erkennung unplausibel (z.B. Bild schon ohne Rand) -> ganzes Bild verwenden
  if (rect.w < w * 0.25 || rect.h < h * 0.25) {
    rect = { x: 0, y: 0, w, h };
  } else {
    // kleine Innenreserve, um Restrand zu entfernen
    const padX = rect.w * 0.015, padY = rect.h * 0.015;
    rect = {
      x: rect.x + padX, y: rect.y + padY,
      w: rect.w - 2 * padX, h: rect.h - 2 * padY,
    };
  }
  return rect;
}

class CropEditor {
  constructor(canvasEl) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.dragHandle = null;
    this.dragOffset = { x: 0, y: 0 };
    canvasEl.addEventListener('pointerdown', this.onDown.bind(this));
    window.addEventListener('pointermove', this.onMove.bind(this));
    window.addEventListener('pointerup', this.onUp.bind(this));
  }

  load(sourceCanvas, rect) {
    this.sourceCanvas = sourceCanvas;
    this.canvas.width = sourceCanvas.width;
    this.canvas.height = sourceCanvas.height;
    this.rect = rect ? { ...rect } : autoDetectRect(sourceCanvas);
    this.draw();
  }

  resetAuto() {
    this.rect = autoDetectRect(this.sourceCanvas);
    this.draw();
  }

  corners() {
    const { rect } = this;
    return [
      { name: 'tl', x: rect.x, y: rect.y },
      { name: 'tr', x: rect.x + rect.w, y: rect.y },
      { name: 'bl', x: rect.x, y: rect.y + rect.h },
      { name: 'br', x: rect.x + rect.w, y: rect.y + rect.h },
    ];
  }

  draw() {
    const { ctx, canvas, sourceCanvas, rect } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(sourceCanvas, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 0, canvas.width, rect.y);
    ctx.fillRect(0, rect.y + rect.h, canvas.width, canvas.height - (rect.y + rect.h));
    ctx.fillRect(0, rect.y, rect.x, rect.h);
    ctx.fillRect(rect.x + rect.w, rect.y, canvas.width - (rect.x + rect.w), rect.h);

    ctx.strokeStyle = '#0f6e56';
    ctx.lineWidth = Math.max(2, canvas.width * 0.004);
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

    const hs = Math.max(canvas.width, canvas.height) * 0.022;
    this.corners().forEach(c => {
      ctx.beginPath();
      ctx.arc(c.x, c.y, hs, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#0f6e56';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }

  toCanvasCoords(evt) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: (evt.clientX - r.left) * (this.canvas.width / r.width),
      y: (evt.clientY - r.top) * (this.canvas.height / r.height),
    };
  }

  onDown(evt) {
    const p = this.toCanvasCoords(evt);
    const hitR = Math.max(this.canvas.width, this.canvas.height) * 0.06;
    const hit = this.corners().find(c => Math.hypot(p.x - c.x, p.y - c.y) < hitR);
    if (hit) {
      this.dragHandle = hit.name;
    } else if (p.x > this.rect.x && p.x < this.rect.x + this.rect.w &&
               p.y > this.rect.y && p.y < this.rect.y + this.rect.h) {
      this.dragHandle = 'move';
      this.dragOffset = { x: p.x - this.rect.x, y: p.y - this.rect.y };
    }
    if (this.dragHandle) evt.preventDefault();
  }

  onMove(evt) {
    if (!this.dragHandle) return;
    const p = this.toCanvasCoords(evt);
    const r = this.rect;
    const minSize = Math.min(this.canvas.width, this.canvas.height) * 0.15;

    if (this.dragHandle === 'move') {
      r.x = Math.max(0, Math.min(p.x - this.dragOffset.x, this.canvas.width - r.w));
      r.y = Math.max(0, Math.min(p.y - this.dragOffset.y, this.canvas.height - r.h));
    } else {
      let { x, y, w, h } = r;
      const right = x + w, bottom = y + h;
      if (this.dragHandle === 'tl') {
        x = Math.max(0, Math.min(p.x, right - minSize));
        y = Math.max(0, Math.min(p.y, bottom - minSize));
        w = right - x; h = bottom - y;
      } else if (this.dragHandle === 'tr') {
        const nx = Math.min(Math.max(p.x, x + minSize), this.canvas.width);
        y = Math.max(0, Math.min(p.y, bottom - minSize));
        w = nx - x; h = bottom - y;
      } else if (this.dragHandle === 'bl') {
        x = Math.max(0, Math.min(p.x, right - minSize));
        const ny = Math.min(Math.max(p.y, y + minSize), this.canvas.height);
        w = right - x; h = ny - y;
      } else if (this.dragHandle === 'br') {
        const nx = Math.min(Math.max(p.x, x + minSize), this.canvas.width);
        const ny = Math.min(Math.max(p.y, y + minSize), this.canvas.height);
        w = nx - x; h = ny - y;
      }
      r.x = x; r.y = y; r.w = w; r.h = h;
    }
    this.draw();
    evt.preventDefault();
  }

  onUp() {
    this.dragHandle = null;
  }

  getCroppedCanvas() {
    return cropToRect(this.sourceCanvas, this.rect);
  }
}

function cropToRect(sourceCanvas, rect) {
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(rect.w));
  out.height = Math.max(1, Math.round(rect.h));
  out.getContext('2d').drawImage(
    sourceCanvas, rect.x, rect.y, rect.w, rect.h, 0, 0, out.width, out.height
  );
  return out;
}
