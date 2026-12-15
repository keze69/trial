import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';

const $ = (id) => document.getElementById(id);
const STORAGE_KEY = 'unknownWorld.silentLibrary.v1';
const SETTINGS_KEY = 'unknownWorld.settings.v1';
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isTouchDevice = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

const iconAssets = {
  codex: { fallback: './public/items/astral-codex.svg', source: 'https://game-icons.net/icons/ffffff/transparent/1x1/lorc/book-cover.svg' },
  shard: { fallback: './public/items/star-shard.svg', source: 'https://game-icons.net/icons/ffffff/transparent/1x1/lorc/crystal-shine.svg' },
  scroll: { fallback: './public/items/archivist-scroll.svg', source: 'https://game-icons.net/icons/ffffff/transparent/1x1/lorc/scroll-unfurled.svg' },
  key: { fallback: './public/items/keeper-key.svg', source: 'https://game-icons.net/icons/ffffff/transparent/1x1/sbed/key.svg' },
  map: { fallback: './public/items/field-map.svg', source: 'https://game-icons.net/icons/ffffff/transparent/1x1/lorc/treasure-map.svg' },
  lens: { fallback: './public/items/glass-lens.svg', source: 'https://game-icons.net/icons/ffffff/transparent/1x1/lorc/magnifying-glass.svg' },
  letter: { fallback: './public/items/old-letter.svg', source: 'https://game-icons.net/icons/ffffff/transparent/1x1/lorc/scroll-unfurled.svg' },
  heart: { fallback: './public/items/archive-heart.svg', source: 'https://game-icons.net/icons/ffffff/transparent/1x1/lorc/crystal-shine.svg' }
};

const items = {
  'archive-page': { name: 'The Archivist’s Page', type: 'MAIN CLUE', icon: 'scroll', description: 'A page pressed between two covers, its ink still warm. The writing describes a library that was built to preserve memories rather than books.' },
  'star-shard': { name: 'A Star in Glass', type: 'MAIN CLUE', icon: 'shard', description: 'A piece of pale crystal hums when held near the old shelves. A small constellation is trapped inside it, but one star is missing.' },
  'ink-memory': { name: 'Memory Ink', type: 'MAIN CLUE', icon: 'codex', description: 'The ink has not faded in centuries. When it catches the light, letters briefly appear beneath the surface: VEY— then nothing.' },
  'field-map': { name: 'Surveyor’s Map', type: 'OPTIONAL FIND', icon: 'map', description: 'A hand-drawn map of the library, including a narrow corridor that does not appear on the walls today.' },
  'glass-lens': { name: 'Prism Lens', type: 'OPTIONAL FIND', icon: 'lens', description: 'A cracked lens that separates ordinary light into faint lines of script. Someone used it to read messages hidden in the stained glass.' },
  'old-letter': { name: 'Unsent Letter', type: 'OPTIONAL FIND', icon: 'letter', description: 'A letter addressed to someone called “the next wanderer”. The last sentence was never finished.' },
  'keeper-key': { name: 'Keeper’s Key', type: 'QUEST ITEM', icon: 'key', description: 'A warm, weightless key shaped around an eight-pointed star. It does not seem to belong to any ordinary lock.' },
  'starless-atlas': { name: 'The Starless Atlas', type: 'RELIC · FIRST CHAPTER', icon: 'heart', description: 'An atlas with no stars printed on its pages. When opened, the blank paper remembers a sky that no longer exists.' }
};

const collisionVolumes = [
  // Side-wall bookcases (centres and half extents).
  ...[-15,15].flatMap(x => [-6,1,8].map(z => ({x,z,hx:.58,hz:2.38}))),
  // Reading tables.
  ...[-8,8].flatMap(x => [-2,7].map(z => ({x,z,hx:1.1,hz:.63}))),
  // Pillar bases and the central lectern.
  ...[-14,-7,0,7,14].flatMap(x => [-12.1,12.1].map(z => ({x,z,r:.92}))),
  {x:0,z:-1,r:.82}
];

const emptyState = () => ({
  version: 1,
  started: false,
  mainClues: [],
  optionalFinds: [],
  inventory: [],
  entries: [],
  knowledge: 0,
  reputation: 0,
  mastery: 0,
  keyEarned: false,
  hiddenRoomOpen: false,
  finaleSeen: false,
  seenIntro: false,
  player: { x: 0, z: 10, yaw: 0 }
});

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!parsed || parsed.version !== 1) return emptyState();
    const fallback = emptyState();
    return {
      ...fallback,
      ...parsed,
      mainClues: Array.isArray(parsed.mainClues) ? parsed.mainClues : [],
      optionalFinds: Array.isArray(parsed.optionalFinds) ? parsed.optionalFinds : [],
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      player: { ...fallback.player, ...(parsed.player || {}) }
    };
  } catch (error) {
    console.warn('Could not read The Unknown World save:', error);
    return emptyState();
  }
}

function loadSettings() {
  try {
    return { quality: 'medium', hints: true, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')) };
  } catch {
    return { quality: 'medium', hints: true };
  }
}

let state = loadState();
let settings = loadSettings();
let renderer, scene, camera, clock, player, playerRoot, playerLeftArm, playerRightArm, playerLeftLeg, playerRightLeg, doorPivot, secretRoomGroup, archiveObject, annexFloor, annexGrid;
let animationFrame = 0;
let lastSaveTime = 0;
let nearestTarget = null;
let currentPanel = null;
let gameStarted = false;
let gamePaused = false;
let joyPointer = null;
let lookPointer = null;
let yaw = Number(state.player.yaw) || 0;
let pitch = 0.34;
let joystick = { x: 0, y: 0 };
let keys = Object.create(null);
let qualityPixelRatio = 1.35;
let sceneClock = 0;
let objects = [];
let dustPoints;
let toastTimer;

const canvas = $('uw-world');
const startScreen = $('uw-start-screen');
const rotatePrompt = $('uw-rotate-prompt');
const modalLayer = $('uw-modal-layer');
const panelLayer = $('uw-panel-layer');
const interactionPrompt = $('uw-interaction');

function saveState(showToast = false) {
  state.player = { x: playerRoot ? playerRoot.position.x : state.player.x, z: playerRoot ? playerRoot.position.z : state.player.z, yaw };
  state.updatedAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (showToast) showSaveToast();
  } catch (error) {
    console.warn('The Unknown World could not save progress:', error);
  }
}

function showSaveToast() {
  const el = $('uw-save-toast');
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1700);
}

function showImage(iconKey, alt = '') {
  const config = iconAssets[iconKey] || iconAssets.codex;
  const img = document.createElement('img');
  img.alt = alt;
  img.loading = 'lazy';
  img.src = config.source;
  img.addEventListener('error', () => {
    if (img.dataset.fallbackApplied) return;
    img.dataset.fallbackApplied = '1';
    img.src = config.fallback;
  }, { once: true });
  return img;
}

function setModal({ eyebrow = 'FIELD NOTES', title, body = '', icon = null, actions = [] }) {
  $('uw-modal-eyebrow').textContent = eyebrow;
  $('uw-modal-title').textContent = title;
  const iconHost = $('uw-modal-icon');
  iconHost.replaceChildren();
  if (icon) iconHost.append(showImage(icon, `${title} icon`));
  else iconHost.textContent = '✦';
  const bodyHost = $('uw-modal-body');
  bodyHost.replaceChildren();
  if (typeof body === 'string') {
    const p = document.createElement('p');
    p.textContent = body;
    bodyHost.append(p);
  } else if (body instanceof Node) bodyHost.append(body);
  else if (Array.isArray(body)) body.forEach(node => bodyHost.append(node));
  const actionHost = $('uw-modal-actions');
  actionHost.replaceChildren();
  actions.forEach((action, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = action.label;
    if (index > 0) button.className = 'secondary';
    button.addEventListener('click', () => {
      if (action.run) action.run();
      else closeModal();
    });
    actionHost.append(button);
  });
  if (!actions.length) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'CLOSE FIELD NOTE';
    button.addEventListener('click', closeModal);
    actionHost.append(button);
  }
  modalLayer.hidden = false;
  gamePaused = true;
}

function closeModal() {
  modalLayer.hidden = true;
  gamePaused = !!currentPanel;
}

function pushEntry(title, text, kind = 'DISCOVERY') {
  if (state.entries.some(entry => entry.title === title)) return;
  state.entries.unshift({ title, text, kind, at: Date.now() });
  if (state.entries.length > 40) state.entries.length = 40;
}

function addInventory(id) {
  if (!state.inventory.includes(id)) state.inventory.push(id);
}

function collectItem(id) {
  const item = items[id];
  if (!item) return;
  const isMain = ['archive-page', 'star-shard', 'ink-memory'].includes(id);
  const isOptional = ['field-map', 'glass-lens', 'old-letter'].includes(id);
  if (isMain && state.mainClues.includes(id)) return;
  if (isOptional && state.optionalFinds.includes(id)) return;
  if (id === 'archive-page' || id === 'star-shard' || id === 'ink-memory') {
    state.mainClues.push(id);
    state.knowledge += 20;
    state.mastery += 10;
    pushEntry(item.name, item.description, 'MAIN CLUE');
  } else if (isOptional) {
    state.optionalFinds.push(id);
    state.knowledge += 8;
    state.mastery += 4;
    pushEntry(item.name, item.description, 'OPTIONAL DISCOVERY');
  } else {
    addInventory(id);
  }
  addInventory(id);
  updateUI();
  saveState(true);
  setModal({
    eyebrow: item.type,
    title: item.name,
    icon: item.icon,
    body: `${item.description}\n\nAdded to your journal and inventory. The library seems to notice when something is remembered.`,
    actions: [{ label: 'CONTINUE EXPLORING', run: closeModal }, { label: 'OPEN JOURNAL', run: () => { closeModal(); openPanel('journal'); } }]
  });
}

