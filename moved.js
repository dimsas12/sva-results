/* The site moved to svaconsult.github.io. Visitors of the old address go to the same page there.
 * The old address keeps serving singles.json. */
(function () {
  'use strict';
  document.documentElement.classList.add('js'); // before the first paint, so animated parts start in place
  var OLD = '/sva-results/';
  if (location.hostname !== 'dimsas12.github.io' || location.pathname.indexOf(OLD) !== 0) return;
  location.replace('https://svaconsult.github.io/' + location.pathname.slice(OLD.length) + location.search + location.hash);
})();
