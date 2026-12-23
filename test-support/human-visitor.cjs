/* Browser tests that assert growth counters need a human-like visitor.
 * Production Playwright QA still reports navigator.webdriver and HeadlessChrome,
 * which the growth counter now ignores. */
'use strict';
const HUMAN_VISITOR_UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
async function emulateHumanVisitor(context){
  await context.addInitScript(()=>{
    try{Object.defineProperty(Navigator.prototype,'webdriver',{configurable:true,get(){return false;}});}catch{}
  });
}
module.exports={HUMAN_VISITOR_UA,emulateHumanVisitor};
