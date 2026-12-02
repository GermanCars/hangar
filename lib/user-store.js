// Hangar's own saved data: favourites, games you added yourself, chosen launchers, tracked time.
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const file = () => path.join(app.getPath('userData'), 'hangar.json');
let data = null;

function load() {
  if (data) return data;
  try {
    data = JSON.parse(fs.readFileSync(file(), 'utf8'));
  } catch {
    data = {};
  }
  data.favorites ||= [];
  data.custom ||= [];
  data.launcherChoice ||= {};
  data.tracked ||= {};
  return data;
}

function save() {
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  const tmp = `${file()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file());
}

module.exports = {
  get: load,
  save,
  toggleFavorite(id) {
    const d = load();
    d.favorites = d.favorites.includes(id) ? d.favorites.filter((x) => x !== id) : [...d.favorites, id];
    save();
  },
  touch(id) {
    const t = (load().tracked[id] ||= { minutes: 0, lastPlayed: 0 });
    t.lastPlayed = Date.now();
    save();
  },
  addMinutes(id, minutes) {
    const t = (load().tracked[id] ||= { minutes: 0, lastPlayed: 0 });
    t.minutes += minutes;
    save();
  },
};
