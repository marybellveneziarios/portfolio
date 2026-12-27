(function () {
  if (!document.body.classList.contains('pv-home')) return;
  // Subtle preview sounds, all synthesized with WebAudio so
  // there are no audio files to load. Nothing plays until the
  // visitor interacts: the AudioContext is only created inside
  // a pointer or keyboard gesture, and the brain pop and the
  // breathing chime stay silent until that has happened. The
  // header toggle turns every sound off or on and the choice
  // is remembered. Volumes are kept low on purpose.
  var STORAGE_KEY = 'mvr-portfolio-sound';
  var enabled = true;
  try {
    enabled = window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch (err) { /* storage blocked, default to on */ }

  var ctx = null;
  var master = null;
  var noiseBuffer = null;
  var lastPlayed = {};
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var toggle = document.getElementById('sound-toggle');
  var toggleText = toggle ? toggle.querySelector('.sound-toggle-text') : null;

  function renderToggle() {
    if (!toggle) return;
    toggle.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    toggle.setAttribute('aria-label', enabled
      ? 'Sound on. Turn sound off'
      : 'Sound off. Turn sound on');
    toggle.title = enabled ? 'Sound on' : 'Sound off';
    if (toggleText) toggleText.textContent = enabled ? 'On' : 'Off';
  }
  renderToggle();

  function ensureContext() {
    if (!enabled) return null;
    var AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!ctx) {
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = 0.9;
      if (ctx.createDynamicsCompressor) {
        var compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -24;
        compressor.ratio.value = 8;
        master.connect(compressor);
        compressor.connect(ctx.destination);
      } else {
        master.connect(ctx.destination);
      }
    }
    if (ctx.state === 'suspended' && ctx.resume) {
      var resumed = ctx.resume();
      if (resumed && resumed.catch) resumed.catch(function () {});
    }
    return ctx;
  }

  // A sound only plays when sound is on, the context already
  // exists from an earlier gesture, and the same sound has not
  // just played. The gap keeps fast page flipping from stacking
  // rustles on top of each other.
  function ready(name, minGapMs) {
    if (!enabled || !ctx || document.hidden) return false;
    var now = window.performance ? performance.now() : Date.now();
    if (lastPlayed[name] && now - lastPlayed[name] < minGapMs) return false;
    lastPlayed[name] = now;
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    return true;
  }

  function tone(opts) {
    var start = ctx.currentTime + (opts.delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, start);
    if (opts.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(opts.endFreq, start + opts.dur);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(opts.gain, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + opts.dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + opts.dur + 0.05);
  }

  function getNoiseBuffer() {
    if (noiseBuffer) return noiseBuffer;
    var length = Math.floor(ctx.sampleRate * 1);
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = noiseBuffer.getChannelData(0);
    var last = 0;
    for (var i = 0; i < length; i++) {
      // Slightly smoothed noise reads as paper, not static.
      var white = Math.random() * 2 - 1;
      last = last * 0.55 + white * 0.45;
      data[i] = last;
    }
    return noiseBuffer;
  }

  function paperNoise(opts) {
    var start = ctx.currentTime + (opts.delay || 0);
    var source = ctx.createBufferSource();
    source.buffer = getNoiseBuffer();
    source.loop = true;
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(opts.from, start);
    filter.frequency.exponentialRampToValueAtTime(opts.peak, start + opts.dur * 0.45);
    filter.frequency.exponentialRampToValueAtTime(opts.to, start + opts.dur);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(opts.gain, start + opts.dur * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + opts.dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start, Math.random() * 0.4);
    source.stop(start + opts.dur + 0.05);
  }

  function softThump(delay, gainValue) {
    tone({ type: 'sine', freq: 140, endFreq: 78, delay: delay, dur: 0.2, gain: gainValue });
  }

  var sounds = {
    // Gentle wooden button click.
    click: function () {
      if (!ready('click', 70)) return;
      tone({ type: 'triangle', freq: 540, endFreq: 350, dur: 0.085, gain: 0.04 });
      tone({ type: 'sine', freq: 1080, endFreq: 820, dur: 0.035, gain: 0.01 });
    },
    // One credentials page turning.
    paper: function () {
      if (!ready('paper', 220)) return;
      paperNoise({ dur: 0.5, gain: 0.075, from: 800, peak: 2200, to: 900 });
    },
    // The forest cover swinging open, settling with a soft thump.
    coverOpen: function () {
      if (!ready('cover', 300)) return;
      paperNoise({ dur: 0.75, gain: 0.065, from: 450, peak: 1300, to: 700 });
      softThump(0.55, 0.022);
    },
    // The cover swinging shut and landing.
    coverClose: function () {
      if (!ready('cover', 300)) return;
      paperNoise({ dur: 0.65, gain: 0.065, from: 1200, peak: 900, to: 480 });
      softThump(0.5, 0.032);
    },
    // Quiet breathing chime: higher for in, middle for hold,
    // lower for out, so the phase is clear with eyes closed.
    chime: function (phaseIndex) {
      if (!ready('chime', 500)) return;
      var freq = [659.25, 523.25, 392][phaseIndex] || 523.25;
      tone({ type: 'sine', freq: freq, dur: 1.4, gain: 0.034 });
      tone({ type: 'sine', freq: freq * 2, dur: 0.9, gain: 0.009 });
    },
    // Tiny bubble pop as the brain lands on a stop. The pitch
    // rises Research, Design, Engineering.
    pop: function (stopIndex) {
      if (reducedMotion.matches) return;
      if (!ready('pop', 300)) return;
      var base = [440, 523.25, 587.33][stopIndex] || 523.25;
      tone({ type: 'sine', freq: base * 0.8, endFreq: base * 1.6, dur: 0.14, gain: 0.045 });
    }
  };
  window.PortfolioSound = sounds;

  // First interaction unlocks audio. Capture phase, so the
  // context exists before the click handlers below run.
  ['pointerdown', 'keydown', 'click'].forEach(function (type) {
    document.addEventListener(type, function () { ensureContext(); }, true);
  });

  if (toggle) {
    toggle.addEventListener('click', function () {
      enabled = !enabled;
      try {
        window.localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
      } catch (err) { /* choice just will not be remembered */ }
      renderToggle();
      document.dispatchEvent(new CustomEvent('portfolio-sound-change'));
      if (enabled) {
        ensureContext();
        sounds.click();
      }
    });
  }

  // Gentle click on buttons and button-style links. The
  // credentials controls, the breathing toggle, and the sound
  // toggle have their own sounds, so they are left out here
  // to keep every action to one sound.
  document.addEventListener('click', function (event) {
    if (!enabled || !event.target || !event.target.closest) return;
    if (event.target.closest('#magnifier-root')) return;
    var control = event.target.closest(
      'button, a.inline-flex, .pv-header-contact, .pv-header-statement, ' +
      '.pv-tabs a, .credential-link, .credential-thumb, .pv-social-pill'
    );
    if (!control || control.disabled) return;
    if (control.id === 'sound-toggle' || control.classList.contains('pv-play-breath-btn')) return;
    if (control.classList.contains('skip-link')) return;
    if (control.closest('#credentials') &&
        (control.classList.contains('flip-btn') ||
         control.classList.contains('flip-tab') ||
         control.classList.contains('flip-corner') ||
         control.classList.contains('flip-close-cover') ||
         control.classList.contains('cred-cover-open'))) return;
    sounds.click();
  });

  // Brain pop, timed to the 9 second travel animation. The
  // brain peaks at Research, Design, and Engineering at 7%,
  // 43%, and 79% of each cycle. Reading the animation clock
  // keeps the pop on the visual peak even after the tab was
  // hidden. It only sounds after an interaction has unlocked
  // audio, while the hero is on screen, and never with
  // reduced motion, where the brain does not travel at all.
  var brain = document.querySelector('.pv-brain');
  var brainPath = document.querySelector('.pv-brainpath');
  var brainTimer = null;
  var BRAIN_CYCLE_MS = 9000;
  var BRAIN_PEAKS_MS = [630, 3870, 7110];

  function brainOnScreen() {
    if (!brainPath) return false;
    var rect = brainPath.getBoundingClientRect();
    return rect.bottom > 0 && rect.top < window.innerHeight &&
      rect.right > 0 && rect.left < window.innerWidth;
  }

  function scheduleBrainPop() {
    if (brainTimer) { clearTimeout(brainTimer); brainTimer = null; }
    if (!brain || reducedMotion.matches) return;
    var cycleTime = null;
    if (brain.getAnimations) {
      var animations = brain.getAnimations();
      if (animations.length && animations[0].currentTime != null) {
        cycleTime = animations[0].currentTime % BRAIN_CYCLE_MS;
      }
    }
    if (cycleTime == null) {
      cycleTime = (window.performance ? performance.now() : Date.now()) % BRAIN_CYCLE_MS;
    }
    var stopIndex = 0;
    var delay = null;
    for (var i = 0; i < BRAIN_PEAKS_MS.length; i++) {
      if (BRAIN_PEAKS_MS[i] > cycleTime + 40) {
        stopIndex = i;
        delay = BRAIN_PEAKS_MS[i] - cycleTime;
        break;
      }
    }
    if (delay == null) {
      stopIndex = 0;
      delay = BRAIN_CYCLE_MS - cycleTime + BRAIN_PEAKS_MS[0];
    }
    brainTimer = setTimeout(function () {
      brainTimer = null;
      if (enabled && ctx && !document.hidden &&
          !reducedMotion.matches && brainOnScreen()) {
        sounds.pop(stopIndex);
      }
      scheduleBrainPop();
    }, delay);
  }
  scheduleBrainPop();
  document.addEventListener('visibilitychange', scheduleBrainPop);
  if (reducedMotion.addEventListener) {
    reducedMotion.addEventListener('change', scheduleBrainPop);
  } else if (reducedMotion.addListener) {
    reducedMotion.addListener(scheduleBrainPop);
  }
})();
(function () {
      var finePointer = window.matchMedia('(pointer: fine)');
      var coarsePointer = window.matchMedia('(pointer: coarse)');
      var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (!finePointer.matches || coarsePointer.matches || reducedMotion.matches) return;

      var ZOOM = 1.8;
      var SIZE = 76;
      var LENS = 68;

      document.documentElement.classList.add('magnifier-enabled');

      var root = document.createElement('div');
      root.id = 'magnifier-root';
      root.setAttribute('aria-hidden', 'true');

      var handle = document.createElement('div');
      handle.className = 'magnifier-handle';

      var lens = document.createElement('div');
      lens.className = 'magnifier-lens';

      var viewport = document.createElement('div');
      viewport.className = 'magnifier-clone-viewport';

      var cloneContent = document.createElement('div');
      cloneContent.className = 'magnifier-clone-content ' + document.body.className;
      cloneContent.setAttribute('aria-hidden', 'true');

      var glare = document.createElement('div');
      glare.className = 'magnifier-glare';

      var dot = document.createElement('div');
      dot.className = 'magnifier-center-dot';

      viewport.appendChild(cloneContent);
      lens.appendChild(viewport);
      lens.appendChild(glare);
      root.appendChild(handle);
      root.appendChild(lens);
      root.appendChild(dot);
      document.body.appendChild(root);

      var clonedHeader = null;
      var clonedTabs = null;

      // Interactive state (slider split, breathing phase, static
      // numbers) changes after the clone is built. Copy it across on
      // every lens update so the magnified copy matches the real page.
      function syncDynamicState() {
        var realFrames = document.querySelectorAll('.pv-compare-frame');
        var copyFrames = cloneContent.querySelectorAll('.pv-compare-frame');
        for (var fr = 0; fr < realFrames.length && fr < copyFrames.length; fr++) {
          var split = realFrames[fr].style.getPropertyValue('--pv-split');
          if (split) copyFrames[fr].style.setProperty('--pv-split', split);
        }
        var pairs = [
          ['.pv-play-circle', function (real, copy) {
            copy.textContent = real.textContent;
            copy.className = real.className;
          }],
          ['.pv-play-breath-btn', function (real, copy) {
            copy.textContent = real.textContent;
          }],
          ['.sound-toggle', function (real, copy) {
            copy.className = real.className;
            copy.setAttribute('aria-pressed', real.getAttribute('aria-pressed'));
            var realText = real.querySelector('.sound-toggle-text');
            var copyText = copy.querySelector('.sound-toggle-text');
            if (realText && copyText) copyText.textContent = realText.textContent;
          }]
        ];
        for (var p = 0; p < pairs.length; p++) {
          var realEl = document.querySelector(pairs[p][0]);
          var copyEl = cloneContent.querySelector(pairs[p][0]);
          if (realEl && copyEl) pairs[p][1](realEl, copyEl);
        }
        var realCounts = document.querySelectorAll('.pv-count .pv-count-value');
        var copyCounts = cloneContent.querySelectorAll('.pv-count .pv-count-value');
        for (var c = 0; c < realCounts.length && c < copyCounts.length; c++) {
          copyCounts[c].textContent = realCounts[c].textContent;
        }
      }

      // The real divider tabs are fixed to the viewport edge, so inside
      // the lens clone they must be placed at the matching document
      // position and kept in sync while scrolling, or the magnifier
      // would show empty space where the tabs are.
      function syncClonedTabs() {
        if (!clonedTabs) return;
        var realTabs = document.querySelector('.pv-tabs');
        if (!realTabs) return;
        var r = realTabs.getBoundingClientRect();
        clonedTabs.style.left = (r.left + window.scrollX) + 'px';
        clonedTabs.style.top = (r.top + window.scrollY) + 'px';
        clonedTabs.style.width = r.width + 'px';
        clonedTabs.style.height = r.height + 'px';
        clonedTabs.style.transform = 'none';
      }

      // Real loaded fonts can make the longest vertical tab label longer
      // than the 68px lens even when a fallback-font estimate fits.
      // Measure each cloned label after layout and compress only along
      // its vertical reading axis so the magnified word stays within
      // 56px, leaving margin inside the circular lens.
      function fitClonedTabLabels() {
        if (!clonedTabs) return;
        var previousTransform = cloneContent.style.transform;
        cloneContent.style.transform = 'none';
        var links = clonedTabs.querySelectorAll('a');
        for (var i = 0; i < links.length; i++) {
          var label = links[i].querySelector('.magnifier-tab-label');
          if (!label) {
            label = document.createElement('span');
            label.className = 'magnifier-tab-label';
            label.textContent = links[i].textContent.trim();
            links[i].textContent = '';
            links[i].appendChild(label);
          }
          label.style.transform = 'none';
          var range = document.createRange();
          range.selectNodeContents(label);
          var rect = range.getBoundingClientRect();
          var unscaledLength = Math.max(rect.height, label.offsetHeight || 0);
          var scaledLength = unscaledLength * ZOOM;
          var fit = scaledLength > 56 ? 56 / scaledLength : 1;
          label.style.transform = fit < 1 ? 'scaleY(' + fit.toFixed(4) + ')' : 'none';
        }
        cloneContent.style.transform = previousTransform;
      }

      function buildClone() {
        while (cloneContent.firstChild) cloneContent.removeChild(cloneContent.firstChild);
        var width = document.body.offsetWidth || document.documentElement.clientWidth;
        var height = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
        cloneContent.style.width = width + 'px';
        cloneContent.style.minWidth = width + 'px';
        cloneContent.style.height = height + 'px';
        cloneContent.style.minHeight = height + 'px';
        // Match the real body's horizontal gutter (the 64px left padding
        // that reserves room for the divider tabs on desktop). Without it
        // the centered container, and the wide play section centered on
        // it, sat tens of pixels left of their real positions in the lens.
        var bodyStyle = window.getComputedStyle(document.body);
        var gutterLeft = (parseFloat(bodyStyle.marginLeft) || 0) + (parseFloat(bodyStyle.paddingLeft) || 0);
        var gutterRight = (parseFloat(bodyStyle.marginRight) || 0) + (parseFloat(bodyStyle.paddingRight) || 0);
        cloneContent.style.paddingLeft = gutterLeft + 'px';
        cloneContent.style.paddingRight = gutterRight + 'px';

        // Capture real rendered sizes before cloning. Cloned images start
        // with no height until they decode, which collapsed cloned sections
        // and shifted everything below them, worst at the last section
        // (Designer Statement): the lens showed fragments or blank space.
        // Pinning cloned images and sections to the real sizes keeps the
        // clone in exact register with the page at every scroll depth.
        var pinSizes = document.body.classList.contains('pv-home');
        var realImgs = pinSizes ? document.querySelectorAll('img') : [];
        var realImgSizes = [];
        for (var ri = 0; ri < realImgs.length; ri++) {
          if (root.contains(realImgs[ri])) continue;
          realImgSizes.push([realImgs[ri].offsetWidth, realImgs[ri].offsetHeight]);
        }
        var realBlocks = pinSizes ? document.querySelectorAll('main section, main article, footer') : [];
        var realBlockHeights = [];
        for (var rb = 0; rb < realBlocks.length; rb++) realBlockHeights.push(realBlocks[rb].offsetHeight);

        var nodes = [];
        for (var i = 0; i < document.body.childNodes.length; i++) {
          var n = document.body.childNodes[i];
          if (n === root || n === undefined) continue;
          if (n.nodeType === 1 && (n.tagName === 'SCRIPT' || n.id === 'magnifier-root')) continue;
          nodes.push(n);
        }
        for (var j = 0; j < nodes.length; j++) {
          var cloned = nodes[j].cloneNode(true);
          if (cloned.nodeType === 1) {
            cloned.removeAttribute('id');
            var descendants = cloned.querySelectorAll ? cloned.querySelectorAll('[id]') : [];
            for (var k = 0; k < descendants.length; k++) descendants[k].removeAttribute('id');
            var focusables = cloned.querySelectorAll ? cloned.querySelectorAll('a, button, input, textarea, select, [tabindex]') : [];
            for (var m = 0; m < focusables.length; m++) {
              focusables[m].setAttribute('tabindex', '-1');
              focusables[m].setAttribute('aria-hidden', 'true');
            }
          }
          cloneContent.appendChild(cloned);
        }
        clonedHeader = cloneContent.querySelector('header');
        clonedTabs = cloneContent.querySelector('.pv-tabs');
        syncClonedTabs();
        fitClonedTabLabels();
        // Show the finished page inside the lens: any cloned section
        // still in its pre-fade-in state (opacity 0.18, shifted down
        // 14px) must read as fully visible and unshifted, and lazy
        // images (the footer Polaroid) must actually load in the clone.
        var faded = cloneContent.querySelectorAll('.glide-in');
        for (var f = 0; f < faded.length; f++) faded[f].classList.add('is-visible');
        var imgs = cloneContent.querySelectorAll('img');
        for (var im = 0; im < imgs.length; im++) {
          imgs[im].setAttribute('loading', 'eager');
          imgs[im].removeAttribute('fetchpriority');
        }
        if (pinSizes) {
          for (var pi = 0; pi < imgs.length && pi < realImgSizes.length; pi++) {
            if (realImgSizes[pi][0] > 0) {
              imgs[pi].style.width = realImgSizes[pi][0] + 'px';
              imgs[pi].style.height = realImgSizes[pi][1] + 'px';
              imgs[pi].style.maxWidth = 'none';
            }
          }
          var clonedBlocks = cloneContent.querySelectorAll('main section, main article, footer');
          for (var pb = 0; pb < clonedBlocks.length && pb < realBlockHeights.length; pb++) {
            clonedBlocks[pb].style.height = realBlockHeights[pb] + 'px';
            clonedBlocks[pb].style.boxSizing = 'border-box';
          }
        }
        if (clonedHeader) {
          clonedHeader.style.top = window.scrollY + 'px';
          clonedHeader.style.setProperty('left', gutterLeft + 'px', 'important');
          clonedHeader.style.setProperty('right', 'auto', 'important');
          clonedHeader.style.setProperty('width', (width - gutterLeft - gutterRight) + 'px', 'important');
          // The cloned header is positioned absolutely (see CSS), which takes
          // it out of the clone's flow. In the real page the sticky header
          // still occupies its height at the top of the document, so reserve
          // exactly that height at the top of the clone. Without this spacer
          // every cloned element below the header sits one header-height too
          // high, and the lens shows content well below the cursor instead of
          // the content directly underneath it.
          var realHeader = document.querySelector('header');
          var headerHeight = realHeader ? realHeader.offsetHeight : 0;
          cloneContent.style.paddingTop = headerHeight + 'px';
        } else {
          cloneContent.style.paddingTop = '';
        }
      }

      buildClone();

      // Let the fade-in code rebuild the lens copy once a section has
      // finished fading in, so the lens never keeps a stale faint copy.
      window.__rebuildMagnifier = function () { buildClone(); requestUpdate(); };
      var rebuildTimer = null;
      function rebuildSoon() {
        if (rebuildTimer) window.clearTimeout(rebuildTimer);
        rebuildTimer = window.setTimeout(function () { buildClone(); requestUpdate(); }, 650);
      }
      window.addEventListener('magnifier-rebuild', rebuildSoon);
      window.addEventListener('scroll', function () {
        if (rebuildTimer) window.clearTimeout(rebuildTimer);
        rebuildTimer = window.setTimeout(function () { buildClone(); requestUpdate(); }, 600);
      }, { passive: true });

      var lastX = -9999, lastY = -9999, visible = false, ticking = false;

      function update() {
        ticking = false;
        if (!visible) return;
        var size = SIZE;
        var zoom = ZOOM;
        // Keep the whole lens inside the viewport. Near an edge the
        // lens center stops at the edge margin instead of following
        // the cursor off screen.
        var centerLeft = Math.min(
          Math.max(lastX, size / 2 + 2),
          Math.max(size / 2 + 2, window.innerWidth - size / 2 - 2)
        );
        var centerTop = Math.min(
          Math.max(lastY, size / 2 + 2),
          Math.max(size / 2 + 2, window.innerHeight - size / 2 - 2)
        );
        root.style.left = centerLeft + 'px';
        root.style.top = centerTop + 'px';
        var pageX = lastX + window.scrollX;
        var pageY = lastY + window.scrollY;
        // The focal point is where the document point under the cursor
        // lands inside the lens. It starts at the lens center, shifts
        // opposite any edge clamping, and is itself kept away from the
        // lens rim so edge content, especially tab labels, is not cut
        // by the circle. The clone is translated from this focal point,
        // so the magnified point stays exact wherever the dot sits.
        var viewportWidth = viewport.clientWidth || (size - 4);
        var viewportHeight = viewport.clientHeight || (size - 4);
        var focalX = Math.min(
          Math.max(viewportWidth / 2 - (centerLeft - lastX), size * 0.34),
          size * 0.66
        );
        var focalY = Math.min(
          Math.max(viewportHeight / 2 - (centerTop - lastY), size * 0.34),
          size * 0.66
        );
        // In the magnified tab strip, center the intended tab label in
        // the lens in the same frame. This prevents fast hover or a
        // cursor near a tab edge from leaving part of the word outside
        // the circle, while clicks keep their existing forwarding.
        var hoveredTab = magnifiedTabAt(lastX, lastY);
        if (hoveredTab && clonedTabs) {
          var realTabLinks = document.querySelectorAll('.pv-tabs a');
          var clonedTabLinks = clonedTabs.querySelectorAll('a');
          for (var ti = 0; ti < realTabLinks.length; ti++) {
            if (realTabLinks[ti] === hoveredTab && clonedTabLinks[ti]) {
              pageX = (parseFloat(clonedTabs.style.left) || 0) +
                clonedTabLinks[ti].offsetLeft + clonedTabLinks[ti].offsetWidth / 2;
              pageY = (parseFloat(clonedTabs.style.top) || 0) +
                clonedTabLinks[ti].offsetTop + clonedTabLinks[ti].offsetHeight / 2;
              focalX = viewportWidth / 2;
              focalY = viewportHeight / 2;
              break;
            }
          }
        }
        dot.style.left = (focalX + 5.5) + 'px';
        dot.style.top = (focalY + 5.5) + 'px';
        var offsetX = focalX - pageX * zoom;
        var offsetY = focalY - pageY * zoom;
        cloneContent.style.transform = 'translate(' + offsetX + 'px, ' + offsetY + 'px) scale(' + zoom + ')';
        if (clonedHeader) clonedHeader.style.top = window.scrollY + 'px';
        syncClonedTabs();
        syncDynamicState();
      }
      function requestUpdate() {
        if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
      }
      function show() {
        if (!visible) { visible = true; root.classList.add('is-visible'); }
      }
      function hide() {
        visible = false;
        root.classList.remove('is-visible');
      }

      // The lens magnifies the narrow left tabs past their real edge, so
      // a click aimed at the enlarged label can land beside, above, or
      // below the tab while the glass overlaps it. Forward those clicks
      // to the tab they point at, splitting each gap at its midpoint.
      // Real links and buttons, and anything past the strip, keep their
      // normal target. This mirrors the approved preview behavior.
      function tabStripRight() {
        var page = document.querySelector('main');
        var left = 64;
        var pad = 0;
        if (page) {
          left = page.getBoundingClientRect().left;
          pad = parseFloat(window.getComputedStyle(page).paddingLeft) || 0;
        }
        return Math.min(96, Math.max(76, left + pad - 8));
      }
      function syncTabHitWidth() {
        document.documentElement.style.setProperty(
          '--tab-hit-width', Math.max(70, tabStripRight() - 6) + 'px'
        );
      }
      function magnifiedTabAt(x, y) {
        if (window.innerWidth < 1024 || x < 0 || x > tabStripRight()) return null;
        var tabs = document.querySelectorAll('.pv-tabs a');
        if (!tabs.length) return null;
        var rects = [];
        for (var i = 0; i < tabs.length; i++) rects.push(tabs[i].getBoundingClientRect());
        var reach = SIZE / 2;
        if (y < rects[0].top - reach || y > rects[rects.length - 1].bottom + reach) return null;
        for (var j = 0; j < tabs.length; j++) {
          var top = j === 0 ? rects[j].top - reach : (rects[j - 1].bottom + rects[j].top) / 2;
          var bottom = j === tabs.length - 1 ? rects[j].bottom + reach : (rects[j].bottom + rects[j + 1].top) / 2;
          if (y >= top && y < bottom) return tabs[j];
          if (j === tabs.length - 1 && y === bottom) return tabs[j];
        }
        return null;
      }
      var pressPoint = null;
      var lastPointerDownAt = -1000;
      var lastPointerUpAt = -1000;
      var suppressClick = null;
      var activatingTab = false;
      var tabLinks = document.querySelectorAll('.pv-tabs a');
      for (var t = 0; t < tabLinks.length; t++) {
        tabLinks[t].draggable = false;
        tabLinks[t].addEventListener('dragstart', function (e) { e.preventDefault(); });
      }
      function closestFrom(e, selector) {
        var target = e.target;
        return target && target.closest ? target.closest(selector) : null;
      }
      function hasModifier(e) {
        return e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
      }
      function beginPress(e, isPointer) {
        var now = window.performance && window.performance.now ? window.performance.now() : Date.now();
        if (isPointer) lastPointerDownAt = now;
        else if (now - lastPointerDownAt < 1000) return;
        if ((e.button !== undefined && e.button !== 0) || hasModifier(e)) {
          pressPoint = { x: e.clientX, y: e.clientY, pointerId: e.pointerId, tab: null, blocked: true };
          return;
        }
        var pressedTab = closestFrom(e, '.pv-tabs a');
        var realControl = closestFrom(e, 'a, button, input, textarea, select, summary, label, [role="button"]');
        pressPoint = {
          x: e.clientX,
          y: e.clientY,
          pointerId: e.pointerId,
          tab: pressedTab || magnifiedTabAt(e.clientX, e.clientY),
          blocked: !!(realControl && !pressedTab)
        };
      }
      function activateTab(tab, e) {
        suppressClick = {
          x: e.clientX,
          y: e.clientY,
          tab: tab,
          until: Date.now() + 700
        };
        activatingTab = true;
        try { tab.click(); } finally { activatingTab = false; }
      }
      function finishPress(e, isPointer) {
        var now = window.performance && window.performance.now ? window.performance.now() : Date.now();
        if (isPointer) lastPointerUpAt = now;
        else if (now - lastPointerUpAt < 1000) return;
        if (!pressPoint) return;
        var press = pressPoint;
        pressPoint = null;
        if (press.pointerId !== undefined && e.pointerId !== undefined && press.pointerId !== e.pointerId) return;
        var releaseTab = closestFrom(e, '.pv-tabs a');
        var realControl = closestFrom(e, 'a, button, input, textarea, select, summary, label, [role="button"]');
        if (realControl && !releaseTab) return;
        if (press.blocked || (e.button !== undefined && e.button !== 0) || hasModifier(e)) {
          suppressClick = { x: e.clientX, y: e.clientY, tab: null, until: Date.now() + 700 };
          return;
        }
        suppressClick = { x: e.clientX, y: e.clientY, tab: press.tab, until: Date.now() + 700 };
        var drift = Math.hypot(e.clientX - press.x, e.clientY - press.y);
        var tab = null;
        if (press.tab && (magnifiedTabAt(e.clientX, e.clientY) === press.tab || drift <= SIZE)) {
          tab = press.tab;
        } else if (!press.tab && drift <= 12) {
          tab = magnifiedTabAt(e.clientX, e.clientY);
        }
        if (!tab) return;
        e.preventDefault();
        e.stopPropagation();
        activateTab(tab, e);
      }
      document.addEventListener('pointerdown', function (e) { beginPress(e, true); }, true);
      document.addEventListener('mousedown', function (e) { beginPress(e, false); }, true);
      document.addEventListener('pointerup', function (e) { finishPress(e, true); }, true);
      document.addEventListener('mouseup', function (e) { finishPress(e, false); }, true);
      document.addEventListener('pointercancel', function () { pressPoint = null; }, true);
      window.addEventListener('blur', function () { pressPoint = null; });
      document.addEventListener('click', function (e) {
        if (activatingTab) return;
        if (suppressClick && e.detail !== 0 && Date.now() <= suppressClick.until) {
          var clickTab = closestFrom(e, '.pv-tabs a');
          var nearRelease = Math.hypot(e.clientX - suppressClick.x, e.clientY - suppressClick.y) <= SIZE;
          if (clickTab === suppressClick.tab || nearRelease) {
            suppressClick = null;
            e.preventDefault();
            e.stopPropagation();
            return;
          }
        }
        suppressClick = null;
        if (e.defaultPrevented || e.button !== 0 || hasModifier(e)) return;
        var targetTab = closestFrom(e, '.pv-tabs a');
        var target = e.target;
        if (target && target.closest && target.closest('a, button, input, textarea, select, summary, label, [role="button"]') && !targetTab) {
          pressPoint = null;
          return;
        }
        var tab = magnifiedTabAt(e.clientX, e.clientY);
        if (pressPoint) {
          var drift = Math.hypot(e.clientX - pressPoint.x, e.clientY - pressPoint.y);
          if (pressPoint.blocked) tab = null;
          else if (pressPoint.tab && (tab === pressPoint.tab || drift <= SIZE)) tab = pressPoint.tab;
          else if (!pressPoint.tab && drift > 12) tab = null;
        }
        pressPoint = null;
        if (!tab || tab === targetTab) return;
        e.preventDefault();
        e.stopPropagation();
        activateTab(tab, e);
      }, true);
      syncTabHitWidth();

      var cloneSyncTimer = null;
      document.addEventListener('mousemove', function (e) {
        lastX = e.clientX; lastY = e.clientY;
        show();
        requestUpdate();
        if (cloneSyncTimer) window.clearTimeout(cloneSyncTimer);
        cloneSyncTimer = window.setTimeout(requestUpdate, 320);
      }, { passive: true });
      document.addEventListener('mouseleave', hide, { passive: true });
      document.documentElement.addEventListener('mouseleave', hide, { passive: true });
      window.addEventListener('blur', hide);
      window.addEventListener('scroll', requestUpdate, { passive: true });

      var resizeTimer = null;
      window.addEventListener('resize', function () {
        if (resizeTimer) window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(function () { buildClone(); requestUpdate(); }, 180);
      }, { passive: true });

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () { buildClone(); requestUpdate(); });
      }
      window.addEventListener('load', function () { buildClone(); requestUpdate(); });
      // Keep the cloned header sound toggle showing the real state.
      document.addEventListener('portfolio-sound-change', function () {
        buildClone();
        requestUpdate();
      });
    })();

