/** Small exact checker for a single explicit linear equation, never a general
 * answer certifier. No evaluation of executable text, model output or sources. */
const VERSION='linear-rational-v1',MAX_INPUT=4000,MAX_EXPRESSION=512,MAX_TOKENS=160,MAX_DEPTH=24,MAX_BITS=256;
const proofs=new WeakMap();
const abs=n=>n<0n?-n:n;
function gcd(a,b){a=abs(a);b=abs(b);while(b){const r=a%b;a=b;b=r;}return a;}
function rational(n,d=1n){if(d===0n)throw Error('Division by zero.');if(d<0n){n=-n;d=-d;}const g=gcd(n,d);n/=g;d/=g;if(abs(n).toString(2).length>MAX_BITS||d.toString(2).length>MAX_BITS)throw Error('Calculation too large.');return{n,d};}
const zero=()=>rational(0n),one=()=>rational(1n);
const add=(a,b)=>rational(a.n*b.d+b.n*a.d,a.d*b.d);
const neg=a=>rational(-a.n,a.d);
const sub=(a,b)=>add(a,neg(b));
const mul=(a,b)=>rational(a.n*b.n,a.d*b.d);
const div=(a,b)=>rational(a.n*b.d,a.d*b.n);
const same=(a,b)=>a.n===b.n&&a.d===b.d;
const display=a=>a.d===1n?String(a.n):a.n+'/'+a.d;
function decimal(value){
  if(typeof value!=='string'||!/^\d*(?:\.\d+)?$/.test(value)||!/[0-9]/.test(value)||value.replace('.','').length>24)throw Error('Unsupported number.');
  const [whole='',fraction='']=value.split('.');if(fraction.length>12)throw Error('Unsupported precision.');return rational(BigInt((whole||'0')+fraction),10n**BigInt(fraction.length));
}
function tokens(text){
  if(!text||text.length>MAX_EXPRESSION)throw Error('Unsupported expression.');
  const out=[];let i=0;
  while(i<text.length){const c=text[i];if(/\s/.test(c)){i++;continue;}if(/[0-9.]/.test(c)){const m=text.slice(i).match(/^(?:\d+(?:\.\d+)?|\.\d+)/);if(!m)throw Error('Unsupported number.');out.push({kind:'number',value:decimal(m[0])});i+=m[0].length;}else if(c==='x'){out.push({kind:'x'});i++;}else if('+-*/()'.includes(c)){out.push({kind:c});i++;}else throw Error('Unsupported notation.');if(out.length>MAX_TOKENS)throw Error('Expression too complex.');}
  return out;
}
function parse(text){
  const source=tokens(text);let index=0;
  const node=(op,left,right)=>({op,left,right});
  function primary(depth){if(depth>MAX_DEPTH)throw Error('Expression too deep.');const token=source[index++];if(!token)throw Error('Incomplete expression.');if(token.kind==='number')return{op:'number',value:token.value};if(token.kind==='x')return{op:'x'};if(token.kind==='('){const result=expression(depth+1);if(source[index++]?.kind!==')')throw Error('Unbalanced expression.');return result;}throw Error('Unsupported expression.');}
  function unary(depth){if(depth>MAX_DEPTH)throw Error('Expression too deep.');const kind=source[index]?.kind;if(kind==='+'||kind==='-'){index++;const value=unary(depth+1);return kind==='-'?node('neg',value):value;}return primary(depth);}
  function term(depth){let value=unary(depth);while(index<source.length){const kind=source[index]?.kind;if(kind==='*'||kind==='/'){index++;value=node(kind,value,unary(depth));}else if(kind==='x'||kind==='('){value=node('*',value,unary(depth));}else break;}return value;}
  function expression(depth){let value=term(depth);while(source[index]?.kind==='+'||source[index]?.kind==='-'){const op=source[index++].kind;value=node(op,value,term(depth));}return value;}
  const ast=expression(0);if(index!==source.length)throw Error('Unsupported adjacent terms.');return ast;
}
function linear(ast,depth=0){
  if(depth>MAX_TOKENS)throw Error('Expression too deep.');
  if(ast.op==='number')return{a:zero(),b:ast.value};if(ast.op==='x')return{a:one(),b:zero()};
  const l=linear(ast.left,depth+1);if(ast.op==='neg')return{a:neg(l.a),b:neg(l.b)};const r=linear(ast.right,depth+1);
  if(ast.op==='+')return{a:add(l.a,r.a),b:add(l.b,r.b)};if(ast.op==='-')return{a:sub(l.a,r.a),b:sub(l.b,r.b)};
  if(ast.op==='*'){if(l.a.n!==0n&&r.a.n!==0n)throw Error('Nonlinear expression.');return{a:add(mul(l.a,r.b),mul(r.a,l.b)),b:mul(l.b,r.b)};}
  if(ast.op==='/'){if(r.a.n!==0n)throw Error('Variable denominator.');return{a:div(l.a,r.b),b:div(l.b,r.b)};}throw Error('Unsupported expression.');
}
// Separate numeric traversal substitutes the result into the original ASTs,
// rather than checking only the rearranged coefficients.
function substitute(ast,x,depth=0){
  if(depth>MAX_TOKENS)throw Error('Expression too deep.');if(ast.op==='number')return ast.value;if(ast.op==='x')return x;
  const l=substitute(ast.left,x,depth+1);if(ast.op==='neg')return neg(l);const r=substitute(ast.right,x,depth+1);
  return ast.op==='+'?add(l,r):ast.op==='-'?sub(l,r):ast.op==='*'?mul(l,r):div(l,r);
}
function normalized(text){return text.replace(/−/g,'-').replace(/×/g,'*').replace(/÷/g,'/').replace(/X/g,'x');}
const INSTRUCTION_WORDS=new Set('show the main solution steps and check your answer in original equation explain calculation work method how you got it by substitution verify result solve for x please simplify give an exact fraction use fractions decimals briefly clearly then'.split(' '));
function equationFrom(text){
  if(typeof text!=='string'||!text.trim()||text.length>MAX_INPUT||/https?:|[<>!]=|==|\b(?:medical|medicine|dose|dosage|clinical|patient|current|latest|research|sources?|citations?)\b/i.test(text))return null;
  text=normalized(text.trim());if((text.match(/=/g)||[]).length!==1)return null;
  const equal=text.indexOf('=');let end=text.length;
  for(let i=equal+1;i<text.length;i++)if(/[!?;\n]/.test(text[i])||text[i]==='.'&&!/[0-9]/.test(text[i+1]||'')){end=i;break;}
  let statement=text.slice(0,end).trim(),rest=text.slice(end).replace(/^[\s.!?;]+/,'');
  const instruction=/\s*(?:,\s*)?(?:(?:and|then)\s+)?(?:show|explain|check|verify)\b/i.exec(statement.slice(equal+1));
  if(instruction){const cut=equal+1+instruction.index;rest=statement.slice(cut)+' '+rest;statement=statement.slice(0,cut).trim();}
  if(rest&&(rest.toLowerCase().match(/[a-z]+/g)||[]).some(word=>!INSTRUCTION_WORDS.has(word)))return null;
  statement=statement.replace(/^(?:question|problem|task)\s*:\s*/i,'').replace(/^(?:please\s+)?(?:can you\s+)?solve(?:\s+(?:the|this))?(?:\s+(?:linear\s+)?equation)?(?:\s+for\s+x)?\s*[:,]?\s*/i,'').replace(/^(?:(?:find|determine|calculate)\s+(?:the\s+value\s+of\s+)?x\s+(?:in|for|from|if)|what\s+is\s+x\s+if)\s*:?\s*/i,'');
  // Unknown function names, additional variables, powers and units remain in
  // the expression and are rejected; never extract an apparently linear suffix.
  if(!statement||statement.length>MAX_EXPRESSION||!/^[0-9x\s.+*/()=-]+$/.test(statement))return null;
  const parts=statement.split('=');return parts.length===2&&parts.every(x=>x.trim())?{equation:statement.replace(/\s+/g,' ').trim(),left:parts[0].trim(),right:parts[1].trim()}:null;
}
function signedTerm(a){if(a.n===0n)return'0';if(a.n===a.d)return'x';if(a.n===-a.d)return'-x';return(a.d===1n?display(a):'('+display(a)+')')+'x';}
function polynomial({a,b}){if(a.n===0n)return display(b);const x=signedTerm(a);return b.n===0n?x:x+(b.n<0n?' - ':' + ')+display(rational(abs(b.n),b.d));}

