// ---------- Helpers ----------
const $ = sel => document.querySelector(sel);
const $all = sel => Array.from(document.querySelectorAll(sel));

function todayISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function dateToISO(ms) {
  const d = new Date(ms);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function formatDateDisplay(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 2200);
}

// Generic dialog (confirm / prompt) — window.prompt ist in iOS Standalone-PWAs unzuverlässig
function showDialog({ text, withInput = false, placeholder = '', okLabel = 'OK', danger = false, initial = '' }) {
  return new Promise(resolve => {
    const overlay = $('#confirm-dialog');
    const input = $('#dialog-input');
    $('#confirm-text').textContent = text;
    input.value = initial;
    input.placeholder = placeholder;
    input.classList.toggle('hidden', !withInput);
    const okBtn = $('#confirm-ok');
    okBtn.textContent = okLabel;
    okBtn.className = danger ? 'danger-btn' : 'primary-btn';
    overlay.classList.remove('hidden');
    if (withInput) setTimeout(() => input.focus(), 50);

    function cleanup(result) {
      overlay.classList.add('hidden');
      okBtn.removeEventListener('click', onOk);
      $('#confirm-cancel').removeEventListener('click', onCancel);
      resolve(result);
    }
    function onOk() { cleanup(withInput ? (input.value.trim() || null) : true); }
    function onCancel() { cleanup(withInput ? null : false); }
    okBtn.addEventListener('click', onOk);
    $('#confirm-cancel').addEventListener('click', onCancel);
  });
}

// ---------- Navigation ----------
let navStack = [{ view: 'view-lines', title: 'Organoidlinien' }];

function renderNav() {
  $all('.view').forEach(v => v.classList.add('hidden'));
  const top = navStack[navStack.length - 1];
  $('#' + top.view).classList.remove('hidden');
  $('#page-title').textContent = top.title;
  $('#btn-back').classList.toggle('hidden', navStack.length <= 1);
}
function navigateTo(view, title) {
  if (navStack[navStack.length - 1].view === 'view-camera' && view !== 'view-camera') stopCamera();
  navStack.push({ view, title });
  renderNav();
}
function goBack() {
  if (navStack.length <= 1) return;
  if (navStack[navStack.length - 1].view === 'view-camera') stopCamera();
  navStack.pop();
  renderNav();
}
function popToView(viewId) {
  while (navStack.length > 1 && navStack[navStack.length - 1].view !== viewId) {
    if (navStack[navStack.length - 1].view === 'view-camera') stopCamera();
    navStack.pop();
  }
  renderNav();
}

$('#btn-back').addEventListener('click', goBack);
$('#btn-settings').addEventListener('click', () => { navigateTo('view-settings', 'Einstellungen'); renderSettings(); });

// ---------- Chip-Liste (Toggle-Auswahl für Proben-ID / Vergrößerung) ----------
async function renderChipList(container, settingsKey, selected, onSelect, defaults = []) {
  const list = await DB.getSetting(settingsKey, defaults);
  container.innerHTML = '';
  list.forEach(val => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip' + (val === selected ? ' selected' : '');
    chip.textContent = val;
    chip.addEventListener('click', () => onSelect(val));
    container.appendChild(chip);
  });
  const addChip = document.createElement('button');
  addChip.type = 'button';
  addChip.className = 'chip add-new';
  addChip.textContent = '+ neu';
  addChip.addEventListener('click', async () => {
    const val = await showDialog({ text: 'Neuer Wert', withInput: true, okLabel: 'Hinzufügen' });
    if (val) {
      const list2 = await DB.getSetting(settingsKey, defaults);
      if (!list2.includes(val)) { list2.push(val); await DB.setSetting(settingsKey, list2); }
      onSelect(val);
      renderChipList(container, settingsKey, val, onSelect, defaults);
    }
  });
  container.appendChild(addChip);
}
function chipHandler(container, key, formState, field, defaults = []) {
  const select = (val) => {
    formState[field] = val;
    renderChipList(container, key, val, select, defaults);
  };
  return select;
}

