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

      var currentSize = SIZE;

      function update() {
        ticking = false;
        if (!visible) return;
        // Divider tabs sit on the viewport edge, where a lens centered
        // on the cursor is clipped by the screen, and at full zoom the
        // longest vertical label is taller than the lens. Over a tab,
        // grow the lens and fit the zoom to the tab so the whole label
        // stays readable; everywhere else keep the usual size and zoom.
        var hit = document.elementFromPoint(lastX, lastY);
        var tab = hit && hit.closest ? hit.closest('.pv-tabs a') : null;
        var size = SIZE;
        var zoom = ZOOM;
        if (tab) {
          var tabRect = tab.getBoundingClientRect();
          var tabSpan = Math.max(tabRect.width, tabRect.height);
          size = Math.min(184, Math.max(144, tabSpan * 1.55));
          zoom = Math.min(ZOOM, Math.max(1.15, (size - 20) / tabSpan));
        }
        if (size !== currentSize) {
          currentSize = size;
          root.style.width = size + 'px';
          root.style.height = size + 'px';
          var handleOffset = Math.round(size * 0.41);
          handle.style.transform = 'translate(' + handleOffset + 'px, ' + handleOffset + 'px) rotate(-45deg)';
        }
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
        dot.style.left = (focalX + 2) + 'px';
        dot.style.top = (focalY + 2) + 'px';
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
      if (flipPrev) { flipPrev.disabled = index === 0; }
      if (flipNext) { flipNext.disabled = index === flipPages.length - 1; }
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
          ? 'Credentials notebook, 8 pages. Use left and right arrow keys to turn pages.'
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
      if (flipTurn) { finishTurn(true, false); }
      var target = typeof targetIndex === 'number' ? targetIndex : 0;
      flipCurrent = target;
      showFlipPage(target);
      setFlipUI(target);
      coverState = 'open';
      flipBook.classList.remove('is-cover-closed', 'is-cover-closing');
      flipBook.classList.add('is-cover-open');
      setCoverUI();
      if (focusBook !== false && flipBook) {
        flipBook.focus({ preventScroll: true });
      }
    }

    function closeCover() {
      if (coverState !== 'open') { return; }
      if (flipTurn) { finishTurn(true, false); }
      coverState = 'closing';
      flipBook.classList.remove('is-cover-open');
      flipBook.classList.add('is-cover-closing');
      setCoverUI();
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
})();