function getQuest() {
  if (state.finaleSeen) return {
    title: 'A Name, Not an Ending',
    description: 'The Silent Library has given up one of its memories. The world beyond it is still waiting.',
    progress: 1,
    label: 'FIRST CHAPTER RECORDED',
    complete: true
  };
  if (state.hiddenRoomOpen) return {
    title: 'The Unwritten Name',
    description: 'Approach the Starless Atlas in the hidden archive and learn what it remembers.',
    progress: 0.82,
    label: 'ENTER THE HIDDEN ARCHIVE',
    complete: false
  };
  if (state.keyEarned) return {
    title: 'The Door Without a Handle',
    description: 'Find the sealed passage beyond the eastern stacks. The Keeper’s Key may answer it.',
    progress: 0.68,
    label: 'THE KEEPER’S KEY FOUND',
    complete: false
  };
  if (state.mainClues.length === 3) return {
    title: 'The Keeper’s Last Promise',
    description: 'Return to the quiet figure at the centre of the library. It has been waiting for the clues.',
    progress: 0.52,
    label: '3 / 3 MAIN CLUES',
    complete: false
  };
  return {
    title: 'The Name Beneath Dust',
    description: 'Find three traces left by the library’s first keepers.',
    progress: state.mainClues.length / 3 * 0.48,
    label: `${state.mainClues.length} / 3 MAIN CLUES`,
    complete: false
  };
}

function updateUI() {
  const quest = getQuest();
  $('uw-quest-title').textContent = quest.title;
  $('uw-quest-description').textContent = quest.description;
  $('uw-quest-progress-fill').style.width = `${Math.round(quest.progress * 100)}%`;
  $('uw-quest-progress-label').textContent = quest.label;
  $('uw-knowledge').textContent = String(state.knowledge);
  $('uw-reputation').textContent = String(state.reputation);
  $('uw-discovery-count').textContent = `${state.mainClues.length + state.optionalFinds.length} / 6`;
  const rankNames=['NOVICE CARTOGRAPHER','FIELD SCRIBE','ARCHIVE SEEKER','VEIL WALKER','REALM CARTOGRAPHER'];
  const rankIndex=Math.min(rankNames.length-1,Math.floor(state.knowledge/40));
  $('uw-player-rank').textContent=`RANK ${String(rankIndex+1).padStart(2,'0')} · ${rankNames[rankIndex]}`;
  $('uw-xp-fill').style.width = `${Math.min(100, state.knowledge / 100 * 100)}%`;
  $('uw-continue').hidden = !state.started;
  if (archiveObject) archiveObject.visible = state.hiddenRoomOpen && !state.finaleSeen;
  if (annexFloor) annexFloor.visible = state.hiddenRoomOpen;
  if (annexGrid) annexGrid.visible = state.hiddenRoomOpen;
  objects.forEach(object => {
    if (object.kind === 'door') object.group.visible = !state.hiddenRoomOpen;
    if (object.kind === 'item') {
      const found = state.mainClues.includes(object.id) || state.optionalFinds.includes(object.id);
      object.group.visible = !found;
    }
  });
}

function openPanel(type) {
  const panel = $('uw-panel-content');
  const tabHost = $('uw-panel-tabs');
  currentPanel = type;
  $('uw-panel-title').textContent = ({ journal: 'Journal', inventory: 'Inventory', map: 'Field Map', settings: 'Settings' })[type];
  $('uw-panel-kicker').textContent = ({ journal: 'YOUR RECORD', inventory: 'WHAT YOU CARRY', map: 'THE SILENT LIBRARY', settings: 'YOUR JOURNEY' })[type];
  tabHost.replaceChildren();
  const tabs = [ ['journal','JOURNAL'], ['inventory','INVENTORY'], ['map','MAP'], ['settings','SETTINGS'] ];
  tabs.forEach(([key, label]) => {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.textContent = label; btn.classList.toggle('active', key === type);
    btn.addEventListener('click', () => openPanel(key));
    tabHost.append(btn);
  });
  panel.replaceChildren();
  if (type === 'journal') renderJournal(panel);
  if (type === 'inventory') renderInventory(panel);
  if (type === 'map') renderMap(panel);
  if (type === 'settings') renderSettings(panel);
  panelLayer.hidden = false;
  gamePaused = true;
  $('uw-panel-close').focus();
}

function renderJournal(host) {
  const quest = getQuest();
  const profileTitle = document.createElement('div'); profileTitle.className = 'uw-panel-section-title'; profileTitle.textContent = 'EXPLORER RECORD'; host.append(profileTitle);
  const profile = document.createElement('article'); profile.className = 'uw-record-card';
  const rankNames=['Novice Cartographer','Field Scribe','Archive Seeker','Veil Walker','Realm Cartographer'];
  const rankIndex=Math.min(rankNames.length-1,Math.floor(state.knowledge/40));
  const profileHeading=document.createElement('h3');profileHeading.textContent=`Rank ${rankIndex+1} · ${rankNames[rankIndex]}`;
  const profileText=document.createElement('p');profileText.textContent=`Knowledge: ${state.knowledge} · Reputation: ${state.reputation} · Mastery: ${state.mastery} · Collection: ${state.inventory.length} items. Progression records your discoveries and the trust you earn; it does not make the world trivial.`;
  profile.append(profileHeading,profileText);host.append(profile);
  const title = document.createElement('div'); title.className = 'uw-panel-section-title'; title.style.marginTop='20px'; title.textContent = 'CURRENT CHAPTER'; host.append(title);
  const card = document.createElement('article'); card.className = 'uw-record-card';
  const heading = document.createElement('h3'); heading.textContent = quest.title;
  const desc = document.createElement('p'); desc.textContent = quest.description;
  const meta = document.createElement('div'); meta.className = 'uw-record-meta';
  const tag = document.createElement('span'); tag.textContent = quest.complete ? 'CHAPTER COMPLETE' : 'IN PROGRESS'; meta.append(tag);
  const clues = document.createElement('span'); clues.textContent = `${state.mainClues.length}/3 CLUES`; meta.append(clues);
  card.append(heading, desc, meta); host.append(card);
  const heading2 = document.createElement('div'); heading2.className = 'uw-panel-section-title'; heading2.style.marginTop = '22px'; heading2.textContent = 'REMEMBERED FRAGMENTS'; host.append(heading2);
  const discoveries = [ ...state.mainClues.map(id => ({ ...items[id], kind: 'MAIN CLUE' })), ...state.optionalFinds.map(id => ({ ...items[id], kind: 'OPTIONAL FIND' })) ];
  if (!discoveries.length) {
    const empty = document.createElement('div'); empty.className = 'uw-empty'; empty.textContent = 'Your journal is quiet for now. Explore the shelves and inspect anything that catches the light.'; host.append(empty);
  } else discoveries.forEach(entry => {
    const itemCard = document.createElement('article'); itemCard.className = 'uw-record-card';
    const h = document.createElement('h3'); h.textContent = entry.name;
    const p = document.createElement('p'); p.textContent = entry.description;
    const m = document.createElement('div'); m.className = 'uw-record-meta'; m.textContent = entry.kind;
    itemCard.append(h,p,m); host.append(itemCard);
  });
  const entriesTitle = document.createElement('div'); entriesTitle.className = 'uw-panel-section-title'; entriesTitle.style.marginTop = '22px'; entriesTitle.textContent = 'FIELD NOTES'; host.append(entriesTitle);
  if (!state.entries.length) { const empty = document.createElement('div'); empty.className = 'uw-empty'; empty.textContent = 'No field notes recorded yet.'; host.append(empty); }
  else state.entries.forEach(entry => {
    const c = document.createElement('article'); c.className = 'uw-record-card';
    const h = document.createElement('h3'); h.textContent = entry.title;
    const p = document.createElement('p'); p.textContent = entry.text;
    const m = document.createElement('div'); m.className = 'uw-record-meta'; m.textContent = entry.kind;
    c.append(h,p,m); host.append(c);
  });
}

function renderInventory(host) {
  const heading = document.createElement('div'); heading.className = 'uw-panel-section-title'; heading.textContent = `CARRIED ITEMS · ${state.inventory.length}`; host.append(heading);
  const grid = document.createElement('div'); grid.className = 'uw-item-grid';
  if (!state.inventory.length) {
    const empty = document.createElement('div'); empty.className = 'uw-empty'; empty.style.gridColumn = '1/-1'; empty.textContent = 'Your satchel is empty. The first thing you find may be the most important.'; grid.append(empty);
  }
  state.inventory.forEach(id => {
    const item = items[id]; if (!item) return;
    const card = document.createElement('article'); card.className = 'uw-item-card';
    const art = document.createElement('div'); art.className = 'uw-item-art'; art.append(showImage(item.icon, item.name));
    const name = document.createElement('b'); name.textContent = item.name;
    const meta = document.createElement('small'); meta.textContent = item.type;
    card.append(art,name,meta); grid.append(card);
  });
  host.append(grid);
}

