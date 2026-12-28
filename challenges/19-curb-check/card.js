// The verdict card, shared by the map and the sign check.
import { duration } from './rules.js';

export const TITLE = { safe: 'Safe to End Trip', caution: 'Caution / Verify on Pole', stop: 'Do Not End Trip' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const BAN_NAME = { NO_STOPPING: 'No Stopping', NO_STANDING: 'No Standing', NO_PARKING: 'No Parking', RESERVED: 'A reserved zone', UNUSABLE: 'No Parking' };
export function timeOf(d, now) {
  const time = d.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' });
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  return days === 0 ? `${time} today` : days === 1 ? `${time} tomorrow` : `${time} ${d.toLocaleDateString('en-CA', { weekday: 'long' })}`;
}

function facts({ stay }, now) {
  const rows = [];
  if (stay.banned) rows.push(['Stay now', `Not allowed. ${BAN_NAME[stay.banned.c]} is in effect.`]);
  else rows.push(['Stay now', stay.minutes === Infinity ? 'No time limit found' : `Up to ${duration(stay.minutes)}`]);
  if (!stay.banned) {
    rows.push(['Meter', stay.meter === 'on' ? 'Pay now' : stay.meter === 'off' ? (stay.meterFrom ? `Off now. Pay from ${timeOf(stay.meterFrom, now)}` : 'Off now') : 'No payment needed']);
  }
  if (stay.next || !stay.banned) rows.push(['Next ban', stay.next ? `${BAN_NAME[stay.next.rule.c]} from ${timeOf(stay.next.at, now)}` : 'None in the next 7 days']);
  return `<dl class="facts">${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;
}

const reason = (w) => {
  const more = [w.source, w.detail].filter(Boolean).join(': ');
  return `<li class="${w.verdict}">${more ? `<details><summary>${esc(w.text)} <span class="more"></span></summary><small>${esc(more)}</small></details>` : esc(w.text)}</li>`;
};

export function verdictHead(result) {
  return `<div class="verdict ${result.verdict}"><strong>${TITLE[result.verdict]}</strong><p>${esc(result.why[0].text)}</p></div>`;
}

export function verdictBody(result, now) {
  const list = (items) => items.map((t) => `<li>${esc(t)}</li>`).join('');
  return `<div class="card">
    <h3>Only stopping for a bit?</h3>
    <p>${result.source === 'map' ? 'From by-law data, while you keep the car booked.' : 'From the signs you picked, while you keep the car booked.'}</p>
    ${facts(result, now)}
    ${result.risk.length ? `<h3>What it could cost you</h3><ul>${list(result.risk)}</ul>` : ''}
    <h3>Why</h3>
    <ul class="why">${result.why.map(reason).join('')}</ul>
    ${result.toTest.length ? `<div class="test"><h3>Still to test</h3><ul>${list(result.toTest)}</ul></div>` : ''}
    <h3>What this can’t tell you</h3>
    <ul class="notes">${list(result.notes)}</ul>
    <p class="foot">Not a legal guarantee. Posted signs and arrows always override this app. Independent, not affiliated with the City of Toronto or Communauto. Contains information licensed under the <a href="https://www.toronto.ca/city-government/data-research-maps/open-data/open-data-licence/">Open Government Licence - Toronto</a>.</p>
  </div>`;
}
