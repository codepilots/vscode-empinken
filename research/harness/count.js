(function(){let cues=0,outs=[];function walk(r){for(const el of r.querySelectorAll('*')){if(el.tagName==='EMPINKEN-CUE')cues++; if(el.shadowRoot){walk(el.shadowRoot);} if(el.tagName==='IFRAME'){try{walk(el.contentDocument)}catch(e){}}}
 const t=(r.body?r.body.innerText:(r.textContent||'')); const m=t.match(/markdown output [ABC][^\n]*/g); if(m) outs.push(...m);}
 walk(document); return JSON.stringify({cues,outs});})()
