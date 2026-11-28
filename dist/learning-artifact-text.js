/* Complete, deterministic text for saved learning artifacts. No DOM or network. */
(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DegreeLearningArtifactText=api;}(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const MAX_CHARACTERS=100000,MAX_INPUT_CHARACTERS=500000,MAX_ITEMS=100;
  const tooLarge=()=>Error('This result is too large to export completely. Download the project backup (JSON) to keep every part.');
  const normalize=value=>value.normalize('NFC');
  const escaped=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  function composeLearningArtifactText(artifact={}){
    if(!artifact||typeof artifact!=='object'||Array.isArray(artifact))throw Error('Open a saved learning result before exporting it.');
    let inputCharacters=0;
    function text(value){if(value===undefined||value===null)return'';if(typeof value!=='string')throw Error('This saved result has unreadable text. Download its project backup (JSON) instead.');inputCharacters+=value.length;if(value.length>MAX_CHARACTERS||inputCharacters>MAX_INPUT_CHARACTERS)throw tooLarge();return value;}
    function rows(value){if(value===undefined||value===null)return[];if(!Array.isArray(value)||value.length>MAX_ITEMS)throw Error('This saved result has too many or unreadable items to export completely. Download the project backup (JSON).');return value;}
    const body=text(artifact.content),quiz=rows(artifact.quiz),cards=rows(artifact.flashcards),slides=rows(artifact.slides);
    // Existing paper/draft text is never rewritten by the serializer.
    if(!quiz.length&&!cards.length&&!slides.length)return body;
    const normalBody=normalize(body),sections=[];
    const reviewIndices=new Set(Array.isArray(artifact.quizReview?.issues)?artifact.quizReview.issues.filter(issue=>Number.isInteger(issue?.quizIndex)&&issue.quizIndex>=0&&issue.quizIndex<quiz.length).map(issue=>issue.quizIndex):[]);
    const reviewWarning=reviewIndices.size?'Practice question'+(reviewIndices.size===1?' ':'s ')+[...reviewIndices].sort((a,b)=>a-b).map(index=>index+1).join(', ')+(reviewIndices.size===1?' needs':' need')+' review: more than one choice may be correct. Automatic grading is paused for these questions. Any answer labels for them in the saved text are proposals, not verified correct answers.':'';
    const questionRows=quiz.map((row,index)=>{
      if(!row||typeof row!=='object')throw Error('A saved quiz question could not be exported completely.');
      const question=text(row.question),choices=rows(row.choices).map(text),explanation=text(row.explanation);
      if(choices.length>26)throw Error('A saved quiz has too many choices to export completely. Download its project backup (JSON).');
      const validAnswer=Number.isInteger(row.answerIndex)&&row.answerIndex>=0&&row.answerIndex<choices.length;
      const answer=validAnswer?String.fromCharCode(65+row.answerIndex)+'. '+choices[row.answerIndex]:text(row.answer);
      const needsReview=reviewIndices.has(index),lines=[(index+1)+'. '+question,...(needsReview?['   Review needed: this question may have more than one correct answer and is not graded.']:[]),...choices.map((choice,i)=>'   '+String.fromCharCode(65+i)+'. '+choice)];
      if(answer)lines.push('   '+(needsReview?'Saved proposed answer (needs review): ':'Correct answer: ')+answer);if(explanation)lines.push('   '+(needsReview?'Saved explanation (needs review): ':'Explanation: ')+explanation);
      return{question,choices,answer,answerIndex:validAnswer?row.answerIndex:null,explanation,needsReview,text:lines.join('\n')};
    });
    if(questionRows.length){
      const section='## Practice quiz\n\n'+questionRows.map(row=>row.text).join('\n\n');
      const complete=normalBody.includes(normalize(section))||questionRows.every((row,index)=>{
        if(row.needsReview)return false;
        const start=normalBody.indexOf(normalize(row.question));if(!row.question||start<0)return false;
        const next=questionRows[index+1]?.question,end=next?normalBody.indexOf(normalize(next),start+normalize(row.question).length):-1;
        const part=normalBody.slice(start,end>start?end:undefined);
        if(!row.choices.every(choice=>part.includes(normalize(choice)))||row.explanation&&!part.includes(normalize(row.explanation))||!row.answer)return false;
        const answers=[normalize(row.answer),...(row.answerIndex===null?[]:[normalize(row.choices[row.answerIndex])])];
        // Labels may vary in case. Code, notation and answer text may not.
        for(const marker of part.matchAll(/(?:correct(?: answer| choice)?|answer)\s*[:=—-]\s*/gi)){
          const tail=part.slice(marker.index+marker[0].length).replace(/^\(\s*/,'');
          if(answers.some(answer=>answer&&tail.startsWith(answer)&&(!tail[answer.length]||/[\s.,;!?)\]]/.test(tail[answer.length]))))return true;
        }
        return false;
      });
      if(!complete)sections.push(section);
    }
    const cardRows=cards.map((row,index)=>{if(!row||typeof row!=='object')throw Error('A saved flashcard could not be exported completely.');const front=text(row.front),back=text(row.back);return{front,back,text:(index+1)+'. Front: '+front+'\n   Back: '+back};});
    if(cardRows.length){const section='## Flashcards\n\n'+cardRows.map(row=>row.text).join('\n\n');if(!normalBody.includes(normalize(section))&&!cardRows.every(row=>row.front&&row.back&&new RegExp('(?:[Ff]ront|[Qq]uestion|[Qq])\\s*:\\s*'+escaped(normalize(row.front))+'\\s+(?:[Bb]ack|[Aa]nswer|[Aa])\\s*:\\s*'+escaped(normalize(row.back))).test(normalBody)))sections.push(section);}
    const slideRows=slides.map((row,index)=>{if(!row||typeof row!=='object')throw Error('A saved slide could not be exported completely.');const title=text(row.title),bullets=rows(row.bullets).map(text),notes=text(row.speakerNotes);return{title,bullets,notes,text:'### Slide '+(index+1)+': '+title+'\n\n'+bullets.map(bullet=>'- '+bullet).join('\n')+(notes?'\n\nSpeaker notes: '+notes:'')};});
    if(slideRows.length){
      const section='## Presentation\n\n'+slideRows.map(row=>row.text).join('\n\n');
      const complete=normalBody.includes(normalize(section))||slideRows.every((row,index)=>{const start=normalBody.indexOf(normalize(row.title));if(!row.title||start<0)return false;const next=slideRows[index+1]?.title,end=next?normalBody.indexOf(normalize(next),start+normalize(row.title).length):-1,part=normalBody.slice(start,end>start?end:undefined);return row.bullets.every(bullet=>part.includes(normalize(bullet)))&&(!row.notes||new RegExp('[Ss]peaker [Nn]otes\\s*:\\s*'+escaped(normalize(row.notes))).test(part));});
      if(!complete)sections.push(section);
    }
    let output=reviewWarning&&!body.startsWith(reviewWarning)?reviewWarning+(body?'\n\n'+body:''):body;
    if(output.length>MAX_CHARACTERS)throw tooLarge();
    for(const section of sections){const gap=!output||output.endsWith('\n\n')?'':output.endsWith('\n')?'\n':'\n\n';if(output.length+gap.length+section.length>MAX_CHARACTERS)throw tooLarge();output+=gap+section;}
    return output;
  }
  return Object.freeze({maxCharacters:MAX_CHARACTERS,composeLearningArtifactText});
}));
