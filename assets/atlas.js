'use strict';

const $ = selector => document.querySelector(selector);
const papers = atlasData.papers;
const owner = 'Wenzheng Jiang';
const byAuthor = new Map();

for (const paper of papers) {
  paper.people = paper.authors.replaceAll('†', '').split(/,\s*/);
  for (const name of new Set(paper.people)) {
    if (name === owner) continue;
    if (!byAuthor.has(name)) byAuthor.set(name, []);
    byAuthor.get(name).push(paper);
  }
}
const authors = [...byAuthor.keys()].sort((a, b) =>
  byAuthor.get(b).length - byAuthor.get(a).length || a.localeCompare(b));

let dark = false;
try {
  dark = localStorage.getItem('homepage-theme') === 'dark';
} catch {}
const network = () => location.hash === '#coauthors';
const dialog = $('dialog');
const input = $('#search');
let current = papers[0];
let selected = null;
let matches = papers;

function updateControls() {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#theme').setAttribute('aria-pressed', dark);
  $('#theme').ariaLabel = 'Dark mode';
  $('.brand strong').textContent = owner;
  $('.back').textContent = '← Back to homepage';
  $('#prev').ariaLabel = 'Previous paper';
  $('#next').ariaLabel = 'Next paper';
  $('#close').ariaLabel = 'Close';
  const graph = network();
  $('h1').textContent = graph ? 'Coauthor Galaxy' : 'Research Atlas';
  document.title = $('h1').textContent + ' · ' + $('.brand strong').textContent;
  input.placeholder = graph ? 'Find a coauthor…' : 'Paper, author, venue…';
  input.ariaLabel = input.placeholder;
  $('#switch-view').href = graph ? '#papers' : '#coauthors';
  $('#switch-view span').textContent = graph ? 'Research Atlas' : 'Coauthor Galaxy';
  $('.shell').hidden = graph;
  $('#network').hidden = !graph;
  $('.step').hidden = graph || matches.length < 2;
  $('.index').hidden = graph || !matches.length;
}

function paperSheet(paper) {
  const resources = paper.links.map(([label, url]) =>
    `<a href="${url}" target="_blank" rel="noreferrer">${label} ↗</a>`).join('');
  const equal = paper.authors.includes('†') ? '<br>† Equal contribution' : '';
  return `<article class="sheet">
    <div class="tag">${paper.name}<span>${paper.venue}</span></div>
    <h2>${paper.q[0]}</h2>
    <p class="desc">${paper.desc[0]}</p>
    <button class="figure" aria-label="Enlarge figure">
      <img src="${paper.src}" alt="${paper.alt}">
      <span class="zoom"><svg viewBox="0 0 24 24"><path d="M4 10V4h6m10 6V4h-6M4 14v6h6m10-6v6h-6"/></svg></span>
    </button>
    <div class="cite">${paper.title}</div>
    <div class="authors">${paper.authors.replace(owner, '<strong>'+owner+'</strong>')}${equal}</div>
    ${resources ? '<div class="res">'+resources+'</div>' : ''}
  </article>
  <div class="foot"><span>← → Browse · F Enlarge · / Search</span></div>`;
}

function scrollList(container, node) {
  if (!node) return;
  const box = container.getBoundingClientRect();
  const r = node.getBoundingClientRect();
  if (r.x < box.x || r.right > box.right)
    container.scrollLeft += r.x - box.x - (box.width - r.width) / 2;
  if (r.y < box.y || r.bottom > box.bottom)
    container.scrollTop += r.y - box.y - (box.height - r.height) / 2;
}

function showPaper(paper) {
  current = paper;
  $('aside [aria-current]')?.removeAttribute('aria-current');
  const button = $('aside [data-paper="'+papers.indexOf(paper)+'"]');
  button.setAttribute('aria-current', 'true');
  scrollList($('aside'), button);
  const pad = n => String(n).padStart(2, '0');
  $('.index').textContent = pad(matches.indexOf(paper)+1) + ' / ' + pad(matches.length);
  $('#stage').innerHTML = paperSheet(paper);
}

function renderPapers() {
  const words = input.value.trim().toLowerCase().split(/\s+/);
  matches = papers.filter(p => {
    const text = [p.name, p.title, p.authors, p.venue, ...p.q, ...p.desc, p.keywords].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  });
  updateControls();
  if (!matches.length) {
    $('aside').textContent = 'No matching papers.';
    $('#stage').innerHTML = '<button class="control" id="reset">Clear search</button>';
    return;
  }
  const buttons = matches.map(p =>
    `<button data-paper="${papers.indexOf(p)}" class="item">${p.name}
       <span class="venue">${p.venue.replace(' (Oral)', '').replace(' Findings', '')}</span>
     </button>`).join('');
  $('aside').innerHTML = `<div class="track">${buttons}</div>`;
  showPaper(matches.includes(current) ? current : matches[0]);
}

