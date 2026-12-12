'use strict';

const $ = selector => document.querySelector(selector);
const groups = atlasData.groups;
const paths = [['Multimodal safety', '多模态安全'], ['LLMs & agents', '大模型与智能体'], ['Federated learning', '联邦学习']];
const papers = groups.flat().map(name => atlasData.papers.find(p => p.name === name));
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

let chinese = false;
let dark = false;
try {
  chinese = localStorage.getItem('homepage-lang') === 'cn';
  dark = localStorage.getItem('homepage-theme') === 'dark';
} catch {}
const t = (en, cn) => chinese ? cn : en;
const network = () => location.hash === '#coauthors';
const dialog = $('dialog');
const input = $('#search');
let current = papers.find(p => p.name === 'PurMM') || papers[0];
let selected = null;
let matches = papers;

function updateControls() {
  document.documentElement.lang = t('en', 'zh-CN');
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#theme').setAttribute('aria-pressed', dark);
  $('#theme').ariaLabel = t('Dark mode', '深色模式');
  $('#lang').textContent = t('中文', 'EN');
  $('#lang').lang = t('zh-CN', 'en');
  $('.brand strong').textContent = t(owner, '江文钲');
  $('.back').textContent = t('← Back to homepage', '← 返回主页');
  $('#prev').ariaLabel = t('Previous paper', '上一篇');
  $('#next').ariaLabel = t('Next paper', '下一篇');
  $('#close').ariaLabel = t('Close', '关闭');
  const graph = network();
  $('h1').textContent = graph ? t('Coauthor Galaxy', '合作星系') : t('Research Atlas', '研究地图');
  document.title = $('h1').textContent + ' · ' + $('.brand strong').textContent;
  input.placeholder = graph ? t('Find a coauthor…', '查找合作者…') : t('Paper, author, venue…', '搜索论文、作者、会议…');
  input.ariaLabel = input.placeholder;
  $('#switch-view').href = graph ? '#papers' : '#coauthors';
  $('#switch-view span').textContent = graph ? t('Research Atlas', '研究地图') : t('Coauthor Galaxy', '合作星系');
  $('.shell').hidden = graph;
  $('#network').hidden = !graph;
  $('.step').hidden = graph || matches.length < 2;
  $('.index').hidden = graph || !matches.length;
}

function paperSheet(paper) {
  const lang = Number(chinese);
  const labels = { Paper: '论文', Dataset: '数据集', Project: '项目主页', 'Latest PDF': '最新 PDF' };
  const resources = paper.links.map(([label, url]) =>
    `<a href="${url}" target="_blank" rel="noreferrer">${t(label, labels[label] || label)} ↗</a>`).join('');
  const equal = paper.authors.includes('†') ? '<br>† ' + t('Equal contribution', '同等贡献') : '';
  return `<article class="sheet">
    <div class="tag">${paper.name}<span>${paper.venue}</span></div>
    <h2>${paper.q[lang]}</h2>
    <p class="desc">${paper.desc[lang]}</p>
    <button class="figure" aria-label="${t('Enlarge figure', '放大框架图')}">
      <img src="${paper.src}" alt="${paper.alt}">
      <span class="zoom"><svg viewBox="0 0 24 24"><path d="M4 10V4h6m10 6V4h-6M4 14v6h6m10-6v6h-6"/></svg></span>
    </button>
    <div class="cite">${paper.title}</div>
    <div class="authors">${paper.authors.replace(owner, '<strong>'+owner+'</strong>')}${equal}</div>
    ${resources ? '<div class="res">'+resources+'</div>' : ''}
  </article>
  <div class="foot"><span>${t('← → Browse · F Enlarge · / Search', '← → 切换 · F 放大 · / 搜索')}</span></div>`;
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
    const topic = paths[groups.findIndex(group => group.includes(p.name))];
    const text = [p.name, p.title, p.authors, p.venue, ...p.q, ...p.desc, ...topic].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  });
  updateControls();
  if (!matches.length) {
    $('aside').textContent = t('No matching papers.', '未找到匹配论文。');
    $('#stage').innerHTML = '<button class="control" id="reset">'+t('Clear search', '清空搜索')+'</button>';
    return;
  }
  $('aside').innerHTML = groups.map((group, index) => {
    const buttons = matches.filter(p => group.includes(p.name)).map(p =>
      `<button data-paper="${papers.indexOf(p)}" class="item">${p.name}
         <span class="venue">${p.venue.replace(' (Oral)', '').replace(' Findings', '')}</span>
       </button>`).join('');
    return buttons ? `<div class="group"><h3>${t(...paths[index])}</h3><div class="track">${buttons}</div></div>` : '';
  }).join('');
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
  $('.directory span').textContent = t('Coauthors', '合作者')+' · '+list.length;
  $('.legend').innerHTML = t('Joint papers','合作篇数')+'<span>1</span><span>2</span><span>3+</span>';
  $('#map-help').textContent = t('Drag to rotate · Select a planet to see joint papers', '拖动旋转星系 · 点击行星查看共同论文');
  canvas.setAttribute('aria-label', t('Coauthors in 3D. Use the left and right arrow keys to browse.', '三维合作星系，按左右键选择合作者。'));
  for (const [id,en,zh] of [['rotate','Auto orbit','自动公转'],['out','Zoom out','缩小'],['in','Zoom in','放大'],['home-view','Reset view','复位']]) {
    const button = document.getElementById(id);
    button.title = t(en,zh);
    button.setAttribute('aria-label',button.title);
  }
  if (query || document.activeElement === input) selected = query ? list[0] || null : null;
  authorList.innerHTML = list.map(name =>
    `<button data-author="${authors.indexOf(name)}" ${name===selected?'aria-current="true"':''}>${name}<span>${byAuthor.get(name).length}</span></button>`
  ).join('') || '<button id="reset">'+t('Clear search','清空搜索')+'</button>';
  setDirectory(Boolean(query) && document.activeElement === input);
  const works = selected ? byAuthor.get(selected) : papers;
  const label = selected ? t(works.length + (works.length===1?' joint paper':' joint papers'),'合作论文 '+works.length+' 篇') :
    t(papers.length + ' papers · ' + authors.length + ' coauthors',papers.length+' 篇论文 · '+authors.length+' 位合作者');
  $('.details').innerHTML = !list.length ? t('No matching coauthors.', '没有匹配的合作者。') :
    `<h3>${selected || t(owner,'江文钲')}<small>${label}</small></h3>
     <div class="work-links">${works.map(p=>`<button data-paper="${papers.indexOf(p)}" title="${p.title}">${p.name}</button>`).join('')}</div>`;
  drawSystem(t(owner, '江文钲'),authors.indexOf(selected),query?new Set(list.map(n=>authors.indexOf(n))):null);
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
$('#lang').onclick = () => {
  chinese = !chinese;
  try { localStorage.setItem('homepage-lang', t('en', 'cn')); } catch {}
  render();
};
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
