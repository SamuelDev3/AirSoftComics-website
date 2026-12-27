#!/usr/bin/env node
/**
 * AirSoft Comics — SEO Static Blog Builder for Pages CMS & Cloudflare Pages
 *
 * On every deploy (`npm run build` -> `node build.js`), this zero-dependency script:
 *  1. Scans content/posts/*.md and generates posts.json sorted newest-first.
 *  2. Pre-renders crawlable, SEO-complete HTML pages at /blog/<slug>/index.html
 *     with full meta tags, canonical URL, Open Graph/Twitter cards, BlogPosting +
 *     BreadcrumbList JSON-LD, heading anchor IDs, Table of Contents, and related posts.
 *  3. Pre-renders static SEO post cards & Blog JSON-LD into blog.html and blog/index.html.
 *  4. Automatically updates sitemap.xml (preserving all core pages + 20 gallery images)
 *     and generates rss.xml for faster search engine & feed discovery.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const SITE_ORIGIN = 'https://airsoftcomics.com';
const SITE_NAME = 'AirSoft Comics';
const DEFAULT_AUTHOR = 'AirSoft Comics Editorial Team';
const DEFAULT_COVER = '/assets/images/blog/how-to-hire-a-comic-book-illustrator.jpg';

const ROOT_DIR = __dirname;
const POSTS_DIR = path.join(ROOT_DIR, 'content', 'posts');
const BLOG_OUT_DIR = path.join(ROOT_DIR, 'blog');
const OUTPUT_JSON = path.join(ROOT_DIR, 'posts.json');
const BLOG_HTML = path.join(ROOT_DIR, 'blog.html');
const SITEMAP_XML = path.join(ROOT_DIR, 'sitemap.xml');
const RSS_XML = path.join(ROOT_DIR, 'rss.xml');

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function unquote(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    const inner = trimmed.slice(1, -1);
    return trimmed.startsWith('"')
      ? inner.replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\\\/g, '\\')
      : inner.replace(/''/g, "'");
  }
  return trimmed;
}

function parseFrontmatter(rawContent) {
  const normalized = rawContent.replace(/\r\n/g, '\n').replace(/^\uFEFF/, '');
  const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/);
  if (!match) return { data: {}, body: normalized.trim() };

  const lines = match[1].split('\n');
  const body = match[2].trim();
  const data = {};

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) {
      i += 1;
      continue;
    }
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) {
      i += 1;
      continue;
    }
    const key = kv[1].trim();
    const rawVal = kv[2].trim();

    if (rawVal === '|' || rawVal === '|-' || rawVal === '>' || rawVal === '>-') {
      const isFolded = rawVal.startsWith('>');
      const blockLines = [];
      i += 1;
      while (i < lines.length && (/^\s+/.test(lines[i]) || lines[i].trim() === '')) {
        blockLines.push(lines[i].replace(/^\s{2}/, ''));
        i += 1;
      }
      data[key] = (isFolded ? blockLines.join(' ').replace(/\s+/g, ' ') : blockLines.join('\n')).trim();
      continue;
    }

    if (rawVal === '') {
      const nextLines = [];
      i += 1;
      while (i < lines.length && (/^\s+/.test(lines[i]) || lines[i].trim().startsWith('- '))) {
        nextLines.push(lines[i].trim().replace(/^- /, ''));
        i += 1;
      }
      data[key] = nextLines.length ? nextLines.join(', ').trim() : '';
      continue;
    }

    let value = unquote(rawVal);
    i += 1;
    while (i < lines.length && /^\s{2,}/.test(lines[i]) && !/^[A-Za-z0-9_-]+\s*:/.test(lines[i])) {
      value += ' ' + lines[i].trim();
      i += 1;
    }
    data[key] = value.trim();
  }

  return { data, body };
}

function deriveSlug(filename, title) {
  const base = path.basename(filename, path.extname(filename));
  const withoutDate = base.replace(/^\d{4}-\d{2}-\d{2}-/, '');
  return slugify(withoutDate || title || base);
}

function normalizeCoverImage(imgPath) {
  if (!imgPath) return '';
  const cleaned = imgPath.trim();
  if (/^https?:\/\//i.test(cleaned) || cleaned.startsWith('/')) return cleaned;
  return '/' + cleaned.replace(/^\.?\//, '');
}

function countWords(markdown) {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#*_>`~|-]/g, ' ')
    .trim();
  return plain ? plain.split(/\s+/).length : 0;
}

function deriveExcerpt(markdown) {
  const plain = markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#+\s+/gm, '')
    .replace(/[*_`>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > 160 ? plain.slice(0, 157).trim() + '...' : plain;
}

function normalizeDate(rawDate, filePath) {
  if (rawDate) {
    const isoMatch = String(rawDate).match(/(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) return isoMatch[1];
    const parsed = new Date(rawDate);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  }
  const fileMatch = path.basename(filePath).match(/^(\d{4}-\d{2}-\d{2})-/);
  if (fileMatch) return fileMatch[1];
  return fs.statSync(filePath).mtime.toISOString().slice(0, 10);
}

function formatHumanDate(dateStr) {
  const match = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  const dt = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return String(dateStr || '');
  return dt.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

function formatRfc822Date(dateStr) {
  const match = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  const dt = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0))
    : new Date(dateStr);
  return Number.isNaN(dt.getTime()) ? new Date().toUTCString() : dt.toUTCString();
}

/* --------------------------------------------------------------------------
   Lightweight Zero-Dependency Markdown -> Semantic SEO HTML Converter
   -------------------------------------------------------------------------- */
