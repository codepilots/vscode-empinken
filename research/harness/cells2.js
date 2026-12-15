(function(){
 const res=[];
 function walk(root){
  for(const el of root.querySelectorAll('*')){
    if(el.shadowRoot){
      const sr=el.shadowRoot;
      const cue=sr.querySelector('empinken-cue');
      if(cue||sr.querySelector('#preview, .vscode-body, p, ul, .emptyMarkdownCell')){
        const clone=document.createElement('div'); clone.innerHTML=sr.innerHTML;
        clone.querySelectorAll('style').forEach(n=>n.remove());
        const w=clone.querySelector('empinken-cue'); if(w){ const l=w.firstElementChild; if(l) l.remove(); w.replaceWith(...w.childNodes); }
        clone.querySelectorAll('.monaco-tokenized-source').forEach(n=>n.replaceWith(n.textContent));
        const html=clone.innerHTML.replace(/\s+/g,'');
        let h=0; for(let i=0;i<html.length;i++){ h=(h*31+html.charCodeAt(i))|0; }
        const lab=cue&&cue.firstElementChild; const labVisible=lab&&getComputedStyle(lab).display!=='none'?lab.textContent:null;
        const cs=cue?getComputedStyle(cue):null; const img=sr.querySelector('img');
        const tx=(clone.textContent||'').replace(/\s+/g,' ').trim().slice(0,12);
        res.push({txt:tx,y:Math.round(el.getBoundingClientRect().top),cat:cue?cue.getAttribute('data-category'):null, hasEl:!!cue, label:labVisible, bar:cs&&cue.getAttribute('data-category')?cs.borderLeftWidth+' '+cs.borderLeftColor:null,
          bg:cs&&cue.getAttribute('data-category')?cs.backgroundColor:null, aria:cue?cue.getAttribute('aria-label'):null, len:html.length, hash:h, img:img?(img.complete&&img.naturalWidth>0):null,
          math:!!sr.querySelector('.katex'), pre:!!sr.querySelector('pre'), a:!!sr.querySelector('a[href]'), li:!!sr.querySelector('li'), blank:!!sr.querySelector('.emptyMarkdownCell')});
      }
    }
    if(el.tagName==='IFRAME'){ try{ walk(el.contentDocument);}catch(e){} }
  }
 }
 try{ walk(document);}catch(e){ return 'ERR '+e.message; }
 let d=null; try{ for(const f of document.querySelectorAll('iframe')){ if(f.contentWindow.__empinkenDiag) d=f.contentWindow.__empinkenDiag; } if(window.__empinkenDiag) d=window.__empinkenDiag;}catch(e){}
 return res.length||d?JSON.stringify({cells:res,diag:d}):'';
})()
