// School-wide steps a student must take before an outside course counts, recorded once per school
// with the exact catalog wording. Each becomes a non-blocking student task on every matching plan;
// it never awards credit and never stands in for the school's written evaluation.
const list=value=>Array.isArray(value)?value:[];
const clone=value=>JSON.parse(JSON.stringify(value));

export const LIBERTY_POLICY_SOURCE=Object.freeze({
  id:'liberty-undergraduate-catalog-policies-2026-12-01',
  title:'Liberty 2026–2027 Undergraduate Catalog (current revision): online and resident academic policies',
  url:'https://catalog.liberty.edu/pdf/LibertyUniversity2026-2027UndergraduateCatalog.pdf#pages=29-56&columns=2',
  kind:'university',
  roles:['policy'],
  checked:'2026-12-01',
  capture:'content/source-captures/bda2fa4ed237b6d8.txt',
  captureSha256:'bda2fa4ed237b6d8052e6e688acdcf4f35d969dc9d63d030673a64227bd3d26d',
  documentSha256:'b3859f81ae720d5ceee74e7b9e8b189c814a9de011f08e556ffd3b1e578f4aae',
  sourcePages:'29-56',
  scope:'Academic Information and Policies for the online program (pages 29–41) and the resident program (pages 42–56) in the current catalog build, re-checked 2026-12-01.'
});
export const STRAYER_CONFERRAL_SOURCE=Object.freeze({
  id:'strayer-degree-conferral-requirements-2026-11-23',
  title:'Strayer University catalog — graduation, degree conferral and commencement',
  url:'https://coursecatalog.strayer.edu/graduation-degree-conferral-and-commencement',
  kind:'university',
  checked:'2026-11-23',
  capture:'content/source-captures/d70243623ec81146.txt'
});

export const SCHOOL_STUDENT_TASKS=Object.freeze([
  {
    id:'liberty-future-course-request',
    school:'Liberty University',
    levels:['associate','bachelor'],
    source:LIBERTY_POLICY_SOURCE,
    quote:'Prior to registering for any course at another institution, students must submit a Future Course Request to guarantee transferability.',
    message:'Once you are a Liberty student, submit a Future Course Request before you register for any outside course in this plan. Liberty’s catalog says: “Prior to registering for any course at another institution, students must submit a Future Course Request to guarantee transferability.”'
  },
  {
    id:'strayer-request-to-pursue-courses',
    school:'Strayer University',
    levels:['associate','bachelor'],
    source:STRAYER_CONFERRAL_SOURCE,
    quote:'Students in residence at Strayer who choose to take a course at another institution in order to transfer those credits into their program are required to submit a Request to Pursue Courses at Another Institution form to a dean/coach/advisor prior to enrolling at the outside institution.',
    message:'If you take any outside course in this plan after you enroll at Strayer, first submit Strayer’s “Request to Pursue Courses at Another Institution” form to your dean, coach or advisor. Strayer’s catalog says students in residence “are required to submit a Request to Pursue Courses at Another Institution form to a dean/coach/advisor prior to enrolling at the outside institution.”'
  }
]);

const hasOutsideOption=model=>list(model.requirements).some(row=>list(row.options).some(option=>option.provider&&option.provider!=='University'));

/** Returns {sources, unresolved} with each matching school task added once (by id). The model is not modified. */
export function applySchoolStudentTasks(model,tasks=SCHOOL_STUDENT_TASKS){
  const matching=tasks.filter(task=>task.school===model.school&&task.levels.includes(model.level)&&hasOutsideOption(model));
  if(!matching.length)return {};
  const sources=list(model.sources).map(clone),unresolved=list(model.unresolved).map(clone);
  for(const task of matching){
    if(!sources.some(source=>source.id===task.source.id))sources.push(clone(task.source));
    if(unresolved.some(note=>note&&typeof note==='object'&&note.id===task.id))continue;
    unresolved.push({id:task.id,kind:'school-preapproval',message:task.message,owner:'student',status:'personal-task',sourceIds:[task.source.id],quotes:[{sourceId:task.source.id,text:task.quote}]});
  }
  return {sources,unresolved};
}