function renderMap(host) {
  const heading = document.createElement('div'); heading.className = 'uw-panel-section-title'; heading.textContent = 'KNOWN FLOOR PLAN'; host.append(heading);
  const map = document.createElement('div'); map.className = 'uw-map';
  const main = document.createElement('div'); main.className = 'uw-map-room uw-map-main'; map.append(main);
  const secret = document.createElement('div'); secret.className = `uw-map-room uw-map-secret${state.hiddenRoomOpen ? ' open' : ''}`; map.append(secret);
  const pinData = [
    [22,28,'#f3d09a'],[48,20,'#f3d09a'],[68,65,'#f3d09a'],[40,51,'#c8b8ed'],[75,44,'#f3d09a']
  ];
  pinData.forEach(([x,y,color],i) => {
    const pin = document.createElement('i'); pin.className = 'uw-map-node'; pin.style.left=`${x}%`; pin.style.top=`${y}%`; pin.style.opacity = (i<3 ? (state.mainClues.length > i ? .35 : 1) : .7); pin.style.background=color; map.append(pin);
  });
  const pos = playerRoot ? playerRoot.position : { x: state.player.x || 0, z: state.player.z || 10 };
  const playerPin = document.createElement('i'); playerPin.className = 'uw-map-node player';
  playerPin.style.left = `${Math.max(12, Math.min(78, 45 + pos.x * 1.8))}%`;
  playerPin.style.top = `${Math.max(20, Math.min(80, 48 + pos.z * 1.7))}%`;
  map.append(playerPin); host.append(map);
  const legend = document.createElement('div'); legend.className = 'uw-map-legend';
  legend.innerHTML = '<span><i></i> Unread clue</span><span><i></i> Your position</span>';
  host.append(legend);
  const note = document.createElement('p'); note.className = 'uw-credit'; note.style.marginTop = '16px'; note.textContent = state.hiddenRoomOpen ? 'The eastern annex is now accessible. The map has changed.' : 'The eastern edge of this map is incomplete. A small passage may be hidden behind the old stacks.'; host.append(note);
}

function renderSettings(host) {
  const quality = document.createElement('div'); quality.className = 'uw-setting-row';
  const copy = document.createElement('div'); copy.innerHTML = '<b>Graphics quality</b><small>Lower settings help older phones stay responsive.</small>';
  const select = document.createElement('select'); select.setAttribute('aria-label','Graphics quality');
  [['low','Low'],['medium','Medium'],['high','High']].forEach(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;option.selected=settings.quality===value;select.append(option);});
  select.addEventListener('change',()=>{settings.quality=select.value;localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));applyQuality();});
  quality.append(copy,select); host.append(quality);
  const hint = document.createElement('div'); hint.className = 'uw-setting-row';
  const hintCopy = document.createElement('div'); hintCopy.innerHTML = '<b>Exploration hints</b><small>Show short control reminders while walking.</small>';
  const hintButton = document.createElement('button'); hintButton.textContent = settings.hints ? 'ON' : 'OFF';
  hintButton.addEventListener('click',()=>{settings.hints=!settings.hints;localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));hintButton.textContent=settings.hints?'ON':'OFF';$('uw-bottom-hint').style.display=settings.hints&&!isTouchDevice?'block':'none';});
  hint.append(hintCopy,hintButton);host.append(hint);
  const save = document.createElement('div'); save.className='uw-setting-row';
  const saveCopy=document.createElement('div');saveCopy.innerHTML='<b>Local save</b><small>Your progress is stored in this browser on this device.</small>';
  const saveButton=document.createElement('button');saveButton.textContent='SAVE NOW';saveButton.addEventListener('click',()=>saveState(true));save.append(saveCopy,saveButton);host.append(save);
  const credits = document.createElement('article'); credits.className='uw-record-card'; credits.style.marginTop='18px';
  credits.innerHTML = '<h3>Credits & materials</h3><p>Transparent item icons are loaded from <a href="https://game-icons.net/" target="_blank" rel="noopener noreferrer">Game-icons.net</a>: <a href="https://game-icons.net/1x1/lorc/book-cover.html" target="_blank" rel="noopener noreferrer">Book Cover</a>, <a href="https://game-icons.net/1x1/lorc/crystal-shine.html" target="_blank" rel="noopener noreferrer">Crystal Shine</a>, <a href="https://game-icons.net/1x1/lorc/scroll-unfurled.html" target="_blank" rel="noopener noreferrer">Scroll Unfurled</a>, <a href="https://game-icons.net/1x1/lorc/treasure-map.html" target="_blank" rel="noopener noreferrer">Treasure Map</a> and <a href="https://game-icons.net/1x1/lorc/magnifying-glass.html" target="_blank" rel="noopener noreferrer">Magnifying Glass</a> by Lorc; and <a href="https://game-icons.net/1x1/sbed/key.html" target="_blank" rel="noopener noreferrer">Key</a> by sbed. Used under <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">Creative Commons Attribution 3.0</a>.</p><p class="uw-credit">Original local transparent SVG fallbacks are included in this project. 3D scene, characters, architecture, interface and story illustration are original project work. Three.js is used under its MIT license.</p>';
  host.append(credits);
  const reset = document.createElement('button'); reset.type='button';reset.className='uw-secondary-button';reset.style.marginTop='14px';reset.textContent='RESET THIS JOURNEY';
  reset.addEventListener('click',()=>{
    setModal({eyebrow:'RESET JOURNEY',title:'Begin again?',body:'Your discoveries, journal entries and current progress saved in this browser will be cleared. This cannot be undone.',actions:[
      {label:'KEEP MY JOURNEY',run:closeModal},
      {label:'RESET PROGRESS',run:()=>{
        state=emptyState();saveState();yaw=0;pitch=.34;closeModal();closePanel();
        if(playerRoot)playerRoot.position.set(0,0,10);
        if(scene)rebuildWorld();
        setModal({eyebrow:'A NEW PAGE',title:'A fresh beginning',body:'The Silent Library waits as it did before. Your new journey has begun.',actions:[{label:'BEGIN AGAIN',run:closeModal}]});
      }}
    ]});
  });host.append(reset);
}

function closePanel() { panelLayer.hidden=true; currentPanel=null; gamePaused=false; }

function openDialogForNPC() {
  if (state.mainClues.length < 3) {
    const remaining = 3 - state.mainClues.length;
    setModal({ eyebrow:'THE ECHO KEEPER', title:'A voice beneath the shelves', icon:'codex', body:`The figure's face is hidden behind a veil of pale light.\n\n“You have the look of someone searching for an answer. The library has kept three memories apart for a reason. Bring them together, and I may remember what I was guarding.\n\nThere ${remaining === 1 ? 'is one trace' : `are ${remaining} traces`} still waiting to be found.”`, actions:[{label:'I WILL RETURN',run:closeModal},{label:'OPEN JOURNAL',run:()=>{closeModal();openPanel('journal');}}] });
    return;
  }
  if (!state.keyEarned) {
    state.keyEarned = true;
    addInventory('keeper-key');
    state.knowledge += 15;
    state.reputation += 10;
    state.mastery += 10;
    pushEntry('The Keeper’s Key','The Echo Keeper gave you a star-shaped key and pointed towards the eastern stacks. “The room was hidden so the name could survive,” it said.','STORY');
    saveState(true);updateUI();
    setModal({ eyebrow:'QUEST ITEM ACQUIRED', title:'A door remembers', icon:'key', body:'The Keeper’s hands dissolve into small points of light. A key remains where they were.\n\n“Beyond the eastern stacks is a room that was taken out of every map. It is not locked. It is waiting for the right memory.”', actions:[{label:'FIND THE SEALED PASSAGE',run:closeModal},{label:'VIEW KEY',run:()=>{closeModal();openPanel('inventory');}}] });
    return;
  }
  setModal({ eyebrow:'THE ECHO KEEPER', title:'The library is listening', icon:'codex', body:'The figure turns its head towards the eastern wall. “Some doors open outward. This one opens into what was forgotten.”', actions:[{label:'CONTINUE',run:closeModal}] });
}

function openSecretDoor() {
  if (!state.keyEarned) {
    setModal({ eyebrow:'SEALED PASSAGE', title:'A door without a handle', icon:'key', body:'There is no keyhole, no latch and no visible seam. A thin line of light pulses through the stone. It feels as though the door is waiting for a memory, not a key.', actions:[{label:'STEP BACK',run:closeModal}] });
    return;
  }
  if (!state.hiddenRoomOpen) {
    state.hiddenRoomOpen = true;
    pushEntry('The room beyond the map','The passage opens without a sound. Dust lifts from the floor as if someone has just walked through it. Beyond the doorway is a small chamber built around a single unfinished atlas.','STORY');
    saveState(true);updateUI();
    const fade=$('uw-fade');fade.classList.add('active');
    setTimeout(()=>{
      if (doorPivot) doorPivot.rotation.y = -Math.PI * .48;
      if (secretRoomGroup) secretRoomGroup.visible = true;
      fade.classList.remove('active');
      setModal({ eyebrow:'A HIDDEN PLACE', title:'The room that was removed', icon:'map', body:'The wall gives way to a narrow, star-lit chamber. The shelves here are empty, except for one atlas resting beneath a glass dome. Its pages are blank, but the paper is moving as if it is breathing.\n\nThe library has not been hiding a treasure. It has been hiding a memory.', actions:[{label:'ENTER THE HIDDEN ROOM',run:closeModal}] });
    },650);
  } else {
    setModal({ eyebrow:'THE ARCHIVE', title:'The passage is open', body:'The atlas waits in the chamber beyond. There is nothing left between you and it.', actions:[{label:'CONTINUE',run:closeModal}] });
  }
}