// Reuse the same bounded exact parser for narrowly scoped practice-choice
// checks. This fingerprint attests mathematical equivalence, not answer form.
function constantForm(ast){return ast.op==='number'||ast.op==='neg'&&constantForm(ast.left)||ast.op==='/'&&constantForm(ast.left)&&constantForm(ast.right);}
function variableForm(ast){return ast.op==='x'||ast.op==='neg'&&variableForm(ast.left)||ast.op==='*'&&(constantForm(ast.left)&&ast.right.op==='x'||ast.left.op==='x'&&constantForm(ast.right))||ast.op==='/'&&ast.left.op==='x'&&constantForm(ast.right);}
function signedNumber(ast){return ast.op==='number'?ast.value:ast.op==='neg'&&ast.left.op==='number'?neg(ast.left.value):null;}
function simpleConstant(ast){
  if(signedNumber(ast))return true;const outerNegative=ast.op==='neg',fraction=outerNegative?ast.left:ast;if(fraction.op!=='/')return false;
  const numerator=signedNumber(fraction.left),denominator=signedNumber(fraction.right);return Boolean(numerator&&denominator&&numerator.d===1n&&denominator.d===1n&&denominator.n>1n&&(!outerNegative||numerator.n>0n)&&gcd(abs(numerator.n),denominator.n)===1n);
}
function simpleVariable(ast){
  if(ast.op==='x'||ast.op==='neg'&&ast.left.op==='x')return true;
  if(ast.op==='*'){const coefficient=ast.right.op==='x'&&simpleConstant(ast.left)?linear(ast.left).b:ast.left.op==='x'&&simpleConstant(ast.right)?linear(ast.right).b:null;return Boolean(coefficient&&coefficient.n!==0n&&abs(coefficient.n)!==coefficient.d);}
  if(ast.op==='/'){const denominator=signedNumber(ast.right);return ast.left.op==='x'&&Boolean(denominator&&denominator.d===1n&&denominator.n>1n);}return false;
}
function simpleAnswerForm(ast){if(simpleConstant(ast)||simpleVariable(ast))return true;if(ast.op!=='+'&&ast.op!=='-')return false;return simpleVariable(ast.left)&&simpleConstant(ast.right)&&linear(ast.right).b.n!==0n||simpleConstant(ast.left)&&linear(ast.left).b.n!==0n&&simpleVariable(ast.right);}
export function getLearningExpression(value){
  try{
    if(typeof value!=='string'||!value.trim()||value.length>MAX_EXPRESSION)return null;const ast=parse(normalized(value.trim())),terms=linear(ast),canonicalForm=constantForm(ast)?'constant':variableForm(ast)||(ast.op==='+'||ast.op==='-')&&(variableForm(ast.left)&&constantForm(ast.right)||constantForm(ast.left)&&variableForm(ast.right))?'expanded-linear':'other-linear';
    return Object.freeze({version:'exact-linear-expression-v1',coefficient:display(terms.a),constant:display(terms.b),canonical:polynomial(terms),form:canonicalForm,simpleForm:Boolean(simpleAnswerForm(ast)),isConstant:terms.a.n===0n});
  }catch{return null;}
}

