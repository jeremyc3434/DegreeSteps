/* Reads the plain text of a Word .docx file in the browser (no upload, no library). A .docx is a zip;
   this finds word/document.xml, inflates it with the built-in DecompressionStream and keeps paragraph text.
   Tracked deletions, comments, headers and footnotes are left out. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DegreeDocx=api;}(typeof self!=='undefined'?self:this,function(){
 'use strict';
 const MAX_FILE=10*1024*1024,MAX_XML=25*1024*1024,W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const problem=message=>{const error=Error(message);error.code='docx_unreadable';return error;};
 function entry(bytes,name){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){if(view.getUint32(i,true)===0x06054b50){end=i;break;}}
  if(end<0)throw problem('This file isn’t a Word document (.docx).');
  const count=view.getUint16(end+10,true);let at=view.getUint32(end+16,true);
  const decoder=new TextDecoder();
  for(let i=0;i<count&&at+46<=bytes.length;i++){
   if(view.getUint32(at,true)!==0x02014b50)break;
   const method=view.getUint16(at+10,true),size=view.getUint32(at+20,true),full=view.getUint32(at+24,true),nameLength=view.getUint16(at+28,true),extra=view.getUint16(at+30,true),comment=view.getUint16(at+32,true),local=view.getUint32(at+42,true);
   if(decoder.decode(bytes.subarray(at+46,at+46+nameLength))===name){
    if(view.getUint32(local,true)!==0x04034b50)break;
    const start=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
    if(full>MAX_XML)throw problem('This document is too large to import. Paste the text instead.');
    return{method,data:bytes.subarray(start,start+size)};
   }
   at+=46+nameLength+extra+comment;
  }
  throw problem('This file isn’t a Word document (.docx).');
 }
 async function inflate(data){
  if(typeof DecompressionStream!=='function')throw problem('This browser can’t open Word files. Paste the text instead.');
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const buffer=await new Response(stream).arrayBuffer();if(buffer.byteLength>MAX_XML)throw problem('This document is too large to import. Paste the text instead.');return new Uint8Array(buffer);
 }
 function paragraphs(xml){
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.getElementsByTagName('parsererror').length)throw problem('This Word file couldn’t be read. Paste the text instead.');
  const body=doc.getElementsByTagNameNS(W,'body')[0];if(!body)return[];
  // Text of one paragraph. Paragraphs nested inside it (text boxes) are read on their own.
  const read=node=>{let text='';for(const child of node.childNodes){if(child.nodeType!==1)continue;if(child.namespaceURI===W){if(child.localName==='p')continue;if(child.localName==='t'){text+=child.textContent;continue;}if(child.localName==='tab'){text+='\t';continue;}if(child.localName==='br'||child.localName==='cr'){text+='\n';continue;}}text+=read(child);}return text;};
  const out=[];
  for(const p of body.getElementsByTagNameNS(W,'p')){
   const clean=read(p).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').replace(/[ \t]+$/gm,'').trim();
   if(clean)out.push(clean);
  }
  return out;
 }
 async function extractText(input){
  const bytes=input instanceof Uint8Array?input:new Uint8Array(input);
  if(bytes.length>MAX_FILE)throw problem('This file is larger than 10 MB. Paste the text instead.');
  const found=entry(bytes,'word/document.xml');
  const raw=found.method===0?found.data:found.method===8?await inflate(found.data):null;
  if(!raw)throw problem('This Word file uses a format we can’t read. Paste the text instead.');
  const text=paragraphs(new TextDecoder().decode(raw)).join('\n\n');
  if(!text)throw problem('This document has no text to import.');
  return text;
 }
 return Object.freeze({extractText,MAX_FILE});
}));
