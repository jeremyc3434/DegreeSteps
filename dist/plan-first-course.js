/* Shared Step 1 course: the same documented first class on public plan pages and in the workspace. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DegreePlanFirstCourse = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const list = value => Array.isArray(value) ? value : [];
  const outside = option => option && option.provider && option.provider !== 'University';
  function documented(row) {
    return row && row.status === 'planned' && outside(row.option) && row.option.evidence === 'published' && !row.option.preapprovalRequired && !row.selectionRequired && !row.option.selectionRequired;
  }
  function firstFromRows(rows) {
    const planned = list(rows).filter(row => row && row.status === 'planned' && row.option);
    return planned.find(documented) || planned.find(row => outside(row.option) && !row.selectionRequired && !row.option.selectionRequired) || planned.find(row => row.option.provider === 'University' && row.option.evidence === 'published' && row.option.title && !row.selectionRequired) || planned[0] || null;
  }
  function firstFromCourses(courses) {
    const remaining = list(courses);
    return remaining.find(course => course.outside && course.evidence === 'published' && !course.preapprovalRequired && !course.selectionRequired) || remaining.find(course => course.outside) || remaining[0] || null;
  }
  function startLabel(course) {
    if (!course) return 'Review the course list';
    const title = course.option?.title || course.title || 'this course';
    return 'Start ' + title;
  }
  return Object.freeze({ documented, firstFromRows, firstFromCourses, startLabel });
}));