export function getLearningCalculation({project={},message=''}={}){
  try{
    const ownAttempt=typeof message==='string'&&/^\s*(?:i\s+(?:got|think)|my\s+(?:answer|solution)\s+is)\s+x\s*=\s*[+−-]?(?:\d+(?:\.\d+)?|\.\d+)(?:\s*\/\s*\d+)?\s*[,.;]?\s*(?:(?:am i|is (?:this|that|it))\s+(?:right|correct)\??)?\s*$/i.test(message);
    const newer=typeof message==='string'&&message.includes('=')&&!ownAttempt;const source=newer?message:project.prompt;
    const item=equationFrom(source);if(!item)return null;
    const leftAST=parse(item.left),rightAST=parse(item.right),left=linear(leftAST),right=linear(rightAST),coefficient=sub(left.a,right.a),constant=sub(right.b,left.b);
    if(coefficient.n===0n)return null;const solution=div(constant,coefficient),leftValue=substitute(leftAST,solution),rightValue=substitute(rightAST,solution);if(!same(leftValue,rightValue))return null;
    const steps=Object.freeze(['Expand and combine like terms: '+polynomial(left)+' = '+polynomial(right)+'.','Collect the variable and constant terms: '+signedTerm(coefficient)+' = '+display(constant)+'.','Divide by '+display(coefficient)+': x = '+display(solution)+'.','Substitute x = '+display(solution)+' in the original equation: left side = '+display(leftValue)+'; right side = '+display(rightValue)+'.']);
    const receipt=Object.freeze({version:VERSION,scope:'single-explicit-linear-equation',equation:item.equation,variable:'x',solution:display(solution),leftValue:display(leftValue),rightValue:display(rightValue),steps,inputSource:newer?'followup':'prompt'});
    proofs.set(receipt,{solution,leftValue,rightValue});return receipt;
  }catch{return null;}
}

