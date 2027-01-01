const readPlace = (element: Element) => {
  const { top, left } = element.getBoundingClientRect();
  return { element, top: Math.round(top), left };
};

export function findNeighbour<Found extends Element>(elements: Found[], from: Found, key: string): Found | undefined {
  const places = elements.map(readPlace).sort((a, b) => a.top - b.top || a.left - b.left);
  const at = places.findIndex(({ element }) => element === from);
  if (key === 'ArrowLeft' || key === 'ArrowRight') return places[at + (key === 'ArrowRight' ? 1 : -1)]?.element as Found | undefined;

  const { top, left } = places[at];
  const row = key === 'ArrowDown' ? places.find((place) => place.top > top)?.top : places.findLast((place) => place.top < top)?.top;
  const inRow = places.filter((place) => place.top === row);
  const closest = Math.min(...inRow.map((place) => Math.abs(place.left - left)));
  return inRow.find((place) => Math.abs(place.left - left) === closest)?.element as Found | undefined;
}
