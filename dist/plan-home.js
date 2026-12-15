/* One useful action, chosen from the student's actual records and degree. */
(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const api = factory(common ? require('./journey-engine.js') : root.DegreeJourney, common ? () => require('./student-checklist.js') : () => root.DegreeChecklist);
  if (common) module.exports = api;
  else root.DegreePlanHome = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Journey, getChecklist) {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const list = value => Array.isArray(value) ? value : [];
  const hasUnits = record => ['semester','quarter','competency-unit'].includes(record.creditSystem);
  const knownCredits = record => Number.isFinite(record.credits) && record.credits > 0 && hasUnits(record);
  const arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5"/></svg>';
  function schoolKey(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(?:the|university|college|univ)\b/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function sameSchool(a, b) {
    const x = schoolKey(a), y = schoolKey(b);
    return Boolean(x && y && (x === y || x.includes(y) || y.includes(x)));
  }
  function programLevel(draft) {
    const raw = String(draft.pathway?.level || draft.program?.level || '').toLowerCase();
    if (raw.startsWith('master')) return 'master';
    if (raw.startsWith('doctor')) return 'doctorate';
    if (raw.startsWith('special')) return 'specialist';
    if (raw.startsWith('bachelor')) return 'bachelor';
    if (raw.startsWith('associate')) return 'associate';
    return raw;
  }
  function isGraduate(draft) { return ['master', 'doctorate', 'specialist'].includes(programLevel(draft)); }
  function admissionFacts(draft, extras) {
    const reqs = list(extras?.programRequirements).concat(list(draft.program?.programRequirements), list(draft.pathway?.programRequirements));
    return reqs.find(item => item?.kind === 'admission' && (item.type === 'prior-degree' || /bachelor/i.test(item.label || '')))
      || reqs.find(item => item?.kind === 'admission' && item.prominent)
      || null;
  }
  function graduateTransferOpen(plan) {
    return list(plan?.rows).some(row => row.status === 'planned' && row.option && row.option.provider !== 'University' && row.option.evidence === 'published' && row.option.preapprovalRequired !== true);
  }
  const planSchool = draft => draft.program?.school || draft.pathway?.school || '';
  const declinedSchools = state => list(state?.journey?.notEnrolledAt).map(String);
  // true / false when the student's answers settle it; null when we still need to ask.
  function enrollmentAt(state, draft) {
    const p = state.profile || {}, school = planSchool(draft);
    if (!school) return false;
    if (declinedSchools(state).includes(schoolKey(school))) return false;
    if (p.learnerStage === 'enrolled' && p.currentSchool) return sameSchool(p.currentSchool, school);
    if (['new', 'returning', 'high-school'].includes(p.learnerStage)) return false;
    if (p.learnerStage === 'enrolled' && p.planningIntent === 'finish-current') return true;
    return null;
  }
  function enrolledAtThisSchool(state, draft) { return enrollmentAt(state, draft) === true; }
  // Records the student's own answer to "Are you currently enrolled at this school?" without touching anything else.
  function answerEnrollment(state, draft, answer) {
    const school = planSchool(draft), key = schoolKey(school);
    if (!key || !['yes', 'no'].includes(answer)) throw Error('Choose yes or no.');
    const next = JSON.parse(JSON.stringify(state || {}));
    next.profile = next.profile || {};
    next.journey = next.journey || {};
    const declined = declinedSchools(next).filter(item => item !== key);
    if (answer === 'yes') {
      next.profile.learnerStage = 'enrolled';
      next.profile.currentSchool = school.slice(0, 120);
    } else declined.push(key);
    if (declined.length) next.journey.notEnrolledAt = declined.slice(-20); else delete next.journey.notEnrolledAt;
    return next;
  }
  function checklistTask(state, draft, id) {
    try {
      const checklist = getChecklist?.()?.build(state, draft);
      return checklist?.valid ? checklist.tasks.find(item => item.id === id) : null;
    } catch { return null; }
  }
  function sourcedPreapproval(state, draft) {
    if (!draft.plan) return null;
    const enrolled = enrollmentAt(state, draft);
    if (enrolled === false) return null;
    const task = checklistTask(state, draft, 'outside-course-approval');
    if (task && ['waiting', 'done'].includes(task.status)) return null;
    const school = planSchool(draft) || 'this school';
    const rows = list(draft.plan.rows).filter(row => row.status === 'planned' && row.option && row.option.provider !== 'University');
    const flagged = rows.find(row => row.option.preapprovalRequired === true);
    const fromTask = list(draft.plan.personalTasks).find(item => /future course request|pre-?approval|approval before (?:you )?(?:register|buy|taking)|get approval before/i.test(item.message || item.title || item.text || ''));
    const condition = flagged && list(flagged.option.conditions).map(String).find(text => /future course request|pre-?approval|already enrolled/i.test(text));
    if (!flagged && !fromTask) return null;
    const specific = condition || fromTask?.message || fromTask?.title || fromTask?.text || '';
    if (enrolled === null) return {
      id: 'enrollment',
      title: 'Are you currently enrolled at '+school+'?',
      detail: school+' requires approval before a current student registers for an outside course. Tell us so the right step comes first.',
      label: 'Answer one question',
      href: 'plan.html#plan-next-action',
      choices: [['yes', 'Yes, I’m enrolled there'], ['no', 'No, not yet']]
    };
    return {
      id: 'preapproval',
      title: /future course request/i.test(specific) ? 'Submit a Future Course Request before outside courses' : 'Get approval before buying outside courses',
      detail: 'You’re already enrolled at '+school+'. '+(specific || 'This school’s published rules require approval before you register for an outside course.'),
      label: 'Prepare the approval request',
      href: 'portal.html?view=school&action=outside-course-approval'
    };
  }
  function nextWin(state, draft, extras) {
    const tasks = Journey.tasks(state, draft), p = state.profile || {}, learning = list(state.learning), plan = draft.plan;
    if (!tasks[0].complete) return {id:'goal',title:'Choose where you want to go',detail:'Your course collection stays with you as your goal changes.',label:'Continue setup',href:'portal.html?view=setup'};
    if (draft.targetReviewNeeded) return {id:'goal-fit',title:'Check this degree against your goal',detail:'Your degree, career goal or study format do not currently fit together. Your courses stay saved.',label:'Review my goal',href:'portal.html?view=edit'};
    const unknown = learning.find(record => record.status === 'earned' && !knownCredits(record));
    if (unknown) return {id:'credit-details',title:'Add the credit details for your finished course',detail:unknown.title+' is saved as finished. Its credits are still pending.',label:'Add credit details',href:'courses.html?tab=mine&record='+encodeURIComponent(unknown.id)};
    const ownService = ['active','veteran','reserve'].includes(p.militaryStatus);
    const serviceRecorded = learning.some(record => record.status === 'earned' && /jst|joint.?services|ccaf|air.?university|military/i.test(record.provider || ''));
    let serviceTaskPending = ownService && !serviceRecorded;
    if (serviceTaskPending) {
      try {
        const checklist = getChecklist?.()?.build(state,draft);
        const task = checklist?.valid ? checklist.tasks.find(item => item.id === 'military-records') : null;
        if (task && ['waiting','done'].includes(task.status)) serviceTaskPending = false;
      } catch {/* An unreadable checklist must not silently dismiss an unfinished record task. */}
    }
    if (serviceTaskPending) return {id:'service-records',title:p.militaryRecords === 'ccaf' ? 'Bring in your CCAF transcript' : 'Bring in your service education record',detail:'Start with the original transcript so your training can be evaluated for this degree.',label:'Get my service record',href:'portal.html?view=school&action=military-records#service-records'};
    if (!tasks[1].complete) return {id:'past-courses',title:'Bring your past courses into the plan',detail:'Upload your transcript or spreadsheet, then review your courses together.',label:'Upload my courses',href:'import-courses.html?from=plan',defer:true};
    if (!plan) return {id:'requirements',title:'Build the course plan for your degree',detail:'Your goal and courses are saved. DegreeSteps can research the requirements from the college’s degree link.',label:'Build from my degree link',href:'request-plan.html'};
    if (!plan.validation?.academicCountsValid || list(plan.setupIssues).some(issue => ['invalid_selection','selection_conflict'].includes(issue.code))) return {id:'conflicts',title:'Resolve the course choices that conflict',detail:'Review the affected requirements before adding more courses.',label:'See affected courses',href:'plan.html?task=checks'};
    // The live worksheet carries these placements in input, the full draft also has collectionMatch.
    const placements = list(draft.collectionMatch?.placements ?? draft.input?.plannedLearning);
    const takingIds=new Set(placements.filter(placement=>list(plan.rows).some(row=>row.status==='planned'&&row.requirementId===placement.requirementId&&row.option?.id===placement.optionId)).map(placement=>placement.learningId));
    const taking = learning.find(record => record.status === 'in-progress'&&takingIds.has(record.id));
    if (taking) return {id:'taking',requirementId:placements.find(placement=>placement.learningId===taking.id&&list(plan.rows).some(row=>row.requirementId===placement.requirementId&&row.status==='planned'&&row.option?.id===placement.optionId))?.requirementId||null,title:'Keep going with '+taking.title,detail:'Record it as finished when you are done. Your school’s evaluation stays separate.',label:'Update my progress',href:'courses.html?tab=mine&record='+encodeURIComponent(taking.id)};
    // Keep a course already underway in view while unrelated past records wait for evaluation.
    // Goal, record-detail and curriculum conflicts still take precedence above.
    const preapproval = sourcedPreapproval(state, draft);
    if (preapproval) return preapproval;
    const unmatched = list(draft.match?.unmatched).filter(record => record.status === 'earned');
    if (isGraduate(draft) && !enrolledAtThisSchool(state, draft)) {
      const enrollTask = checklistTask(state, draft, 'enroll-at-school');
      if (!enrollTask || !['waiting', 'done'].includes(enrollTask.status)) {
        const admission = admissionFacts(draft, extras), transferOpen = graduateTransferOpen(plan);
        return {
          id:'admission',
          title: admission?.label || 'Confirm admission requirements',
          detail: (admission?.detail || 'This graduate program lists a prior degree for admission.')+(unmatched.length && !transferOpen ? ' This plan doesn’t apply the undergraduate courses in your collection toward this degree.' : ''),
          label: 'Prepare admission questions',
          href: 'portal.html?view=school&action=enroll-at-school'
        };
      }
    }
    if (unmatched.length) {
      if (isGraduate(draft) && !graduateTransferOpen(plan)) return {id:'school',title:'Plan your graduate coursework',detail:'This plan doesn’t apply the undergraduate courses in your collection toward this degree. Your remaining courses are listed in your plan.',label:'View my remaining courses',href:'plan.html'};
      return {id:'evaluation',title:'Find out where your past courses count',detail:unmatched.length+' finished course'+(unmatched.length===1?' needs':'s need')+' a degree-specific evaluation. Unreviewed does not mean rejected.',label:'Prepare evaluation request',href:'portal.html?view=school'};
    }
    const outside = list(plan.rows).filter(row => row.status === 'planned' && row.option?.provider !== 'University' && row.option && !/gap|excluded/.test(row.placementReason || ''));
    const course = outside.find(row => row.option.evidence === 'published' && row.option.preapprovalRequired !== true) || outside[0];
    if (course) {const documented=course.option.evidence === 'published' && course.option.preapprovalRequired !== true;return {id:'first-course',requirementId:course.requirementId,title:documented?'Start '+course.option.title:'Review '+course.option.title,detail:course.option.title+' · '+course.option.provider+'. '+(documented?'See where it fits in your degree and open the course.':'DegreeSteps still needs to resolve this option’s transfer conditions. Documented alternatives are shown with their sources.'),label:documented?'View this course':'View course options',href:'plan.html?course='+encodeURIComponent(course.requirementId)};}
    return {id:'school',title:'Plan your college coursework',detail:'Your college courses and degree requirements are listed in your plan.',label:'View my remaining courses',href:'plan.html'};
  }
  // Keep the primary action in charge. Only use activity belonging to the current
  // checklist, never a past plan's courses or the automatic "choose goal" milestone.
  function returnActionsHTML(state, checklist, win) {
    if (!state?.selectedPathwayId || state.sheet?.isExample || !checklist?.valid || !checklist.courseworkValid ||
        !checklist.progress?.total || !['taking','first-course','school','evaluation','admission'].includes(win?.id)) return '';
    const tasks = list(checklist.tasks);
    const active = tasks.some(task => task.custom || task.dueOn || (task.kind === 'course' || task.canSetStatus) && task.status !== 'todo');
    if (!active) return '';
    const complete = id => tasks.some(task => task.id === id && task.status === 'done');
    const options = tasks.filter(task => {
      if (!['doing','todo'].includes(task.status) || task.id === 'get-requirements') return false;
      if (win.requirementId && list(task.requirementIds).includes(win.requirementId)) return false;
      if (task.kind === 'course') return task.status === 'doing' || Boolean(task.dueOn);
      if (!task.canSetStatus) return false;
      if (task.id === 'review-school-feedback' && !complete('request-school-feedback')) return false;
      if (task.id === 'request-school-feedback' && win.id === 'evaluation') return false;
      if (task.id === 'enroll-at-school' && win.id === 'admission') return false;
      if (task.id === 'apply-to-graduate') return complete('finish-coursework');
      return task.group !== 'finish' || task.status === 'doing' || Boolean(task.dueOn) || complete('finish-coursework');
    });
    // ISO due dates sort chronologically. Keep checklist order for equal priorities.
    const priority = task => task.status === 'doing' ? 0 : task.custom ? 1 : 2;
    options.sort((a,b) => (a.dueOn || '9999-12-31').localeCompare(b.dueOn || '9999-12-31') || priority(a)-priority(b));
    const shortcuts = options.slice(0,2).map(task => {
      const due = task.dueOn ? new Date(task.dueOn+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}) : '';
      return '<button type="button" class="plan-return-task" data-plan-task="'+esc(task.id)+'" aria-controls="sheet-task-panel"><span>'+
        (due ? '<small>Due '+esc(due)+'</small>' : '')+'<span>'+esc(task.title)+'</span></span>'+arrow+'</button>';
    }).join('');
    const {done,total} = checklist.progress;
    return '<div class="plan-return" role="group" aria-label="Your checklist">'+
      '<button type="button" class="plan-return-all" data-plan-task="" aria-controls="sheet-task-panel">All tasks <small>'+done+' of '+total+' done</small></button>'+
      shortcuts+'<button type="button" class="plan-return-save" data-open-plan-save>Save my progress</button></div>';
  }

  function update(node, state, draft, options = {}) {
    if (!node) return;
    if (document.body.classList.contains('portal-task-page')) {node.hidden = true; return;}
    node.hidden = false;
    const win = nextWin(state,draft);
    const actions = win.choices ? win.choices.map(([value,label], index) => '<button type="button" class="'+(index ? '' : 'plan-next-button')+'" data-home-enrollment="'+esc(value)+'">'+esc(label)+'</button>').join('') : '<a class="plan-next-button" href="'+esc(win.href)+'">'+esc(win.label)+'</a>'+(win.defer?'<button type="button" data-home-defer>Do this later</button>':'');
    node.innerHTML = '<section class="plan-next-win" data-next-win="'+esc(win.id)+'" aria-label="Your next step"><div class="plan-next-copy"><span class="plan-next-kicker">Your next step</span><h2>'+esc(win.title)+'</h2><p>'+esc(win.detail)+'</p></div><div class="plan-next-actions">'+actions+'</div></section>';
    node.querySelector('[data-home-defer]')?.addEventListener('click', () => options.onChange?.({...state,journey:{...state.journey,creditsDeferred:true,planReviewed:false,schoolContacted:false}}));
    node.querySelectorAll('[data-home-enrollment]').forEach(button => button.addEventListener('click', () => options.onChange?.(answerEnrollment(state, draft, button.dataset.homeEnrollment))));
  }
  return Object.freeze({update,nextWin,answerEnrollment,enrollmentAt,returnActionsHTML});
}));