/* Glide-in on scroll: sections fade and slide up gently as they arrive.
       Falls back to showing everything if IntersectionObserver is unavailable. */
    (function () {
      var sections = document.querySelectorAll('main section, main article, footer');
      sections.forEach(function (el) { el.classList.add('glide-in'); });
      function showAll() { sections.forEach(function (el) { el.classList.add('is-visible'); }); }
      if (!('IntersectionObserver' in window)) { showAll(); return; }
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); window.dispatchEvent(new Event('magnifier-rebuild')); }
        });
      }, { threshold: 0.08, rootMargin: '0px 0px 160px 0px' });
      sections.forEach(function (el) { observer.observe(el); });
      setTimeout(function () { showAll(); window.dispatchEvent(new Event('magnifier-rebuild')); }, 1500);
    })();

/* Anchor glide: one mechanism only. scrollIntoView respects the
       scroll-padding-top on html, so sections land below the sticky
       header on every screen size. Focus moves to the section heading
       so keyboard and screen reader users know they have moved. */
    (function () {
      var links = document.querySelectorAll('a[href^="#"], a[href^="index.html#"]');
      links.forEach(function (link) {
        link.addEventListener('click', function (event) {
          var href = link.getAttribute('href');
          var hash = href.indexOf('#') >= 0 ? href.slice(href.indexOf('#')) : '';
          if (!hash) return;
          if (href.indexOf('index.html') === 0 && window.location.pathname.indexOf('index.html') < 0 && window.location.pathname !== '/portfolio/' && window.location.pathname !== '/portfolio') return;
          var target = document.querySelector(hash);
          if (!target) return;
          event.preventDefault();
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          history.pushState(null, '', hash);
          var heading = target.querySelector('h1, h2, h3');
          if (heading) {
            if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
            window.setTimeout(function () { heading.focus({ preventScroll: true }); }, 650);
          }
        });
      });
      /* Active nav: highlight the section currently in view */
      var sections = document.querySelectorAll('main section[id], footer[id]');
      if (!sections.length || !('IntersectionObserver' in window)) return;
      var navObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var id = '#' + entry.target.id;
          document.querySelectorAll('header nav a, header a').forEach(function (a) {
            var h = a.getAttribute('href') || '';
            a.classList.toggle('nav-active', h === id || h === 'index.html' + id);
            if (h === id || h === 'index.html' + id) a.setAttribute('aria-current', 'location');
            else a.removeAttribute('aria-current');
          });
        });
      }, { rootMargin: '-30% 0px -60% 0px' });
      sections.forEach(function (s) { navObserver.observe(s); });
    })();


