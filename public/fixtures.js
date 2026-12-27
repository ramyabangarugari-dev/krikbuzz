// The first team bats first. These are fictional development fixtures.
export const names = {
  AUS: 'Australia',
  IND: 'India',
  ENG: 'England',
  SA: 'South Africa',
  NZ: 'New Zealand'
};
export const fixtures = {
  demo: ['AUS', 'IND'],
  cape: ['ENG', 'SA'],
  oval: ['NZ', 'IND']
};
export const venue = {
  demo: 'Pavilion Ground',
  cape: 'Cape Oval',
  oval: 'Harbour Park'
};
export function rankMatches(list, recent, favourites) {
  function priority(m) {
    if (m.latest.finished) return 5;
    if (m.id === recent?.id && m.latest.game === recent.game) return 0;
    if (fixtures[m.id].some(t => favourites.includes(t))) return 1;
    if (fixtures[m.id].includes('IND')) return 2;
    return m.featured ? 3 : 4;
  }
  return [...list].sort((a, b) => priority(a) - priority(b));
}
