/** Diagnostic scoring, study-plan generation and practice-exam scoring for CLEP prep. */
const list=value=>Array.isArray(value)?value:[];
const TOPICS=['conventions','revision','sources','rhetoric'];

export const CLEP_PREP_TOPICS=Object.freeze({
  conventions:{id:'conventions',title:'Conventions of Standard Written English',weight:10},
  revision:{id:'revision',title:'Revision Skills, Including Sentence-Level Skills',weight:40},
  sources:{id:'sources',title:'Ability to Use Source Materials',weight:25},
  rhetoric:{id:'rhetoric',title:'Rhetorical Analysis',weight:25}
});

function topicScore(questions,answers){
  const byTopic=Object.fromEntries(TOPICS.map(id=>[id,{correct:0,total:0}]));
  let correct=0;
  for(const question of list(questions)){
    const topic=TOPICS.includes(question.topic)?question.topic:null;
    if(!topic)continue;
    byTopic[topic].total+=1;
    if(answers?.[question.id]===question.answer){byTopic[topic].correct+=1;correct+=1;}
  }
  const topics=TOPICS.map(id=>{
    const row=byTopic[id],percent=row.total?Math.round(row.correct/row.total*100):0;
    return{id,title:CLEP_PREP_TOPICS[id].title,correct:row.correct,total:row.total,percent,weak:row.total>0&&percent<70};
  });
  const total=list(questions).length,percent=total?Math.round(correct/total*100):0;
  return{correct,total,percent,topics};
}

export function scoreDiagnostic(course,answers){
  const scored=topicScore(course?.diagnostic,answers);
  return{...scored,studyPlan:buildStudyPlan(course,scored)};
}

export function buildStudyPlan(course,scored){
  const weak=list(scored?.topics).filter(topic=>topic.weak);
  const lessons=list(course?.lessons);
  const ordered=(weak.length?weak:list(scored?.topics).slice().sort((a,b)=>a.percent-b.percent||b.total-a.total)).map(topic=>{
    const lesson=lessons.find(item=>item.topic===topic.id);
    return{topic:topic.id,title:topic.title,percent:topic.percent,lessonId:lesson?.id||null,lessonTitle:lesson?.title||topic.title,reason:topic.weak?'Below 70% on the diagnostic. Review this lesson before a timed practice exam.':'This is the lowest remaining topic. A short review will keep the score even.'};
  });
  return{
    headline:weak.length?weak.length+' topic'+(weak.length===1?' needs':'s need')+' focused review.':'No topic fell below 70%. Use a timed practice exam to confirm readiness.',
    weakTopics:weak.map(topic=>topic.id),
    steps:ordered
  };
}

export function scorePracticeExam(course,answers,{elapsedSeconds=0}={}){
  const exam=course?.practiceExam||{};
  const scored=topicScore(exam.questions,answers);
  const timedOut=Number.isFinite(exam.minutes)&&elapsedSeconds>exam.minutes*60;
  const ready=scored.percent>=70&&scored.topics.every(topic=>topic.total===0||topic.percent>=60);
  return{
    ...scored,
    minutes:exam.minutes,
    questionCount:list(exam.questions).length,
    elapsedSeconds:Math.max(0,Math.floor(elapsedSeconds)||0),
    timedOut,
    qualifyingReady:ready,
    readinessNote:ready
      ?'Practice accuracy is at least 70% overall and at least 60% in every topic. This is a study signal, not an official CLEP score. College Board reports official scores on a 20–80 scale.'
      :'Practice accuracy is below the study-readiness line of 70% overall or 60% in a topic. Review the weak areas, then try another timed set. This is not an official CLEP score.'
  };
}

export function explainPracticeExam(course,answers){
  return list(course?.practiceExam?.questions).map(question=>({
    id:question.id,topic:question.topic,prompt:question.prompt,choices:question.choices,
    answer:question.answer,selected:answers?.[question.id]??null,
    correct:answers?.[question.id]===question.answer,explanation:question.explanation
  }));
}