function playFinalSequence() {
  if (state.finaleSeen) return;
  state.finaleSeen = true;
  state.knowledge += 40;
  state.reputation += 5;
  state.mastery += 20;
  addInventory('starless-atlas');
  pushEntry('Veyra','The Starless Atlas reveals a single name: Veyra. It was not the name of a place, but of a person who tried to preserve the world’s forgotten history. The rest of the page is still blank.','FIRST CHAPTER · REVELATION');
  saveState(true);updateUI();
  const fade=$('uw-fade');fade.classList.add('active');
  setTimeout(()=>{
    fade.classList.remove('active');
    const body=document.createElement('div');
    const illustration=document.createElement('div');illustration.className='uw-story-illustration';
    const art=document.createElement('img');art.src='./public/scenes/first-memory.svg';art.alt='Illustrated scene of the Echo Keeper and the Starless Atlas inside the Silent Library';illustration.append(art);
    const p1=document.createElement('p');p1.textContent='The atlas opens. Its pages turn by themselves, though there is no wind in the room.';
    const quote=document.createElement('blockquote');quote.textContent='“If you have found this, then the world has begun to forget again.”';
    const p2=document.createElement('p');p2.textContent='A name appears beneath the ink: VEYRA. Far beyond the library, a light answers from somewhere under the horizon.';
    const p3=document.createElement('p');p3.textContent='The first mystery has a name. The world does not yet have an explanation.';
    body.append(illustration,p1,quote,p2,p3);
    setModal({ eyebrow:'FIRST CHAPTER · REVELATION', title:'The atlas remembers', icon:'heart', body, actions:[{label:'RECORD THIS DISCOVERY',run:()=>{closeModal();openPanel('journal');}},{label:'RETURN TO THE LIBRARY',run:closeModal}] });
  },650);
}

function handleInteraction(target) {
  if (!target) return;
  if (target.kind === 'npc') return openDialogForNPC();
  if (target.kind === 'door') return openSecretDoor();
  if (target.kind === 'final') return playFinalSequence();
  if (target.kind === 'item') return collectItem(target.id);
}

function nearestInteractable() {
  if (!playerRoot) return null;
  let closest=null, best=Infinity;
  for (const object of objects) {
    if (!object.group.visible) continue;
    if (object.kind==='final' && (!state.hiddenRoomOpen || state.finaleSeen)) continue;
    const dx=playerRoot.position.x-object.group.position.x;
    const dz=playerRoot.position.z-object.group.position.z;
    const distance=Math.hypot(dx,dz);
    if (distance < 3.25 && distance < best) { closest=object; best=distance; }
  }
  return closest;
}

function updatePrompt() {
  nearestTarget = nearestInteractable();
  if (!nearestTarget || gamePaused || !gameStarted) {
    interactionPrompt.hidden = true;
    return;
  }
  interactionPrompt.hidden = false;
  $('uw-interaction-type').textContent = nearestTarget.kind === 'npc' ? 'SPEAK' : nearestTarget.kind === 'door' ? 'EXAMINE' : nearestTarget.kind === 'final' ? 'READ THE ATLAS' : 'INVESTIGATE';
  $('uw-interaction-name').textContent = nearestTarget.name;
  $('uw-interaction-key').textContent = isTouchDevice ? '↵' : 'E';
}

function material(color, roughness=0.7, metalness=0.05, extra={}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function addBox(parent, name, position, size, mat, cast=true, receive=true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0],size[1],size[2]), mat);
  mesh.name=name;mesh.position.set(...position);mesh.castShadow=cast;mesh.receiveShadow=receive;parent.add(mesh);return mesh;
}

function addCylinder(parent,name,position,radiusTop,radiusBottom,height,mat,segments=12) {
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radiusTop,radiusBottom,height,segments),mat);
  mesh.name=name;mesh.position.set(...position);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}

function addPointLight(parent, position, color, intensity, distance, decay=2) {
  const light=new THREE.PointLight(color,intensity,distance,decay);light.position.set(...position);parent.add(light);return light;
}

function makePillar(x,z) {
  const group=new THREE.Group();group.position.set(x,0,z);scene.add(group);
  const stone=material('#5e5261',.9), edge=material('#948078',.8), trim=material('#c2a07b',.68,.15);
  addCylinder(group,'pillar-foot',[0,.2,0],.8,.9,.4,edge,12);
  addCylinder(group,'pillar-shaft',[0,4.1,0],.46,.58,7.4,stone,12);
  addCylinder(group,'pillar-band',[0,.65,0],.63,.63,.18,trim,12);
  addCylinder(group,'pillar-cap',[0,7.9,0],.75,.49,.45,edge,12);
  addBox(group,'capital',[0,8.2,0],[1.75,.25,1.75],trim);
}

function makeShelf(x,z,turn=0) {
  const group=new THREE.Group();group.position.set(x,0,z);group.rotation.y=turn;scene.add(group);
  const wood=material('#392c3c',.82), trim=material('#9e7d69',.8), back=material('#211a2a',.95);
  addBox(group,'shelf-back',[0,2.05,0],[4.5,4.2,.25],back);
  for (const y of [.2,1.4,2.65,3.9]) addBox(group,'shelf-board',[0,y,.18],[4.65,.16,.55],trim);
  for (const xoff of [-2.2,2.2]) addBox(group,'shelf-side',[xoff,2.1,.17],[.18,4.3,.55],wood);
  const bookColors=['#785467','#9c786d','#4f6475','#b08c61','#635677','#876b57','#516b65'];
  const bookGeometry=new THREE.BoxGeometry(1,1,1);
  const bookMaterial=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.82});
  const bookCount=21;
  const volumes=new THREE.InstancedMesh(bookGeometry,bookMaterial,bookCount);
  const dummy=new THREE.Object3D();
  let instance=0;
  for(let row=0;row<3;row++){
    let cursor=-1.85;
    for(let n=0;n<7;n++){
      const w=.18+Math.random()*.12,h=.58+Math.random()*.38;
      dummy.position.set(cursor+w/2,.3+row*1.25+h/2,.08);
      dummy.rotation.set(0,0,(Math.random()-.5)*.075);
      dummy.scale.set(w,h,.28);dummy.updateMatrix();
      volumes.setMatrixAt(instance,dummy.matrix);
      volumes.setColorAt(instance,new THREE.Color(bookColors[Math.floor(Math.random()*bookColors.length)]));
      instance++;cursor+=w+.08;
    }
  }
  volumes.instanceMatrix.needsUpdate=true;
  if(volumes.instanceColor)volumes.instanceColor.needsUpdate=true;
  volumes.castShadow=true;volumes.receiveShadow=true;group.add(volumes);
}

function makeArch(x,z,rotation=0,scale=1) {
  const group=new THREE.Group();group.position.set(x,0,z);group.rotation.y=rotation;group.scale.setScalar(scale);scene.add(group);
  const stone=material('#776274',.75), trim=material('#c19d78',.55,.22);
  addBox(group,'arch-post-left',[-2.2,3.8,0],[.75,7.6,.9],stone);
  addBox(group,'arch-post-right',[2.2,3.8,0],[.75,7.6,.9],stone);
  const curve=new THREE.Mesh(new THREE.TorusGeometry(2.2,.34,8,28,Math.PI),trim);curve.position.y=7.6;curve.rotation.z=Math.PI;curve.castShadow=true;group.add(curve);
  for(let s=-1;s<=1;s+=2){addBox(group,'arch-base',[s*2.2,.23,0],[1.1,.45,1.2],trim);}
}

function makeStainedGlass() {
  const frame=material('#3c3147',.7,.22), glassColors=['#b47b8b','#827eae','#6c9aa1','#d0a278'];
  addBox(scene,'window-frame',[0,5.25,-13.2],[6.2,7,.45],frame);
  for(let i=0;i<4;i++){
    const pane=new THREE.Mesh(new THREE.PlaneGeometry(1.2,5.8),new THREE.MeshBasicMaterial({color:glassColors[i],transparent:true,opacity:.52,side:THREE.DoubleSide}));
    pane.position.set(-2.05+i*1.37,5.1,-12.92);scene.add(pane);
  }
  for(let x=-2;x<=2;x+=2){addBox(scene,'window-mullion',[x,5.15,-12.85],[.09,6.2,.08],material('#d2ad87',.55,.2));}
  addBox(scene,'window-crossbar',[0,5.15,-12.84],[6.05,.1,.08],material('#d2ad87',.55,.2));
  addPointLight(scene,[0,5,-11],0xc59dc4,4.2,13,2);
}

function createPlayer() {
  playerRoot=new THREE.Group();
  const body=new THREE.Group();player=body;playerRoot.add(body);scene.add(playerRoot);
  const robe=material('#44364f',.85), robeLight=material('#806174',.75), skin=material('#d5ae94',.85), gold=material('#d7b47e',.45,.35);
  const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.42,.7,4,8),robe);torso.position.y=1.2;torso.castShadow=true;body.add(torso);
  const cloak=new THREE.Mesh(new THREE.ConeGeometry(.7,1.3,7),robeLight);cloak.position.set(0,.85,-.14);cloak.rotation.x=Math.PI;cloak.castShadow=true;body.add(cloak);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.29,12,10),skin);head.position.y=2.05;head.castShadow=true;body.add(head);
  const hood=new THREE.Mesh(new THREE.SphereGeometry(.34,12,8,0,Math.PI*2,0,Math.PI*.58),material('#282235',.9));hood.position.set(0,2.15,-.07);hood.castShadow=true;body.add(hood);
  const sash=addBox(body,'traveller-sash',[0,1.32,.39],[.67,.11,.08],gold);sash.rotation.z=-.12;
  playerLeftArm=addCylinder(body,'left-arm',[-.43,1.24,0],.11,.14,.7,robeLight,8);playerLeftArm.rotation.z=-.15;
  playerRightArm=addCylinder(body,'right-arm',[.43,1.24,0],.11,.14,.7,robeLight,8);playerRightArm.rotation.z=.15;
  playerLeftLeg=addCylinder(body,'left-boot',[-.2,.25,0],.13,.16,.5,material('#211c2b',.95),8);
  playerRightLeg=addCylinder(body,'right-boot',[.2,.25,0],.13,.16,.5,material('#211c2b',.95),8);
  const lamp=new THREE.Mesh(new THREE.OctahedronGeometry(.12,0),new THREE.MeshBasicMaterial({color:0xf3d09a}));lamp.position.set(.48,1.72,.15);body.add(lamp);
  const lampLight=new THREE.PointLight(0xf3d09a,.45,3,2);lampLight.position.copy(lamp.position);body.add(lampLight);
  playerRoot.position.set(state.player.x ?? 0,0,state.player.z ?? 10);
}

