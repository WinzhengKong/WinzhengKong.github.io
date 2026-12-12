// Keep external URLs on work names for new tabs. Resource icons always open the source.
function setupPaperPreviews(rows, revealPaper) {
  const byLink = new Map();
  for (const row of rows) {
    const paper = row.querySelector('papertitle').closest('a');
    if (paper) byLink.set(paper.href, row);
    byLink.set('#' + row.id, row);
  }
  const preview = document.createElement('div');
  preview.id = 'paper-preview';
  preview.setAttribute('role', 'tooltip');
  preview.hidden = true;
  document.body.append(preview);
  let active, timer, selected, pulseTimer, watch;
  function hide() {
    clearTimeout(timer);
    active?.removeAttribute('aria-describedby');
    active = null;
    preview.hidden = true;
  }

  function show(link, row) {
    hide();
    const rect = link.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > innerHeight) return;
    const image = row.querySelector('img').cloneNode();
    image.removeAttribute('class');
    image.alt = '';
    image.loading = 'eager';
    const heading = document.createElement('strong');
    const venue = row.querySelector('em')?.textContent || (document.documentElement.lang === 'en' ? 'Survey' : '综述');
    heading.textContent = link.textContent.trim() + ' · ' + venue;
    const description = document.createElement('p');
    description.textContent = row.querySelector('p').textContent;
    preview.replaceChildren(heading, image, description);
    active = link;
    active.setAttribute('aria-describedby', preview.id);
    preview.hidden = false;
    const header = document.querySelector('.site-header').offsetHeight + 6;
    const above = rect.top - header;
    const below = innerHeight - rect.bottom;
    const height = preview.offsetHeight;
    const left = rect.left + (rect.width - preview.offsetWidth) / 2;
    preview.style.left = Math.max(10, Math.min(left, innerWidth - preview.offsetWidth - 14)) + 'px';
    const top = below >= height + 10 || below >= above ? rect.bottom + 7 : rect.top - height - 7;
    preview.style.top = Math.max(header, Math.min(top, innerHeight - height - 6)) + 'px';
  }

  function jump(row) {
    hide();
    watch?.disconnect();
    selected?.classList.remove('paper-highlight');
    clearTimeout(pulseTimer);
    selected = row;
    revealPaper(row);
    // Start the highlight when the card is in view, even during long scrolls.
    function pulse() {
      row.classList.add('paper-highlight');
      pulseTimer = setTimeout(() => row.classList.remove('paper-highlight'), 1700);
    }
    if (!('IntersectionObserver' in window)) return pulse();
    watch = new IntersectionObserver(([entry], observer) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      pulse();
    }, { rootMargin: '-15% 0px -18% 0px' });
    watch.observe(row);
  }

  for (const section of document.querySelectorAll('#news, #research-interests')) {
    for (const eventName of ['pointerover', 'focusin', 'click']) {
      section.addEventListener(eventName, event => {
        const link = event.target.closest('.research-topics a, .news-text a:not(.news-resource-icon)');
        if (!link) return;
        const row = byLink.get(link.getAttribute('href')) || byLink.get(link.href);
        if (!row) return;
        if (event.type === 'click') {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          jump(row);
        } else if (event.type === 'focusin') {
          if (link.matches(':focus-visible')) show(link, row);
        } else if (event.pointerType === 'mouse' && !link.contains(event.relatedTarget)) {
          clearTimeout(timer);
          timer = setTimeout(() => show(link, row), 170);
        }
      });
    }
    section.addEventListener('pointerout', event => {
      const link = event.target.closest('a');
      if (link && !link.contains(event.relatedTarget)) {
        clearTimeout(timer);
        timer = setTimeout(hide, 120);
      }
    });
    section.addEventListener('focusout', hide);
  }
  preview.addEventListener('pointerenter', () => clearTimeout(timer));
  preview.addEventListener('pointerleave', hide);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
  window.addEventListener('resize', hide);
  window.addEventListener('scroll', hide, { passive: true });
  document.getElementById('lang-toggle').addEventListener('click', hide);
  if (byLink.has(location.hash)) jump(byLink.get(location.hash));
}
