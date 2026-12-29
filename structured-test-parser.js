(()=>{
'use strict';
const clean=x=>String(x??'').replace(/[\u00ad\u200b-\u200d\ufeff]/g,'').replace(/\s+/g,' ').trim();
const norm=x=>clean(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ﬁ/g,'fi').replace(/ﬂ/g,'fl').toLowerCase();
const lines=(page,mode='one')=>(page?.modes?.[mode]||[]).map(x=>clean(x.text??x)).filter(Boolean);
const text=(page,mode='one')=>lines(page,mode).join(' ');
const qHeading=/^(?:pregunta\s+|)(\d{1,3})(?:\s*[.)]|\b)\s*(.*)$/i;
const oHeading=/^([a-d])\s*[).:]\s*(.+)$/i;
function metadata(s){
 const t=norm(s);
 return /^(?:(?:basicos|avanzados|seguridad|informatica|word\s*365|word365|atajos|punto\s*\d+|teams|internet|interfaz|comunicacion|busqueda|seguridad\s+informatica)\s*){1,8}$/.test(t)
 || /^(?:por\s+[a-z\s.]{4,60}|pagina\s+\d+|\d+\s+de\s+\d+)$/.test(t)
 || /^[A-ZÁÉÍÓÚÜÑ ]{7,}$/.test(clean(s))
 || /\bpagina\s+\d+\s*$/.test(t)
 || /^\d{2}\s*[·.-]\s*(?:preguntas|el test|correccion)/.test(t)
 || /^cuestionario\s*[·-]/.test(t) || /^esenciales$/.test(t);
}
function isPageHeader(s){
 return /^(?:test de |word 365\s*[-–]|seguridad inform[aá]tica\s*[-–]|internet 2026\s*[·–]|teams\s*[·–])/i.test(s);
}
function parseQuestions(pages,start,end,variant){
 const qs=[];let cur=null,phase='stem',opt=null;
 const flush=()=>{if(cur){cur.question=clean(cur.stem.join(' '));delete cur.stem;for(const L of Object.keys(cur.options))cur.options[L]=clean(cur.options[L].join(' '));qs.push(cur);}cur=null;opt=null;phase='stem';};
 for(let pi=start;pi<end;pi++){
  const ls=lines(pages[pi]);let inBody=pi!==start;
  for(const l of ls){
   if(!inBody){if((variant==='cuaderno'&&/preguntas sin resolver/i.test(l))||(variant==='clasico'&&/cuestionario de preguntas/i.test(l)))inBody=true;continue;}
   if(metadata(l)||isPageHeader(l)||/^total\s*:\s*\d+\s+preguntas/i.test(l))continue;
   if(/^hoja de respuestas|^soluciones detalladas|^02\s*[·-]\s*el test/i.test(l))break;
   const h=l.match(qHeading);
   if(h&&(variant==='clasico'?/^pregunta\s+\d+/i.test(l):/^\d{1,3}[.)]\s*\S/.test(l))){
    const n=Number(h[1]);
    if(n===qs.length+(cur?2:1)){flush();cur={n,stem:[],options:{}};if(h[2]&&!metadata(h[2]))cur.stem.push(h[2]);continue;}
   }
   if(!cur)continue;
   const m=l.match(oHeading);
   if(m&&((opt===null&&m[1].toUpperCase()==='A')||(opt&&m[1].toUpperCase()==='ABCD'['ABCD'.indexOf(opt)+1]))){phase='option';opt=m[1].toUpperCase();cur.options[opt]=[m[2]];continue;}
   if(phase==='stem')cur.stem.push(l);else if(opt)cur.options[opt].push(l);
  }
 }
 flush();return qs;
}
function parseCuadernoKeys(pages,from,count){
 const result={},page=pages[from];if(!page)return result;
 const read=mode=>{
  const ls=lines(page,mode);
  let start=ls.findIndex(x=>/^solucionario$/i.test(x));
  if(start<0)start=ls.findIndex(x=>/\bsolucionario\b/i.test(x));
  if(start<0)return {};
  let stop=ls.findIndex((x,i)=>i>start&&/tres distinciones|dificultad de las\s+\d+\s+preguntas/i.test(x));
  if(stop<0)stop=ls.length;
  const entries=ls.slice(start+1,stop),res={};
  for(const line of entries){const m=line.match(/^\s*(\d{1,3})\s+([A-D])\*?\s*$/i);if(m&&Number(m[1])<=count)res[Number(m[1])]=m[2].toUpperCase();}
  for(let i=0;i<entries.length-1;i++){
   const m=entries[i].match(/^\s*(\d{1,3})\s*$/),a=entries[i+1].match(/^\s*([A-D])\*?\s*$/i);
   if(m&&a&&Number(m[1])<=count)res[Number(m[1])]=a[1].toUpperCase();
  }
  const tokens=entries.join(' ').match(/\b\d{1,3}\b|\b[A-D]\*?\b/g)||[];
  for(let i=0;i<tokens.length-1;i++){
   const n=Number(tokens[i]),a=tokens[i+1];
   if(Number.isInteger(n)&&n>=1&&n<=count&&/^[A-D]\*?$/i.test(a)&&!res[n])res[n]=a[0].toUpperCase();
  }
  return res;
 };
 for(const mode of ['native','one','two','three']){const tmp=read(mode);if(Object.keys(tmp).length>Object.keys(result).length)Object.assign(result,tmp);}
 return result;
}
function parseClassicKeys(pages,from,count){
 const keys={},details={};let current=null,desc=[],phase='',lastOption=null;
 for(let pi=from;pi<pages.length;pi++){
  for(const s of lines(pages[pi])){
   if(metadata(s)||isPageHeader(s))continue;
   const h=s.match(/^pregunta\s+(\d{1,3})(?:\s|$)/i);
   if(h){current=Number(h[1]);phase='stem';desc=[];lastOption=null;continue;}
   if(current===null||current<1||current>count)continue;
   if(/^explicaci[oó]n\s+general\s*:/i.test(s)){phase='explanation';continue;}
   const option=s.match(/^[✘✗×✔✓]?\s*([a-d])\s*[).:]\s*(.*)/i);
   if(option)lastOption=option[1].toUpperCase();
   const m=s.match(/^\s*[✔✓]\s*([a-d])\s*[).:]\s*(.*)/i)||s.match(/^\s*([a-d])\s*[).:]\s*.*\(\s*correcta\s*\)/i);
   if(/^\(?\s*correcta\s*\)?$/i.test(s)&&lastOption){keys[current]=lastOption;phase='options';continue;}
   if(m){keys[current]=m[1].toUpperCase();phase='options';if(desc.length)details[current]=clean(desc.join(' '));continue;}
   if(phase==='explanation'){
    if(/^[✘✗×✔✓]\s*[a-d]\s*[).:]/i.test(s)||oHeading.test(s)){phase='options';if(desc.length)details[current]=clean(desc.join(' '));}
    else desc.push(s);
   }
  }
 }
 return {keys,details};
}
function visualRef(q){
 const s=norm(q);
 const match=s.match(/\bver\s+imagen\s+en\s+pregunta\s+(\d{1,3})/);
 if(match)return Number(match[1]);
 if(/\b(?:la|una|esta|siguiente)\s+(?:imagen|figura|captura)\b|\b(?:imagen|figura|captura)\s+(?:que|mostrada|siguiente)\b|\bicono\s+senalado\b|\bopciones\s+de\s+reunion\s+mostradas\b/.test(s))return true;
 return null;
}
function parse(pages,C){
 if(!Array.isArray(pages)||pages.length<4)return null;
 const first=norm(text(pages[0]));
 // Detección por estructura, no por el nombre del origen del material.
 const variant=first.includes('cuaderno')&&first.includes('test')?'cuaderno':
   pages.slice(0,5).some(p=>norm(text(p)).includes('cuestionario de preguntas'))?'clasico':null;
 if(!variant)return null;
 const start=pages.findIndex((p,i)=>i>0&&lines(p).some(x=>variant==='cuaderno'?/^(?:01\s*[·-]\s*)?preguntas sin resolver$/i.test(x):/^cuestionario de preguntas(?:\s|$)/i.test(x)));
 const boundary=pages.findIndex((p,i)=>i>start&&norm(text(p)).includes(variant==='cuaderno'?'el test en cifras':'hoja de respuestas correctas'));
 const keyPage=pages.findIndex((p,i)=>i>(variant==='cuaderno'?boundary:start)&&norm(text(p)).includes(variant==='cuaderno'?'solucionario':'soluciones detalladas y feedback'));
 const head=first.match(/\b(\d{1,3})\s+preguntas\s+(?:analizadas|\b)/);
 const range=norm(text(pages[start])).match(/preguntas\s+1\s+a\s+(\d{1,3})/);
 const total=norm(text(pages[start])).match(/total\s*:\s*(\d{1,3})\s+preguntas/);
 const front=first.match(/\b(\d{1,3})\s+preguntas\b/);
 const count=Number(range?.[1]||total?.[1]||head?.[1]||front?.[1]);
 if(start<0||boundary<=start||keyPage<0||!Number.isInteger(count)||count<1||count>500)
  return {status:'error',confidence:'none',error:'El formato documento estructurado está incompleto o no indica un número de preguntas fiable.',questions:[],solutions:{},flags:[],marker:{source:'structured-'+variant}};
 const raw=parseQuestions(pages,start,boundary,variant);
 const classic=variant==='clasico'?parseClassicKeys(pages,keyPage,count):null;
 const keys=classic?.keys||parseCuadernoKeys(pages,keyPage,count);
 const by=Object.fromEntries(raw.map(q=>[q.n,q]));const flags=[],questions=[],solutions={};
 if(raw.length!==count)flags.push({n:0,why:['Se esperaban '+count+' preguntas y se recuperaron '+raw.length]});
 for(let n=1;n<=count;n++){
  const q=by[n],key=keys[n];
  if(!q||!key){flags.push({n,why:[!q?'pregunta ausente':'no se pudo comprobar la clave de respuesta']});continue;}
  const out={...q,correct:key,sourceNote:'Material docente. Respuesta docente extraída del propio PDF.'};
  if(classic?.details?.[n])out.explanation=classic.details[n];
  const ref=visualRef(q.question);
  if(ref){out.requiresImage=true;if(ref!==true)out.imageFromQuestion=ref;}
  const errors=C.questionProblems(out,key);
  if(Object.keys(out.options).length!==4)errors.push('no se han recuperado las cuatro alternativas');
  if(errors.length)flags.push({n,why:errors});
  questions.push(out);solutions[n]=key;
 }
 if(Object.keys(keys).length!==count)flags.push({n:0,why:['Claves incompletas: '+Object.keys(keys).length+'/'+count]});
 const complete=flags.length===0&&questions.length===count;
 return {status:complete?'verified':'review',confidence:complete?'high':'low',reason:complete?'Preguntas, opciones y claves cotejadas por las secciones del PDF':'Faltan datos y se requiere revisión; no guardar parcialmente',questions,solutions,flags,expectedQuestionCount:count,marker:{source:'structured-'+variant},solutionSource:variant==='clasico'?'fichas con opción marcada (Correcta)':'solucionario docente'};
}
window.StructuredTestParser={parse};
})();