function createArtifactMesh(kind) {
  const group=new THREE.Group();
  const gold=material('#d5b181',.35,.35,{emissive:0x3a2410,emissiveIntensity:.3});
  const pale=material('#e8d6b7',.72,.05);
  const violet=material('#a99bd2',.24,.32,{emissive:0x241b56,emissiveIntensity:.9,transparent:true,opacity:.94});
  if(kind==='page'){
    const book=new THREE.Mesh(new THREE.BoxGeometry(.95,.12,.72),material('#6a4c61',.68,.12));book.position.y=.4;group.add(book);
    const page=new THREE.Mesh(new THREE.BoxGeometry(.82,.035,.62),pale);page.position.set(0,.48,0);group.add(page);
    for(let i=0;i<3;i++){const line=addBox(group,'ink-line',[0,.505,-.18+i*.16],[.46-i*.05,.008,.018],material('#a78275',.8));}
    group.rotation.y=.35;
  }else if(kind==='shard'){
    const gem=new THREE.Mesh(new THREE.IcosahedronGeometry(.56,0),violet);gem.position.y=.95;gem.rotation.set(.24,.2,.3);gem.castShadow=true;group.add(gem);
    const hoop=new THREE.Mesh(new THREE.TorusGeometry(.8,.025,6,36),gold);hoop.position.y=.93;hoop.rotation.x=.9;group.add(hoop);
  }else if(kind==='ink'){
    const bottle=new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0,0),new THREE.Vector2(.22,.08),new THREE.Vector2(.28,.34),new THREE.Vector2(.2,.58),new THREE.Vector2(.12,.66),new THREE.Vector2(.1,.82),new THREE.Vector2(.17,.85)],12),material('#55476b',.24,.2,{emissive:0x1d1242,emissiveIntensity:.6}));bottle.position.y=.35;group.add(bottle);
    const stopper=new THREE.Mesh(new THREE.CylinderGeometry(.12,.14,.18,10),gold);stopper.position.y=1.2;group.add(stopper);
    const shine=new THREE.Mesh(new THREE.SphereGeometry(.055,8,8),new THREE.MeshBasicMaterial({color:0xe4c2ee}));shine.position.set(.12,.74,.14);group.add(shine);
  }else if(kind==='map'){
    const sheet=new THREE.Mesh(new THREE.BoxGeometry(.8,.04,.63),pale);sheet.position.y=.38;sheet.rotation.y=-.3;group.add(sheet);
    const cross=addBox(group,'map-route',[0,.405,0],[.52,.008,.025],material('#9d6b6d',.85));cross.rotation.y=.4;
    addCylinder(group,'map-roll-left',[-.43,.4,0],.08,.08,.68,gold,8).rotation.z=Math.PI/2;
  }else if(kind==='lens'){
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.4,.075,10,24),gold);ring.position.y=.75;group.add(ring);
    const glass=new THREE.Mesh(new THREE.CircleGeometry(.33,24),new THREE.MeshPhysicalMaterial({color:0xb8d9e2,transparent:true,opacity:.34,roughness:.08,metalness:.25,side:THREE.DoubleSide}));glass.position.y=.75;glass.rotation.x=-.16;group.add(glass);
    const handle=addCylinder(group,'lens-handle',[.31,.35,0],.08,.11,.58,material('#74566a',.55,.2),8);handle.rotation.z=-.55;
  }else if(kind==='letter'){
    const paper=new THREE.Mesh(new THREE.BoxGeometry(.75,.04,.54),pale);paper.position.y=.36;group.add(paper);
    for(let i=0;i<3;i++)addBox(group,'letter-line',[0,.39,-.12+i*.12],[.48-i*.04,.008,.014],material('#a37b70',.9));
  }else if(kind==='final'){
    const atlas=new THREE.Mesh(new THREE.BoxGeometry(1.45,.22,1.08),material('#4b3d60',.4,.25));atlas.position.y=.55;atlas.castShadow=true;group.add(atlas);
    const page=new THREE.Mesh(new THREE.BoxGeometry(1.25,.035,.92),material('#e4d4b8',.72));page.position.y=.69;group.add(page);
    const sigil=new THREE.Mesh(new THREE.OctahedronGeometry(.27,1),new THREE.MeshBasicMaterial({color:0xf3d09a}));sigil.position.y=1.3;group.add(sigil);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.72,.02,6,40),gold);ring.position.y=1.1;ring.rotation.x=1.05;group.add(ring);
  }
  if(kind==='shard'||kind==='ink'||kind==='final'){const glow = new THREE.PointLight(kind==='shard'?0xa99cf0:0xf3d09a,kind==='final'?2.6:1.0,kind==='final'?8:4,2);glow.position.set(0,1.1,0);group.add(glow);}
  return group;
}

function addInteractable({id,kind,name,position,model}) {
  const group=new THREE.Group();group.position.set(...position);scene.add(group);
  if(model){const artifact=createArtifactMesh(model);group.add(artifact);}
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.65,.025,6,24),new THREE.MeshBasicMaterial({color:0xf3d09a,transparent:true,opacity:.48}));ring.rotation.x=Math.PI/2;ring.position.y=.11;group.add(ring);
  const halo=new THREE.Mesh(new THREE.TorusGeometry(.38,.018,5,24),new THREE.MeshBasicMaterial({color:0xc8b8ed,transparent:true,opacity:.42}));halo.rotation.x=Math.PI/2;halo.position.y=.13;group.add(halo);
  objects.push({id,kind,name,group,ring,halo});
  return group;
}

function makeNPC() {
  const group=new THREE.Group();group.position.set(-.5,0,-.25);scene.add(group);
  const robe=new THREE.Mesh(new THREE.ConeGeometry(.82,1.8,9),new THREE.MeshStandardMaterial({color:0x8c809f,roughness:.7,transparent:true,opacity:.7,emissive:0x261b3b,emissiveIntensity:.7}));robe.position.y=1.1;robe.rotation.x=Math.PI;group.add(robe);
  const face=new THREE.Mesh(new THREE.SphereGeometry(.34,14,12),new THREE.MeshPhysicalMaterial({color:0xe7d4c3,roughness:.35,transparent:true,opacity:.78,emissive:0x4b3545,emissiveIntensity:.25}));face.position.y=2.1;group.add(face);
  const hood=new THREE.Mesh(new THREE.SphereGeometry(.43,14,10,0,Math.PI*2,0,Math.PI*.62),material('#3a3048',.8));hood.position.set(0,2.22,-.04);group.add(hood);
  const eyes=new THREE.Mesh(new THREE.SphereGeometry(.045,8,8),new THREE.MeshBasicMaterial({color:0xf3d09a}));eyes.position.set(-.11,2.12,.31);group.add(eyes);
  const eyes2=eyes.clone();eyes2.position.x=.11;group.add(eyes2);
  const halo=new THREE.Mesh(new THREE.TorusGeometry(.58,.025,6,36),new THREE.MeshBasicMaterial({color:0xc8b8ed,transparent:true,opacity:.65}));halo.position.y=2.55;halo.rotation.x=.3;group.add(halo);
  const light=new THREE.PointLight(0xc8b8ed,2.2,7,2);light.position.set(0,1.7,.2);group.add(light);
  const base=new THREE.Mesh(new THREE.CylinderGeometry(.78,.78,.04,24),new THREE.MeshBasicMaterial({color:0xb5a3d6,transparent:true,opacity:.18}));base.position.y=.04;group.add(base);
  objects.push({id:'echo-keeper',kind:'npc',name:'The Echo Keeper',group});
  return group;
}

function createStoneTexture() {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.fillStyle='#393342';ctx.fillRect(0,0,512,512);
  const tile=64;
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
    const shade=48+Math.floor(Math.random()*17);
    const warmth=Math.floor(Math.random()*8);
    const left=x*tile,top=y*tile;
    ctx.fillStyle=`rgb(${shade+warmth},${shade-3},${shade+11})`;
    ctx.fillRect(left+2,top+2,tile-4,tile-4);
    ctx.strokeStyle='rgba(8,6,16,.48)';ctx.lineWidth=3;ctx.strokeRect(left+1.5,top+1.5,tile-3,tile-3);
    ctx.strokeStyle='rgba(255,224,205,.055)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left+5,top+5);ctx.lineTo(left+tile-5,top+5);ctx.stroke();
    if(Math.random()>.48){
      ctx.strokeStyle='rgba(12,9,19,.28)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left+12+Math.random()*22,top+13+Math.random()*24);ctx.lineTo(left+32+Math.random()*22,top+30+Math.random()*23);ctx.stroke();
    }
  }
  for(let i=0;i<1200;i++){
    const light=Math.random()>.5;
    ctx.fillStyle=light?'rgba(255,231,215,.055)':'rgba(0,0,0,.075)';
    const size=.5+Math.random()*1.5;ctx.fillRect(Math.random()*512,Math.random()*512,size,size);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.set(4.5,3.75);
  texture.anisotropy=Math.min(4,renderer?.capabilities?.getMaxAnisotropy?.()||1);
  return texture;
}

