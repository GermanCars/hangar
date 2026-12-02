// Minimal parser for Valve's text KeyValues format (.vdf / .acf files).
function parseVdf(text) {
  const root = {};
  const stack = [root];
  let key = null;
  const token = /"((?:\\.|[^"\\])*)"|([{}])|(\/\/[^\n]*)/g;
  let m;
  while ((m = token.exec(text))) {
    if (m[3]) continue; // comment
    const top = stack[stack.length - 1];
    if (m[2] === '{') {
      const obj = {};
      top[key ?? ''] = obj;
      stack.push(obj);
      key = null;
    } else if (m[2] === '}') {
      if (stack.length > 1) stack.pop();
      key = null;
    } else {
      const s = m[1].replace(/\\(["\\])/g, '$1');
      if (key === null) key = s;
      else {
        top[key] = s;
        key = null;
      }
    }
  }
  return root;
}

// Case-insensitive nested lookup: Steam is inconsistent about key casing.
function get(obj, ...keys) {
  let cur = obj;
  for (const k of keys) {
    if (!cur || typeof cur !== 'object') return undefined;
    if (k in cur) {
      cur = cur[k];
      continue;
    }
    const lk = k.toLowerCase();
    const hit = Object.keys(cur).find((x) => x.toLowerCase() === lk);
    cur = hit === undefined ? undefined : cur[hit];
  }
  return cur;
}

module.exports = { parseVdf, get };
