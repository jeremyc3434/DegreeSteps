/* One student-facing progress vocabulary for import, My courses and the worksheet. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DegreeCourseProgress = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const labels = {earned:'Finished','in-progress':'Taking now',planned:'Planned',saved:'Considering'};
  const options = [['earned','Finished'],['in-progress','Taking now'],['planned','Planned'],['saved','Considering']];
  const rowOptions = [['planned','Planned'],['in-progress','Taking now'],['completed','Finished']];
  function label(status) { return labels[status] || status; }
  return Object.freeze({labels, options, rowOptions, label});
}));
