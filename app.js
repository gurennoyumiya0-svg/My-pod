// app.js - iPod Classic style player with IndexedDB offline storage
const audio = document.getElementById('audio');
const fileInput = document.getElementById('fileInput');
const playlistEl = document.getElementById('playlist');
const playBtn = document.getElementById('play');
const prevBtn = document.getElementById('prev');
const nextBtn = document.getElementById('next');
const centerBtn = document.getElementById('center');
const menuBtn = document.getElementById('menu');
const seek = document.getElementById('seek');
const titleEl = document.getElementById('now-title');
const subEl = document.getElementById('now-sub');
const shufInd = document.getElementById('shuf-ind');
const repInd = document.getElementById('rep-ind');
const curEl = document.getElementById('cur');
const durEl = document.getElementById('dur');
const clearAllBtn = document.getElementById('clearAll');

let tracks = []; // {id, name, fileBlob}
let playingId = null;
let playingIndex = -1;
let objectUrlCache = {};
let isShuffle = false;
let repeatMode = 0; // 0:none,1:one,2:all

async function refresh(){
  tracks = await getAllTracks();
  tracks.sort((a,b)=>b.created - a.created);
  renderList();
}

function renderList(){
  playlistEl.innerHTML = '';
  tracks.forEach((t, idx)=>{
    const li = document.createElement('li');
    li.dataset.id = t.id;
    li.innerHTML = `<div class="track-title">${t.name}</div>
      <div class="track-actions">
        <button class="track-btn play" data-id="${t.id}">▶</button>
        <button class="track-btn del" data-id="${t.id}">✖</button>
      </div>`;
    playlistEl.appendChild(li);
  });
}

fileInput.addEventListener('change', async (e)=>{
  const files = Array.from(e.target.files);
  for(const f of files){
    await addTrack(f.name.replace(/\.[^/.]+$/,''), f);
  }
  await refresh();
});

playlistEl.addEventListener('click', async (e)=>{
  const btn = e.target.closest('button');
  if(!btn) return;
  const id = Number(btn.dataset.id);
  if(btn.classList.contains('play')){
    await playById(id);
  } else if(btn.classList.contains('del')){
    if(confirm('削除しますか？')){
      await deleteTrack(id);
      if(playingId === id){ stopPlayback(); }
      await refresh();
    }
  }
});

async function playById(id){
  const idx = tracks.findIndex(t=>t.id===id);
  if(idx === -1) return;
  const item = tracks[idx];
  // revoke previous if needed
  if(objectUrlCache[playingId]){ URL.revokeObjectURL(objectUrlCache[playingId]); delete objectUrlCache[playingId]; }
  const blob = item.file;
  const url = URL.createObjectURL(blob);
  objectUrlCache[item.id] = url;
  audio.src = url;
  await audio.play().catch(()=>{});
  playingId = item.id;
  playingIndex = idx;
  titleEl.textContent = item.name;
  subEl.textContent = 'ローカル';
  playBtn.textContent = '⏸';
}

function stopPlayback(){
  audio.pause();
  audio.src = '';
  playingId = null;
  playingIndex = -1;
  playBtn.textContent = '▶︎';
  titleEl.textContent = '曲をアップロードしてください';
  subEl.textContent = '—';
}

playBtn.addEventListener('click', async ()=>{
  if(!audio.src){
    if(tracks.length) await playById(tracks[0].id);
    else { alert('まず曲を追加してね'); return; }
  } else {
    if(audio.paused) { await audio.play(); playBtn.textContent='⏸'; }
    else { audio.pause(); playBtn.textContent='▶︎'; }
  }
});

prevBtn.addEventListener('click', async ()=>{
  if(tracks.length===0) return;
  if(isShuffle){
    const idx = Math.floor(Math.random()*tracks.length);
    await playById(tracks[idx].id);
  } else {
    let idx = playingIndex>0 ? playingIndex-1 : tracks.length-1;
    await playById(tracks[idx].id);
  }
});

nextBtn.addEventListener('click', async ()=>{
  if(tracks.length===0) return;
  if(isShuffle){
    const idx = Math.floor(Math.random()*tracks.length);
    await playById(tracks[idx].id);
  } else {
    let idx = (playingIndex+1) % tracks.length;
    await playById(tracks[idx].id);
  }
});

centerBtn.addEventListener('click', ()=>{ /* 将来的にメニュー遷移 */ alert('OK'); });
menuBtn.addEventListener('click', ()=>{ alert('MENU - まだ実装されていません'); });

seek.addEventListener('input', ()=> {
  audio.currentTime = Number(seek.value);
});

audio.addEventListener('timeupdate', ()=>{
  if(audio.duration){
    seek.max = Math.floor(audio.duration);
    seek.value = Math.floor(audio.currentTime);
    curEl.textContent = formatTime(audio.currentTime);
    durEl.textContent = formatTime(audio.duration);
  }
});

audio.addEventListener('ended', async ()=>{
  if(repeatMode === 1){
    audio.currentTime = 0; await audio.play();
  } else if(repeatMode === 2){
    await nextBtn.click();
  } else {
    await nextBtn.click();
  }
});

document.getElementById('prev').addEventListener('dblclick', ()=>{ /* demo */ });

document.getElementById('prev').addEventListener('contextmenu', (e)=>{ e.preventDefault(); });

document.getElementById('play').addEventListener('dblclick', ()=>{ /* demo */ });

document.getElementById('shuffle').addEventListener('click', ()=>{
  isShuffle = !isShuffle;
  shufInd.textContent = isShuffle ? 'ON' : 'OFF';
  document.getElementById('shuffle')?.classList.toggle('active');
});

document.getElementById('repeat')?.addEventListener('click', ()=>{
  repeatMode = (repeatMode + 1) % 3;
  if(repeatMode===0) repInd.textContent='OFF';
  if(repeatMode===1) repInd.textContent='ONE';
  if(repeatMode===2) repInd.textContent='ALL';
});

clearAllBtn.addEventListener('click', async ()=>{
  if(confirm('全曲を削除しますか？')){ await clearAll(); stopPlayback(); await refresh(); }
});

// click-wheel rotation simple implementation (vertical drag = seek, horizontal drag = volume)
(function(){
  const wheel = document.getElementById('wheel');
  let dragging=false, sx=0, sy=0;
  wheel.addEventListener('pointerdown', (e)=>{
    dragging=true; sx=e.clientX; sy=e.clientY; wheel.setPointerCapture(e.pointerId);
  });
  window.addEventListener('pointerup', (e)=>{ dragging=false; });
  window.addEventListener('pointermove', (e)=>{
    if(!dragging) return;
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;
    // vertical -> seek
    if(Math.abs(dy) > Math.abs(dx)){
      if(audio.duration){
        audio.currentTime = Math.min(Math.max(0, audio.currentTime + (-dy/6)), audio.duration);
      }
    } else {
      // horizontal -> volume
      audio.volume = Math.min(Math.max(0, audio.volume + dx/600), 1);
    }
    sx = e.clientX; sy = e.clientY;
  });
})();

function formatTime(s){ if(!isFinite(s)) return '0:00'; s=Math.floor(s); return Math.floor(s/60)+':'+('0'+(s%60)).slice(-2); }

// init
window.addEventListener('load', async ()=>{
  await refresh();
});

// register service worker
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('sw.js').then(()=>console.log('SW registered')).catch(()=>{});
}