const NUMBER='[+-]?\\s*(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:\\s*\\/\\s*[+-]?\\s*(?:\\d+(?:\\.\\d+)?|\\.\\d+))?';
function readClaim(value){try{const raw=value.replace(/\s/g,'');const [n,d]=raw.split('/');const sign=n.startsWith('-')?-1n:1n,a=decimal(n.replace(/^[+-]/,''));const numerator=rational(sign*a.n,a.d);if(!d)return numerator;const ds=d.startsWith('-')?-1n:1n,b=decimal(d.replace(/^[+-]/,''));return div(numerator,rational(ds*b.n,b.d));}catch{return null;}}
function plainLine(line){return normalized(line.replace(/\s+/g,' ').trim().slice(0,1500)).replace(/^#{1,6}\s*/,'').replace(/\*\*|__/g,'').replace(/\\(?:d?frac)\s*\{\s*([+-]?[\d.]+)\s*\}\s*\{\s*([+-]?[\d.]+)\s*\}/g,'$1/$2').replace(/\\[()[\]]|\$/g,'').trim();}
function exactAnswer(line){
  if(/^\s*[>"“‘]/.test(line))return null;line=plainLine(line);if(/^(?:your|student|a common|incorrect|wrong|not|suppose|if|for example)\b/i.test(line))return null;
  const patterns=[new RegExp('^(?:(?:the\\s+)?(?:(?:correct(?:ed)?|final)\\s+){0,2}(?:answer|solution|result)(?:\\s+is)?\\s*[:=]?\\s*)(?:x\\s*(?:=|is|equals)\\s*)?('+NUMBER+')(?!\\d|\\.\\d|/)','i'),new RegExp('^(?:therefore[,;:]?\\s*)?x\\s*(?:=|is|equals)\\s*('+NUMBER+')(?!\\d|\\.\\d|/)','i')];
  for(const pattern of patterns){const match=pattern.exec(line);if(!match)continue;const suffix=line.slice(match[0].length),near=suffix.slice(0,35),approximate=!match[1].includes('/')&&(match[1].includes('.')||/\brounded\b/i.test(near))&&/\b(?:about|approximately|approx|roughly|rounded)\b|≈/i.test(near);if(/^\s*(?:[+*/−-]|\\(?:cdot|times))/.test(suffix)||/^\s*(?:is\s+)?(?:not (?:correct|the (?:answer|solution))|wrong|incorrect)\b/i.test(suffix)||approximate)return null;const value=readClaim(match[1]);if(value)return{value,claim:match[0].trim()};}return null;
}
function lessonLines(value){
  if(typeof value!=='string')return[];const result=[];let code=false;
  for(const raw of value.slice(0,48000).split(/\r?\n/)){if(/^\s*```/.test(raw)){code=!code;continue;}if(code)continue;const line=plainLine(raw);if(/^(?:(?:new|extra|optional|additional|your)\s+)?(?:practice|try it|try this|exercise|challenge|common mistakes|student(?:'s)? (?:attempt|example))\b/i.test(line))break;if(raw.trim())result.push(raw);if(result.length>=160)break;}return result;
}
function practiceClaims(value,field,addIssue){
  // A separate practice equation must use its own proof, never the main
  // answer. This intentionally covers only short, explicitly labeled Solve
  // blocks. Ambiguous exercises, student mistakes and unsupported notation
  // remain outside this small checker; absence of a conflict is no certificate.
  if(typeof value!=='string')return;
  const lines=value.slice(0,48000).split(/\r?\n/).slice(0,240),label=/^(?:(?:new|extra|optional|additional)\s+)?practice(?:\s+(?:problem|question|exercise))?\s*:\s*(.*)$/i;
  let code=false,blocks=0;
  for(let index=0;index<lines.length&&blocks<4;index++){
    const raw=lines[index];if(/^\s*```/.test(raw)){code=!code;continue;}if(code||/^\s*[>"“‘]/.test(raw))continue;
    const match=label.exec(plainLine(raw));if(!match)continue;blocks++;
    const pieces=[match[1]];let quoted=false;
    for(let next=index+1;next<lines.length&&next<=index+8;next++){
      const line=lines[next];if(!line.trim()||/^\s*(?:```|#{1,6}\s)/.test(line)||label.test(plainLine(line)))break;
      if(/^\s*[>"“‘]/.test(line)){quoted=true;break;}pieces.push(plainLine(line));
    }
    const section=pieces.join('\n').trim();
    if(quoted||section.length>4000||/\b(?:wrong|incorrect|mistakes?|errors?|student|suppose|if|false|not correct)\b|\byour (?:answer|solution|attempt)\b|\bnot (?:the )?(?:answer|solution|result)\b/i.test(section))continue;
    const instruction=/^(?:please\s+)?solve(?:\s+(?:the|this))?(?:\s+(?:linear\s+)?equation)?\s*[:,]?\s*/i.exec(section);if(!instruction)continue;
    // Parse the entire leading equation statement. Never extract a supported
    // looking prefix before a power, another variable or LaTeX suffix.
    const afterInstruction=section.slice(instruction[0].length),delimiter=/[;\n]|\.(?!\d)(?=\s|$|\()/.exec(afterInstruction),end=delimiter?delimiter.index:afterInstruction.length;
    const equation=afterInstruction.slice(0,end).trim();if(!/^[0-9xX\s.+*/()=−×÷-]+$/.test(equation)||/\.(?!\d)/.test(equation))continue;
    const practice=getLearningCalculation({project:{prompt:equation}}),proof=proofs.get(practice);if(!proof)continue;
    const rest=delimiter?afterInstruction.slice(end+delimiter[0].length):'';
    if(/["“”`]|(?:^|[\s([{])['‘]/.test(rest))continue;
    // A second problem or derivation is ambiguous here. Only explicit numeric
    // answer claims may contain another equals sign in this narrow block.
    if(/\b(?:solve|and|or)\b[^\n.;]{0,100}=/i.test(rest)||rest.replace(new RegExp('\\bx\\s*=\\s*'+NUMBER,'gi'),'').includes('='))continue;
    const answerPattern=new RegExp('\\b(?:(?:correct(?:ed)?|final)\\s+){0,2}(?:answer|solution|result)(?:\\s+is)?\\s*[:=]?\\s*(?:x\\s*(?:=|is|equals)\\s*)?('+NUMBER+')(?!\\d|\\.\\d|/)','gi');
    for(const claim of rest.matchAll(answerPattern)){
      const near=rest.slice(Math.max(0,claim.index-20),claim.index+claim[0].length+25);if(/\b(?:about|approximately|approx|roughly|rounded)\b|≈/i.test(near))continue;
      const suffix=rest.slice(claim.index+claim[0].length);if(practiceClaimContinues(suffix))continue;
      const stated=readClaim(claim[1]);if(stated&&!same(stated,proof.solution))addIssue(field+'.practice',claim[0],'x = '+practice.solution,'For the separate practice equation '+practice.equation+', exact arithmetic gives x = '+practice.solution+'; the stated practice answer disagrees.');
    }
    const checkPattern=new RegExp('\\bboth sides (?:are|equal|evaluate to|give)\\s*('+NUMBER+')(?!\\d|\\.\\d|/)','gi');
    for(const claim of rest.matchAll(checkPattern)){
      const near=rest.slice(Math.max(0,claim.index-20),claim.index+claim[0].length+25);if(/\b(?:about|approximately|approx|roughly|rounded)\b|≈/i.test(near))continue;
      const suffix=rest.slice(claim.index+claim[0].length);if(practiceClaimContinues(suffix))continue;
      const stated=readClaim(claim[1]);if(stated&&!same(stated,proof.leftValue))addIssue(field+'.practice',claim[0],practice.leftValue,'For the separate practice equation '+practice.equation+', substituting x = '+practice.solution+' gives '+practice.leftValue+' on each original side; the stated practice check disagrees.');
    }
  }
}
function practiceClaimContinues(suffix){
  // Unsupported answer expressions are not numeric claims. For example,
  // reading only the 7 in `7 - 1` would reject a correct equivalent answer.
  // Require a complete literal at its statement boundary, rather than trying
  // to enumerate every symbolic or word-based continuation of an expression.
  return !/^\s*(?:$|[;)}\]]|[.,](?![\d.]))/.test(suffix);
}
export function findLearningCalculationConflicts({artifact={},calculation}={}){
  const proof=proofs.get(calculation);if(!proof)return[];const issues=[],seen=new Set();let statedAnswers=0;
  const addIssue=(field,claim,expected,message)=>{const key=field+'|'+claim+'|'+expected;if(!seen.has(key)&&issues.length<6){seen.add(key);issues.push({field,claim,expected,message});}};
  for(const field of['summary','content']){
    const lines=lessonLines(artifact[field]);
    for(let index=0;index<lines.length;index++){
      const line=lines[index],plain=plainLine(line),terminal=/^(?:the\s+)?(?:(?:correct(?:ed)?|final)\s+){0,2}(?:answer|solution|result)\b/i.test(plain);
      if(index<4||terminal){for(const part of line.split(/;\s*/).slice(0,4)){const claim=exactAnswer(part);if(claim){statedAnswers++;if(!same(claim.value,proof.solution))addIssue(field,claim.claim,'x = '+calculation.solution,'The '+field+' claims '+claim.claim+', but exact substitution gives x = '+calculation.solution+'.');}}}
      if(/^\s*[>"“‘]/.test(line)||/\b(?:your|student|incorrect|wrong|not|if|suppose|example|practice)\b/i.test(plain))continue;
      const checkPattern=new RegExp('\\bboth sides (?:are|equal|evaluate to|give)\\s*('+NUMBER+')(?!\\d|\\.\\d|/)','gi');
      for(const match of plain.matchAll(checkPattern)){if(/\b(?:about|approximately|approx|roughly|rounded)\b|≈/i.test(plain.slice(Math.max(0,match.index-15),match.index+match[0].length+20)))continue;const value=readClaim(match[1]);if(value&&!same(value,proof.leftValue))addIssue(field,match[0],calculation.leftValue,'The '+field+' says '+match[0]+', but substituting x = '+calculation.solution+' gives '+calculation.leftValue+' on each original side.');}
    }
    practiceClaims(artifact[field],field,addIssue);
  }
  if(!statedAnswers)addIssue('content','No checkable exact solution stated','x = '+calculation.solution,'The response does not state a checkable exact solution for the supported equation. Supply x = '+calculation.solution+' and the original-side substitution check.');
  return issues;
}

export function createLearningCalculationFallback({calculation,action='study'}={}){
  if(!proofs.has(calculation)||action!=='study')throw new TypeError('A supported checked study calculation is required.');
  return{summary:'Checked solution: x = '+calculation.solution+'. Exact substitution gives '+calculation.leftValue+' on both original sides.',content:'Answer: x = '+calculation.solution+'\n\nOriginal equation: '+calculation.equation+'\n\n'+calculation.steps.map((step,index)=>(index+1)+'. '+step).join('\n\n'),questions:[],checks:[{label:'Exact calculation',status:'pass',detail:'The solution was calculated with exact rational arithmetic and substituted into both original expressions. This verifies this equation only.'},{label:'Explanation consistency',status:'review',detail:'The generated explanation did not pass the answer consistency check. This result uses the independently calculated solution and exact substitution steps instead.'}],nextStep:'Read the substitution check. If you want another explanation, ask about the particular step you want to understand.',quiz:[],flashcards:[],slides:[]};
}