function renderInline(text) {
  let out = escapeHtml(text);
  // Inline code first (protect content inside backticks)
  const codeSlots = [];
  out = out.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeSlots.length;
    codeSlots.push(`<code>${code}</code>`);
    return `@@CODE_${idx}@@`;
  });
  // Images
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]+)&quot;)?\)/g, (_, alt, src) => {
    const safeSrc = /^javascript:/i.test(src) ? '' : src;
    return `<img src="${safeSrc}" alt="${alt}" loading="lazy" decoding="async" />`;
  });
  // Links
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const safeHref = /^javascript:/i.test(href) ? '#' : href;
    const isExt = /^https?:\/\//i.test(safeHref) && !safeHref.startsWith(SITE_ORIGIN);
    return isExt
      ? `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${label}</a>`
      : `<a href="${safeHref}">${label}</a>`;
  });
  // Bold & Italic
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(/(^|[^a-zA-Z0-9])_([^_]+)_(?=$|[^a-zA-Z0-9])/g, '$1<em>$2</em>');
  // Restore code slots
  codeSlots.forEach((html, idx) => {
    out = out.replace(`@@CODE_${idx}@@`, html);
  });
  return out;
}

function markdownToHtml(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  const toc = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      html.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // Horizontal rule
    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      html.push('<hr />');
      i += 1;
      continue;
    }

    // Headings (demote accidental H1 in body to H2 so strictly ONE H1 exists per page)
    const hMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (hMatch) {
      const level = Math.min(6, Math.max(2, hMatch[1].length));
      const rawHeading = hMatch[2].replace(/\s+#+$/, '').trim();
      const plainHeading = rawHeading.replace(/[*_`]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
      const id = slugify(plainHeading) || `section-${toc.length + 1}`;
      if (level === 2) toc.push({ id, text: plainHeading });
      html.push(`<h${level} id="${escapeHtml(id)}">${renderInline(rawHeading)}</h${level}>`);
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      html.push(`<blockquote><p>${renderInline(qLines.join(' '))}</p></blockquote>`);
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^[-*+]\s+/, ''))}</li>`);
        i += 1;
      }
      html.push(`<ul>\n${items.join('\n')}\n</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
        i += 1;
      }
      html.push(`<ol>\n${items.join('\n')}\n</ol>`);
      continue;
    }

    // Standalone image line
    if (/^!\[[^\]]*\]\([^)]+\)$/.test(trimmed)) {
      html.push(renderInline(trimmed));
      i += 1;
      continue;
    }

    // Paragraph (collect consecutive non-special lines)
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6}\s+|```|>|[-*+]\s+|\d+\.\s+|(?:---+|\*\*\*+|___+)$|!\[[^\]]*\]\([^)]+\)$)/.test(lines[i].trim())
    ) {
      pLines.push(lines[i].trim());
      i += 1;
    }
    html.push(`<p>${renderInline(pLines.join(' '))}</p>`);
  }

  return { html: html.join('\n'), toc };
}

