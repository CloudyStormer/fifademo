const countries = {
  ar: { name: 'Argentina', code: 'ARG' },
  br: { name: 'Brazil', code: 'BRA' },
  pt: { name: 'Portugal', code: 'POR' },
  fr: { name: 'France', code: 'FRA' },
  es: { name: 'Spain', code: 'ESP' },
  de: { name: 'Germany', code: 'GER' }
};
const roles = {
  GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward'
};
const players = [
  ["lionel-messi", "Lionel Messi", "ar", "FWD", "Leo_Messi_Argentina_v_Egypt_7_July_2026-1.jpg"],
  ["cristiano-ronaldo", "Cristiano Ronaldo", "pt", "FWD", "Cristiano_Ronaldo_2018.jpg", "Anna Nessi", "3.0"],
  ["neymar", "Neymar", "br", "FWD", "Bra-Cos_(21(cropped).jpg", "Kirill Venediktov", "3.0"],
  ["lamine-yamal", "Lamine Yamal", "es", "FWD", "Lamine_Yamal_France_v_Spain_7.24.26-142_(cropped).jpg"],
  ["jamal-musiala", "Jamal Musiala", "de", "MID", "Jamal_Musiala_Ecuador_v_Germany_25_June_2026-174_(cropped).jpg"],
  ["aurelien-tchouameni", "Aurélien Tchouaméni", "fr", "MID", "Aurelien_Tchouameni_France_v_Senegal_16_June_2026-447_(cropped).jpg"],
  ["pedri", "Pedri", "es", "MID", "Pedri_Argentina_v_Spain_19_July_2026-197_(cropped).jpg"],
  ["florian-wirtz", "Florian Wirtz", "de", "MID", "Florian_Wirtz_Ecuador_v_Germany_25_June_2026-181_(cropped).jpg"],
  ["juan-musso", "Juan Musso", "ar", "GK", "Juan_Musso_Argentina_v_Spain_19_July_2026-261.jpg"],
  ["geronimo-rulli", "Gerónimo Rulli", "ar", "GK", "Geronimo_Rulli_Argentina_v_Spain_19_July_2026-055.jpg"],
  ["emiliano-martinez", "Emiliano Martínez", "ar", "GK", "Emiliano_Martinez_Argentina_v_Spain_19_July_2026-269.jpg"],
  ["marcos-senesi", "Marcos Senesi", "ar", "DEF", "Marcos_Senesi_Argentina_v_Spain_19_July_2026-266.jpg"],
  ["nicolas-tagliafico", "Nicolás Tagliafico", "ar", "DEF", "Nicolas_Tagliafico_Argentina_v_Spain_19_July_2026-165.jpg"],
  ["gonzalo-montiel", "Gonzalo Montiel", "ar", "DEF", "Gonzalo_Montiel_Argentina_v_Spain_19_July_2026-265.jpg"],
  ["julian-alvarez", "Julián Álvarez", "ar", "FWD", "Julian_Alvarez_Argentina_v_Spain_19_July_2026-052_(cropped).jpg"],
  ["thiago-almada", "Thiago Almada", "ar", "MID", "Thiago_Almada_Argentina_v_Egypt_7_July_2026-045.jpg"],
  ["giuliano-simeone", "Giuliano Simeone", "ar", "FWD", "Giuliano_Simeone_Argentina_v_Spain_19_July_2026-268.jpg"],
  ["nico-paz", "Nico Paz", "ar", "MID", "Nico_Paz_Argentina_v_Spain_19_July_2026-057.jpg"],
  ["jose-manuel-lopez", "José Manuel López", "ar", "FWD", "Jose_Manuel_Lopez_Argentina_v_Spain_19_July_2026-272.jpg"]
].map(([id, name, country, role, file, author = 'Bryan Berlin', licenseVersion = '4.0']) => ({
  id, name, country, role, author, licenseVersion,
  photo: `assets/gallery/headshots/${id}.jpg`,
  source: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`
}));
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
  photo.src = player.photo;
  photo.decoding = 'async';
  photo.loading = index < 4 ? 'eager' : 'lazy';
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
  for (const player of players) {
    const row = document.createElement('li');
    const photo = document.createElement('a');
    photo.href = player.source;
    photo.textContent = player.name;
    photo.target = '_blank';
    photo.rel = 'noopener noreferrer';
    const license = document.createElement('a');
    license.href = `https://creativecommons.org/licenses/by-sa/${player.licenseVersion}/`;
    license.textContent = 'CC BY-SA ' + player.licenseVersion;
    license.target = '_blank';
    license.rel = 'noopener noreferrer';
    row.append(photo, ` · ${player.author} · `, license, ' · Cropped for this gallery');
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