/* Dec 23, 2026 approved homepage additions: static numbers, the before/after slider, and divider-tab
   highlighting. Guarded so other pages sharing main.js are unaffected. */
(function () {
  var slider = document.querySelector('.pv-compare input[type="range"]');
  if (slider) {
    var frame = slider.closest('.pv-compare').querySelector('.pv-compare-frame');
    function applySplit() { frame.style.setProperty('--pv-split', slider.value + '%'); }
    slider.addEventListener('input', applySplit);
    applySplit();
  }

  var tabs = document.querySelectorAll('.pv-tabs a[href^="#"]');
  if (tabs.length && 'IntersectionObserver' in window) {
    var tabObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        tabs.forEach(function (a) {
          var current = a.getAttribute('href') === '#' + entry.target.id;
          a.classList.toggle('pv-active', current);
          if (current) a.setAttribute('aria-current', 'location');
          else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-30% 0px -60% 0px' });
    ['work', 'methods', 'about', 'credentials'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) tabObserver.observe(el);
    });
  }
})();

/* Revive breathing circle in the play section: start and stop. */
(function () {
  var btn = document.querySelector('.pv-play-breath-btn');
  var circle = document.querySelector('.pv-play-circle');
  if (!btn || !circle) return;
  var timer = null;
  var phases = [
    { text: 'Breathe in', grow: true },
    { text: 'Hold', grow: true },
    { text: 'Breathe out', grow: false },
    { text: 'Hold', grow: false }
  ];
  var step = 0;
  function show() {
    var phase = phases[step % phases.length];
    if (window.PortfolioSound) window.PortfolioSound.chime([0, 1, 2, 1][step % phases.length]);
    circle.textContent = phase.text;
    circle.classList.toggle('pv-play-in', phase.grow);
    step += 1;
  }
  btn.addEventListener('click', function () {
    if (timer) {
      clearInterval(timer);
      timer = null;
      step = 0;
      circle.textContent = 'Ready?';
      circle.classList.remove('pv-play-in');
      btn.textContent = 'Start breathing';
      btn.setAttribute('aria-pressed', 'false');
      if (window.PortfolioSound) window.PortfolioSound.click();
    } else {
      show();
      timer = setInterval(show, 4000);
      btn.textContent = 'Stop breathing';
      btn.setAttribute('aria-pressed', 'true');
    }
  });
})();

