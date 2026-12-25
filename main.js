(function () {
      var finePointer = window.matchMedia('(pointer: fine)');
      var coarsePointer = window.matchMedia('(pointer: coarse)');
      var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (!finePointer.matches || coarsePointer.matches || reducedMotion.matches) return;

      var ZOOM = 1.8;
      var SIZE = 90;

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

      // Interactive state (slider split, breathing phase, count-up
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
          }]
        ];
        for (var p = 0; p < pairs.length; p++) {
          var realEl = document.querySelector(pairs[p][0]);
          var copyEl = cloneContent.querySelector(pairs[p][0]);
          if (realEl && copyEl) pairs[p][1](realEl, copyEl);
        }
        var realCounts = document.querySelectorAll('.pv-count');
        var copyCounts = cloneContent.querySelectorAll('.pv-count');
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
        root.style.left = lastX + 'px';
        root.style.top = lastY + 'px';
        var pageX = lastX + window.scrollX;
        var pageY = lastY + window.scrollY;
        // Center of the lens viewport in its own coordinates. The viewport
        // sits inside the lens border, so its size is the outer size minus
        // the border on both sides; using the outer size here would push
        // the magnified point down and to the right of center. The clone is
        // translated so the document point under the cursor (pageX, pageY)
        // lands exactly on this center: straight up and down, no diagonal
        // or sideways offset, and correct at any scroll position.
        var centerX = (viewport.clientWidth || (SIZE - 4)) / 2;
        var centerY = (viewport.clientHeight || (SIZE - 4)) / 2;
        var offsetX = centerX - pageX * ZOOM;
        var offsetY = centerY - pageY * ZOOM;
        cloneContent.style.transform = 'translate(' + offsetX + 'px, ' + offsetY + 'px) scale(' + ZOOM + ')';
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

      document.addEventListener('mousemove', function (e) {
        lastX = e.clientX; lastY = e.clientY;
        show();
        requestUpdate();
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
            if (h === id || h === 'index.html' + id) a.setAttribute('aria-current', 'true');
            else a.removeAttribute('aria-current');
          });
        });
      }, { rootMargin: '-30% 0px -60% 0px' });
      sections.forEach(function (s) { navObserver.observe(s); });
    })();


/* Dec 23, 2026 approved homepage additions: count-up numbers that replay
   when scrolled back into view, the before/after slider, and divider-tab
   highlighting. Guarded so other pages sharing main.js are unaffected. */
(function () {
  var counts = document.querySelectorAll('.pv-count[data-target]');
  if (counts.length) {
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function setFinal(el) { el.textContent = parseInt(el.getAttribute('data-target'), 10).toLocaleString('en-US'); }
    if (reduced || !('IntersectionObserver' in window)) {
      counts.forEach(setFinal);
    } else {
      var timers = new WeakMap();
      function animate(el) {
        var target = parseInt(el.getAttribute('data-target'), 10);
        var start = null;
        function step(ts) {
          if (!start) start = ts;
          var p = Math.min((ts - start) / 900, 1);
          el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))).toLocaleString('en-US');
          if (p < 1) timers.set(el, requestAnimationFrame(step));
        }
        timers.set(el, requestAnimationFrame(step));
      }
      var countObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          var el = entry.target;
          if (entry.isIntersecting) {
            animate(el);
          } else {
            if (timers.has(el)) cancelAnimationFrame(timers.get(el));
            el.textContent = '0';
          }
        });
      }, { threshold: 0.4 });
      counts.forEach(function (el) { el.textContent = '0'; countObserver.observe(el); });
    }
  }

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
          a.classList.toggle('pv-active', a.getAttribute('href') === '#' + entry.target.id);
        });
      });
    }, { rootMargin: '-30% 0px -60% 0px' });
    ['work', 'methods', 'about'].forEach(function (id) {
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
    } else {
      show();
      timer = setInterval(show, 4000);
      btn.textContent = 'Stop breathing';
      btn.setAttribute('aria-pressed', 'true');
    }
  });
})();