// ---------- Lines Übersicht ----------
async function renderLinesView() {
  const lines = await DB.getLines();
  const list = $('#lines-list');
  list.innerHTML = '';
  if (lines.length === 0) {
    list.innerHTML = '<div class="empty-state">Noch keine Organoidlinien.<br>Mit + eine neue Linie anlegen.</div>';
    return;
  }
  lines.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  for (const line of lines) {
    const imgs = await DB.getImagesForLine(line.id);
    imgs.sort((a, b) => b.dateTaken.localeCompare(a.dateTaken));
    const last = imgs[0];
    const card = document.createElement('div');
    card.className = 'line-card';
    const thumbHtml = last
      ? `<img class="line-thumb" src="${URL.createObjectURL(last.blob)}" alt="">`
      : `<div class="line-thumb empty">◌</div>`;
    const lastText = last ? `${imgs.length} Bild${imgs.length === 1 ? '' : 'er'} · zuletzt ${formatDateDisplay(last.dateTaken)}` : 'Noch keine Bilder';
    card.innerHTML = `${thumbHtml}<div class="line-card-info"><p class="line-card-name">${escapeHtml(line.name)}</p><p class="line-card-meta">${lastText}</p></div>`;
    card.addEventListener('click', () => openLine(line.id));
    list.appendChild(card);
  }
}
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

$('#btn-add-line').addEventListener('click', async () => {
  const name = await showDialog({ text: 'Name der neuen Organoidlinie', withInput: true, placeholder: 'z.B. HSCR-014 ganglionär', okLabel: 'Erstellen' });
  if (!name) return;
  const line = { id: uid(), name, createdAt: Date.now() };
  await DB.addLine(line);
  await renderLinesView();
  openLine(line.id);
});

// ---------- Linie Detail / Timeline ----------
let currentLineId = null;
let currentLineObj = null;
let currentRange = 'all';

async function openLine(id) {
  currentLineId = id;
  currentLineObj = await DB.getLine(id);
  currentRange = 'all';
  navigateTo('view-line-detail', currentLineObj.name);
  $('#line-detail-name').textContent = currentLineObj.name;
  $all('.range-tab').forEach(t => t.classList.toggle('active', t.dataset.range === 'all'));
  renderTimeline();
}

$('#range-tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('.range-tab');
  if (!btn) return;
  currentRange = btn.dataset.range;
  $all('.range-tab').forEach(t => t.classList.toggle('active', t === btn));
  renderTimeline();
});

async function renderTimeline() {
  const wrap = $('#timeline');
  wrap.innerHTML = '';
  let imgs = await DB.getImagesForLine(currentLineId);
  if (currentRange !== 'all') {
    const days = parseInt(currentRange, 10);
    const cutoff = todayISO();
    const cutoffMs = Date.now() - days * 86400000;
    imgs = imgs.filter(i => new Date(i.dateTaken + 'T00:00:00').getTime() >= cutoffMs);
  }
  if (imgs.length === 0) {
    wrap.innerHTML = '<div class="empty-state">Noch keine Bilder in diesem Zeitraum.</div>';
    return;
  }
  const byDate = {};
  imgs.forEach(i => { (byDate[i.dateTaken] = byDate[i.dateTaken] || []).push(i); });
  const dates = Object.keys(byDate).sort().reverse();
  for (const date of dates) {
    const group = document.createElement('div');
    const label = document.createElement('div');
    label.className = 'timeline-group-label';
    label.textContent = formatDateDisplay(date);
    group.appendChild(label);
    const grid = document.createElement('div');
    grid.className = 'timeline-grid';
    byDate[date].forEach(img => {
      const el = document.createElement('img');
      el.className = 'timeline-thumb';
      el.src = URL.createObjectURL(img.blob);
      el.addEventListener('click', () => openImageDetail(img.id));
      grid.appendChild(el);
    });
    group.appendChild(grid);
    wrap.appendChild(group);
  }
}