/* Credentials flipbook: copied from approved preview */
(function () {
  // Credentials flipbook: one certificate per notebook page.
  // Turning a page builds a temporary sheet over the book. Its
  // fold sweeps from the right edge to the spine on the left:
  // the front shrinks behind the fold, the back of the sheet
  // lifts toward the reader showing the certificate mirrored
  // and faint through the paper, a shadow sweeps across the
  // page underneath, and that next page is revealed as the
  // sheet flips back behind the spine. Going back runs the
  // same sheet in reverse, flipping forward onto the book.
  // Arrows, index tabs, keyboard, swipe, and dragging the
  // folded corner all drive it. The book starts closed under
  // its forest front cover: clicking the cover or Open
  // notebook swings it back to reveal Riipen, Close notebook
  // swings it shut, and an index tab opens it straight to
  // that page. Scoped to the real section:
  // the magnifier clone duplicates the pages (ids stripped)
  // and must not be wired up.
  var credRoot = document.getElementById('credentials');
  if (credRoot) {
    var flipBook = credRoot.querySelector('.flip-book');
    var flipPagesWrap = credRoot.querySelector('.flip-pages');
    var flipPages = Array.prototype.slice.call(credRoot.querySelectorAll('.flip-page'));
    var flipTabs = Array.prototype.slice.call(credRoot.querySelectorAll('.flip-tab'));
    var flipDots = Array.prototype.slice.call(credRoot.querySelectorAll('.flip-dot'));
    var flipPrev = credRoot.querySelector('.flip-prev');
    var flipNext = credRoot.querySelector('.flip-next');
    var flipCount = credRoot.querySelector('.flip-count');
    var cover = credRoot.querySelector('.cred-front-cover');
    var coverOpenBtn = credRoot.querySelector('.cred-cover-open');
    var coverCloseBtn = credRoot.querySelector('.flip-close-cover');
    var flipHintText = credRoot.querySelector('.flip-hint-text');
    var coverState = 'closed'; // closed, open, or closing
    var coverTimer = null;
    var coverSwapTimer = null;
    var flipCurrent = 0;
    var flipTurn = null;
    var flipRaf = null;
    var suppressClickUntil = 0;
    var flipReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function setFlipUI(index) {
      flipTabs.forEach(function (tab, i) {
        tab.classList.toggle('is-active', i === index);
        if (i === index) { tab.setAttribute('aria-current', 'true'); }
        else { tab.removeAttribute('aria-current'); }
      });
      flipDots.forEach(function (dot, i) {
        dot.classList.toggle('is-on', i === index);
      });
      // Previous and Next only work while the cover is open, so
      // a closed or closing notebook always shows both disabled.
      if (flipPrev) { flipPrev.disabled = coverState !== 'open' || index === 0; }
      if (flipNext) { flipNext.disabled = coverState !== 'open' || index === flipPages.length - 1; }
      if (flipCount) {
        flipCount.textContent = 'Page ' + (index + 1) + ' of ' + flipPages.length +
          ': ' + (flipPages[index].getAttribute('data-title') || '').replace(/&rsquo;/g, '\u2019');
      }
    }

    function showFlipPage(index) {
      flipPages.forEach(function (p, i) {
        p.classList.toggle('is-active', i === index);
      });
    }

    function setCoverUI() {
      var open = coverState === 'open';
      if (flipBook) {
        flipBook.setAttribute('aria-label', open
          ? 'Credentials notebook, ' + flipPages.length + ' pages. Use left and right arrow keys to turn pages.'
          : 'Credentials notebook, closed cover. Activate Open notebook to reveal page 1, the Riipen certificate.');
      }
      if (coverOpenBtn) {
        coverOpenBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      if (coverCloseBtn) { coverCloseBtn.hidden = !open; }
      if (flipHintText) {
        flipHintText.textContent = open
          ? 'Drag the folded corner, swipe, use arrow keys, or tap an index tab'
          : 'Click the cover or Open notebook to begin, or tap an index tab to jump in';
      }
      // Pages under a closed cover stay out of the tab order.
      if ('inert' in flipPagesWrap) { flipPagesWrap.inert = !open; }
      if (open) { flipPagesWrap.removeAttribute('aria-hidden'); }
      else { flipPagesWrap.setAttribute('aria-hidden', 'true'); }
      if (cover) {
        if ('inert' in cover) { cover.inert = open || coverState === 'closing'; }
        if (open) { cover.setAttribute('aria-hidden', 'true'); }
        else { cover.removeAttribute('aria-hidden'); }
      }
    }

    // Opening always lands on Riipen, unless an index tab asked
    // for its own page, which waits underneath as the cover
    // swings back behind the book.
    function openCover(targetIndex, focusBook) {
      if (coverState === 'open') {
        if (typeof targetIndex === 'number') { flipGoTo(targetIndex); }
        return;
      }
      if (coverTimer) { clearTimeout(coverTimer); coverTimer = null; }
      if (coverSwapTimer) { clearTimeout(coverSwapTimer); coverSwapTimer = null; }
      if (flipTurn) { finishTurn(true, false); }
      var target = typeof targetIndex === 'number' ? targetIndex : 0;
      if (window.PortfolioSound) window.PortfolioSound.coverOpen();
      flipCurrent = target;
      coverState = 'open';
      showFlipPage(target);
      setFlipUI(target);
      flipBook.classList.remove('is-cover-closed', 'is-cover-closing');
      flipBook.classList.add('is-cover-open');
      setCoverUI();
      if (focusBook !== false && flipBook) {
        flipBook.focus({ preventScroll: true });
      }
    }

    function closeCover() {
      if (coverState !== 'open') { return; }
      if (window.PortfolioSound) window.PortfolioSound.coverClose();
      if (flipTurn) { finishTurn(true, false); }
      coverState = 'closing';
      flipBook.classList.remove('is-cover-open');
      flipBook.classList.add('is-cover-closing');
      // Reset the footer controls, indicator, dots, and index
      // tabs to page 1 right away, with Previous and Next both
      // disabled, so they never disagree with the closing cover.
      // The visible page swaps back to Riipen once the cover has
      // swung over the book, so there is no visible jump.
      flipCurrent = 0;
      setFlipUI(0);
      setCoverUI();
      coverSwapTimer = setTimeout(function () {
        coverSwapTimer = null;
        if (coverState === 'closing' || coverState === 'closed') {
          showFlipPage(0);
        }
      }, flipReduced ? 0 : 560);
      coverTimer = setTimeout(function () {
        coverTimer = null;
        if (coverState !== 'closing') { return; }
        coverState = 'closed';
        flipBook.classList.remove('is-cover-closing');
        flipBook.classList.add('is-cover-closed');
        // Reset underneath so the next open reveals Riipen and
        // the page indicator agrees with the closed cover.
        flipCurrent = 0;
        showFlipPage(0);
        setFlipUI(0);
        setCoverUI();
        if (coverOpenBtn) { coverOpenBtn.focus({ preventScroll: true }); }
      }, flipReduced ? 0 : 1020);
    }

    function cloneFlipPage(page) {
      var clone = page.cloneNode(true);
      clone.classList.remove('is-active');
      clone.setAttribute('aria-hidden', 'true');
      clone.removeAttribute('aria-label');
      clone.removeAttribute('aria-roledescription');
      var ids = clone.querySelectorAll('[id]');
      Array.prototype.forEach.call(ids, function (el) { el.removeAttribute('id'); });
      var focusables = clone.querySelectorAll('a, button, input, [tabindex]');
      Array.prototype.forEach.call(focusables, function (el) {
        el.setAttribute('tabindex', '-1');
        el.setAttribute('aria-hidden', 'true');
      });
      var imgs = clone.querySelectorAll('img');
      Array.prototype.forEach.call(imgs, function (img) { img.draggable = false; });
      return clone;
    }

    function shadeDiv(cls) {
      var div = document.createElement('div');
      div.className = 'flip-turn-shade ' + cls;
      div.setAttribute('aria-hidden', 'true');
      return div;
    }

    // forward: the sheet is the page being left, the target page
    // waits underneath. backward: the sheet is the earlier page
    // flipping forward over the page being left.
    function buildTurn(from, to, forward) {
      var source = forward ? flipPages[from] : flipPages[to];
      var under = forward ? flipPages[to] : flipPages[from];
      showFlipPage(forward ? to : from);
      source.classList.remove('is-active');

      var overlay = document.createElement('div');
      overlay.className = 'flip-turn';
      overlay.setAttribute('aria-hidden', 'true');

      var underShade = shadeDiv('flip-turn-under-shade');
      var front = document.createElement('div');
      front.className = 'flip-turn-front';
      front.appendChild(cloneFlipPage(source));
      var frontShade = shadeDiv('flip-turn-front-shade');
      var flapShadow = shadeDiv('flip-turn-flap-shadow');
      var back = document.createElement('div');
      back.className = 'flip-turn-back';
      back.appendChild(cloneFlipPage(source));
      var foldLine = shadeDiv('flip-turn-fold');
      var edgeLine = shadeDiv('flip-turn-edge');
      var spineShade = shadeDiv('flip-turn-spine');

      overlay.appendChild(underShade);
      overlay.appendChild(front);
      overlay.appendChild(frontShade);
      overlay.appendChild(flapShadow);
      overlay.appendChild(back);
      overlay.appendChild(edgeLine);
      overlay.appendChild(foldLine);
      overlay.appendChild(spineShade);
      flipPagesWrap.appendChild(overlay);

      flipTurn = {
        from: from, to: to, forward: forward,
        t: forward ? 0 : 1,
        overlay: overlay, front: front, back: back,
        underShade: underShade, frontShade: frontShade,
        flapShadow: flapShadow, foldLine: foldLine,
        edgeLine: edgeLine, spineShade: spineShade,
        width: flipBook.clientWidth || 1
      };
      renderTurn(flipTurn.t);
      return flipTurn;
    }

    // t runs 0 (sheet flat, front showing) to 1 (sheet flipped
    // back behind the spine, page underneath fully revealed).
    function renderTurn(t) {
      if (!flipTurn) { return; }
      t = Math.max(0, Math.min(1, t));
      flipTurn.t = t;
      var W = flipTurn.width;
      var fold = (1 - t) * W;
      var lift = Math.sin(Math.PI * t);
      // The back of the sheet bends up toward the reader most
      // at mid-turn, so it foreshortens instead of sliding flat.
      var angle = 58 * Math.pow(lift, 0.85);
      var flapWidth = Math.cos(angle * Math.PI / 180) * (W - fold);
      var freeEdge = fold - flapWidth;

      flipTurn.front.style.clipPath = 'inset(0 ' + (t * 100) + '% 0 0)';
      flipTurn.front.style.filter = 'brightness(' + (1 - 0.07 * lift) + ')';
      flipTurn.back.style.clipPath = 'inset(0 0 0 ' + ((1 - t) * 100) + '%)';
      flipTurn.back.style.transformOrigin = fold + 'px 50%';
      flipTurn.back.style.transform = 'rotateY(' + angle + 'deg) scaleX(-1)';
      flipTurn.back.style.setProperty('--fold-pct', ((1 - t) * 100) + '%');

      flipTurn.underShade.style.transform = 'translateX(' + fold + 'px)';
      flipTurn.underShade.style.opacity = lift;
      flipTurn.frontShade.style.transform = 'translateX(' + (fold - 88) + 'px)';
      flipTurn.frontShade.style.opacity = lift;
      flipTurn.flapShadow.style.transform = 'translateX(' + (freeEdge + 14) + 'px)';
      flipTurn.flapShadow.style.width = Math.max(flapWidth, 0) + 'px';
      flipTurn.flapShadow.style.opacity = 0.85 * lift;
      flipTurn.foldLine.style.transform = 'translateX(' + (fold - 1) + 'px)';
      flipTurn.foldLine.style.opacity = lift;
      flipTurn.edgeLine.style.transform = 'translateX(' + freeEdge + 'px)';
      flipTurn.edgeLine.style.opacity = freeEdge > 2 ? lift : 0;
      flipTurn.spineShade.style.opacity = 0.35 + 0.65 * lift;
    }

    function finishTurn(commit, focusCorner) {
      if (flipRaf) { cancelAnimationFrame(flipRaf); flipRaf = null; }
      if (!flipTurn) { return; }
      flipCurrent = commit ? flipTurn.to : flipTurn.from;
      if (flipTurn.overlay.parentNode) {
        flipTurn.overlay.parentNode.removeChild(flipTurn.overlay);
      }
      flipTurn = null;
      flipBook.classList.remove('is-dragging');
      showFlipPage(flipCurrent);
      setFlipUI(flipCurrent);
      if (focusCorner) {
        var corner = flipPages[flipCurrent].querySelector('.flip-corner');
        if (corner) { corner.focus({ preventScroll: true }); }
      }
    }

    function animateTurn(targetT, duration, commit, focusCorner, easeOut) {
      if (!flipTurn) { return; }
      var startT = flipTurn.t;
      var startTime = null;
      if (flipRaf) { cancelAnimationFrame(flipRaf); }
      function step(now) {
        if (!flipTurn) { return; }
        if (!startTime) { startTime = now; }
        var p = duration > 0 ? Math.min((now - startTime) / duration, 1) : 1;
        var eased = easeOut
          ? 1 - Math.pow(1 - p, 3)
          : (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
        renderTurn(startT + (targetT - startT) * eased);
        if (p < 1) {
          flipRaf = requestAnimationFrame(step);
        } else {
          flipRaf = null;
          finishTurn(commit, focusCorner);
        }
      }
      flipRaf = requestAnimationFrame(step);
    }

    function flipGoTo(next, opts) {
      opts = opts || {};
      next = Math.max(0, Math.min(flipPages.length - 1, next));
      if (flipTurn) { finishTurn(true, false); }
      if (next === flipCurrent) { return; }
      if (window.PortfolioSound) window.PortfolioSound.paper();
      var forward = typeof opts.forward === 'boolean' ? opts.forward : next > flipCurrent;
      if (flipReduced) {
        flipCurrent = next;
        showFlipPage(flipCurrent);
        setFlipUI(flipCurrent);
        return;
      }
      buildTurn(flipCurrent, next, forward);
      setFlipUI(next);
      animateTurn(forward ? 1 : 0, 860, true, !!opts.focusCorner, false);
    }

    // While a sheet is mid-turn, relative moves count from the
    // page it is heading to, so fast arrow presses keep going.
    function flipBase() { return flipTurn ? flipTurn.to : flipCurrent; }

    if (cover) {
      cover.addEventListener('click', function (event) {
        if (coverState !== 'closed') { return; }
        if (event.target.closest && event.target.closest('.cred-cover-open')) { return; }
        openCover(0);
      });
    }
    if (coverOpenBtn) {
      coverOpenBtn.addEventListener('click', function () { openCover(0); });
    }
    if (coverCloseBtn) {
      coverCloseBtn.addEventListener('click', closeCover);
    }
    if (flipPrev) {
      flipPrev.addEventListener('click', function () {
        if (coverState !== 'open') { openCover(0); return; }
        flipGoTo(flipBase() - 1);
      });
    }
    if (flipNext) {
      flipNext.addEventListener('click', function () {
        if (coverState !== 'open') { openCover(0); return; }
        flipGoTo(flipBase() + 1);
      });
    }
    flipTabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () {
        if (coverState !== 'open') { openCover(i, false); return; }
        flipGoTo(i);
      });
    });
    credRoot.querySelectorAll('.flip-corner').forEach(function (corner) {
      corner.addEventListener('click', function () {
        if (coverState !== 'open') { openCover(0); return; }
        flipGoTo(parseInt(corner.getAttribute('data-goto'), 10) || 0,
          { forward: true, focusCorner: true });
      });
    });
    credRoot.addEventListener('keydown', function (event) {
      if (coverState !== 'open') {
        if (event.key === 'ArrowRight' || event.key === 'Home') {
          event.preventDefault(); openCover(0);
        } else if ((event.key === 'Enter' || event.key === ' ') &&
                   event.target === flipBook) {
          event.preventDefault(); openCover(0);
        }
        return;
      }
      if (event.key === 'ArrowRight') { event.preventDefault(); flipGoTo(flipBase() + 1); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); flipGoTo(flipBase() - 1); }
      else if (event.key === 'Home') { event.preventDefault(); flipGoTo(0); }
      else if (event.key === 'End') { event.preventDefault(); flipGoTo(flipPages.length - 1); }
    });

    // Dragging: grab the folded corner (or either edge) and the
    // fold follows the pointer. A drag starting mid-page turns
    // the sheet relative to where it started, which keeps the
    // old swipe working. Release past a third of the turn and
    // the page completes its flip; release early and it settles
    // back. With reduced motion there is no sheet at all and a
    // swipe just changes the page.
    var drag = null;
    if (flipBook) {
      flipBook.addEventListener('pointerdown', function (event) {
        if (coverState !== 'open') { return; }
        if (event.button !== undefined && event.button !== 0) { return; }
        if (flipTurn) { finishTurn(true, false); }
        var rect = flipBook.getBoundingClientRect();
        var x = event.clientX - rect.left;
        drag = {
          startX: event.clientX,
          startY: event.clientY,
          pointerId: event.pointerId,
          grab: x > rect.width - 84 ? 'right' : (x < 64 ? 'left' : 'page'),
          started: false,
          forward: true
        };
      });

      flipBook.addEventListener('pointermove', function (event) {
        if (!drag || event.pointerId !== drag.pointerId) { return; }
        var dx = event.clientX - drag.startX;
        var dy = event.clientY - drag.startY;
        if (!drag.started) {
          if (Math.abs(dx) < 10) { return; }
          if (Math.abs(dx) < Math.abs(dy) * 1.2) { drag = null; return; }
          drag.forward = drag.grab === 'right' ? true
            : drag.grab === 'left' ? false : dx < 0;
          var target = drag.forward
            ? (flipCurrent < flipPages.length - 1 ? flipCurrent + 1
              : (drag.grab === 'right' ? 0 : -1))
            : flipCurrent - 1;
          if (target < 0) { drag = null; return; }
          drag.target = target;
          drag.started = true;
          if (!flipReduced) {
            if (window.PortfolioSound) window.PortfolioSound.paper();
            buildTurn(flipCurrent, target, drag.forward);
            flipBook.classList.add('is-dragging');
            if (flipBook.setPointerCapture) {
              try { flipBook.setPointerCapture(event.pointerId); } catch (err) {}
            }
          }
        }
        if (flipReduced || !flipTurn) { return; }
        event.preventDefault();
        var rect = flipBook.getBoundingClientRect();
        var t;
        if (drag.grab !== 'page') {
          // The fold sits under the pointer.
          t = 1 - (event.clientX - rect.left) / rect.width;
        } else if (drag.forward) {
          t = -dx / (rect.width * 0.85);
        } else {
          t = 1 - dx / (rect.width * 0.85);
        }
        renderTurn(t);
      });

      function endDrag(event, cancelled) {
        if (!drag || event.pointerId !== drag.pointerId) { return; }
        var wasStarted = drag.started;
        var forward = drag.forward;
        var target = drag.target;
        drag = null;
        if (!wasStarted) { return; }
        suppressClickUntil = Date.now() + 350;
        if (flipReduced) {
          if (!cancelled) { flipGoTo(target, { forward: forward }); }
          return;
        }
        if (!flipTurn) { return; }
        var commit = !cancelled && (forward ? flipTurn.t > 0.32 : flipTurn.t < 0.68);
        var endT = commit ? (forward ? 1 : 0) : (forward ? 0 : 1);
        var distance = Math.abs(endT - flipTurn.t);
        setFlipUI(commit ? flipTurn.to : flipTurn.from);
        animateTurn(endT, Math.max(180, 620 * distance), commit, false, true);
      }
      flipBook.addEventListener('pointerup', function (event) { endDrag(event, false); });
      flipBook.addEventListener('pointercancel', function (event) { endDrag(event, true); });
    }

    // A finished drag must not also fire the link or corner
    // button it started on.
    credRoot.addEventListener('click', function (event) {
      if (Date.now() < suppressClickUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);

    window.addEventListener('resize', function () {
      if (flipTurn) {
        flipTurn.width = flipBook.clientWidth || flipTurn.width;
        renderTurn(flipTurn.t);
      }
    }, { passive: true });

    setFlipUI(0);
    setCoverUI();
  }

    // Count-up numbers: finals stay in the HTML for screen
    // readers and no-JS visitors. The animated copy counts up
    // when the stats scroll into view and replays after
    // scrolling away and back. Reduced motion shows finals.
    var countEls = document.querySelectorAll('.pv-count[data-count]');
    var countReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (countEls.length && !countReducedMotion.matches && 'IntersectionObserver' in window) {
      var countState = new WeakMap();
      var formatCount = function (n) { return n.toLocaleString('en-US'); };
      var setFinal = function (el) {
        var st = countState.get(el);
        if (st && st.raf) cancelAnimationFrame(st.raf);
        var v = el.querySelector('.pv-count-value');
        if (v) v.textContent = formatCount(parseInt(el.getAttribute('data-count'), 10));
        countState.set(el, { raf: 0, running: false });
      };
      var runCount = function (el) {
        var target = parseInt(el.getAttribute('data-count'), 10);
        var v = el.querySelector('.pv-count-value');
        if (!v || isNaN(target)) return;
        var st = countState.get(el);
        if (st && st.running) return;
        var start = null;
        var step = function (ts) {
          if (!start) start = ts;
          var t = Math.min((ts - start) / 1400, 1);
          var eased = 1 - Math.pow(1 - t, 3);
          v.textContent = formatCount(Math.round(target * eased));
          if (t < 1) {
            countState.set(el, { raf: requestAnimationFrame(step), running: true });
          } else {
            v.textContent = formatCount(target);
            countState.set(el, { raf: 0, running: false });
          }
        };
        countState.set(el, { raf: requestAnimationFrame(step), running: true });
      };
      var countObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) runCount(entry.target);
          else setFinal(entry.target);
        });
      }, { threshold: 0.35 });
      countEls.forEach(function (el) { countObserver.observe(el); });
    }
})();

(function () {
  var highlights = document.querySelectorAll('.pv-hero-highlight');
  if (!highlights.length) return;
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedMotion.matches || !('IntersectionObserver' in window)) {
    highlights.forEach(function (highlight) {
      highlight.classList.add('is-highlighted');
    });
    return;
  }
  var highlightObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-highlighted');
      highlightObserver.unobserve(entry.target);
    });
  }, { threshold: 0.45 });
  highlights.forEach(function (highlight) {
    highlightObserver.observe(highlight);
  });
})();


/* Accessibility preview: skip link moves focus into main content. */
(function () {
  var skip = document.querySelector('.skip-link');
  var main = document.getElementById('main');
  if (!skip || !main) return;
  if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
  document.addEventListener('click', function (event) {
    if (!event.target.closest || !event.target.closest('.skip-link')) return;
    event.preventDefault();
    event.stopPropagation();
    main.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    history.pushState(null, '', '#main');
    window.setTimeout(function () { main.focus({ preventScroll: true }); }, 0);
  }, true);
})();
