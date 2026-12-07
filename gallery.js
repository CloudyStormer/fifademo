const countries = {
  ar: { name: 'Argentina', code: 'ARG' },
  fr: { name: 'France', code: 'FRA' },
  es: { name: 'Spain', code: 'ESP' },
  de: { name: 'Germany', code: 'GER' }
};
const roles = {
  GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward'
};
const rosterRoles = { goalkeepers: 'GK', defenders: 'DEF', midfielders: 'MID', attackers: 'FWD' };
const rosterNames = {
  '1:19842': ['juan-musso', 'Juan Musso'],
  '1:19847': ['geronimo-rulli', 'Gerónimo Rulli'],
  '1:19852': ['emiliano-martinez', 'Emiliano Martínez'],
  '1:19897': ['marcos-senesi', 'Marcos Senesi'],
  '1:19898': ['nicolas-tagliafico', 'Nicolás Tagliafico'],
  '1:19899': ['gonzalo-montiel', 'Gonzalo Montiel'],
  '1:20029': ['julian-alvarez', 'Julián Álvarez'],
  '1:20030': ['lionel-messi', 'Lionel Messi'],
  '1:20031': ['thiago-almada', 'Thiago Almada', 'MID'],
  '1:20110': ['giuliano-simeone', 'Giuliano Simeone'],
  '1:20111': ['nico-paz', 'Nico Paz', 'MID'],
  '1:20112': ['jose-manuel-lopez', 'José Manuel López']
};
const argentina = window.ROSTER.flatMap(group => group.players.map(record => {
  const [id, name, role = rosterRoles[group.id]] = rosterNames[record.id] || [record.id.replace(':', '-'), record.name];
  const messi = id === 'lionel-messi';
  return {
    id, name, role, country: 'ar', crop: record.crop,
    photo: messi ? 'assets/player-messi-portrait.png' : record.localAsset,
    photoStyle: messi ? 'cutout' : record.crop ? 'crop' : 'studio'
  };
}));

const commonsPhotos = [
  ['kylian-mbappe', 'Kylian Mbappé', 'fr', 'FWD', 'mbappe',
    'Kylian_Mbappe_France_v_Senegal_16_June_2026-391_(cropped_3).jpg'],
  ['aurelien-tchouameni', 'Aurélien Tchouaméni', 'fr', 'MID', 'tchouameni',
    'Aurelien_Tchouameni_France_v_Senegal_16_June_2026-447_(cropped).jpg'],
  ['lamine-yamal', 'Lamine Yamal', 'es', 'FWD', 'yamal',
    'Lamine_Yamal_France_v_Spain_7.24.26-142_(cropped).jpg'],
  ['pedri', 'Pedri', 'es', 'MID', 'pedri', 'Pedri_(cropped).jpg'],
  ['jamal-musiala', 'Jamal Musiala', 'de', 'MID', 'musiala',
    'Jamal_Musiala_Ecuador_v_Germany_25_June_2026-174_(cropped).jpg'],
  ['florian-wirtz', 'Florian Wirtz', 'de', 'MID', 'wirtz',
    'Florian_Wirtz_Ecuador_v_Germany_25_June_2026-181_(cropped).jpg']
].map(([id, name, country, role, file, commonsFile]) => ({
  id, name, country, role, photo: `assets/gallery/${file}.jpg`, photoStyle: 'photo',
  source: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(commonsFile)}`,
  author: id === 'pedri' ? 'Biso' : 'Bryan Berlin / WikiPortraits',
  license: id === 'pedri' ? 'BY' : 'BY-SA'
}));

const featured = ['lionel-messi', 'kylian-mbappe', 'lamine-yamal', 'jamal-musiala'];
const roster = [...argentina, ...commonsPhotos];
const players = [
  ...featured.map(id => roster.find(player => player.id === id)).filter(Boolean),
  ...roster.filter(player => !featured.includes(player.id))
];
const playersById = new Map(players.map(player => [player.id, player]));

const listing = document.querySelector('#gallery-list');
const model = document.querySelector('#gallery-model');
const modelContent = document.querySelector('#gallery-model-content');
const grid = document.querySelector('#gallery-grid');
const select = document.querySelector('#gallery-country');
const count = document.querySelector('[data-player-count]');
const template = document.querySelector('#gallery-card-template');
const galleryTitle = document.title;
const cards = new Map();
let activePlayer, viewer, listScroll = 0;

const listURL = new URL(location.href);
listURL.hash = '';
history.scrollRestoration = 'manual';

function createCard(player, index) {
  const item = template.content.firstElementChild.cloneNode(true);
  const card = item.firstElementChild;
  const country = countries[player.country];
  const art = card.querySelector('.gallery-card-art');
  const photo = card.querySelector('.gallery-photo img');
  card.href = '#player/' + player.id;
  card.dataset.player = player.id;
  card.dataset.country = player.country;
  card.setAttribute('aria-label', `${player.name}, ${country.name}, ${roles[player.role] || 'Player'}. Open 3D viewer`);
  art.dataset.code = country.code;
  art.dataset.photo = player.photoStyle;
  photo.src = player.photo;
  photo.decoding = 'async';
  photo.loading = index < 4 ? 'eager' : 'lazy';
  if (player.crop) {
    const { widthPercent, heightPercent, leftPercent, topPercent } = player.crop;
    Object.assign(photo.style, {
      width: widthPercent + '%', height: heightPercent + '%', left: leftPercent + '%', top: topPercent + '%'
    });
  }
  card.querySelector('.gallery-position').textContent = player.role || 'PLAYER';
  card.querySelector('.gallery-flag img').src = window.FLAG_ASSETS[player.country];
  card.querySelector('.gallery-flag b').textContent = country.code;
  card.querySelector('.gallery-card-info strong').textContent = player.name;
  card.querySelector('.gallery-card-info small').textContent = country.name;
  cards.set(player.id, item);
  return item;
}

function filterPlayers() {
  let visible = 0;
  for (const { id, country } of players) {
    const matches = !select.value || country === select.value;
    cards.get(id).hidden = !matches;
    if (matches) visible++;
  }
  count.textContent = visible + (visible === 1 ? ' player' : ' players');
}

function renderCredits() {
  const credits = document.querySelector('#gallery-credits');
  for (const player of commonsPhotos) {
    const row = document.createElement('li');
    const photo = document.createElement('a');
    photo.href = player.source;
    photo.textContent = player.name;
    photo.target = '_blank';
    photo.rel = 'noopener noreferrer';
    const license = document.createElement('a');
    license.href = `https://creativecommons.org/licenses/${player.license.toLowerCase()}/4.0/`;
    license.textContent = 'CC ' + player.license + ' 4.0';
    license.target = '_blank';
    license.rel = 'noopener noreferrer';
    row.append(photo, ` · ${player.author} · `, license, ' · Resized for this gallery');
    credits.append(row);
  }
}