function buildPostCardHtml(post) {
  const href = escapeHtml(post.url);
  const title = escapeHtml(post.title);
  const alt = escapeHtml(post.cover_alt || post.title);
  const category = escapeHtml(post.category);
  const dateStr = escapeHtml(formatHumanDate(post.date));
  const excerpt = escapeHtml(post.excerpt);
  const img = escapeHtml(post.cover_image || DEFAULT_COVER);

  return `          <article class="blog-card">
            <a href="${href}" class="blog-card-media" aria-label="Read ${title}">
              <img src="${img}" alt="${alt}" loading="lazy" decoding="async" />
            </a>
            <div class="blog-card-body">
              <div class="blog-card-meta">
                <span class="blog-category-tag">${category}</span>
                <time class="blog-date" datetime="${escapeHtml(post.date)}">${dateStr}</time>
              </div>
              <h3><a href="${href}">${title}</a></h3>
              <p>${excerpt}</p>
              <div class="blog-card-footer">
                <a href="${href}" class="btn btn--dark btn--sm">Read More →</a>
                <span class="blog-date">${escapeHtml(post.read_time)}</span>
              </div>
            </div>
          </article>`;
}

function renderStaticPostPage(post, bodyHtml, toc, relatedPosts) {
  const canonicalUrl = `${SITE_ORIGIN}${post.url}`;
  const fullImg = post.cover_image
    ? (post.cover_image.startsWith('http') ? post.cover_image : SITE_ORIGIN + post.cover_image)
    : SITE_ORIGIN + DEFAULT_COVER;
  const pageTitle = post.seo_title || `${post.title} | ${SITE_NAME}`;
  const metaDesc = post.meta_description || post.excerpt;
  const coverAlt = post.cover_alt || post.title;

  const schemaObj = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        headline: post.title,
        description: metaDesc,
        image: [fullImg],
        datePublished: post.date,
        dateModified: post.updated_date || post.date,
        articleSection: post.category,
        wordCount: post.word_count,
        ...(post.keywords ? { keywords: post.keywords } : {}),
        author: {
          '@type': 'Organization',
          name: post.author,
          url: `${SITE_ORIGIN}/about.html`,
        },
        publisher: {
          '@type': 'Organization',
          name: SITE_NAME,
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

  const tocHtml = toc.length >= 2
    ? `          <nav class="post-toc" aria-label="Table of Contents">
            <p class="post-toc-title">In This Guide</p>
            <ol>
${toc.map((item) => `              <li><a href="#${escapeHtml(item.id)}">${escapeHtml(item.text)}</a></li>`).join('\n')}
            </ol>
          </nav>`
    : '';

  const coverHtml = post.cover_image
    ? `          <figure class="post-cover-wrap">
            <img src="${escapeHtml(post.cover_image)}" alt="${escapeHtml(coverAlt)}" fetchpriority="high" decoding="async" />
          </figure>`
    : '';

  const relatedHtml = relatedPosts.length
    ? `    <section class="section" aria-labelledby="related-posts-heading">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">Keep Reading</span>
          <h2 class="section-title" id="related-posts-heading">More From AirSoft Comics</h2>
        </div>
        <div class="blog-grid">
${relatedPosts.map(buildPostCardHtml).join('\n')}
        </div>
      </div>
    </section>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(metaDesc)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <meta name="theme-color" content="#090b11" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <link rel="alternate" type="application/rss+xml" title="AirSoft Comics Blog RSS Feed" href="${SITE_ORIGIN}/rss.xml" />

  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="${SITE_NAME}" />
  <meta property="og:locale" content="en_US" />
  <meta property="og:title" content="${escapeHtml(pageTitle)}" />
  <meta property="og:description" content="${escapeHtml(metaDesc)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(fullImg)}" />
  <meta property="og:image:alt" content="${escapeHtml(coverAlt)}" />
  <meta property="article:published_time" content="${escapeHtml(post.date)}" />
  <meta property="article:modified_time" content="${escapeHtml(post.updated_date || post.date)}" />
  <meta property="article:section" content="${escapeHtml(post.category)}" />

  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(metaDesc)}" />
  <meta name="twitter:image" content="${escapeHtml(fullImg)}" />
  <meta name="twitter:image:alt" content="${escapeHtml(coverAlt)}" />

  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
  <link rel="icon" type="image/png" href="/assets/images/brand/airsoft-comics-favicon.png" />
  <link rel="apple-touch-icon" href="/assets/images/brand/airsoft-comics-favicon.png" />
  <link rel="stylesheet" href="/assets/css/style.css" />

  <script type="application/ld+json">
  ${JSON.stringify(schemaObj, null, 2)}
  </script>
</head>
<body>
  <a href="#main-content" class="skip-link">Skip to main content</a>

  <header class="site-header" id="site-header">
    <div class="container header-inner">
      <a href="/index.html" class="brand">
        <img src="/assets/images/brand/airsoft-comics-logo-white.png" alt="AirSoft Comics logo" class="brand-logo" width="125" height="46" />
      </a>

      <nav class="primary-nav" aria-label="Primary Navigation">
        <a href="/index.html">Home</a>
        <a href="/services.html">Services</a>
        <a href="/about.html">About Us</a>
        <a href="/blog.html" class="is-active" aria-current="page">Blog</a>
        <a href="/contact.html">Contact Us</a>
      </nav>

      <div style="display:flex;align-items:center;gap:0.75rem;">
        <a href="/contact.html" class="btn btn--amber btn--sm header-cta">Get a Quote →</a>
        <button class="nav-toggle" id="nav-toggle" type="button" aria-label="Open navigation menu" aria-expanded="false" aria-controls="mobile-drawer">
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>

    <div class="mobile-drawer" id="mobile-drawer">
      <div class="mobile-drawer-links">
        <a href="/index.html">Home</a>
        <a href="/services.html">Services &amp; Portfolio</a>
        <a href="/about.html">About Us</a>
        <a href="/blog.html" class="is-active">Blog</a>
        <a href="/contact.html">Contact Us</a>
      </div>
      <a href="/contact.html" class="btn btn--amber btn--full">Request a Free Quote →</a>
    </div>
  </header>

  <main id="main-content">

    <header class="post-hero">
      <div class="container">
        <div class="post-hero-inner">
          <nav aria-label="Breadcrumb">
            <ol class="post-breadcrumbs">
              <li><a href="/index.html">Home</a></li>
              <li><a href="/blog.html">Blog</a></li>
              <li aria-current="page">${escapeHtml(post.category)}</li>
            </ol>
          </nav>
          <a href="/blog.html" class="post-back-link">← Back to Blog</a>
          <div class="post-meta-row">
            <span class="blog-category-tag">${escapeHtml(post.category)}</span>
            <time class="blog-date" datetime="${escapeHtml(post.date)}">${escapeHtml(formatHumanDate(post.date))}</time>
            <span class="blog-date">· ${escapeHtml(post.read_time)}</span>
          </div>
          <h1 class="post-title">${escapeHtml(post.title)}</h1>
          <p class="post-excerpt">${escapeHtml(post.excerpt)}</p>
          <div class="post-author-row">
            <span>By <strong>${escapeHtml(post.author)}</strong></span>
          </div>
        </div>
      </div>
    </header>

    <section class="post-article-section">
      <div class="container">
        <article>
${coverHtml}
${tocHtml}
          <div class="post-body" id="post-body" data-prerendered="true">
${bodyHtml}
          </div>

          <div class="post-footer-nav">
            <a href="/blog.html" class="btn btn--outline-dark btn--sm">← All Blog Posts</a>
            <a href="/contact.html" class="btn btn--dark btn--sm">Request a Free Character Draft →</a>
          </div>
        </article>
      </div>
    </section>

${relatedHtml}

    <section class="section section--dark section--compact" style="text-align:center;">
      <div class="container container--narrow">
        <h2 class="section-title">Ready to Illustrate Your Comic Book?</h2>
        <p class="section-lead" style="margin-bottom:2rem;">Share your story brief with AirSoft Comics to receive a custom quote and a complimentary character draft within 24 hours.</p>
        <a href="/contact.html" class="btn btn--amber">Request a Custom Quote →</a>
      </div>
    </section>

  </main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <a href="/index.html" class="brand"><img src="/assets/images/brand/airsoft-comics-logo-white.png" alt="AirSoft Comics logo" class="brand-logo brand-logo--footer" width="142" height="52" loading="lazy" /></a>
          <p class="footer-blurb">AirSoft Comics is a 100% human drawn illustration studio serving authors and indie publishers worldwide.</p>
        </div>
        <div>
          <h3 class="footer-heading">Pages</h3>
          <ul class="footer-links"><li><a href="/index.html">Home</a></li><li><a href="/services.html">Services &amp; Portfolio</a></li><li><a href="/about.html">About Us</a></li><li><a href="/blog.html">Blog</a></li><li><a href="/contact.html">Contact Us</a></li></ul>
        </div>
        <div>
          <h3 class="footer-heading">Contact &amp; Legal</h3>
          <ul class="footer-links"><li><a href="mailto:Airsoftstudios01@gmail.com">Airsoftstudios01@gmail.com</a></li><li><a href="https://www.instagram.com/airsoft__studio" target="_blank" rel="noopener noreferrer">Instagram (@airsoft__studio)</a></li><li><a href="/rss.xml">Blog RSS Feed</a></li><li><button type="button" data-legal-modal="privacy">Privacy Policy</button></li><li><button type="button" data-legal-modal="terms">Terms of Service</button></li></ul>
        </div>
      </div>
      <div class="footer-bottom"><span>© 2026 AirSoft Comics. All Rights Reserved.</span><span>100% Human Drawn Comic Book Art</span></div>
    </div>
  </footer>

  <div class="modal-overlay" id="legal-modal" role="dialog" aria-modal="true" aria-labelledby="legal-modal-title" aria-hidden="true">
    <div class="article-box"><button type="button" class="modal-close" data-close-modal aria-label="Close dialog">×</button><span class="eyebrow">AirSoft Comics</span><h3 id="legal-modal-title">Terms of Service</h3><div id="legal-modal-body"></div></div>
  </div>

  <script src="/assets/js/main.js" defer></script>
</body>
</html>
`;
}

function syncBlogIndexHtml(posts) {
  if (!fs.existsSync(BLOG_HTML)) return;
  let html = fs.readFileSync(BLOG_HTML, 'utf8');

  // 1. Pre-render static SEO post cards inside blog.html
  const cardsHtml = posts.length
    ? posts.map(buildPostCardHtml).join('\n')
    : '          <div class="blog-status"><h3>No Blog Posts Published Yet</h3><p>Publish your first article in Pages CMS to display it here.</p></div>';

  html = html.replace(
    /<!-- BLOG_POSTS_START -->[\s\S]*?<!-- BLOG_POSTS_END -->/,
    `<!-- BLOG_POSTS_START -->\n${cardsHtml}\n          <!-- BLOG_POSTS_END -->`
  );

  // 2. Sync Blog JSON-LD schema with all published BlogPosting entries
  const blogSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Blog',
        name: 'AirSoft Comics Blog & Author Guides',
        url: `${SITE_ORIGIN}/blog.html`,
        publisher: {
          '@type': 'Organization',
          name: SITE_NAME,
          url: `${SITE_ORIGIN}/`,
          logo: `${SITE_ORIGIN}/assets/images/brand/airsoft-comics-logo.png`,
        },
        blogPost: posts.map((p) => ({
          '@type': 'BlogPosting',
          headline: p.title,
          url: `${SITE_ORIGIN}${p.url}`,
          datePublished: p.date,
          dateModified: p.updated_date || p.date,
          description: p.meta_description || p.excerpt,
          image: p.cover_image
            ? (p.cover_image.startsWith('http') ? p.cover_image : SITE_ORIGIN + p.cover_image)
            : SITE_ORIGIN + DEFAULT_COVER,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_ORIGIN}/blog.html` },
        ],
      },
    ],
  };

  html = html.replace(
    /<!-- BLOG_SCHEMA_START -->[\s\S]*?<!-- BLOG_SCHEMA_END -->/,
    `<!-- BLOG_SCHEMA_START -->\n  <script type="application/ld+json">\n  ${JSON.stringify(blogSchema, null, 2)}\n  </script>\n  <!-- BLOG_SCHEMA_END -->`
  );

  fs.writeFileSync(BLOG_HTML, html, 'utf8');
  // Mirror to /blog/index.html so both /blog and /blog.html serve identical SEO HTML cleanly
  fs.mkdirSync(BLOG_OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(BLOG_OUT_DIR, 'index.html'), html, 'utf8');
}

function updateSitemapXml(posts) {
  if (!fs.existsSync(SITEMAP_XML)) return;
  let xml = fs.readFileSync(SITEMAP_XML, 'utf8');

  const postEntries = posts
    .map((p) => {
      const fullImg = p.cover_image
        ? (p.cover_image.startsWith('http') ? p.cover_image : SITE_ORIGIN + p.cover_image)
        : '';
      const imgBlock = fullImg
        ? `\n    <image:image>\n      <image:loc>${escapeXml(fullImg)}</image:loc>\n      <image:title>${escapeXml(p.title)}</image:title>\n      <image:caption>${escapeXml(p.cover_alt || p.excerpt)}</image:caption>\n    </image:image>`
        : '';
      return `  <url>
    <loc>${escapeXml(SITE_ORIGIN + p.url)}</loc>
    <lastmod>${escapeXml(p.updated_date || p.date)}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.75</priority>${imgBlock}
  </url>`;
    })
    .join('\n');

  const markedBlock = `  <!-- BLOG_SITEMAP_START -->\n${postEntries}\n  <!-- BLOG_SITEMAP_END -->`;

  if (/<!-- BLOG_SITEMAP_START -->[\s\S]*?<!-- BLOG_SITEMAP_END -->/.test(xml)) {
    xml = xml.replace(/\s*<!-- BLOG_SITEMAP_START -->[\s\S]*?<!-- BLOG_SITEMAP_END -->/, '\n' + markedBlock);
  } else {
    xml = xml.replace('</urlset>', `${markedBlock}\n</urlset>`);
  }

  // Also refresh blog.html <lastmod> to newest post date when available
  if (posts.length > 0) {
    xml = xml.replace(
      /(<loc>https:\/\/airsoftcomics\.com\/blog\.html<\/loc>\s*<lastmod>)[^<]+(<\/lastmod>)/,
      `$1${escapeXml(posts[0].updated_date || posts[0].date)}$2`
    );
  }

  fs.writeFileSync(SITEMAP_XML, xml, 'utf8');
}

function writeRssFeed(posts) {
  const lastBuildDate = posts.length ? formatRfc822Date(posts[0].updated_date || posts[0].date) : new Date().toUTCString();
  const items = posts
    .map((p) => {
      const link = `${SITE_ORIGIN}${p.url}`;
      return `    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(formatRfc822Date(p.date))}</pubDate>
      <category>${escapeXml(p.category)}</category>
      <description>${escapeXml(p.meta_description || p.excerpt)}</description>
    </item>`;
    })
    .join('\n');

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(SITE_NAME)} Blog &amp; Author Guides</title>
    <link>${SITE_ORIGIN}/blog.html</link>
    <description>Practical comic book illustration, graphic novel storytelling, and indie publishing guides from AirSoft Comics.</description>
    <language>en-us</language>
    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>
    <atom:link href="${SITE_ORIGIN}/rss.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;
  fs.writeFileSync(RSS_XML, rss, 'utf8');
}

function build() {
  if (!fs.existsSync(POSTS_DIR)) {
    fs.mkdirSync(POSTS_DIR, { recursive: true });
  }

  const files = fs
    .readdirSync(POSTS_DIR)
    .filter((file) => /\.md$/i.test(file) && !file.startsWith('_'));

  const parsedPosts = files.map((file) => {
    const fullPath = path.join(POSTS_DIR, file);
    const raw = fs.readFileSync(fullPath, 'utf8');
    const { data, body } = parseFrontmatter(raw);

    const title = data.title || path.basename(file, path.extname(file));
    const slug = deriveSlug(file, title);
    const date = normalizeDate(data.date, fullPath);
    const updated_date = data.updated_date ? normalizeDate(data.updated_date, fullPath) : date;
    const category = data.category || 'Studio Guide';
    const author = data.author || DEFAULT_AUTHOR;
    const cover_image = normalizeCoverImage(data.cover_image);
    const cover_alt = data.cover_alt || title;
    const excerpt = data.excerpt || deriveExcerpt(body);
    const seo_title = data.seo_title ? (data.seo_title.includes(SITE_NAME) ? data.seo_title : `${data.seo_title} | ${SITE_NAME}`) : `${title} | ${SITE_NAME}`;
    const meta_description = data.meta_description || excerpt;
    const keywords = data.keywords || '';
    const word_count = countWords(body);
    const read_time = `${Math.max(1, Math.ceil(word_count / 200))} Min Read`;

    return {
      meta: {
        slug,
        url: `/blog/${slug}/`,
        title,
        seo_title,
        meta_description,
        date,
        updated_date,
        category,
        author,
        cover_image,
        cover_alt,
        keywords,
        excerpt,
        word_count,
        read_time,
        file: `/content/posts/${file}`,
      },
      body,
    };
  });

  parsedPosts.sort((a, b) => {
    const diff = b.meta.date.localeCompare(a.meta.date);
    return diff !== 0 ? diff : a.meta.title.localeCompare(b.meta.title);
  });

  const postsMeta = parsedPosts.map((p) => p.meta);

  // 1. Write posts.json
  fs.writeFileSync(OUTPUT_JSON, JSON.stringify(postsMeta, null, 2) + '\n', 'utf8');

  // 2. Clean stale pre-rendered post directories in /blog/ & emit fresh SEO HTML pages
  fs.mkdirSync(BLOG_OUT_DIR, { recursive: true });
  const activeSlugs = new Set(postsMeta.map((p) => p.slug));
  for (const entry of fs.readdirSync(BLOG_OUT_DIR, { withFileTypes: true })) {
    if (entry.isDirectory() && !activeSlugs.has(entry.name)) {
      fs.rmSync(path.join(BLOG_OUT_DIR, entry.name), { recursive: true, force: true });
    }
  }

  for (const item of parsedPosts) {
    const { html: bodyHtml, toc } = markdownToHtml(item.body);
    const related = postsMeta.filter((p) => p.slug !== item.meta.slug).slice(0, 3);
    const postDir = path.join(BLOG_OUT_DIR, item.meta.slug);
    fs.mkdirSync(postDir, { recursive: true });
    fs.writeFileSync(
      path.join(postDir, 'index.html'),
      renderStaticPostPage(item.meta, bodyHtml, toc, related),
      'utf8'
    );
  }

  // 3. Sync pre-rendered cards + Blog schema into blog.html and blog/index.html
  syncBlogIndexHtml(postsMeta);

  // 4. Update sitemap.xml & generate rss.xml
  updateSitemapXml(postsMeta);
  writeRssFeed(postsMeta);

  console.log(
    `[AirSoft Comics] SEO blog build complete: ${postsMeta.length} post(s) -> posts.json, /blog/<slug>/index.html, blog.html, sitemap.xml, rss.xml`
  );
}

build();
