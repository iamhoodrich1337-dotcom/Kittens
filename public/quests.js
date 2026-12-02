'use strict';
const Quests = (() => {
  const KEY = c => `mm_q_${c}`;
  const DEFS = [
    { id:'y1_1', t:1, title:'Первый клубок', desc:'Соберите 10 клубков', track:'yarn', goal:10, reward:3 },
    { id:'y1_2', t:1, title:'Обнимашки', desc:'Обнимитесь 3 раза', track:'hug', goal:3, reward:3 },
    { id:'y1_3', t:1, title:'Мяу-хор', desc:'Мяукни 5 раз', track:'meow', goal:5, reward:2 },
    { id:'y1_4', t:1, title:'Уютный дом', desc:'Купи 1 предмет', track:'buy', goal:1, reward:5 },
    { id:'y1_5', t:1, title:'Первый поцелуй', desc:'Поцелуй партнёра', track:'kiss', goal:1, reward:8 },
    { id:'y2_1', t:2, title:'Коллекционер', desc:'Собери 50 клубков', track:'yarn', goal:50, reward:10 },
    { id:'y2_2', t:2, title:'Нежность', desc:'Обнимись 10 раз', track:'hug', goal:10, reward:8 },
    { id:'y2_3', t:2, title:'Поцелуи', desc:'Поцелуй 5 раз', track:'kiss', goal:5, reward:20 },
    { id:'y2_4', t:2, title:'Геймер', desc:'Сыграй в мини-игру', track:'minigame', goal:1, reward:10 },
    { id:'y3_1', t:3, title:'Путешественник', desc:'Собери 150 клубков', track:'yarn', goal:150, reward:30 },
    { id:'y3_2', t:3, title:'Романтика', desc:'Поцелуй 15 раз', track:'kiss', goal:15, reward:35 },
    { id:'y3_3', t:3, title:'Летающий кот', desc:'Слетай в небо', track:'sky', goal:1, reward:40 },
    { id:'y4_1', t:4, title:'Мастер клубков', desc:'Собери 300 клубков', track:'yarn', goal:300, reward:60 },
    { id:'y4_2', t:4, title:'Дом-музей', desc:'Купи 8 предметов', track:'buy', goal:8, reward:80 },
    { id:'y5_1', t:5, title:'Легенда', desc:'Собери 600 клубков', track:'yarn', goal:600, reward:120 },
    { id:'y5_2', t:5, title:'Дворец', desc:'Купи 14 предметов', track:'buy', goal:14, reward:150 },
    { id:'y6_1', t:6, title:'Миллионер', desc:'Собери 2000 клубков', track:'yarn', goal:2000, reward:400 },
  ];
  let st = { prog:{}, claimed:{}, code:'' };
  function load(code){ st.code=code; try{ const r=localStorage.getItem(KEY(code)); if(r){const d=JSON.parse(r); st.prog=d.prog||{}; st.claimed=d.claimed||{};} }catch(_){} refresh(); }
  function save(){ try{ localStorage.setItem(KEY(st.code), JSON.stringify({prog:st.prog, claimed:st.claimed})); }catch(_){} }
  function track(kind, amt=1){
    let ch=false;
    DEFS.forEach(q=>{
      if (st.claimed[q.id] || q.track!==kind) return;
      st.prog[q.id]=Math.min(q.goal,(st.prog[q.id]||0)+amt); ch=true;
    });
    if (ch){ save(); refresh(); }
  }
  const progress = q => Math.min(q.goal, st.prog[q.id]||0);
  const canClaim = q => !st.claimed[q.id] && progress(q)>=q.goal;
  function claim(id){
    const q=DEFS.find(x=>x.id===id);
    if(!q||!canClaim(q)) return 0;
    st.claimed[id]=true; save(); refresh();
    return q.reward;
  }
  const active = () => DEFS.filter(q=>!st.claimed[q.id]);
  function refresh(){ if(window.__qsRefresh) window.__qsRefresh(); }
  return { load, track, progress, canClaim, claim, active, DEFS, get state(){return st;} };
})();