const directory = $('.directory');
const authorList = $('#authors');
const canvas = $('#map');
function setDirectory(open) {
  authorList.hidden = !open;
  directory.setAttribute('aria-expanded', open);
  if (open) scrollList(authorList, $('#authors [aria-current]'));
}
function pickAuthor(index) {
  selected = authors[index] || null;
  input.value = '';
  setDirectory(false);
  renderNetwork();
}
const drawSystem = createCoauthorGraph(canvas, authors, byAuthor, pickAuthor);
directory.onclick = () => setDirectory(authorList.hidden);
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('.directory, #authors, #search')) setDirectory(false);
});
document.addEventListener('keydown', event => {
  if (event.key==='Escape' && !authorList.hidden) {
    setDirectory(false);
    directory.focus();
  }
});
function renderNetwork() {
  updateControls();
  const query = input.value.trim().toLowerCase();
  const list = authors.filter(n => n.toLowerCase().includes(query));
  $('.directory span').textContent = 'Coauthors'+' · '+list.length;
  $('.legend').innerHTML = 'Joint papers'+'<span>1</span><span>2</span><span>3+</span>';
  $('#map-help').textContent = 'Drag to rotate · Select a planet to see joint papers';
  canvas.setAttribute('aria-label', 'Coauthors in 3D. Use the left and right arrow keys to browse.');
  for (const [id,en] of [['rotate','Auto orbit'],['out','Zoom out'],['in','Zoom in'],['home-view','Reset view']]) {
    const button = document.getElementById(id);
    button.title = en;
    button.setAttribute('aria-label',button.title);
  }
  if (query || document.activeElement === input) selected = query ? list[0] || null : null;
  authorList.innerHTML = list.map(name =>
    `<button data-author="${authors.indexOf(name)}" ${name===selected?'aria-current="true"':''}>${name}<span>${byAuthor.get(name).length}</span></button>`
  ).join('') || '<button id="reset">Clear search</button>';
  setDirectory(Boolean(query) && document.activeElement === input);
  const works = selected ? byAuthor.get(selected) : papers;
  const label = selected ? works.length + (works.length === 1 ? ' joint paper' : ' joint papers') :
    papers.length + ' papers · ' + authors.length + ' coauthors';
  $('.details').innerHTML = !list.length ? 'No matching coauthors.' :
    `<h3>${selected || owner}<small>${label}</small></h3>
     <div class="work-links">${works.map(p=>`<button data-paper="${papers.indexOf(p)}" title="${p.title}">${p.name}</button>`).join('')}</div>`;
  drawSystem(owner,authors.indexOf(selected),query?new Set(list.map(n=>authors.indexOf(n))):null);
}

function render() {
  if (network()) renderNetwork();
  else renderPapers();
}

function move(delta) {
  if (matches.length) showPaper(matches[(matches.indexOf(current)+delta+matches.length)%matches.length]);
}

input.addEventListener('input', render);
$('#prev').onclick = () => move(-1);
$('#next').onclick = () => move(1);
$('#theme').onclick = () => {
  dark = !dark;
  try { localStorage.setItem('homepage-theme', dark ? 'dark' : 'light'); } catch {}
  updateControls();
};
$('#close').onclick = () => dialog.close();

document.addEventListener('click', event => {
  const target = event.target.closest('button, [data-author]');
  if (!target) return;
  if (target.id === 'reset') {
    input.value = '';
    render();
    input.focus();
  } else if (target.hasAttribute('data-author')) {
    pickAuthor(Number(target.dataset.author));
    canvas.focus({ preventScroll: true });
  } else if (target.hasAttribute('data-paper')) {
    const paper = papers[Number(target.dataset.paper)];
    if (network()) {
      current = paper;
      location.hash = 'papers';
    } else showPaper(paper);
  } else if (target.classList.contains('figure')) {
    $('dialog strong').textContent = current.name + ' · ' + current.venue;
    $('dialog img').src = current.src;
    $('dialog img').alt = current.alt;
    dialog.showModal();
  }
});

document.addEventListener('keydown', event => {
  if (dialog.open || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  if (event.target === input) {
    if (event.key === 'Enter') { if (network() && selected) pickAuthor(authors.indexOf(selected)); input.blur(); }
    return;
  }
  if (event.key === '/') {
    event.preventDefault();
    input.focus();
    input.select();
  }
  if (network()) return;
  if (event.key === 'ArrowRight') move(1);
  if (event.key === 'ArrowLeft') move(-1);
  if (event.key.toLowerCase() === 'f') $('.figure')?.click();
});
window.addEventListener('hashchange', () => {
  input.value = '';
  render();
  window.scrollTo(0, 0);
});
render();
