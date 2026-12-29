/* One useful action, chosen from the student's actual records and degree. */
(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const api = factory(common ? require('./journey-engine.js') : root.DegreeJourney, common ? () => require('./student-checklist.js') : () => root.DegreeChecklist, common ? () => require('./course-plan-view.js') : () => root.DegreeCoursePlanView);
  if (common) module.exports = api;
  else root.DegreePlanHome = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Journey, getChecklist, getCourseView) {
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
    if (x && x===y) return true;
    // A free-form abbreviation such as “Liberty U” or “TESU” needs a
    // student answer before we can rule out the school's approval step.
    const initials = String(b || '').toLowerCase().match(/\b[a-z]/g)?.join('');
    if (!x || x===y+' u' || x.replace(/ /g,'')===initials) return null;
    if (x==='umpi' && y==='of maine at presque isle') return null;
    return false;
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
  function canEditEnrollment(state,draft){
    const key=schoolKey(planSchool(draft));
    return Boolean(key && (declinedSchools(state).includes(key)||state.journey?.enrollmentEdit?.school===key||enrolledAtThisSchool(state,draft)));
  }
  function enrolledAtThisSchool(state, draft) { return enrollmentAt(state, draft) === true; }
  // Limit corrections to the fields touched by this answer. Never roll back
  // unrelated profile edits or another school's program into the request.
  const enrollmentKeys = ['learnerStage','currentSchool','currentProgram','planningIntent'];
  function enrollmentFields(profile) {
    return Object.fromEntries(enrollmentKeys.filter(k=>typeof profile?.[k]==='string' && profile[k]).map(k=>[k,profile[k]]));
  }
  function answerEnrollment(state, draft, answer) {
    const school = planSchool(draft), key = schoolKey(school);
    if (!key || !['yes', 'no'].includes(answer)) throw Error('Choose yes or no.');
    const next = JSON.parse(JSON.stringify(state || {}));
    next.profile = next.profile || {};
    next.journey = next.journey || {};
    const declined = declinedSchools(next).filter(item => item !== key);
    const edit = next.journey.enrollmentEdit;
    if (answer === 'yes') {
      const previous = enrollmentFields(next.profile);
      if (previous.currentSchool && sameSchool(previous.currentSchool, school) === false) {
        delete next.profile.currentProgram;
        delete next.profile.planningIntent;
      }
      next.profile.learnerStage = 'enrolled';
      next.profile.currentSchool = school.slice(0, 120);
      const applied = enrollmentFields(next.profile);
      if (JSON.stringify(previous) !== JSON.stringify(applied)) next.journey.enrollmentEdit = {school:key,previous,applied};
    } else {
      declined.push(key);
      if (edit?.school === key) {
        if (JSON.stringify(enrollmentFields(next.profile)) === JSON.stringify(enrollmentFields(edit.applied))) {
          for (const name of enrollmentKeys) delete next.profile[name];
          Object.assign(next.profile,enrollmentFields(edit.previous));
        }
        delete next.journey.enrollmentEdit;
      }
    }
    if (declined.length) next.journey.notEnrolledAt = declined.slice(-20); else delete next.journey.notEnrolledAt;
    return next;
  }
  function checklistTasks(state, draft) {
    try {
      const checklist = getChecklist?.()?.build(state, draft);
      return checklist?.valid ? list(checklist.tasks) : [];
    } catch { return []; }
  }
  function checklistTask(state, draft, id) {
    return checklistTasks(state,draft).find(item => item.id === id);
  }
  function enrollmentQuestion(school, detail) {
    return {
      id: 'enrollment',
      title: 'Are you currently enrolled at '+school+'?',
      detail,
      label: 'Answer one question',
      href: 'plan.html#plan-next-action',
      choices: [['yes', 'Yes, I’m enrolled there'], ['no', 'No, not yet']]
    };
  }
  function transferNotice(draft) {
    return getChecklist?.()?.initialTransferDeadline?.(draft.program)
      ? 'Official transcripts are due by the 5th of the month before your first term. Transfer credit closes when that term begins.'
      : 'Transfer credit closes when your first term begins. Check the transcript deadline before choosing an outside course.';
  }
  function sourcedPreapproval(state, draft, rows) {
    if (!rows.length) return null;
    const enrolled = enrollmentAt(state, draft);
    if (enrolled === false) return null;
    const school = planSchool(draft) || 'this school';
    const flagged = rows.find(row => row.option.preapprovalRequired === true);
    const fromTask = list(draft.plan.personalTasks).find(item => /future course request|pre-?approval|approval before (?:you )?(?:register|buy|taking)|get approval before/i.test(item.message || item.title || item.text || ''));
    const condition = flagged && list(flagged.option.conditions).map(String).find(text => /future course request|pre-?approval|already enrolled/i.test(text));
    if (!flagged && !fromTask) return null;
    const specific = condition || fromTask?.message || fromTask?.title || fromTask?.text || '';
    if (enrolled === null) return enrollmentQuestion(school,'Current students need approval before registering for outside courses.');
    const task = checklistTask(state, draft, 'outside-course-approval');
    if (task?.status === 'done') return null;
    if (task?.status === 'waiting') return {
      id:'approval-waiting', taskId:task.id, href:'plan.html#sheet-task-panel',
      title:'Check your approval status',
      detail:'Wait for written approval from '+school+' before registering for outside courses.',
      label:'Review approval task'
    };
    return {
      id: 'preapproval',
      title: /future course request/i.test(specific) ? 'Submit a Future Course Request before outside courses' : 'Get approval before buying outside courses',
      detail: 'You’re already enrolled at '+school+'. '+(specific || 'Check the approval steps before you register.'),
      label: 'Prepare the approval request',
      href: 'portal.html?view=school&action=outside-course-approval'
    };
  }
  const reviewRecords = () => ({id:'requirement-review', title:'Check your course records', detail:'Some requirements are still unresolved. Review them with your degree plan.', label:'Review plan checks', href:'plan.html?task=checks'});
  function finalReview(state, draft, rows) {
    // Use the same verified ledger and original earned records as the checklist.
    // An empty plan, a percentage or a checked task cannot certify graduation.
    const tasks = checklistTasks(state, draft);
    const find = id => tasks.find(task=>task.id===id);
    if (find('finish-coursework')?.status !== 'done' || rows.some(row=>row.unknownProvenance)) return reviewRecords();
    const taskLink = (task, title, detail, label, id='final-review') => ({id,title,detail,label,href:'plan.html#sheet-task-panel',taskId:task.id});
    const reported = rows.find(row => row.status === 'reported');
    if (reported) {
      const request = find('request-school-feedback');
      if (request && !['done','waiting'].includes(request.status)) return taskLink(request,'Request a credit evaluation','You marked all coursework finished. Your school still needs to confirm how it counts.','Review evaluation steps');
      const feedback = find('review-school-feedback');
      if (feedback && feedback.status !== 'done') return taskLink(feedback,'Check your school’s evaluation','Record each placement when you receive your school’s decision.','Review evaluation steps');
      return {id:'final-review',title:'Review the pending credits',detail:'Only confirm a course when your school has accepted it toward this degree.',label:'Review a course',requirementId:reported.requirementId,href:'plan.html?course='+encodeURIComponent(reported.requirementId)};
    }
    // Checking off an evaluation or a row alone never establishes acceptance.
    const confirmed = new Set(list(draft.match?.completed).filter(m=>m.status==='confirmed').map(m=>m.requirementId));
    if (rows.some(row=>!confirmed.has(row.requirementId))) return reviewRecords();
    const obligation = tasks.find(task=>task.id.startsWith('obligation-') && task.status!=='done');
    if (obligation) return taskLink(obligation,obligation.title,'Your courses are recorded. Check this additional school requirement.','Review requirement');
    const graduation = find('apply-to-graduate');
    if (!graduation) return reviewRecords();
    const requested = ['done','waiting'].includes(graduation.status);
    return taskLink(graduation, requested?'Check your graduation status':'Request a final degree audit',
      'Your course records cover the plan. Your school confirms GPA, residency and other graduation requirements.',
      requested?'Review graduation task':'See graduation steps','graduation');
  }
  function nextWin(state, draft, extras) {
    const tasks = Journey.tasks(state, draft), p = state.profile || {}, learning = list(state.learning), plan = draft.plan;
    if (!tasks[0].complete) return {id:'goal',title:'Choose where you want to go',detail:'Your course collection stays with you as your goal changes.',label:'Continue setup',href:'portal.html?view=setup'};
    if (draft.targetReviewNeeded) return {id:'goal-fit',title:'Check this degree against your goal',detail:'Your degree, career goal or study format do not currently fit together. Your courses stay saved.',label:'Review my goal',href:'portal.html?view=edit'};
    const unknown = learning.find(record => record.status === 'earned' && !knownCredits(record));
    if (unknown) return {id:'credit-details',title:'Add the credit details for your finished course',detail:unknown.title+' is saved as finished. Its credits are still pending.',label:'Add credit details',href:'courses.html?tab=mine&record='+encodeURIComponent(unknown.id)};
    const ownService = ['active','veteran','reserve'].includes(p.militaryStatus);
    const serviceRecorded = learning.some(record => record.status === 'earned' && /jst|joint.?services|ccaf|air.?university|military/i.test(record.provider || ''));
    const serviceTaskPending = ownService && !serviceRecorded && !['waiting','done'].includes(checklistTask(state,draft,'military-records')?.status);
    if (serviceTaskPending) return {id:'service-records',title:p.militaryRecords === 'ccaf' ? 'Bring in your CCAF transcript' : 'Bring in your service education record',detail:'Start with the original transcript so your training can be evaluated for this degree.',label:'Get my service record',href:'portal.html?view=school&action=military-records#service-records'};
    if (!tasks[1].complete) return {id:'past-courses',title:'Bring your past courses into the plan',detail:'Upload your transcript or spreadsheet, then review your courses together.',label:'Upload my courses',href:'import-courses.html?from=plan',defer:true};
    if (!plan) return {id:'requirements',title:'Build the course plan for your degree',detail:'Your goal and courses are saved. DegreeSteps can research the requirements from the college’s degree link.',label:'Build from my degree link',href:'request-plan.html'};
    if (!plan.validation?.academicCountsValid || list(plan.setupIssues).some(issue => ['invalid_selection','selection_conflict'].includes(issue.code))) return {id:'conflicts',title:'Resolve the course choices that conflict',detail:'Review the affected requirements before adding more courses.',label:'See affected courses',href:'plan.html?task=checks'};
    // The live worksheet carries these placements in input, the full draft also has collectionMatch.
    const placements = list(draft.collectionMatch?.placements ?? draft.input?.plannedLearning);
    const cutoff = draft.program?.pacePolicy?.transferBeforeInitialTerm===true;
    const yourPace = getCourseView?.()?.yourPaceCalendar?.(draft.program);
    const active = placements.filter(placement=>list(plan.rows).some(row=>row.status==='planned' && row.requirementId===placement.requirementId && row.option?.id===placement.optionId));
    const taking = learning.find(record => record.status==='in-progress' && active.some(item=>item.learningId===record.id));
    if (taking) {
      const requirementId=active.find(item=>item.learningId===taking.id).requirementId;
      const outside=(cutoff || yourPace) && list(plan.rows).some(row=>row.requirementId===requirementId && row.option?.provider!=='University');
      return {id:'taking',requirementId,title:(outside?'Update ':'Continue ')+taking.title,
        detail:outside?(yourPace ? (enrolledAtThisSchool(state,draft) ? yourPace.enrolled : yourPace.notice) : transferNotice(draft)):'Mark it finished when you’re done. Your school still decides if it counts.',
        label:'Update my progress',href:'courses.html?tab=mine&record='+encodeURIComponent(taking.id)};
    }
    // Keep a course already underway in view while unrelated past records wait for evaluation.
    // Goal, record-detail and curriculum conflicts still take precedence above.
    const view = getCourseView?.();
    const rows = view?.visibleRows?.(draft) || list(plan.rows);
    if (!rows.length) return reviewRecords();
    if (rows.every(row=>['reported','confirmed'].includes(row.status))) return finalReview(state,draft,rows);
    const planned = rows.filter(row=>row.status==='planned' && row.requirementId && !row.unknownProvenance);
    const proposed = planned.filter(row=>row.option && row.option.provider !== 'University');
    const preapproval = !cutoff && sourcedPreapproval(state,draft,proposed);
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
    const graduateOnly = unmatched.length && isGraduate(draft) && !graduateTransferOpen(plan);
    if (unmatched.length && !graduateOnly) return {id:'evaluation',title:'Find out where your past courses count',detail:unmatched.length+' finished course'+(unmatched.length===1?' needs':'s need')+' a degree-specific evaluation. Unreviewed does not mean rejected.',label:'Prepare evaluation request',href:'portal.html?view=school'};
    const requirements = new Map(list(draft.program?.requirements).map(req=>[req.id,req]));
    const review = view?.reviewMap?.(draft.program);
    const reviewKind = row => view?.reviewKind?.(requirements.get(row.requirementId),row.option,review);
    const needsChoice = row => row.selectionRequired || row.option?.selectionRequired || requirements.get(row.requirementId)?.selectionRequired || reviewKind(row)==='choose';
    const link = row => ({requirementId:row.requirementId,href:'plan.html?course='+encodeURIComponent(row.requirementId)});
    const outside = proposed.filter(row=>!needsChoice(row) && !/gap|excluded/.test(row.placementReason || ''));
    if (yourPace && outside.length) {
      const enrolled=enrollmentAt(state,draft);
      if (enrolled===null) return enrollmentQuestion(planSchool(draft),yourPace.notice);
      const taskId=enrolled?'outside-course-approval':'check-transfer-deadline';
      const task=checklistTask(state,draft,taskId);
      if (task && task.status!=='done') return {
        id:enrolled?'approval-waiting':'transfer-calendar',taskId,href:'plan.html#sheet-task-panel',
        title:enrolled?'Check whether UMPI will accept new courses':'Check your first YourPace deadline',
        detail:enrolled?yourPace.enrolled:'Look up your first session and mark the deadline task done before choosing an outside course.',
        label:enrolled?'Review approval steps':'Open deadline task'
      };
      if (!task) return {id:'transfer-calendar',title:'Check your YourPace deadlines',detail:enrolled?yourPace.enrolled:yourPace.notice,href:yourPace.href,label:'See session dates'};
    }
    if (cutoff && outside.length) {
      const enrolled=enrollmentAt(state,draft);
      if (enrolled===null) return enrollmentQuestion(planSchool(draft),transferNotice(draft));
      if (enrolled) return {
        id:'transfer-cutoff',taskId:'current-degree-audit',href:'plan.html#sheet-task-panel',
        title:'Check your degree audit',
        detail:'Transfer credit closes when your first term begins. Use your school’s audit to see which courses remain.',
        label:'Review audit steps'
      };
    }
    const FirstCourse = (typeof module === 'object' && module.exports) ? require('./plan-first-course.js') : (typeof DegreePlanFirstCourse !== 'undefined' ? DegreePlanFirstCourse : null);
    const documented = FirstCourse
      ? outside.find(row => FirstCourse.documented({...row, status:'planned'}))
      : outside.find(row=>row.option.evidence==='published' && !row.option.preapprovalRequired && !['confirm','conditional'].includes(reviewKind(row)));
    // A completed reminder is not proof of an award or permission to buy.
    if (documented && yourPace) return {
      id:'first-course',...link(documented),title:'Review '+documented.option.title,
      detail:documented.option.provider+' · '+(enrolledAtThisSchool(state,draft)?'Use UMPI’s written evaluation before registering.':'Check that your official record can arrive on time.'),
      label:'View this course'
    };
    if (documented) return {id:'first-course',...link(documented),title:'Start '+documented.option.title,detail:documented.option.provider+' · '+(cutoff?transferNotice(draft):'See how this course fits your degree.'),label:'View this course'};
    if (outside.length) {
      const row=outside[0];
      return {id:'first-course',...link(row),title:'Review '+row.option.title,detail:row.option.provider+' · DegreeSteps still needs to resolve the transfer conditions. Review them before paying.',label:'View course options'};
    }
    const university = planned.find(row=>row.option?.provider==='University' && row.option.evidence==='published' && row.option.title && !needsChoice(row) && !requirements.get(row.requirementId)?.researchGap);
    if (university) return {id:'school',...link(university),title:'Review '+university.option.title,detail:graduateOnly?'This graduate plan doesn’t count your undergraduate courses. Check the program requirements.':'Check prerequisites and course dates with '+(planSchool(draft)||'your school')+'.',label:'View this course'};
    const open = planned.find(needsChoice) || planned[0];
    if (!open) return reviewRecords();
    return {id:'requirement-review',...link(open),title:'Review '+(open.title||'this requirement'),detail:'This requirement still needs a course. Check the options before you enroll.',label:'View requirement'};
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
    return '<details class="plan-tasks"><summary>My tasks <span>'+done+' of '+total+' done</span></summary>'+
      '<div class="plan-return" role="group" aria-label="Your checklist">'+
      '<button type="button" class="plan-return-all" data-plan-task="" aria-controls="sheet-task-panel">All tasks</button>'+
      shortcuts+'<button type="button" class="plan-return-save" data-open-plan-save>Save my progress</button></div></details>';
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
  return Object.freeze({update,nextWin,answerEnrollment,enrollmentAt,canEditEnrollment,returnActionsHTML});
}));
