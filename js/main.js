/**
 * Ahilya Udyam Shakti 2027 — Attendee Poster Generator
 * Pure client-side HTML5 Canvas renderer, validation, framing, optional AI cutout, and high-res export.
 */

(() => {
  'use strict';

  const CANVAS_WIDTH = 1152;
  const CANVAS_HEIGHT = 2048;
  const CENTER_X = 566;
  const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
  const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

  const PORTRAIT_BOX = {
    x: 324,
    y: 810,
    w: 484,
    h: 522,
    radius: 22,
  };

  const state = {
    templateImg: null,
    templateReady: false,
    originalPhoto: null,
    cutoutPhoto: null,
    useCutout: false,
    isRemovingBg: false,
    isExporting: false,
    zoom: 1,
    panX: 0,
    panY: 0,
    fontsReady: false,
    fileName: '',
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragInitPanX: 0,
    dragInitPanY: 0,
  };

  // DOM Elements
  const form = document.getElementById('poster-form');
  const fullNameInput = document.getElementById('full-name');
  const designationInput = document.getElementById('designation');
  const cityInput = document.getElementById('city');

  const fullNameError = document.getElementById('full-name-error');
  const designationError = document.getElementById('designation-error');
  const cityError = document.getElementById('city-error');
  const photoError = document.getElementById('photo-error');

  const fullNameCount = document.getElementById('full-name-count');
  const designationCount = document.getElementById('designation-count');
  const cityCount = document.getElementById('city-count');

  const uploadZone = document.getElementById('upload-zone');
  const photoInput = document.getElementById('photo-input');
  const uploadEmpty = document.getElementById('upload-empty');
  const uploadFilled = document.getElementById('upload-filled');
  const photoThumb = document.getElementById('photo-thumb');
  const photoFilename = document.getElementById('photo-filename');
  const changePhotoBtn = document.getElementById('change-photo-btn');
  const removePhotoBtn = document.getElementById('remove-photo-btn');

  const photoTools = document.getElementById('photo-tools');
  const zoomSlider = document.getElementById('zoom-slider');
  const panXSlider = document.getElementById('pan-x-slider');
  const panYSlider = document.getElementById('pan-y-slider');
  const zoomVal = document.getElementById('zoom-val');
  const panXVal = document.getElementById('pan-x-val');
  const panYVal = document.getElementById('pan-y-val');
  const resetFramingBtn = document.getElementById('reset-framing-btn');
  const bgRemoveBtn = document.getElementById('bg-remove-btn');
  const bgSpinner = document.getElementById('bg-spinner');
  const bgRemoveLabel = document.getElementById('bg-remove-label');

  const statusBanner = document.getElementById('status-banner');
  const downloadBtn = document.getElementById('download-btn');
  const downloadSpinner = document.getElementById('download-spinner');
  const downloadIcon = document.getElementById('download-icon');
  const downloadLabel = document.getElementById('download-label');
  const shareBtn = document.getElementById('share-btn');

  const canvas = document.getElementById('poster-canvas');
  const ctx = canvas.getContext('2d');
  const canvasLoader = document.getElementById('canvas-loader');
  const dragTip = document.getElementById('drag-tip');
  const stepPills = document.querySelectorAll('.step-pill');

  /* ------------------------------------------------------------------------
     Initialization
     ------------------------------------------------------------------------ */
  function init() {
    loadTemplate();
    bindEvents();
    updateCounts();
    updateJourneySteps();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        state.fontsReady = true;
        render();
      });
    }

    // Check Web Share API file support
    if (navigator.canShare) {
      try {
        const testFile = new File([''], 'poster.png', { type: 'image/png' });
        if (navigator.canShare({ files: [testFile] })) {
          shareBtn.hidden = false;
        }
      } catch (_) {
        shareBtn.hidden = true;
      }
    }
  }

  function loadTemplate() {
    const img = new Image();
    img.onload = () => {
      state.templateImg = img;
      state.templateReady = true;
      canvasLoader.hidden = true;
      render();
    };
    img.onerror = () => {
      canvasLoader.innerHTML = '<span>Unable to load poster template. Please refresh the page.</span>';
      showStatus('Could not load the official poster template image.', 'error');
    };
    img.src = 'assets/poster-template.jpg';
  }

  function bindEvents() {
    // Live text updates
    [fullNameInput, designationInput, cityInput].forEach((input) => {
      input.addEventListener('input', () => {
        clearFieldError(input);
        updateCounts();
        updateJourneySteps();
        render();
      });
      input.addEventListener('blur', () => {
        if (input.value.trim().length > 0) {
          clearFieldError(input);
        }
      });
    });

    // Upload click & keyboard
    uploadZone.addEventListener('click', (e) => {
      if (e.target === removePhotoBtn || e.target === changePhotoBtn) return;
      photoInput.click();
    });
    uploadZone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        photoInput.click();
      }
    });
    changePhotoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      photoInput.click();
    });
    removePhotoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      clearPhoto();
    });

    // Drag & drop upload
    ['dragenter', 'dragover'].forEach((evt) => {
      uploadZone.addEventListener(evt, (e) => {
        e.preventDefault();
        uploadZone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      uploadZone.addEventListener(evt, (e) => {
        e.preventDefault();
        uploadZone.classList.remove('is-dragover');
      });
    });
    uploadZone.addEventListener('drop', (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handlePhotoFile(file);
    });

    photoInput.addEventListener('change', () => {
      const file = photoInput.files && photoInput.files[0];
      if (file) handlePhotoFile(file);
    });

    // Framing sliders
    zoomSlider.addEventListener('input', () => {
      state.zoom = parseFloat(zoomSlider.value);
      updateSliderReadouts();
      render();
    });
    panXSlider.addEventListener('input', () => {
      state.panX = parseFloat(panXSlider.value);
      updateSliderReadouts();
      render();
    });
    panYSlider.addEventListener('input', () => {
      state.panY = parseFloat(panYSlider.value);
      updateSliderReadouts();
      render();
    });
    resetFramingBtn.addEventListener('click', resetFraming);

    // Optional AI background removal toggle
    bgRemoveBtn.addEventListener('click', toggleBackgroundRemoval);

    // Direct canvas drag-to-pan
    canvas.addEventListener('pointerdown', onCanvasPointerDown);
    window.addEventListener('pointermove', onCanvasPointerMove);
    window.addEventListener('pointerup', onCanvasPointerUp);
    window.addEventListener('pointercancel', onCanvasPointerUp);

    // Form submit -> Download
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      handleDownload();
    });

    // Web Share
    shareBtn.addEventListener('click', handleShare);
  }

  /* ------------------------------------------------------------------------
     Validation & UI Helpers
     ------------------------------------------------------------------------ */
  function updateCounts() {
    fullNameCount.textContent = `${fullNameInput.value.length} / 60`;
    designationCount.textContent = `${designationInput.value.length} / 75`;
    cityCount.textContent = `${cityInput.value.length} / 40`;
  }

  function updateSliderReadouts() {
    zoomVal.textContent = `${state.zoom.toFixed(1)}×`;
    panXVal.textContent = `${Math.round(state.panX)}`;
    panYVal.textContent = `${Math.round(state.panY)}`;
  }

  function updateJourneySteps() {
    const detailsDone =
      fullNameInput.value.trim().length > 0 &&
      designationInput.value.trim().length > 0 &&
      cityInput.value.trim().length > 0;
    const photoDone = Boolean(state.originalPhoto);

    stepPills.forEach((pill) => {
      const step = pill.dataset.step;
      pill.classList.remove('is-active', 'is-done');
      if (step === 'details') {
        pill.classList.add(detailsDone ? 'is-done' : 'is-active');
      } else if (step === 'photo') {
        if (photoDone) pill.classList.add('is-done');
        else if (detailsDone) pill.classList.add('is-active');
      } else if (step === 'preview') {
        if (detailsDone && photoDone) pill.classList.add('is-done');
        else if (photoDone) pill.classList.add('is-active');
      } else if (step === 'download') {
        if (detailsDone && photoDone) pill.classList.add('is-active');
      }
    });
  }

  function setFieldError(input, errorEl, msg) {
    input.classList.add('is-invalid');
    errorEl.textContent = msg;
  }

  function clearFieldError(input) {
    input.classList.remove('is-invalid');
    if (input === fullNameInput) fullNameError.textContent = '';
    if (input === designationInput) designationError.textContent = '';
    if (input === cityInput) cityError.textContent = '';
  }

  function clearPhotoError() {
    uploadZone.classList.remove('is-invalid');
    photoError.textContent = '';
  }

  function showStatus(message, type = 'info') {
    if (!message) {
      statusBanner.hidden = true;
      statusBanner.textContent = '';
      statusBanner.className = 'status-banner';
      return;
    }
    statusBanner.textContent = message;
    statusBanner.className = `status-banner is-${type}`;
    statusBanner.hidden = false;
  }

  function validateForm() {
    let firstInvalid = null;
    let valid = true;

    if (!fullNameInput.value.trim()) {
      setFieldError(fullNameInput, fullNameError, 'Please enter your full name.');
      firstInvalid = firstInvalid || fullNameInput;
      valid = false;
    } else {
      clearFieldError(fullNameInput);
    }

    if (!designationInput.value.trim()) {
      setFieldError(designationInput, designationError, 'Please enter your designation.');
      firstInvalid = firstInvalid || designationInput;
      valid = false;
    } else {
      clearFieldError(designationInput);
    }

    if (!cityInput.value.trim()) {
      setFieldError(cityInput, cityError, 'Please enter your city.');
      firstInvalid = firstInvalid || cityInput;
      valid = false;
    } else {
      clearFieldError(cityInput);
    }

    if (!state.originalPhoto) {
      uploadZone.classList.add('is-invalid');
      photoError.textContent = 'Please upload your profile photo.';
      firstInvalid = firstInvalid || uploadZone;
      valid = false;
    } else {
      clearPhotoError();
    }

    if (!valid && firstInvalid) {
      showStatus('Please complete the highlighted required fields to generate your poster.', 'error');
      firstInvalid.focus({ preventScroll: false });
      firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    return valid;
  }

  /* ------------------------------------------------------------------------
     Photo Upload & Framing
     ------------------------------------------------------------------------ */
  function handlePhotoFile(file) {
    clearPhotoError();

    if (!ALLOWED_TYPES.has(file.type)) {
      uploadZone.classList.add('is-invalid');
      photoError.textContent = 'Unsupported file type. Please choose a JPG, PNG, or WebP image.';
      showStatus('Please upload a JPG, PNG, or WebP photo.', 'error');
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      uploadZone.classList.add('is-invalid');
      photoError.textContent = 'File is larger than 10 MB. Please choose a smaller image.';
      showStatus('Photo exceeds the 10 MB size limit.', 'error');
      return;
    }

    showStatus('Loading your photo…', 'info');
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        // Normalize oversized images cleanly to max 1800px on longest side for fast rendering
        const normalized = normalizeImage(img, 1800);
        state.originalPhoto = normalized;
        state.cutoutPhoto = null;
        state.useCutout = false;
        state.fileName = file.name;

        photoThumb.src = normalized.toDataURL('image/jpeg', 0.85);
        photoFilename.textContent = file.name;
        uploadEmpty.hidden = true;
        uploadFilled.hidden = false;
        photoTools.hidden = false;
        dragTip.hidden = false;
        canvas.classList.add('can-drag');
        bgRemoveLabel.textContent = '✦ Remove Background (AI)';

        resetFraming();
        updateJourneySteps();
        showStatus('Photo added! Adjust zoom or drag the portrait to frame perfectly.', 'success');
      };
      img.onerror = () => {
        uploadZone.classList.add('is-invalid');
        photoError.textContent = 'Could not read this image file. Please try another photo.';
        showStatus('Could not decode the selected image.', 'error');
      };
      img.src = ev.target.result;
    };
    reader.onerror = () => {
      showStatus('Error reading file. Please try again.', 'error');
    };
    reader.readAsDataURL(file);
  }

  function normalizeImage(img, maxDim) {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(img, 0, 0, w, h);
    return off;
  }

  function clearPhoto() {
    state.originalPhoto = null;
    state.cutoutPhoto = null;
    state.useCutout = false;
    state.fileName = '';
    photoInput.value = '';
    photoThumb.src = '';
    uploadEmpty.hidden = false;
    uploadFilled.hidden = true;
    photoTools.hidden = true;
    dragTip.hidden = true;
    canvas.classList.remove('can-drag');
    resetFraming();
    updateJourneySteps();
    showStatus('');
    render();
  }

  function resetFraming() {
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    zoomSlider.value = '1';
    panXSlider.value = '0';
    panYSlider.value = '0';
    updateSliderReadouts();
    render();
  }

  /* ------------------------------------------------------------------------
     Direct Pointer Dragging on Portrait
     ------------------------------------------------------------------------ */
  function onCanvasPointerDown(e) {
    if (!state.originalPhoto) return;
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH;
    const cy = ((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT;

    if (
      cx >= PORTRAIT_BOX.x &&
      cx <= PORTRAIT_BOX.x + PORTRAIT_BOX.w &&
      cy >= PORTRAIT_BOX.y &&
      cy <= PORTRAIT_BOX.y + PORTRAIT_BOX.h
    ) {
      state.dragging = true;
      state.dragStartX = e.clientX;
      state.dragStartY = e.clientY;
      state.dragInitPanX = state.panX;
      state.dragInitPanY = state.panY;
      canvas.classList.add('is-dragging');
      canvas.setPointerCapture(e.pointerId);
    }
  }

  function onCanvasPointerMove(e) {
    if (!state.dragging) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;

    const dx = ((e.clientX - state.dragStartX) * scaleX) / 2;
    const dy = ((e.clientY - state.dragStartY) * scaleY) / 2;

    state.panX = clamp(state.dragInitPanX + dx, -160, 160);
    state.panY = clamp(state.dragInitPanY + dy, -160, 160);

    panXSlider.value = String(Math.round(state.panX));
    panYSlider.value = String(Math.round(state.panY));
    updateSliderReadouts();
    render();
  }

  function onCanvasPointerUp() {
    if (!state.dragging) return;
    state.dragging = false;
    canvas.classList.remove('is-dragging');
  }

  /* ------------------------------------------------------------------------
     Optional On-Device AI Background Removal (MediaPipe Selfie Segmentation)
     ------------------------------------------------------------------------ */
  async function toggleBackgroundRemoval() {
    if (!state.originalPhoto || state.isRemovingBg) return;

    if (state.useCutout) {
      state.useCutout = false;
      bgRemoveLabel.textContent = '✦ Remove Background (AI)';
      render();
      return;
    }

    if (state.cutoutPhoto) {
      state.useCutout = true;
      bgRemoveLabel.textContent = '↺ Restore Original Background';
      render();
      return;
    }

    state.isRemovingBg = true;
    bgRemoveBtn.disabled = true;
    bgSpinner.hidden = false;
    bgRemoveLabel.textContent = 'Removing background…';
    showStatus('Running on-device AI background removal (first use downloads model)…', 'info');

    try {
      const cutout = await runSelfieSegmentation(state.originalPhoto);
      state.cutoutPhoto = cutout;
      state.useCutout = true;
      bgRemoveLabel.textContent = '↺ Restore Original Background';
      showStatus('Background removed! You can switch back anytime.', 'success');
      render();
    } catch (err) {
      console.warn('Background removal unavailable:', err);
      bgRemoveLabel.textContent = '✦ Remove Background (AI)';
      showStatus('Background removal could not run here — keeping your original photo.', 'info');
    } finally {
      state.isRemovingBg = false;
      bgRemoveBtn.disabled = false;
      bgSpinner.hidden = true;
    }
  }

  function loadScriptOnce(src) {
    if (window.SelfieSegmentation) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        existing.addEventListener('load', resolve, { once: true });
        existing.addEventListener('error', reject, { once: true });
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.crossOrigin = 'anonymous';
      s.onload = resolve;
      s.onerror = () => reject(new Error('Failed to load segmentation script'));
      document.head.appendChild(s);
    });
  }

  async function runSelfieSegmentation(sourceCanvas) {
    const cdnBase = 'https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation@0.1.1675465747';
    await loadScriptOnce(`${cdnBase}/selfie_segmentation.js`);

    if (!window.SelfieSegmentation) {
      throw new Error('SelfieSegmentation not initialized');
    }

    const segmenter = new window.SelfieSegmentation({
      locateFile: (file) => `${cdnBase}/${file}`,
    });
    segmenter.setOptions({ modelSelection: 1 });

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        try { segmenter.close(); } catch (_) {}
        reject(new Error('Segmentation timed out'));
      }, 45000);

      segmenter.onResults((results) => {
        clearTimeout(timeout);
        try {
          const out = document.createElement('canvas');
          out.width = sourceCanvas.width;
          out.height = sourceCanvas.height;
          const octx = out.getContext('2d');
          octx.drawImage(results.segmentationMask, 0, 0, out.width, out.height);
          octx.globalCompositeOperation = 'source-in';
          octx.drawImage(sourceCanvas, 0, 0, out.width, out.height);
          octx.globalCompositeOperation = 'source-over';
          try { segmenter.close(); } catch (_) {}
          resolve(out);
        } catch (err) {
          reject(err);
        }
      });

      segmenter.send({ image: sourceCanvas }).catch((err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });
  }

  /* ------------------------------------------------------------------------
     Canvas Rendering
     ------------------------------------------------------------------------ */
  function render() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    if (!state.templateReady) return;

    // 1. Official Poster Template Base
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(state.templateImg, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.restore();

    // 2. "I AM ATTENDING" Dual-Pill Badge
    drawAttendingBadge();

    // 3. Framed Attendee Portrait
    drawPortraitFrame();

    // 4. Full Name Ribbon (overlaps bottom edge of portrait frame cleanly)
    const ribbonBottomY = drawNameRibbon();

    // 5. Designation & City
    drawDesignationAndCity(ribbonBottomY);
  }

  function drawAttendingBadge() {
    ctx.save();
    ctx.translate(CENTER_X, 704);
    ctx.rotate(-0.04); // Subtle -2.3 deg tilt

    // Decorative accent rays at top-right (echoing reference badge)
    ctx.strokeStyle = '#d96b16';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(186, -42);
    ctx.lineTo(206, -64);
    ctx.moveTo(202, -20);
    ctx.lineTo(228, -32);
    ctx.stroke();

    // Top "I AM" white/cream pill
    ctx.save();
    ctx.shadowColor = 'rgba(110, 22, 18, 0.14)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    roundRectPath(ctx, -104, -56, 174, 52, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, -104, -56, 174, 52, 12);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#7d1616';
    ctx.stroke();

    ctx.fillStyle = '#7d1616';
    ctx.font = `italic 800 32px ${getFontStack()}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('I AM', -17, -29);

    // Bottom "ATTENDING" gradient pill
    ctx.save();
    ctx.shadowColor = 'rgba(125, 22, 22, 0.24)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 7;
    const grad = ctx.createLinearGradient(-178, 0, 178, 66);
    grad.addColorStop(0, '#7a1215');
    grad.addColorStop(0.6, '#b4231c');
    grad.addColorStop(1, '#df6a16');
    roundRectPath(ctx, -178, -8, 356, 68, 15);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, -178, -8, 356, 68, 15);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#f2c154';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 800 46px ${getFontStack()}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ATTENDING', 0, 27);

    ctx.restore();
  }

  function drawPortraitFrame() {
    const outerX = 300;
    const outerY = 786;
    const outerW = 532;
    const outerH = 570;

    // Outer gold frame with ambient shadow
    ctx.save();
    ctx.shadowColor = 'rgba(105, 24, 18, 0.18)';
    ctx.shadowBlur = 30;
    ctx.shadowOffsetY = 12;
    const goldGrad = ctx.createLinearGradient(outerX, outerY, outerX + outerW, outerY + outerH);
    goldGrad.addColorStop(0, '#ebc05c');
    goldGrad.addColorStop(0.5, '#d49a2a');
    goldGrad.addColorStop(1, '#b87616');
    roundRectPath(ctx, outerX, outerY, outerW, outerH, 40);
    ctx.fillStyle = goldGrad;
    ctx.fill();
    ctx.restore();

    // Middle white ring
    roundRectPath(ctx, outerX + 10, outerY + 10, outerW - 20, outerH - 20, 32);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Inner maroon trim
    roundRectPath(ctx, outerX + 18, outerY + 18, outerW - 36, outerH - 36, 26);
    ctx.fillStyle = '#7d1616';
    ctx.fill();

    // Clipped portrait viewport
    ctx.save();
    roundRectPath(ctx, PORTRAIT_BOX.x, PORTRAIT_BOX.y, PORTRAIT_BOX.w, PORTRAIT_BOX.h, PORTRAIT_BOX.radius);
    ctx.clip();

    // Warm ivory studio background
    const bgGrad = ctx.createRadialGradient(
      CENTER_X,
      PORTRAIT_BOX.y + PORTRAIT_BOX.h * 0.4,
      40,
      CENTER_X,
      PORTRAIT_BOX.y + PORTRAIT_BOX.h * 0.5,
      360
    );
    bgGrad.addColorStop(0, '#fffdf9');
    bgGrad.addColorStop(1, '#f7e6c8');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(PORTRAIT_BOX.x, PORTRAIT_BOX.y, PORTRAIT_BOX.w, PORTRAIT_BOX.h);

    // Subtle decorative gold arch motif inside backdrop
    ctx.save();
    ctx.strokeStyle = 'rgba(212, 154, 42, 0.14)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(CENTER_X, PORTRAIT_BOX.y + 230, 200, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTER_X, PORTRAIT_BOX.y + 230, 175, Math.PI, 0);
    ctx.stroke();
    ctx.restore();

    const activePhoto = state.useCutout && state.cutoutPhoto ? state.cutoutPhoto : state.originalPhoto;

    if (activePhoto) {
      drawFramedPhoto(activePhoto);
    } else {
      drawPlaceholderSilhouette();
    }

    ctx.restore();
  }

  function drawFramedPhoto(img) {
    const iw = img.width;
    const ih = img.height;
    const baseScale = Math.max(PORTRAIT_BOX.w / iw, PORTRAIT_BOX.h / ih);
    const scale = baseScale * state.zoom;

    const drawW = iw * scale;
    const drawH = ih * scale;

    const dx = PORTRAIT_BOX.x + (PORTRAIT_BOX.w - drawW) / 2 + state.panX * 2;
    const dy = PORTRAIT_BOX.y + (PORTRAIT_BOX.h - drawH) * 0.22 + state.panY * 2;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, dx, dy, drawW, drawH);
    ctx.restore();
  }

  function drawPlaceholderSilhouette() {
    ctx.save();
    ctx.fillStyle = 'rgba(125, 22, 22, 0.15)';
    // Head
    ctx.beginPath();
    ctx.arc(CENTER_X, PORTRAIT_BOX.y + 195, 76, 0, Math.PI * 2);
    ctx.fill();
    // Shoulders
    ctx.beginPath();
    ctx.ellipse(CENTER_X, PORTRAIT_BOX.y + 425, 165, 130, 0, Math.PI, 0);
    ctx.fill();

    ctx.fillStyle = '#8b4d3b';
    ctx.font = `700 26px ${getFontStack()}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('YOUR PHOTO HERE', CENTER_X, PORTRAIT_BOX.y + 448);
    ctx.restore();
  }

  function drawNameRibbon() {
    const rawName = fullNameInput.value.trim();
    const isPlaceholder = rawName.length === 0;
    const displayName = (rawName || 'YOUR FULL NAME').toUpperCase();

    const ribbonW = 648;
    const maxTextW = 584;
    const ribbonX = CENTER_X - ribbonW / 2;
    const ribbonY = 1320;

    // Fit name on 1 line (44px -> 26px) or wrap cleanly to 2 lines
    let fontSize = 42;
    let lines = [displayName];

    ctx.font = `800 ${fontSize}px ${getFontStack()}`;
    while (fontSize > 26 && ctx.measureText(displayName).width > maxTextW) {
      fontSize -= 2;
      ctx.font = `800 ${fontSize}px ${getFontStack()}`;
    }

    if (ctx.measureText(displayName).width > maxTextW) {
      fontSize = 28;
      lines = wrapLines(ctx, displayName, maxTextW, `800 ${fontSize}px ${getFontStack()}`, 2);
    }

    const ribbonH = lines.length > 1 ? 116 : 94;

    ctx.save();
    ctx.shadowColor = 'rgba(95, 16, 16, 0.25)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;

    const grad = ctx.createLinearGradient(ribbonX, ribbonY, ribbonX + ribbonW, ribbonY + ribbonH);
    grad.addColorStop(0, '#7a1215');
    grad.addColorStop(0.55, '#a81e1b');
    grad.addColorStop(1, '#c93a1a');
    roundRectPath(ctx, ribbonX, ribbonY, ribbonW, ribbonH, 20);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, ribbonX, ribbonY, ribbonW, ribbonH, 20);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#f2c154';
    ctx.stroke();

    ctx.save();
    ctx.fillStyle = isPlaceholder ? 'rgba(255, 255, 255, 0.72)' : '#ffffff';
    ctx.font = `800 ${fontSize}px ${getFontStack()}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (lines.length === 1) {
      ctx.fillText(lines[0], CENTER_X, ribbonY + ribbonH / 2 + 2);
    } else {
      const lineGap = fontSize * 1.2;
      const startY = ribbonY + ribbonH / 2 - lineGap / 2 + 2;
      lines.forEach((line, idx) => {
        ctx.fillText(line, CENTER_X, startY + idx * lineGap);
      });
    }
    ctx.restore();

    return ribbonY + ribbonH;
  }

  function drawDesignationAndCity(ribbonBottomY) {
    const rawDesignation = designationInput.value.trim();
    const isDesPlaceholder = rawDesignation.length === 0;
    const displayDesignation = rawDesignation || 'Your Designation / Organization';

    const maxDesW = 600;
    let desFontSize = 32;
    ctx.font = `700 ${desFontSize}px ${getFontStack()}`;

    while (desFontSize > 24 && ctx.measureText(displayDesignation).width > maxDesW) {
      desFontSize -= 2;
      ctx.font = `700 ${desFontSize}px ${getFontStack()}`;
    }

    const desLines = wrapLines(
      ctx,
      displayDesignation,
      maxDesW,
      `700 ${desFontSize}px ${getFontStack()}`,
      2
    );

    const desStartY = ribbonBottomY + 34;
    const desLineHeight = desFontSize * 1.24;

    ctx.save();
    ctx.fillStyle = isDesPlaceholder ? '#a4877c' : '#3b1313';
    ctx.font = `700 ${desFontSize}px ${getFontStack()}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    desLines.forEach((line, idx) => {
      ctx.fillText(line, CENTER_X, desStartY + idx * desLineHeight);
    });
    ctx.restore();

    const desBottomY = desStartY + (desLines.length - 1) * desLineHeight + desFontSize / 2;

    // Subtle gold divider
    const dividerY = desBottomY + 18;
    const divGrad = ctx.createLinearGradient(CENTER_X - 95, dividerY, CENTER_X + 95, dividerY);
    divGrad.addColorStop(0, 'rgba(212, 154, 42, 0)');
    divGrad.addColorStop(0.5, 'rgba(212, 154, 42, 0.85)');
    divGrad.addColorStop(1, 'rgba(212, 154, 42, 0)');
    ctx.fillStyle = divGrad;
    ctx.fillRect(CENTER_X - 95, dividerY, 190, 3);

    // City Pill (centered at x=552 so right side stays completely clear of Shrestha Ji portrait)
    const rawCity = cityInput.value.trim();
    const isCityPlaceholder = rawCity.length === 0;
    const displayCity = rawCity || 'Your City';

    const cityCenterX = 552;
    const maxPillW = 490;
    let cityFontSize = 28;
    ctx.font = `700 ${cityFontSize}px ${getFontStack()}`;
    while (cityFontSize > 19 && ctx.measureText(displayCity).width + 92 > maxPillW) {
      cityFontSize -= 1;
      ctx.font = `700 ${cityFontSize}px ${getFontStack()}`;
    }

    const textW = Math.min(ctx.measureText(displayCity).width, maxPillW - 92);
    const pillW = clamp(textW + 96, 220, maxPillW);
    const pillH = 62;
    const pillX = cityCenterX - pillW / 2;
    const pillY = Math.min(dividerY + 20, 1590);

    ctx.save();
    ctx.shadowColor = 'rgba(125, 22, 22, 0.08)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    roundRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = '#fff6e4';
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#d49a2a';
    ctx.stroke();

    // Location pin icon + City text centered together inside pill
    const iconSize = 24;
    const gap = 10;
    const contentW = iconSize + gap + textW;
    const contentStartX = cityCenterX - contentW / 2;
    const contentCenterY = pillY + pillH / 2;

    drawPinIcon(contentStartX + iconSize / 2, contentCenterY, isCityPlaceholder ? '#b08b7d' : '#9c1c1c');

    ctx.save();
    ctx.fillStyle = isCityPlaceholder ? '#9b7c70' : '#7d1616';
    ctx.font = `700 ${cityFontSize}px ${getFontStack()}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayCity, contentStartX + iconSize + gap, contentCenterY + 1, maxPillW - 92);
    ctx.restore();
  }

  function drawPinIcon(cx, cy, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 9.5, Math.PI, 0, false);
    ctx.bezierCurveTo(cx + 9.5, cy + 2, cx, cy + 11, cx, cy + 12.5);
    ctx.bezierCurveTo(cx, cy + 11, cx - 9.5, cy + 2, cx - 9.5, cy - 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fff6e4';
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function wrapLines(context, text, maxWidth, font, maxLines) {
    context.font = font;
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length === 0) return [''];

    const lines = [];
    let current = words[0];

    for (let i = 1; i < words.length; i++) {
      const test = `${current} ${words[i]}`;
      if (context.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
        if (lines.length === maxLines - 1) {
          // Append remaining words and truncate with ellipsis if needed
          const rest = [current, ...words.slice(i + 1)].join(' ');
          lines.push(truncateToFit(context, rest, maxWidth));
          return lines;
        }
      }
    }
    lines.push(truncateToFit(context, current, maxWidth));
    return lines;
  }

  function truncateToFit(context, text, maxWidth) {
    if (context.measureText(text).width <= maxWidth) return text;
    let trimmed = text;
    while (trimmed.length > 1 && context.measureText(`${trimmed}…`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    return `${trimmed.trimEnd()}…`;
  }

  function roundRectPath(context, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + w, y, x + w, y + h, radius);
    context.arcTo(x + w, y + h, x, y + h, radius);
    context.arcTo(x, y + h, x, y, radius);
    context.arcTo(x, y, x + w, y, radius);
    context.closePath();
  }

  function getFontStack() {
    return '"Poppins", "Noto Sans Devanagari", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  /* ------------------------------------------------------------------------
     Export & Share
     ------------------------------------------------------------------------ */
  function getSelectedFormat() {
    const checked = document.querySelector('input[name="exportFormat"]:checked');
    return checked ? checked.value : 'png';
  }

  function getExportFilename(format) {
    const cleanName = fullNameInput.value
      .trim()
      .replace(/[^a-zA-Z0-9\u0900-\u097F]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'Attendee';
    return `Ahilya-Udyam-Shakti-2027-${cleanName}.${format}`;
  }

  async function canvasToBlobAsync(mimeType, quality) {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    render();
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Canvas export returned null'));
        },
        mimeType,
        quality
      );
    });
  }

  async function handleDownload() {
    if (state.isExporting) return;
    if (!state.templateReady) {
      showStatus('Poster template is still loading. Please wait a moment.', 'info');
      return;
    }
    if (!validateForm()) return;

    const format = getSelectedFormat();
    const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
    const quality = format === 'jpg' ? 0.95 : undefined;

    state.isExporting = true;
    downloadBtn.disabled = true;
    downloadSpinner.hidden = false;
    downloadIcon.hidden = true;
    downloadLabel.textContent = 'Generating Poster…';
    showStatus('Preparing your high-resolution poster…', 'info');

    try {
      const blob = await canvasToBlobAsync(mimeType, quality);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = getExportFilename(format);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      showStatus(`Poster downloaded (${format.toUpperCase()}, 1152×2048 px)! Ready to share on LinkedIn, Instagram & WhatsApp.`, 'success');
    } catch (err) {
      console.error('Export failed:', err);
      showStatus('Could not generate the poster download. Please try again.', 'error');
    } finally {
      state.isExporting = false;
      downloadBtn.disabled = false;
      downloadSpinner.hidden = true;
      downloadIcon.hidden = false;
      downloadLabel.textContent = 'Download Poster';
    }
  }

  async function handleShare() {
    if (!validateForm()) return;
    try {
      const blob = await canvasToBlobAsync('image/png');
      const file = new File([blob], getExportFilename('png'), { type: 'image/png' });
      await navigator.share({
        title: 'Ahilya Udyam Shakti 2027 — I Am Attending',
        text: "I'm attending Ahilya Udyam Shakti — Indore's Business & Lifestyle Expo 2027 (15–17 Jan 2027)!",
        files: [file],
      });
    } catch (err) {
      if (err && err.name !== 'AbortError') {
        showStatus('Please use Download Poster to save and share your image.', 'info');
      }
    }
  }

  init();
})();