function buildFloor() {
  const stoneTexture=createStoneTexture();
  const floorMat=material('#ffffff',.96,.025,{map:stoneTexture});
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(36,30),floorMat);floor.rotation.x=-Math.PI/2;floor.position.y=-.08;floor.receiveShadow=true;scene.add(floor);
  const runnerMat=material('#574456',.94,.02);
  addBox(scene,'central-runner',[0,-.07,0],[3.65,.015,26],runnerMat,false,true);
  const runnerEdge=material('#b38e70',.48,.42,{emissive:0x21150d,emissiveIntensity:.14});
  for(const x of [-1.74,1.74])addBox(scene,'runner-inlay',[x,-.06,0],[.025,.008,25.5],runnerEdge,false,false);
  for(const z of [-12.1,12.1])addBox(scene,'runner-cross-inlay',[0,-.06,z],[3.5,.008,.025],runnerEdge,false,false);
  annexFloor=new THREE.Mesh(new THREE.PlaneGeometry(14,12),material('#282538',.94));annexFloor.rotation.x=-Math.PI/2;annexFloor.position.set(24.5,-.06,2);annexFloor.receiveShadow=true;annexFloor.visible=state.hiddenRoomOpen;scene.add(annexFloor);
  annexGrid=new THREE.GridHelper(12,6,0x89788b,0x5b5064);annexGrid.position.set(24.5,-.035,2);annexGrid.material.transparent=true;annexGrid.material.opacity=.12;annexGrid.material.depthWrite=false;annexGrid.visible=state.hiddenRoomOpen;scene.add(annexGrid);
}

function makeStarLantern() {
  const group=new THREE.Group();group.position.set(0,7.15,1.5);scene.add(group);
  const brass=material('#c6a176',.38,.58,{emissive:0x24170b,emissiveIntensity:.16});
  const glass=material('#b9a6df',.22,.22,{emissive:0x3c2d68,emissiveIntensity:.95,transparent:true,opacity:.9});
  addCylinder(group,'lantern-chain',[0,.82,0],.035,.035,1.15,brass,8);
  const outer=new THREE.Mesh(new THREE.TorusGeometry(1.65,.045,8,56),brass);outer.rotation.x=Math.PI/2;group.add(outer);
  const inner=new THREE.Mesh(new THREE.TorusGeometry(1.12,.025,6,48),brass);inner.rotation.x=Math.PI/2;inner.position.y=-.27;group.add(inner);
  const core=new THREE.Mesh(new THREE.OctahedronGeometry(.45,1),glass);core.position.y=-.34;group.add(core);
  for(let i=0;i<8;i++){
    const angle=i/8*Math.PI*2;
    const crystal=new THREE.Mesh(new THREE.OctahedronGeometry(.14,0),i%2?glass:brass);
    crystal.position.set(Math.cos(angle)*1.35,-.27,Math.sin(angle)*1.35);crystal.rotation.set(.3,angle,.15);group.add(crystal);
    const ray=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,.5,6),brass);
    ray.position.set(Math.cos(angle)*1.38,-.28,Math.sin(angle)*1.38);ray.rotation.z=Math.PI/2;ray.rotation.y=angle;group.add(ray);
  }
  addPointLight(group,[0,-.4,0],0xd8b9eb,1.65,13,2);
}

function buildWorld() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#151321');
  scene.fog = new THREE.FogExp2('#151321',0.027);
  clock = new THREE.Clock();
  const hemi=new THREE.HemisphereLight(0xcbb5d6,0x211b2a,1.15);scene.add(hemi);
  const ambient=new THREE.AmbientLight(0x8d7d9c,.42);scene.add(ambient);
  const moon=new THREE.DirectionalLight(0xf2d9c0,2.1);moon.position.set(-8,17,9);moon.castShadow=settings.quality==='high';moon.shadow.mapSize.set(1024,1024);moon.shadow.camera.left=-24;moon.shadow.camera.right=24;moon.shadow.camera.top=24;moon.shadow.camera.bottom=-24;scene.add(moon);
  const fill=new THREE.DirectionalLight(0x9280bb,.75);fill.position.set(11,10,-12);scene.add(fill);
  addPointLight(scene,[0,5,4],0xd49b8e,2.7,18,2);
  buildFloor();
  const wall=material('#30283a',.94), wallTrim=material('#6a586b',.82), gold=material('#bd9a72',.65,.12);
  // Main chamber perimeter; the eastern wall is deliberately open at the hidden passage.
  addBox(scene,'north-wall',[0,4.4,-14.8],[36,9,1],wall);
  addBox(scene,'south-wall',[0,4.4,14.8],[36,9,1],wall);
  addBox(scene,'west-wall',[-18,4.4,0],[1,9,30],wall);
  addBox(scene,'east-wall-north',[18,4.4,-10.3],[1,9,9],wall);
  addBox(scene,'east-wall-south',[18,4.4,10.3],[1,9,9],wall);
  for(const z of [-14.1,14.1])addBox(scene,'wall-ledge',[0,8.7,z],[36,.35,.8],wallTrim);
  for(const x of [-17.4,17.4])addBox(scene,'wall-ledge-side',[x,8.7,0],[.8,.35,30],wallTrim);
  for(const x of [-14,-7,0,7,14]){makePillar(x,-12.1);makePillar(x,12.1);}
  makeShelf(-15,-6,Math.PI/2);makeShelf(-15,1,Math.PI/2);makeShelf(-15,8,Math.PI/2);
  makeShelf(15,-6,-Math.PI/2);makeShelf(15,1,-Math.PI/2);makeShelf(15,8,-Math.PI/2);
  makeArch(0,-12.85,0,.9);makeArch(0,12.85,Math.PI,.9);
  makeStainedGlass();
  makeStarLantern();
  // Reading desks, candle stands and scattered furniture.
  const wood=material('#4c3946',.76), top=material('#9c7b69',.68), brass=material('#c2a071',.5,.38);
  for(const [x,z] of [[-8,-2],[8,-2],[-8,7],[8,7]]){
    addBox(scene,'reading-table',[x,.92,z],[2.2,.18,1.25],top);
    for(const dx of [-.9,.9])for(const dz of [-.42,.42])addBox(scene,'table-leg',[x+dx,.45,z+dz],[.14,.9,.14],wood);
    addBox(scene,'table-book',[x-.25,1.08,z],[.68,.1,.5],material('#635064',.8));
    const candle=addCylinder(scene,'candle',[x+.55,1.26,z-.15],.09,.1,.36,material('#d8c3a0',.95),8);addPointLight(scene,[x+.55,1.65,z-.15],0xf2c18d,.65,4,2);
  }
  // Central archive lectern.
  addCylinder(scene,'lectern-base',[0,.2,-1],.72,.9,.4,wood,10);
  addCylinder(scene,'lectern-column',[0,.95,-1],.23,.31,1.3,brass,10);
  addBox(scene,'lectern-top',[0,1.72,-1],[1.5,.16,1.1],top).rotation.x=-.2;
  const sigil=new THREE.Mesh(new THREE.TorusGeometry(.45,.035,8,48),new THREE.MeshBasicMaterial({color:0xdab783,transparent:true,opacity:.78}));sigil.position.set(0,1.88,-1);sigil.rotation.x=-.2;scene.add(sigil);
  addPointLight(scene,[0,2.3,-1],0xe8c28f,1.3,7,2);
  // Hidden annexe, concealed beyond the eastern stacks.
  secretRoomGroup=new THREE.Group();secretRoomGroup.visible=state.hiddenRoomOpen;scene.add(secretRoomGroup);
  addBox(secretRoomGroup,'annex-north-wall',[24.5,4.1,-4.2],[15,8.5,.7],wall);
  addBox(secretRoomGroup,'annex-south-wall',[24.5,4.1,8.2],[15,8.5,.7],wall);
  addBox(secretRoomGroup,'annex-east-wall',[32,4.1,2],[.7,8.5,13],wall);
  addBox(secretRoomGroup,'annex-header',[24.5,8.3,2],[15,.35,.7],wallTrim);
  makeAnnexFurniture(secretRoomGroup);
  // Sliding/swinging stone door set into the east opening.
  doorPivot=new THREE.Group();doorPivot.position.set(17.6,0,0);scene.add(doorPivot);
  addBox(doorPivot,'hidden-door',[.15,3.6,2],[.45,7.2,4],material('#4c4055',.72,.14));
  for(let y=1;y<7;y+=1.5)addBox(doorPivot,'door-carving',[.39,y,2],[.025,.055,3.3],gold,false,false);
  const doorRune=new THREE.Mesh(new THREE.OctahedronGeometry(.27,1),new THREE.MeshBasicMaterial({color:0xd8b68a}));doorRune.position.set(.45,4,2);doorPivot.add(doorRune);
  if(state.hiddenRoomOpen)doorPivot.rotation.y=-Math.PI*.48;
  // The sealed passage has its own interaction marker just inside the eastern threshold.
  addInteractable({id:'hidden-door',kind:'door',name:'Door without a handle',position:[17.25,.1,2]});
  // Main clues and optional curiosities.
  addInteractable({id:'archive-page',kind:'item',name:'Loose page',position:[-9,.15,-7],model:'page'});
  addInteractable({id:'star-shard',kind:'item',name:'Floating crystal',position:[1,.15,-9],model:'shard'});
  addInteractable({id:'ink-memory',kind:'item',name:'Sealed ink vial',position:[9,.15,5],model:'ink'});
  addInteractable({id:'field-map',kind:'item',name:'Folded map',position:[-12,.15,4],model:'map'});
  addInteractable({id:'glass-lens',kind:'item',name:'Prism lens',position:[8,.15,-7],model:'lens'});
  addInteractable({id:'old-letter',kind:'item',name:'Unsent letter',position:[-4,.15,8],model:'letter'});
  makeNPC();
  archiveObject=addInteractable({id:'starless-atlas',kind:'final',name:'The Starless Atlas',position:[24.5,.1,2],model:'final'});
  // Small lamps along the aisle, warm pools of light.
  for(const [x,z] of [[-5,-10],[5,-10],[-5,10],[5,10]]){
    addCylinder(scene,'lamp-pedestal',[x,.4,z],.22,.32,.8,wood,8);
    const orb=new THREE.Mesh(new THREE.SphereGeometry(.11,10,8),new THREE.MeshBasicMaterial({color:0xf3d09a}));orb.position.set(x,.9,z);scene.add(orb);
  }
  // Subtle, inexpensive floating dust.
  const dustGeometry=new THREE.BufferGeometry();const dustCount=settings.quality==='low'?90:180;const dustPositions=new Float32Array(dustCount*3);
  for(let i=0;i<dustCount;i++){dustPositions[i*3]=(Math.random()-.5)*33;dustPositions[i*3+1]=Math.random()*8;dustPositions[i*3+2]=(Math.random()-.5)*26;}
  dustGeometry.setAttribute('position',new THREE.BufferAttribute(dustPositions,3));
  dustPoints=new THREE.Points(dustGeometry,new THREE.PointsMaterial({color:0xe8cba5,size:.035,transparent:true,opacity:.38,sizeAttenuation:true}));dustPoints.visible=settings.quality!=='low'&&!prefersReducedMotion;scene.add(dustPoints);
  createPlayer();
  updateUI();
}