$('#btn-delete-line').addEventListener('click', async () => {
  const ok = await showDialog({
    text: `"${currentLineObj.name}" und alle zugehörigen Bilder wirklich löschen?`,
    okLabel: 'Löschen', danger: true,
  });
  if (!ok) return;
  await DB.deleteImagesForLine(currentLineId);
  await DB.deleteLine(currentLineId);
  popToView('view-lines');
  renderLinesView();
  toast('Linie gelöscht');
});

// ---------- Kamera ----------
let cameraStream = null;
async function startCamera() {
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } }, audio: false
    });
    $('#camera-video').srcObject = cameraStream;
  } catch (err) {
    toast('Kamera-Zugriff nicht möglich');
    goBack();
  }
}
function stopCamera() {
  if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; }
}

$('#btn-camera').addEventListener('click', () => {
  navigateTo('view-camera', 'Foto aufnehmen');
  startCamera();
});

$('#btn-shoot').addEventListener('click', () => {
  const video = $('#camera-video');
  if (!video.videoWidth) return;
  const scale = Math.min(1, WORK_MAX_DIM / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  stopCamera();
  openCropSingle(canvas);
});

// ---------- Crop-Flow ----------
let cropEditor;
let editingBulkIndex = null;
let pendingNewCanvas = null;

function openCropSingle(sourceCanvas) {
  navigateTo('view-crop', 'Zuschneiden');
  cropEditor.load(sourceCanvas);
}
function openCropForBulk(index) {
  editingBulkIndex = index;
  navigateTo('view-crop', 'Zuschneiden');
  cropEditor.load(pendingBulk[index].sourceCanvas, pendingBulk[index].rect);
}

$('#btn-crop-reset').addEventListener('click', () => cropEditor.resetAuto());
$('#btn-crop-confirm').addEventListener('click', () => {
  if (editingBulkIndex !== null) {
    pendingBulk[editingBulkIndex].rect = { ...cropEditor.rect };
    editingBulkIndex = null;
    popToView('view-bulk');
    renderBulkGrid();
  } else {
    pendingNewCanvas = cropEditor.getCroppedCanvas();
    popToView('view-line-detail');
    navigateTo('view-meta', 'Details');
    openMetaForm('new');
  }
});

// ---------- Metadaten-Formular (neu / bulk / bearbeiten) ----------
let metaFormMode = 'new';
let metaFormState = {};
let editingImageId = null;

async function openMetaForm(mode, opts = {}) {
  metaFormMode = mode;
  const previewWrap = $('#meta-preview-wrap');
  const bulkInfo = $('#meta-bulk-info');
  const dateGroup = $('#meta-date-group');
  const dateInput = $('#meta-date');

  if (mode === 'new') {
    previewWrap.classList.remove('hidden');
    bulkInfo.classList.add('hidden');
    dateGroup.classList.remove('hidden');
    $('#meta-preview-img').src = pendingNewCanvas.toDataURL('image/jpeg', 0.85);
    dateInput.value = todayISO();
  } else if (mode === 'bulk') {
    previewWrap.classList.add('hidden');
    bulkInfo.classList.remove('hidden');
    bulkInfo.textContent = `${pendingBulk.length} Bild${pendingBulk.length === 1 ? '' : 'er'} werden mit diesen Angaben gespeichert. Datum je Bild bleibt erhalten.`;
    dateGroup.classList.add('hidden');
  } else if (mode === 'edit') {
    previewWrap.classList.remove('hidden');
    bulkInfo.classList.add('hidden');
    dateGroup.classList.remove('hidden');
    const img = opts.image;
    editingImageId = img.id;
    $('#meta-preview-img').src = URL.createObjectURL(img.blob);
    dateInput.value = img.dateTaken;
  }

  if (mode === 'edit') {
    metaFormState = { probenId: opts.image.probenId, magnification: opts.image.magnification };
    $('#meta-passage').value = opts.image.passage ?? 0;
    $('#meta-notes').value = opts.image.notes || '';
  } else {
    const lastProben = await DB.getSetting('lastProbenId', '');
    const lastMag = await DB.getSetting('lastMagnification', '');
    const lastPassage = await DB.getSetting('lastPassage_' + currentLineId, 0);
    metaFormState = { probenId: lastProben, magnification: lastMag };
    $('#meta-passage').value = lastPassage;
    $('#meta-notes').value = '';
  }

  const probenSelect = chipHandler($('#chip-proben'), 'probenIds', metaFormState, 'probenId', []);
  renderChipList($('#chip-proben'), 'probenIds', metaFormState.probenId, probenSelect, []);
  const magSelect = chipHandler($('#chip-mag'), 'magnifications', metaFormState, 'magnification', ['4x', '10x', '20x', '40x']);
  renderChipList($('#chip-mag'), 'magnifications', metaFormState.magnification, magSelect, ['4x', '10x', '20x', '40x']);
}

$('#passage-minus').addEventListener('click', () => {
  const el = $('#meta-passage');
  el.value = Math.max(0, (parseInt(el.value || '0', 10) - 1));
});
$('#passage-plus').addEventListener('click', () => {
  const el = $('#meta-passage');
  el.value = parseInt(el.value || '0', 10) + 1;
});

$('#meta-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const passage = parseInt($('#meta-passage').value || '0', 10);
  const notes = $('#meta-notes').value.trim();
  const probenId = metaFormState.probenId || '';
  const magnification = metaFormState.magnification || '';

  await DB.setSetting('lastProbenId', probenId);
  await DB.setSetting('lastMagnification', magnification);
  await DB.setSetting('lastPassage_' + currentLineId, passage);

  if (metaFormMode === 'new') {
    const blob = await canvasToBlob(pendingNewCanvas);
    const rec = {
      id: uid(), lineId: currentLineId, blob,
      dateTaken: $('#meta-date').value || todayISO(),
      notes, passage, probenId, magnification, createdAt: Date.now(),
    };
    await DB.addImage(rec);
    pendingNewCanvas = null;
    popToView('view-line-detail');
    renderTimeline();
    toast('Bild gespeichert');

  } else if (metaFormMode === 'bulk') {
    for (const item of pendingBulk) {
      const cropped = cropToRect(item.sourceCanvas, item.rect);
      const blob = await canvasToBlob(cropped);
      const rec = {
        id: uid(), lineId: currentLineId, blob,
        dateTaken: item.date, notes, passage, probenId, magnification, createdAt: Date.now(),
      };
      await DB.addImage(rec);
    }
    toast(`${pendingBulk.length} Bilder gespeichert`);
    pendingBulk = [];
    popToView('view-line-detail');
    renderTimeline();

  } else if (metaFormMode === 'edit') {
    const img = await DB.getImage(editingImageId);
    img.dateTaken = $('#meta-date').value || img.dateTaken;
    img.notes = notes; img.passage = passage; img.probenId = probenId; img.magnification = magnification;
    await DB.updateImage(img);
    goBack();
    renderImageDetail(editingImageId);
    toast('Aktualisiert');
  }
});