function playerFromURL() {
  const match = location.hash.match(/^#player\/([a-z0-9-]+)$/);
  return match ? playersById.get(match[1]) : undefined;
}

function showPlayer(player) {
  if (!activePlayer) listScroll = window.scrollY;
  viewer?.abort();
  viewer = new AbortController();
  activePlayer = player;
  listing.hidden = true;
  model.hidden = false;
  document.body.dataset.galleryView = 'model';
  document.title = player.name + ' · ' + galleryTitle;
  window.mountDemoModel(modelContent, `<header class="nav gallery-model-header">
    <button type="button" class="circle-button left" data-gallery-back aria-label="Back to player gallery">
      <img src="assets/model-back.svg" width="18" height="18" alt="">
    </button>
    <div class="gallery-model-title"><h1></h1>
      <p class="gallery-model-country"><img width="14" height="10" alt=""><span></span></p>
    </div>
  </header>`, viewer.signal);
  modelContent.querySelector('h1').textContent = player.name;
  modelContent.querySelector('.gallery-model-country img').src = window.FLAG_ASSETS[player.country];
  modelContent.querySelector('.gallery-model-country span').textContent = countries[player.country].name;
  modelContent.querySelector('[data-gallery-back]').focus({ preventScroll: true });
}

function showListing() {
  const previous = activePlayer;
  if (previous) {
    viewer.abort();
    modelContent.replaceChildren();
  }
  activePlayer = undefined;
  model.hidden = true;
  listing.hidden = false;
  document.body.dataset.galleryView = 'list';
  document.title = galleryTitle;
  if (previous) {
    window.scrollTo(0, listScroll);
    const item = cards.get(previous.id);
    if (item && !item.hidden) item.firstElementChild.focus({ preventScroll: true });
  }
}

function renderRoute() {
  const player = playerFromURL();
  if (player) {
    if (player !== activePlayer) showPlayer(player);
  } else {
    if (location.hash) history.replaceState({ gallery: 'list' }, '', listURL);
    showListing();
  }
}

function backToGallery() {
  if (history.state?.gallery === 'player') {
    history.back();
  } else {
    history.replaceState({ gallery: 'list' }, '', listURL);
    renderRoute();
  }
}

select.append(new Option('All countries', ''));
for (const [key, { name }] of Object.entries(countries)) {
  if (players.some(player => player.country === key)) select.append(new Option(name, key));
}
grid.replaceChildren(...players.map(createCard));
renderCredits();
filterPlayers();
select.addEventListener('change', filterPlayers);

grid.addEventListener('click', event => {
  const card = event.target.closest('[data-player]');
  if (!card || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  history.pushState({ gallery: 'player' }, '', card.href);
  renderRoute();
});
model.addEventListener('click', event => {
  if (event.target.closest('[data-gallery-back]')) backToGallery();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && activePlayer) backToGallery();
});
window.addEventListener('popstate', renderRoute);
window.addEventListener('hashchange', renderRoute);

// Seed a list entry for a QR or shared URL that opens a player directly.
if (playerFromURL() && history.state?.gallery !== 'player') {
  const detail = location.href;
  history.replaceState({ gallery: 'list' }, '', listURL);
  history.pushState({ gallery: 'player' }, '', detail);
}
renderRoute();