function makeAnnexFurniture(parent) {
  const stone=material('#55485e',.8), gold=material('#c2a071',.5,.3);
  addBox(parent,'atlas-dais',[25,.32,2],[4,.5,3],stone);
  for(const dx of [-1.7,1.7])addCylinder(parent,'dais-post',[25+dx,1,2],.14,.2,1.3,gold,8);
  const arch=new THREE.Mesh(new THREE.TorusGeometry(2.6,.12,8,48,Math.PI),gold);arch.position.set(25,4.7,1.8);arch.rotation.z=Math.PI;parent.add(arch);
  for(let i=0;i<5;i++){
    const orb=new THREE.Mesh(new THREE.OctahedronGeometry(.08+Math.random()*.05),new THREE.MeshBasicMaterial({color:0xd9b6ea}));orb.position.set(21.5+Math.random()*6,1.8+Math.random()*3,-1+Math.random()*6);parent.add(orb);
  }
  addPointLight(parent,[25,2,2],0xd5afe8,2.3,10,2);
}

function buildRenderer() {
  const lowMemory = (navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
  if (lowMemory && settings.quality === 'high') settings.quality = 'medium';
  renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.quality !== 'low' && !isTouchDevice, powerPreference: 'high-performance', alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  renderer.shadowMap.enabled = settings.quality === 'high';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  applyQuality();
  camera = new THREE.PerspectiveCamera(52,window.innerWidth/window.innerHeight,.1,110);
  camera.position.set(0,6,18);
  buildWorld();
  resize();
  animationFrame = requestAnimationFrame(animate);
}

function applyQuality() {
  if (!renderer) return;
  const ratios={low:.85,medium:1.35,high:1.8};
  qualityPixelRatio=Math.min(window.devicePixelRatio||1,ratios[settings.quality]||1.2);
  renderer.setPixelRatio(qualityPixelRatio);
  renderer.setSize(window.innerWidth,window.innerHeight,false);
  renderer.shadowMap.enabled=settings.quality==='high';
  if(scene){scene.traverse(object=>{if(object.isDirectionalLight)object.castShadow=settings.quality==='high';});}
  if(dustPoints) dustPoints.visible=settings.quality!=='low'&&!prefersReducedMotion;
}

function resize() {
  if (!renderer || !camera) return;
  const width=window.innerWidth,height=window.innerHeight;
  camera.aspect=width/height;camera.updateProjectionMatrix();
  renderer.setSize(width,height,false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,({low:.85,medium:1.35,high:1.8})[settings.quality]||1.2));
  const portrait=height>width && width<900;
  if(gameStarted && !rotatePrompt.dataset.dismissed) rotatePrompt.hidden=!portrait;
}

function startJourney(newGame=false) {
  if (newGame) { state=emptyState();saveState(); }
  state.started=true;
  if(!state.seenIntro){state.seenIntro=true;pushEntry('The Silent Library','You entered the library at the edge of the Forgotten Realm. A voice seems to move between the shelves, though no one is there.','LOCATION');}
  saveState();
  try { if(screen.orientation?.lock) screen.orientation.lock('landscape').catch(()=>{}); } catch {}
  if(!renderer){
    try { buildRenderer(); }
    catch(error){
      console.error('The 3D world could not start:',error);
      startScreen.style.display='none';
      setModal({eyebrow:'WORLD INITIALISATION',title:'The library could not load',body:'This browser may not support WebGL, or the graphics driver blocked the scene. Try updating your browser, turning on hardware acceleration, or switching to another device.',actions:[{label:'RETURN TO WEBSITE',run:exitWorld}]});
      return;
    }
  }
  gameStarted=true;
  startScreen.classList.add('leaving');
  if(isTouchDevice)$('uw-mobile-controls').style.display='flex';
  $('uw-bottom-hint').style.display=settings.hints&&!isTouchDevice?'block':'none';
  const portrait=window.innerHeight>window.innerWidth && window.innerWidth<900;
  if(portrait && !rotatePrompt.dataset.dismissed)rotatePrompt.hidden=false;
  setTimeout(()=>{startScreen.style.display='none';},750);
  updateUI();
}

function exitWorld() {
  try { window.parent.postMessage({ type:'UNKNOWN_WORLD_EXIT' }, window.location.origin); } catch {}
  if (window.parent === window) window.location.href = '../index.html';
}

function beginFresh() {
  if (state.started) { $('uw-start-confirm').hidden = false; return; }
  startJourney(true);
}

function animate() {
  animationFrame=requestAnimationFrame(animate);
  if(!renderer||!scene||!camera)return;
  const dt=Math.min(clock.getDelta(),.04);sceneClock+=dt;
  if(gameStarted&&!gamePaused) updateMovement(dt);
  animateObjects(dt);
  if(playerRoot){
    const forwardX=Math.sin(yaw),forwardZ=-Math.cos(yaw);
    const cameraHeight=3.4+pitch*3.2;
    const followDistance=7.2;
    const desired=new THREE.Vector3(playerRoot.position.x-forwardX*followDistance,playerRoot.position.y+cameraHeight,playerRoot.position.z-forwardZ*followDistance);
    camera.position.lerp(desired,1-Math.pow(.001,dt));
    const look=new THREE.Vector3(playerRoot.position.x,playerRoot.position.y+1.1+pitch*.55,playerRoot.position.z);
    camera.lookAt(look);
  }
  if(dustPoints){const pos=dustPoints.geometry.attributes.position;for(let i=0;i<pos.count;i++){const y=pos.getY(i)+dt*.11;pos.setY(i,y>8?0:y);}pos.needsUpdate=true;}
  if(gameStarted&&!gamePaused) updatePrompt();
  if(gameStarted && !gamePaused && performance.now()-lastSaveTime>25000){saveState();lastSaveTime=performance.now();}
  renderer.render(scene,camera);
}

