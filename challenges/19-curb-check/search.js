// Address and intersection search in the bundled index. Nothing leaves the phone.
const SHORT = { street: 'st', avenue: 'ave', road: 'rd', boulevard: 'blvd', drive: 'dr', crescent: 'cres', court: 'crt', place: 'pl', terrace: 'ter', lane: 'lane', west: 'w', east: 'e', north: 'n', south: 's' };
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').trim().split(/\s+/).map((w) => SHORT[w] || w).join(' ');
const title = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

const files = new Map();
async function load(name) {
  if (!files.has(name)) {
    files.set(name, fetch(`data/search/${name}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }));
    files.get(name).catch(() => files.delete(name)); // try again next time
  }
  return files.get(name);
}

export async function search(query, max = 6) {
  const q = norm(query);
  const address = q.match(/^(\d+[a-z]?) ([a-z0-9].*)$/);
  if (address && !/[&/]|\b(and|at)\b/i.test(query)) {
    const [, number, street] = address;
    if (street.length < 2) return [];
    const index = await load(street[0]);
    return Object.keys(index).filter((s) => s.startsWith(street) && index[s][number.toUpperCase()])
      .slice(0, max).map((s) => ({ label: `${number.toUpperCase()} ${title(s)}`, at: index[s][number.toUpperCase()] }));
  }
  const parts = query.split(/\s*(?:[/&,]|\band\b|\bat\b)\s*/i).map(norm).filter(Boolean);
  if (parts.join('').length < 3) return [];
  const out = [];
  for (const [name, at] of Object.entries(await load('intersections'))) {
    const streets = name.split(' / ').map(norm);
    if (!parts.every((p) => streets.some((s) => s.startsWith(p)))) continue;
    out.push({ label: name.replaceAll(' / ', ' and '), at, extra: streets.length - parts.length });
  }
  return out.sort((a, b) => a.extra - b.extra).slice(0, max);
}