// ---------- Bulk-Import alter Bilder ----------
let pendingBulk = [];

$('#btn-import').addEventListener('click', () => $('#file-import').click());
$('#file-import').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []);
  e.target.value = '';
  if (files.length === 0) return;
  toast('Bilder werden verarbeitet…');
  pendingBulk = [];
  for (const file of files) {
    const canvas = await loadFileToCanvas(file);
    const rect = autoDetectRect(canvas);
    const date = file.lastModified ? dateToISO(file.lastModified) : todayISO();
    pendingBulk.push({ sourceCanvas: canvas, rect, date });
  }
  pendingBulk.sort((a, b) => a.date.localeCompare(b.date));
  navigateTo('view-bulk', 'Bilder prüfen');
  renderBulkGrid();
});

function renderBulkGrid() {
  const grid = $('#bulk-grid');
  grid.innerHTML = '';
  pendingBulk.forEach((item, idx) => {
    const cropped = cropToRect(item.sourceCanvas, item.rect);
    const div = document.createElement('div');
    div.className = 'bulk-item';
    div.innerHTML =
      `<img src="${cropped.toDataURL('image/jpeg', 0.8)}" alt="">` +
      `<div class="bulk-date">${formatDateDisplay(item.date)}</div>` +
      `<button type="button" class="bulk-edit" aria-label="Zuschnitt bearbeiten">&#9998;</button>`;
    div.querySelector('.bulk-edit').addEventListener('click', () => openCropForBulk(idx));
    grid.appendChild(div);
  });
}