function updateMovement(dt) {
  const forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-joystick.y;
  const side=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+joystick.x;
  const inputLength=Math.hypot(forward,side);
  if(inputLength>.08){
    const fx=Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=Math.sin(yaw);
    let dx=(fx*forward+rx*side)/Math.max(1,inputLength);
    let dz=(fz*forward+rz*side)/Math.max(1,inputLength);
    const speed=4.35;
    const currentX=playerRoot.position.x,currentZ=playerRoot.position.z;
    const nx=currentX+dx*speed*dt,nz=currentZ+dz*speed*dt;
    // Keep the explorer inside the library and its annex; the passage is only traversable after it opens.
    const allowed=(x,z)=>{
      const inMain=x>=-16.2&&x<=16.2&&z>=-12.5&&z<=12.5;
      const inAnnex=state.hiddenRoomOpen&&x>=18.2&&x<=30.6&&z>=-3.5&&z<=7.5;
      const throughDoor=state.hiddenRoomOpen&&x>=16.2&&x<=18.2&&Math.abs(z-2)<2.05;
      return inMain||inAnnex||throughDoor;
    };
    const blockedAt=(x,z)=>collisionVolumes.some(b=>b.r!==undefined
      ? Math.hypot(x-b.x,z-b.z)<b.r+.34
      : Math.abs(x-b.x)<b.hx+.34&&Math.abs(z-b.z)<b.hz+.34);
    if(allowed(nx,nz)&&!blockedAt(nx,nz)){playerRoot.position.set(nx,0,nz);}
    else{
      // Axis-separated fallback lets the player slide around corners instead of sticking.
      if(allowed(nx,currentZ)&&!blockedAt(nx,currentZ))playerRoot.position.x=nx;
      if(allowed(currentX,nz)&&!blockedAt(currentX,nz))playerRoot.position.z=nz;
    }
    const targetYaw=Math.atan2(dx,-dz);
    let angle=targetYaw-player.rotation.y;
    angle=Math.atan2(Math.sin(angle),Math.cos(angle));
    player.rotation.y+=angle*Math.min(1,dt*10);
    const gait=Math.sin(sceneClock*10)*.34;
    playerLeftLeg.rotation.x=gait;playerRightLeg.rotation.x=-gait;
    playerLeftArm.rotation.x=-gait*.55;playerRightArm.rotation.x=gait*.55;
    const bob=Math.sin(sceneClock*11)*.035;
    player.position.y=bob;
  }else if(player){
    player.position.y=Math.sin(sceneClock*1.5)*.012;
    playerLeftLeg.rotation.x=THREE.MathUtils.damp(playerLeftLeg.rotation.x,0,9,dt);
    playerRightLeg.rotation.x=THREE.MathUtils.damp(playerRightLeg.rotation.x,0,9,dt);
    playerLeftArm.rotation.x=THREE.MathUtils.damp(playerLeftArm.rotation.x,0,9,dt);
    playerRightArm.rotation.x=THREE.MathUtils.damp(playerRightArm.rotation.x,0,9,dt);
  }
  if(keys.KeyE){keys.KeyE=false;handleInteraction(nearestTarget);}
  if(keys.KeyJ){keys.KeyJ=false;openPanel('journal');}
  if(keys.KeyI){keys.KeyI=false;openPanel('inventory');}
  if(keys.KeyM){keys.KeyM=false;openPanel('map');}
  if(keys.Escape){keys.Escape=false;if(!modalLayer.hidden)closeModal();else if(!panelLayer.hidden)closePanel();}
}

function animateObjects(dt) {
  if(prefersReducedMotion){if(doorPivot&&state.hiddenRoomOpen)doorPivot.rotation.y=-Math.PI*.48;return;}
  for(const object of objects){
    if(!object.group.visible)continue;
    if(object.kind==='npc'){
      object.group.position.y=.11+Math.sin(sceneClock*1.25)*.13;
      object.group.rotation.y=Math.sin(sceneClock*.35)*.12;
    }else{
      const artifact=object.group.children[0];
      if(artifact){artifact.rotation.y+=dt*.22;artifact.position.y=Math.sin(sceneClock*1.7+object.group.position.x)*.09;}
      if(object.ring){object.ring.rotation.z+=dt*.25;object.ring.material.opacity=.35+Math.sin(sceneClock*2)*.1;}
      if(object.halo)object.halo.rotation.z-=dt*.18;
    }
  }
  if(doorPivot && state.hiddenRoomOpen && Math.abs(doorPivot.rotation.y+Math.PI*.48)>.01){doorPivot.rotation.y=THREE.MathUtils.damp(doorPivot.rotation.y,-Math.PI*.48,3,dt);}
}

function rebuildWorld(){
  if(!renderer)return;
  objects=[];
  const previousPlayer=playerRoot?playerRoot.position.clone():new THREE.Vector3(0,0,10);
  if(scene){scene.traverse(object=>{if(object.geometry)object.geometry.dispose();});}
  buildWorld();
  playerRoot.position.copy(previousPlayer);
  if(state.hiddenRoomOpen && doorPivot)doorPivot.rotation.y=-Math.PI*.48;
  updateUI();
}

function setupControls() {
  window.addEventListener('resize',resize);
  window.addEventListener('orientationchange',()=>setTimeout(resize,180));
  document.addEventListener('keydown',event=>{
    if(event.code==='Escape'){
      const startConfirm=$('uw-start-confirm');
      if(startConfirm && !startConfirm.hidden){startConfirm.hidden=true;event.preventDefault();return;}
      if(!modalLayer.hidden){closeModal();event.preventDefault();return;}
      if(!panelLayer.hidden){closePanel();event.preventDefault();return;}
    }
    const focusedTag=event.target?.tagName;
    if(['INPUT','TEXTAREA','SELECT'].includes(focusedTag) || event.target?.isContentEditable)return;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(event.code))event.preventDefault();
    keys[event.code]=true;
  });
  document.addEventListener('keyup',event=>{keys[event.code]=false;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){saveState();gamePaused=true;}else{gamePaused=!!currentPanel || !modalLayer.hidden;}});
  canvas.addEventListener('pointerdown',event=>{
    if(event.pointerType==='mouse' || event.clientX>window.innerWidth*.38){lookPointer=event.pointerId;canvas.setPointerCapture?.(event.pointerId);canvas.dataset.lastX=String(event.clientX);canvas.dataset.lastY=String(event.clientY);}
  });
  canvas.addEventListener('pointermove',event=>{
    if(lookPointer!==event.pointerId)return;
    const lastX=Number(canvas.dataset.lastX),lastY=Number(canvas.dataset.lastY);
    const dx=event.clientX-lastX,dy=event.clientY-lastY;
    yaw-=dx*(event.pointerType==='mouse'?.0045:.006);
    pitch=THREE.MathUtils.clamp(pitch+dy*.0015,.16,.58);
    canvas.dataset.lastX=String(event.clientX);canvas.dataset.lastY=String(event.clientY);
  });
  const endLook=event=>{if(lookPointer===event.pointerId)lookPointer=null;};
  canvas.addEventListener('pointerup',endLook);canvas.addEventListener('pointercancel',endLook);
  const joystickEl=$('uw-joystick'),knob=$('uw-joystick-knob');
  joystickEl.addEventListener('pointerdown',event=>{joyPointer=event.pointerId;joystickEl.setPointerCapture(event.pointerId);updateJoystick(event);});
  joystickEl.addEventListener('pointermove',event=>{if(joyPointer===event.pointerId)updateJoystick(event);});
  const endJoy=event=>{if(joyPointer!==event.pointerId)return;joyPointer=null;joystick={x:0,y:0};knob.style.transform='translate(-50%,-50%)';};
  joystickEl.addEventListener('pointerup',endJoy);joystickEl.addEventListener('pointercancel',endJoy);
  function updateJoystick(event){
    const rect=joystickEl.getBoundingClientRect();const cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
    let dx=event.clientX-cx,dy=event.clientY-cy;const max=rect.width*.34;const length=Math.hypot(dx,dy);if(length>max){dx=dx/length*max;dy=dy/length*max;}
    joystick={x:dx/max,y:dy/max};knob.style.transform=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
  }
  $('uw-interact-button').addEventListener('click',()=>handleInteraction(nearestTarget));
  $('uw-touch-interact').addEventListener('click',()=>handleInteraction(nearestTarget));
  $('uw-journal-open').addEventListener('click',()=>openPanel('journal'));
  $('uw-inventory-open').addEventListener('click',()=>openPanel('inventory'));
  $('uw-map-open').addEventListener('click',()=>openPanel('map'));
  $('uw-settings-open').addEventListener('click',()=>openPanel('settings'));
  $('uw-quest-journal').addEventListener('click',()=>openPanel('journal'));
  $('uw-modal-close').addEventListener('click',closeModal);
  modalLayer.addEventListener('click',event=>{if(event.target===modalLayer)closeModal();});
  $('uw-panel-close').addEventListener('click',closePanel);
  panelLayer.addEventListener('click',event=>{if(event.target===panelLayer)closePanel();});
  $('uw-start-new').addEventListener('click',beginFresh);
  $('uw-new-journey-cancel').addEventListener('click',()=>{$('uw-start-confirm').hidden=true;});
  $('uw-new-journey-confirm').addEventListener('click',()=>{$('uw-start-confirm').hidden=true;startJourney(true);});
  $('uw-start-confirm').addEventListener('click',event=>{if(event.target===$('uw-start-confirm'))$('uw-start-confirm').hidden=true;});
  $('uw-continue').addEventListener('click',()=>startJourney(false));
  $('uw-start-exit').addEventListener('click',exitWorld);
  $('uw-exit').addEventListener('click',exitWorld);
  $('uw-brand-home').addEventListener('click',event=>{event.preventDefault();exitWorld();});
  $('uw-continue-portrait').addEventListener('click',()=>{rotatePrompt.hidden=true;rotatePrompt.dataset.dismissed='1';});
  window.addEventListener('message',event=>{if(event.origin!==window.location.origin)return;if(event.data?.type==='UNKNOWN_WORLD_PARENT_PAUSE')gamePaused=!!event.data.paused;});
}

function initializeStartScreen() {
  if(state.started){
    $('uw-continue').hidden=false;
    $('uw-start-new').querySelector('span').textContent='START A NEW JOURNEY';
  }
  if (isTouchDevice) $('uw-mobile-controls').style.display='flex';
  $('uw-bottom-hint').style.display=settings.hints&&!isTouchDevice?'block':'none';
}

setupControls();
initializeStartScreen();
if(window.parent!==window){
  try{window.parent.postMessage({type:'UNKNOWN_WORLD_READY'},window.location.origin);}catch{}
}

// Keep the renderer asleep until the visitor chooses to enter the world.
window.addEventListener('beforeunload',()=>{saveState();if(animationFrame)cancelAnimationFrame(animationFrame);if(renderer)renderer.dispose();});
