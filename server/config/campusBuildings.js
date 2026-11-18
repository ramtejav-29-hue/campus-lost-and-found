// Sai University's official building directory has not been supplied. Keep OTHER
// as the only default choice until an approved list is available.
const configured = (process.env.CAMPUS_BUILDINGS || 'OTHER')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

const entries = configured.map((entry) => {
  const separator = entry.indexOf('=');
  const code = (separator < 0 ? entry : entry.slice(0, separator)).trim();
  const name = (separator < 0 ? entry : entry.slice(separator + 1)).trim();
  return { code, name };
}).filter((entry) => entry.code && entry.name);
if (!entries.some((entry) => entry.code === 'OTHER')) entries.push({ code: 'OTHER', name: 'OTHER' });
const CAMPUS_BUILDINGS = [...new Map(entries.map((entry) => [entry.code, entry])).values()];

function isValidBuilding(value) {
  return CAMPUS_BUILDINGS.some((entry) => entry.code === value);
}

module.exports = { CAMPUS_BUILDINGS, isValidBuilding };
