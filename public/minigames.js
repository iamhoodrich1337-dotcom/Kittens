'use strict';
const Minigames = (() => {
  let ov=null, onWin=null;
  function build(){
    if(ov) return ov;
    ov=document.createElement('div');
    ov.id='mgOv';
    ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:9999;display:none;align-items:center;justify-content:center;font-family:system-ui,sans-serif;color:#fff;padding:16px;';
    ov.innerHTML=`
      <div style="background:#2a1d17;border:3px solid #f1c40f;border-radius:16px;padding:18px;max-width:520px;width:100%;max-height:92vh;overflow:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h2 style="margin:0;color:#ffd36b;font-size:20px;" id="mgT">🎮 Мини-игры</h2>
          <button id="mgX" style="background:#c0392b;color:#fff;border:none;border-radius:8px;padding:6px 12px;cursor:pointer;font-size:16px;">✕</button>
        </div>
        <div id="mgM">
          <p style="color:#bbb;">Выбери игру:</p>
          <button class="mgB" data-g="ttt">⭕ Крестики-нолики</button>
          <button class="mgB" data-g="memory">🃏 Мемори</button>
          <button class="mgB" data-g="reaction">⚡ Реакция</button>
        </div>
        <div id="mgBody"></div>
      </div>`;
    document.body.appendChild(ov);
    ov.querySelector('#mgX').onclick=close;
    ov.querySelectorAll('.mgB').forEach(b=>{
      b.style.cssText='display:block;width:100%;margin:8px 0;padding:12px;background:#3a2d24;color:#fff;border:2px solid #f1c40f;border-radius:10px;cursor:pointer;font-size:15px;';
      b.onclick=()=>start(b.dataset.g);
    });
    return ov;
  }
  function open(cb){ build().style.display='flex'; onWin=cb; menu(); }
  function close(){ if(ov) ov.style.display='none'; }
  function menu(){ ov.querySelector('#mgM').style.display='block'; ov.querySelector('#mgBody').innerHTML=''; ov.querySelector('#mgT').textContent='🎮 Мини-игры'; }
  function win(){ if(onWin) onWin(); ov.querySelector('#mgT').textContent='🎉 Победа!'; setTimeout(menu,1500); }
  function start(g){
    ov.querySelector('#mgM').style.display='none';
    if(g==='ttt') ttt(); else if(g==='memory') memory(); else if(g==='reaction') reaction();
  }
  function ttt(){
    ov.querySelector('#mgT').textContent='⭕ Крестики-нолики';
    const b=ov.querySelector('#mgBody');
    b.innerHTML='<div id="b3" style="display:grid;grid-template-columns:repeat(3,76px);gap:6px;justify-content:center;margin:18px 0;"></div><p id="s3" style="text-align:center;color:#ffd36b;"></p>';
    let bd=Array(9).fill(null), turn='X', over=false;
    const el=b.querySelector('#b3'), st=b.querySelector('#s3');
    const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    const render=()=>{ el.innerHTML=''; bd.forEach((v,i)=>{const x=document.createElement('button');x.textContent=v||'';x.style.cssText='width:76px;height:76px;background:#3a2d24;border:2px solid #f1c40f;border-radius:8px;font-size:34px;color:#fff;cursor:pointer;';x.onclick=()=>play(i);el.appendChild(x);}); };
    const check=()=>{ for(const [a,c,d] of lines) if(bd[a]&&bd[a]===bd[c]&&bd[a]===bd[d]) return bd[a]; return bd.every(v=>v)?'draw':null; };
    function play(i){
      if(over||bd[i]||turn!=='X') return;
      bd[i]='X'; turn='O';
      const w=check(); if(w) return fin(w);
      render(); st.textContent='Ход противника…'; setTimeout(ai,280);
    }
    function ai(){
      if(over) return;
      const empty=bd.map((v,i)=>v?null:i).filter(i=>i!==null);
      if(!empty.length) return fin('draw');
      const willWin=p=>{ for(const i of empty){ const t=[...bd]; t[i]=p; for(const [a,c,d] of lines) if(t[a]===p&&t[a]===t[c]&&t[a]===t[d]) return i; } return null; };
      const mv = willWin('O') ?? willWin('X') ?? (bd[4]===null?4:null) ?? empty[Math.floor(Math.random()*empty.length)];
      bd[mv]='O'; turn='X';
      const w=check(); if(w) return fin(w);
      render(); st.textContent='Твой ход (X)';
    }
    function fin(w){
      over=true; render();
      if(w==='X'){ st.textContent='🎉 Победа!'; win(); } else if(w==='O') st.textContent='😿 Проиграл…'; else st.textContent='🤝 Ничья';
      setTimeout(()=>{ bd=Array(9).fill(null); turn='X'; over=false; render(); st.textContent=''; }, 2000);
    }
    render(); st.textContent='Твой ход (X)';
  }
  function memory(){
    ov.querySelector('#mgT').textContent='🃏 Мемори';
    const b=ov.querySelector('#mgBody');
    const em=['🐱','🐶','🐰','🐭','🦊','🐻','🐼','🐨'];
    const cards=[...em,...em].sort(()=>Math.random()-.5);
    let fl=[], mt=0, mv=0, lock=false;
    b.innerHTML='<div id="memG" style="display:grid;grid-template-columns:repeat(4,66px);gap:8px;justify-content:center;margin:18px 0;"></div><p id="memS" style="text-align:center;color:#ffd36b;"></p>';
    const g=b.querySelector('#memG'), s=b.querySelector('#memS'), els=[];
    cards.forEach((e,i)=>{ const x=document.createElement('button'); x.style.cssText='width:66px;height:66px;background:#3a2d24;border:2px solid #f1c40f;border-radius:8px;font-size:30px;cursor:pointer;'; x.textContent='?'; x.onclick=()=>flip(i); g.appendChild(x); els.push(x); });
    function flip(i){
      if(lock||fl.includes(i)||els[i].textContent!=='?') return;
      els[i].textContent=cards[i]; fl.push(i);
      if(fl.length===2){ mv++; const [a,c]=fl;
        if(cards[a]===cards[c]){ mt++; fl=[]; if(mt===8){ s.textContent=`🎉 Победа за ${mv} ходов!`; win(); } }
        else { lock=true; setTimeout(()=>{ els[a].textContent='?'; els[c].textContent='?'; fl=[]; lock=false; },800); }
      }
    }
    s.textContent='Найди все пары';
  }
  function reaction(){
    ov.querySelector('#mgT').textContent='⚡ Реакция';
    const b=ov.querySelector('#mgBody');
    b.innerHTML='<div id="ra" style="height:200px;background:#3a2d24;border:2px solid #f1c40f;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:18px;cursor:pointer;margin:18px 0;user-select:none;">Нажми Старт</div><button id="rb" style="display:block;width:100%;padding:12px;background:#27ae60;color:#fff;border:none;border-radius:8px;font-size:15px;cursor:pointer;">Старт</button>';
    const a=b.querySelector('#ra'), btn=b.querySelector('#rb');
    let wait=false, t0=0;
    btn.onclick=()=>{ a.textContent='Жди зелёного…'; a.style.background='#8b0000'; wait=false;
      const d=900+Math.random()*3200;
      setTimeout(()=>{ if(!a.isConnected) return; a.textContent='ЖМИ!'; a.style.background='#27ae60'; t0=performance.now(); wait=true; }, d);
    };
    a.onclick=()=>{
      if(!wait){ if(a.textContent==='Жди зелёного…') a.textContent='Рано! Жми Старт'; return; }
      const rt=Math.round(performance.now()-t0); wait=false;
      a.textContent=`${rt} мс`; a.style.background='#3a2d24';
      if(rt<600) win();
    };
  }
  return { open, close };
})();