$('#btn-bulk-save').addEventListener('click', () => {
  if (pendingBulk.length === 0) { toast('Keine Bilder ausgewählt'); return; }
  navigateTo('view-meta', 'Details für alle');
  openMetaForm('bulk');
});
$('#btn-bulk-cancel').addEventListener('click', () => {
  pendingBulk = [];
  popToView('view-line-detail');
});

// ---------- Bild-Detail ----------
let currentImageId = null;

async function openImageDetail(id) {
  currentImageId = id;
  navigateTo('view-image', 'Bild');
  await renderImageDetail(id);
}
async function renderImageDetail(id) {
  const img = await DB.getImage(id);
  if (!img) return;
  $('#image-detail-img').src = URL.createObjectURL(img.blob);
  const rows = [
    ['Datum', formatDateDisplay(img.dateTaken)],
    ['Proben-ID', img.probenId || '–'],
    ['Vergrößerung', img.magnification || '–'],
    ['Passage', (img.passage ?? '') === '' ? '–' : img.passage],
    ['Notizen', img.notes || '–'],
  ];
  $('#image-detail-meta').innerHTML = rows.map(([k, v]) =>
    `<div class="meta-row"><span class="k">${k}</span><span class="v">${escapeHtml(String(v))}</span></div>`
  ).join('');
}
$('#btn-image-edit').addEventListener('click', async () => {
  const img = await DB.getImage(currentImageId);
  navigateTo('view-meta', 'Bearbeiten');
  await openMetaForm('edit', { image: img });
});
$('#btn-image-delete').addEventListener('click', async () => {
  const ok = await showDialog({ text: 'Dieses Bild wirklich löschen?', okLabel: 'Löschen', danger: true });
  if (!ok) return;
  await DB.deleteImage(currentImageId);
  popToView('view-line-detail');
  renderTimeline();
  toast('Bild gelöscht');
});

// ---------- Einstellungen: Export / Import ----------
async function renderSettings() {
  const info = $('#storage-info');
  info.textContent = '';
  if (navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      const usedMB = (est.usage / 1048576).toFixed(1);
      const quotaMB = (est.quota / 1048576).toFixed(0);
      info.textContent = `Belegter Speicher: ca. ${usedMB} MB von ${quotaMB} MB verfügbar.`;
    } catch (e) { /* ignore */ }
  }
}

$('#btn-export').addEventListener('click', async () => {
  toast('Export wird vorbereitet…');
  const { lines, images, settings } = await DB.exportAll();
  const imagesOut = [];
  for (const img of images) {
    const { blob, ...rest } = img;
    imagesOut.push({ ...rest, blobBase64: await blobToBase64(blob) });
  }
  const payload = { version: 1, exportedAt: new Date().toISOString(), lines, images: imagesOut, settings };
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `organoid-backup-${todayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('Export heruntergeladen');
});

$('#btn-import-data').addEventListener('click', () => $('#file-import-data').click());
$('#file-import-data').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    const payload = JSON.parse(text);
    for (const line of payload.lines || []) await DB.addLine(line);
    for (const img of payload.images || []) {
      const { blobBase64, ...rest } = img;
      const blob = await base64ToBlob(blobBase64);
      await DB.addImage({ ...rest, blob });
    }
    for (const s of payload.settings || []) await DB.setSetting(s.key, s.value);
    toast('Backup importiert');
  } catch (err) {
    toast('Import fehlgeschlagen: Datei ungültig');
  }
});

// ---------- Init ----------
initCropEditorGlobal();
function initCropEditorGlobal() { cropEditor = new CropEditor($('#crop-canvas')); }
renderLinesView();
renderNav();
