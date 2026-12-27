/* ==========================================================================
   AirSoft Comics — Shared Production JavaScript Controller
   Navigation Menu, Studio Comic Reel, Service Tabs, FAQ, Lightbox/Legal,
   Web3Forms Inquiry Handler, and Pages CMS / Markdown Blog Loader
   ========================================================================== */

(function () {
  'use strict';

  const SITE_ORIGIN = 'https://airsoftcomics.com';

  /* ------------------------------------------------------------------------
     1. Sticky Clear Header & Full-Screen Mobile Navigation Overlay
     ------------------------------------------------------------------------ */
  const siteHeader = document.getElementById('site-header');
  const navToggle = document.getElementById('nav-toggle');
  const mobileDrawer = document.getElementById('mobile-drawer');
  let savedScrollY = 0;

  if (siteHeader) {
    const syncHeader = () => {
      if (document.body.classList.contains('nav-open')) return;
      siteHeader.classList.toggle('is-scrolled', window.scrollY > 40);
    };
    window.addEventListener('scroll', syncHeader, { passive: true });
    syncHeader();
  }

  const openMobileMenu = () => {
    if (!navToggle || !mobileDrawer || mobileDrawer.classList.contains('is-open')) return;
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    document.documentElement.classList.add('nav-open');
    document.body.classList.add('nav-open');
    document.body.style.top = `-${savedScrollY}px`;
    if (siteHeader) siteHeader.classList.add('is-menu-open');
    mobileDrawer.classList.add('is-open');
    mobileDrawer.scrollTop = 0;
    navToggle.setAttribute('aria-expanded', 'true');
    navToggle.setAttribute('aria-label', 'Close navigation menu');
  };

  const closeMobileMenu = (restoreScroll = true) => {
    if (!navToggle || !mobileDrawer || !mobileDrawer.classList.contains('is-open')) return;
    mobileDrawer.classList.remove('is-open');
    if (siteHeader) siteHeader.classList.remove('is-menu-open');
    document.documentElement.classList.remove('nav-open');
    document.body.classList.remove('nav-open');
    document.body.style.top = '';
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.setAttribute('aria-label', 'Open navigation menu');
    if (restoreScroll) {
      window.scrollTo({ top: savedScrollY, behavior: 'instant' });
    }
    if (siteHeader) siteHeader.classList.toggle('is-scrolled', window.scrollY > 40);
  };

  if (navToggle && mobileDrawer) {
    navToggle.addEventListener('click', () => {
      if (mobileDrawer.classList.contains('is-open')) closeMobileMenu(true);
      else openMobileMenu();
    });

    mobileDrawer.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', (e) => {
        const href = a.getAttribute('href') || '';
        if (href.startsWith('#')) {
          e.preventDefault();
          closeMobileMenu(true);
          const target = document.querySelector(href);
          if (target) target.scrollIntoView({ behavior: 'smooth' });
        } else {
          closeMobileMenu(false);
        }
      });
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && mobileDrawer.classList.contains('is-open')) {
        closeMobileMenu(true);
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 820 && mobileDrawer.classList.contains('is-open')) {
        closeMobileMenu(true);
      }
    });
  }

  /* ------------------------------------------------------------------------
     2. Smooth-Moving Studio Comic Reel
     ------------------------------------------------------------------------ */
  const reelViewport = document.getElementById('reel-viewport');
  const reelTrack = document.getElementById('reel-track');
  const reelToggle = document.getElementById('reel-toggle');
  const reelPrev = document.getElementById('reel-prev');
  const reelNext = document.getElementById('reel-next');
  const reelStatus = document.getElementById('reel-status');

  if (reelViewport && reelTrack) {
    const originals = Array.from(reelTrack.querySelectorAll('.reel-frame'));
    const total = originals.length;
    const frag = document.createDocumentFragment();
    originals.forEach((frame) => {
      const clone = frame.cloneNode(true);
      clone.setAttribute('aria-hidden', 'true');
      clone.setAttribute('tabindex', '-1');
      frag.appendChild(clone);
    });
    reelTrack.appendChild(frag);

    let paused = false;
    let manual = false;
    let idx = 0;

    const updateBtn = () => {
      if (!reelToggle) return;
      reelToggle.setAttribute('aria-pressed', String(paused));
      reelToggle.textContent = paused ? 'Play' : 'Pause';
    };

    const jumpTo = (n) => {
      const w = (originals[0] ? originals[0].getBoundingClientRect().width : 420) + 29.6;
      idx = ((n % total) + total) % total;
      manual = true;
      paused = true;
      reelViewport.classList.add('is-paused');
      reelTrack.style.animation = 'none';
      reelTrack.style.transition = 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)';
      reelTrack.style.transform = `translateX(${-idx * w}px)`;
      if (reelStatus) reelStatus.textContent = `FRAME ${String(idx + 1).padStart(2, '0')} / ${total}`;
      updateBtn();
    };

    if (reelToggle) {
      reelToggle.addEventListener('click', () => {
        if (manual) {
          manual = false;
          paused = false;
          reelTrack.style.transition = '';
          reelTrack.style.transform = '';
          reelTrack.style.animation = '';
          reelViewport.classList.remove('is-paused');
          if (reelStatus) reelStatus.textContent = `${total} HD FRAMES`;
          updateBtn();
          return;
        }
        paused = !paused;
        reelViewport.classList.toggle('is-paused', paused);
        updateBtn();
      });
    }
    if (reelNext) reelNext.addEventListener('click', () => jumpTo(idx + 1));
    if (reelPrev) reelPrev.addEventListener('click', () => jumpTo(idx - 1));
  }

  /* ------------------------------------------------------------------------
     3. "What We Illustrate" Interactive Service Switcher
     ------------------------------------------------------------------------ */
  const illTabs = Array.from(document.querySelectorAll('[data-illustrate-tab]'));
  const illStages = Array.from(document.querySelectorAll('.illustrate-stage'));
  if (illTabs.length && illStages.length) {
    illTabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-illustrate-tab');
        illTabs.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        illStages.forEach((st) => st.classList.toggle('is-active', st.id === target));
      });
    });
  }

  /* ------------------------------------------------------------------------
     4. FAQ Accordion
     ------------------------------------------------------------------------ */
  document.querySelectorAll('[data-faq-group]').forEach((group) => {
    const items = Array.from(group.querySelectorAll('.faq-item'));
    items.forEach((item) => {
      const btn = item.querySelector('.faq-trigger');
      if (!btn) return;
      btn.addEventListener('click', () => {
        const open = item.classList.contains('is-open');
        items.forEach((other) => {
          other.classList.remove('is-open');
          const ob = other.querySelector('.faq-trigger');
          if (ob) ob.setAttribute('aria-expanded', 'false');
        });
        if (!open) {
          item.classList.add('is-open');
          btn.setAttribute('aria-expanded', 'true');
        }
      });
    });
  });

  /* ------------------------------------------------------------------------
     5. Modals (Full HD Lightbox & Legal Dialog)
     ------------------------------------------------------------------------ */
  const lbModal = document.getElementById('lightbox-modal');
  const legalModal = document.getElementById('legal-modal');

  const openModal = (m) => {
    if (!m) return;
    m.classList.add('is-open');
    m.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  };
  const closeModals = () => {
    document.querySelectorAll('.modal-overlay.is-open').forEach((m) => {
      m.classList.remove('is-open');
      m.setAttribute('aria-hidden', 'true');
    });
    document.body.style.overflow = '';
  };

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-close-modal]') || e.target.classList.contains('modal-overlay')) {
      closeModals();
      return;
    }

    const lb = e.target.closest('[data-lightbox-src]');
    if (lb && lbModal) {
      document.getElementById('lightbox-img').src = lb.getAttribute('data-lightbox-src');
      document.getElementById('lightbox-img').alt = lb.getAttribute('data-lightbox-title') || '';
      document.getElementById('lightbox-title').textContent = lb.getAttribute('data-lightbox-title') || '';
      document.getElementById('lightbox-style').textContent = lb.getAttribute('data-lightbox-style') || 'AirSoft Comics';
      document.getElementById('lightbox-desc').textContent = lb.getAttribute('data-lightbox-desc') || '';
      const qBtn = document.getElementById('lightbox-quote-btn');
      if (qBtn) qBtn.setAttribute('data-selected-art', lb.getAttribute('data-lightbox-title') || '');
      openModal(lbModal);
      return;
    }

    if (e.target.closest('#lightbox-quote-btn')) {
      const qBtn = document.getElementById('lightbox-quote-btn');
      const note = qBtn ? qBtn.getAttribute('data-selected-art') : '';
      closeModals();
      const ta = document.querySelector('textarea[name="project_details"]');
      if (ta) {
        const parentForm = ta.closest('.studio-quote-form');
        const parentCard = ta.closest('.quote-card');
        if (parentForm && parentForm.hidden) {
          parentForm.hidden = false;
          parentForm.style.display = '';
          const conf = parentCard ? parentCard.querySelector('.form-confirmation') : null;
          if (conf) {
            conf.hidden = true;
            conf.style.display = 'none';
          }
        }
        if (note && !ta.value.includes(note)) {
          ta.value = `Inspired by studio piece: ${note}.\n` + ta.value;
        }
        ta.focus();
      }
      return;
    }

    const legalBtn = e.target.closest('[data-legal-modal]');
    if (legalBtn && legalModal) {
      const isPrivacy = legalBtn.getAttribute('data-legal-modal') === 'privacy';
      document.getElementById('legal-modal-title').textContent = isPrivacy ? 'Privacy Policy' : 'Terms of Service';
      document.getElementById('legal-modal-body').innerHTML = isPrivacy
        ? '<p>AirSoft Comics treats all submitted scripts, story concepts, and contact details with strict confidentiality. Information submitted through our quote forms is used solely to prepare your custom studio proposal and discuss your project. NDAs are available upon request.</p>'
        : '<p>All custom comic book, cover, character design, and graphic novel projects operate under a clear written milestone agreement. All artwork is 100% human drawn, and full commercial publishing rights transfer to the author upon final milestone completion.</p>';
      openModal(legalModal);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModals();
  });

  /* ------------------------------------------------------------------------
     6. Prefill Project Type & Web3Forms Async Submission Handler
     ------------------------------------------------------------------------ */
  document.querySelectorAll('[data-prefill-service]').forEach((el) => {
    el.addEventListener('click', () => {
      const v = el.getAttribute('data-prefill-service');
      document.querySelectorAll('select[name="project_type"]').forEach((sel) => {
        const match = Array.from(sel.options).find((o) => o.value === v || o.text.includes(v));
        if (match) sel.value = match.value;
      });
    });
  });

  document.querySelectorAll('.studio-quote-form').forEach((form) => {
    const quoteCard = form.closest('.quote-card') || form.parentElement;
    const confirmation = quoteCard ? quoteCard.querySelector('.form-confirmation') : null;
    const resetBtn = confirmation ? confirmation.querySelector('.form-reset-btn') : null;
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalBtnLabel = submitBtn ? submitBtn.textContent.trim() : 'Send Project Inquiry →';

    if (resetBtn && confirmation) {
      resetBtn.addEventListener('click', () => {
        confirmation.hidden = true;
        confirmation.style.display = 'none';
        form.hidden = false;
        form.style.display = '';
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = originalBtnLabel;
        }
        const fb = form.querySelector('.form-feedback');
        if (fb) {
          fb.className = 'form-feedback';
          fb.textContent = '';
          fb.style.display = '';
        }
      });
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (submitBtn && submitBtn.disabled) return;

      const fb = form.querySelector('.form-feedback');
      const name = (form.querySelector('[name="name"]')?.value || '').trim();
      const email = (form.querySelector('[name="email"]')?.value || '').trim();
      const details = (form.querySelector('[name="project_details"]')?.value || '').trim();
      const terms = form.querySelector('[name="terms"]');

      const showError = (message) => {
        if (!fb) return;
        fb.className = 'form-feedback is-error';
        fb.textContent = message;
        fb.style.display = 'block';
      };

      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !details || (terms && !terms.checked)) {
        showError('Please complete all required fields with a valid email address and accept the terms.');
        return;
      }

      if (fb) {
        fb.className = 'form-feedback';
        fb.textContent = '';
        fb.style.display = '';
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending...';
      }

      const endpoint = form.getAttribute('action') || 'https://api.web3forms.com/submit';
      let succeeded = false;

      try {
        const formData = new FormData(form);
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: formData,
        });

        let data = null;
        try {
          data = await response.json();
        } catch (parseErr) {
          console.error('Web3Forms JSON parse error:', parseErr);
        }

        if (response.ok && data && data.success) {
          succeeded = true;
          form.reset();
          form.hidden = true;
          form.style.display = 'none';

          let confirmEl = confirmation;
          if (!confirmEl && quoteCard) {
            confirmEl = document.createElement('div');
            confirmEl.className = 'form-confirmation';
            confirmEl.setAttribute('role', 'status');
            confirmEl.setAttribute('aria-live', 'polite');
            confirmEl.innerHTML =
              '<div class="form-confirmation-icon" aria-hidden="true">✓</div>' +
              '<h3 class="form-confirmation-title">Inquiry sent! Kindly check your email.</h3>' +
              '<p class="form-confirmation-copy">Thank you for reaching out to AirSoft Comics. Our lead illustrator has received your project brief and will reply within 24 hours.</p>';
            quoteCard.appendChild(confirmEl);
          }

          if (confirmEl) {
            confirmEl.hidden = false;
            confirmEl.style.display = 'flex';
            confirmEl.style.opacity = '1';
            confirmEl.style.visibility = 'visible';
          }

          if (quoteCard && typeof quoteCard.scrollIntoView === 'function') {
            quoteCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        } else {
          const errorMessage = (data && data.message)
            ? data.message
            : 'Unable to send your inquiry right now. Please try again or email Airsoftstudios01@gmail.com.';
          console.error('Web3Forms submission failed:', { status: response.status, data });
          showError(errorMessage);
        }
      } catch (err) {
        console.error('Web3Forms network error:', err);
        showError('Network error while sending your inquiry. Please check your connection and try again, or email Airsoftstudios01@gmail.com.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = originalBtnLabel;
        }
        if (!succeeded && fb && fb.textContent && typeof fb.scrollIntoView === 'function') {
          fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    });
  });

  /* ------------------------------------------------------------------------
     7. Pages CMS / Markdown Blog Index & Dynamic Post Reader
     ------------------------------------------------------------------------ */
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function slugify(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
    const dt = match
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
      : new Date(dateStr);
    if (Number.isNaN(dt.getTime())) return String(dateStr);
    return dt.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  function stripFrontmatter(rawMarkdown) {
    const normalized = String(rawMarkdown || '').replace(/\r\n/g, '\n').replace(/^\uFEFF/, '');
    const match = normalized.match(/^---\n[\s\S]*?\n---(?:\n|$)([\s\S]*)$/);
    return match ? match[1].trim() : normalized.trim();
  }

  function sanitizeHtml(dirtyHtml) {
    if (window.DOMPurify && typeof window.DOMPurify.sanitize === 'function') {
      return window.DOMPurify.sanitize(dirtyHtml, {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
        FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
      });
    }
    const template = document.createElement('template');
    template.innerHTML = dirtyHtml;
    template.content.querySelectorAll('script, style, iframe, object, embed, form').forEach((n) => n.remove());
    template.content.querySelectorAll('*').forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        const name = attr.name.toLowerCase();
        const val = (attr.value || '').trim().toLowerCase();
        if (name.startsWith('on') || ((name === 'href' || name === 'src') && val.startsWith('javascript:'))) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return template.innerHTML;
  }

  function renderMarkdown(markdown) {
    if (window.marked && typeof window.marked.parse === 'function') {
      window.marked.setOptions({ gfm: true, breaks: false });
      return sanitizeHtml(window.marked.parse(markdown));
    }
    const paragraphs = markdown
      .split(/\n{2,}/)
      .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br />')}</p>`)
      .join('');
    return sanitizeHtml(paragraphs);
  }

  async function fetchJsonWithFallback(primaryUrl, fallbackUrl) {
    const urls = [primaryUrl, fallbackUrl].filter(Boolean);
    let lastErr = null;
    for (const url of urls) {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (res.ok) return await res.json();
        lastErr = new Error(`HTTP ${res.status} for ${url}`);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Failed to load blog posts.');
  }

  async function fetchTextWithFallback(fileUrl) {
    const cleanRel = String(fileUrl || '').replace(/^\//, '');
    const urls = [fileUrl, cleanRel].filter(Boolean);
    let lastErr = null;
    for (const url of urls) {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (res.ok) return await res.text();
        lastErr = new Error(`HTTP ${res.status} for ${url}`);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Failed to load post Markdown file.');
  }

  function getPostHref(post) {
    return post.url || `/blog/${encodeURIComponent(post.slug)}/`;
  }

  function buildPostCardHtml(post) {
    const postUrl = escapeHtml(getPostHref(post));
    const safeTitle = escapeHtml(post.title);
    const safeAlt = escapeHtml(post.cover_alt || post.title);
    const safeCategory = escapeHtml(post.category || 'Studio Guide');
    const safeDate = escapeHtml(formatDate(post.date));
    const safeExcerpt = escapeHtml(post.excerpt || '');
    const safeImg = post.cover_image
      ? escapeHtml(post.cover_image)
      : '/assets/images/blog/how-to-hire-a-comic-book-illustrator.jpg';

    return `
      <article class="blog-card">
        <a href="${postUrl}" class="blog-card-media" aria-label="Read ${safeTitle}">
          <img src="${safeImg}" alt="${safeAlt}" loading="lazy" decoding="async" />
        </a>
        <div class="blog-card-body">
          <div class="blog-card-meta">
            <span class="blog-category-tag">${safeCategory}</span>
            <time class="blog-date" datetime="${escapeHtml(post.date || '')}">${safeDate}</time>
          </div>
          <h3><a href="${postUrl}">${safeTitle}</a></h3>
          <p>${safeExcerpt}</p>
          <div class="blog-card-footer">
            <a href="${postUrl}" class="btn btn--dark btn--sm">Read More →</a>
            ${post.read_time ? `<span class="blog-date">${escapeHtml(post.read_time)}</span>` : ''}
          </div>
        </div>
      </article>
    `;
  }

  function injectPostStructuredData(post, canonicalUrl) {
    const existing = document.getElementById('dynamic-post-jsonld');
    if (existing) existing.remove();

    const fullImg = post.cover_image
      ? (post.cover_image.startsWith('http') ? post.cover_image : SITE_ORIGIN + post.cover_image)
      : `${SITE_ORIGIN}/assets/images/blog/how-to-hire-a-comic-book-illustrator.jpg`;

    const graph = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BlogPosting',
          headline: post.title,
          description: post.meta_description || post.excerpt || '',
          image: [fullImg],
          datePublished: post.date,
          dateModified: post.updated_date || post.date,
          articleSection: post.category || 'Studio Guide',
          wordCount: post.word_count || undefined,
          keywords: post.keywords || undefined,
          author: {
            '@type': 'Organization',
            name: post.author || 'AirSoft Comics Editorial Team',
            url: `${SITE_ORIGIN}/about.html`,
          },
          publisher: {
            '@type': 'Organization',
            name: 'AirSoft Comics',
            url: `${SITE_ORIGIN}/`,
            logo: {
              '@type': 'ImageObject',
              url: `${SITE_ORIGIN}/assets/images/brand/airsoft-comics-logo.png`,
            },
          },
          mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': canonicalUrl,
          },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_ORIGIN}/blog.html` },
            { '@type': 'ListItem', position: 3, name: post.title, item: canonicalUrl },
          ],
        },
      ],
    };

    const script = document.createElement('script');
    script.id = 'dynamic-post-jsonld';
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(graph);
    document.head.appendChild(script);
  }

  async function initBlogIndex() {
    const grid = document.getElementById('blog-posts-grid');
    if (!grid) return;

    const filterBar = document.getElementById('blog-filter-bar');

    try {
      const posts = await fetchJsonWithFallback('/posts.json', 'posts.json');

      if (!Array.isArray(posts) || posts.length === 0) {
        grid.innerHTML =
          '<div class="blog-status"><h3>No Blog Posts Published Yet</h3><p>Publish your first Markdown article in Pages CMS inside <code>content/posts/</code> and it will appear here automatically.</p></div>';
        return;
      }

      const renderCards = (selectedCategory) => {
        const filtered =
          selectedCategory === 'All'
            ? posts
            : posts.filter((p) => (p.category || 'Studio Guide') === selectedCategory);
        grid.innerHTML = filtered.map(buildPostCardHtml).join('');
      };

      const categories = Array.from(new Set(posts.map((p) => p.category || 'Studio Guide')));
      if (filterBar && categories.length > 1) {
        filterBar.hidden = false;
        filterBar.innerHTML = ['All', ...categories]
          .map(
            (cat, idx) =>
              `<button type="button" class="blog-filter-btn${idx === 0 ? ' is-active' : ''}" data-category="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
          )
          .join('');

        filterBar.addEventListener('click', (e) => {
          const btn = e.target.closest('.blog-filter-btn');
          if (!btn) return;
          filterBar.querySelectorAll('.blog-filter-btn').forEach((b) => b.classList.remove('is-active'));
          btn.classList.add('is-active');
          renderCards(btn.getAttribute('data-category') || 'All');
        });
      }

      renderCards('All');
    } catch (err) {
      console.error('Failed to load posts.json:', err);
      if (!grid.querySelector('.blog-card')) {
        grid.innerHTML =
          '<div class="blog-status"><h3>Unable to Load Blog Posts</h3><p>Please refresh the page or check back shortly.</p></div>';
      }
    }
  }

  async function initPostReader() {
    const bodyEl = document.getElementById('post-body');
    if (!bodyEl || bodyEl.hasAttribute('data-prerendered')) return;

    const titleEl = document.getElementById('post-title');
    const excerptEl = document.getElementById('post-excerpt');
    const categoryEl = document.getElementById('post-category');
    const breadcrumbCatEl = document.getElementById('post-breadcrumb-cat');
    const authorEl = document.getElementById('post-author');
    const dateEl = document.getElementById('post-date');
    const readTimeEl = document.getElementById('post-read-time');
    const coverWrap = document.getElementById('post-cover-wrap');
    const coverImg = document.getElementById('post-cover-img');
    const tocWrap = document.getElementById('post-toc');
    const tocList = document.getElementById('post-toc-list');
    const notFoundEl = document.getElementById('post-not-found');
    const articleWrap = document.getElementById('post-article-wrap');
    const relatedSection = document.getElementById('post-related-section');
    const relatedGrid = document.getElementById('post-related-grid');

    const showNotFound = (heading, message) => {
      if (titleEl) titleEl.textContent = heading || 'Post Not Found';
      if (excerptEl) excerptEl.textContent = message || 'The article you are looking for could not be found.';
      if (articleWrap) articleWrap.hidden = true;
      if (notFoundEl) notFoundEl.hidden = false;
    };

    try {
      const posts = await fetchJsonWithFallback('/posts.json', 'posts.json');
      if (!Array.isArray(posts) || posts.length === 0) {
        showNotFound('No Posts Found', 'No articles have been published yet.');
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const requestedSlug = (params.get('slug') || '').trim();
      const post = requestedSlug
        ? posts.find((p) => p.slug === requestedSlug)
        : posts[0];

      if (!post) {
        showNotFound('Article Not Found', 'That blog post does not exist or may have been moved.');
        return;
      }

      const canonicalUrl = `${SITE_ORIGIN}${getPostHref(post)}`;
      const pageTitle = post.seo_title || `${post.title} | AirSoft Comics`;
      const metaSummary = post.meta_description || post.excerpt || '';

      document.title = pageTitle;
      const canonicalEl = document.getElementById('post-canonical');
      if (canonicalEl) canonicalEl.setAttribute('href', canonicalUrl);
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc && metaSummary) metaDesc.setAttribute('content', metaSummary);
      const ogTitle = document.querySelector('meta[property="og:title"]');
      if (ogTitle) ogTitle.setAttribute('content', pageTitle);
      const ogDesc = document.querySelector('meta[property="og:description"]');
      if (ogDesc && metaSummary) ogDesc.setAttribute('content', metaSummary);
      const ogUrl = document.querySelector('meta[property="og:url"]');
      if (ogUrl) ogUrl.setAttribute('content', canonicalUrl);

      injectPostStructuredData(post, canonicalUrl);

      if (titleEl) titleEl.textContent = post.title;
      if (excerptEl) excerptEl.textContent = post.excerpt || '';
      if (categoryEl) categoryEl.textContent = post.category || 'Studio Guide';
      if (breadcrumbCatEl) breadcrumbCatEl.textContent = post.category || 'Studio Guide';
      if (authorEl) authorEl.textContent = post.author || 'AirSoft Comics Editorial Team';
      if (dateEl) {
        dateEl.textContent = formatDate(post.date);
        dateEl.setAttribute('datetime', post.date || '');
      }
      if (readTimeEl) readTimeEl.textContent = post.read_time ? `· ${post.read_time}` : '';

      if (post.cover_image && coverWrap && coverImg) {
        coverImg.src = post.cover_image;
        coverImg.alt = post.cover_alt || post.title;
        coverWrap.hidden = false;
      } else if (coverWrap) {
        coverWrap.hidden = true;
      }

      const rawMd = await fetchTextWithFallback(post.file);
      const cleanMd = stripFrontmatter(rawMd);
      bodyEl.innerHTML = renderMarkdown(cleanMd);

      const h2s = Array.from(bodyEl.querySelectorAll('h2'));
      if (h2s.length >= 2 && tocWrap && tocList) {
        tocList.innerHTML = h2s
          .map((h2, idx) => {
            const id = slugify(h2.textContent) || `section-${idx + 1}`;
            h2.id = id;
            return `<li><a href="#${escapeHtml(id)}">${escapeHtml(h2.textContent)}</a></li>`;
          })
          .join('');
        tocWrap.hidden = false;
      }

      bodyEl.querySelectorAll('img').forEach((img) => {
        img.setAttribute('loading', 'lazy');
        img.setAttribute('decoding', 'async');
      });

      const others = posts.filter((p) => p.slug !== post.slug).slice(0, 3);
      if (others.length > 0 && relatedSection && relatedGrid) {
        relatedGrid.innerHTML = others.map(buildPostCardHtml).join('');
        relatedSection.hidden = false;
      }
    } catch (err) {
      console.error('Failed to render blog post:', err);
      showNotFound('Unable to Load Article', 'There was an error loading this post. Please try again shortly.');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initBlogIndex();
      initPostReader();
    });
  } else {
    initBlogIndex();
    initPostReader();
  }
})();
