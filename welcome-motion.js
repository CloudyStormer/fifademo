// Actor-only crop of the user's reference. Typography and controls are native Figma-matched HTML.
export function mountWelcomeMotion(video,poster,signal){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const stage=video.closest('.welcome-motion');
 let mediaURL,loadPromise,disposed=false;
 const events={signal};
 function showPoster(){stage.classList.remove('is-playing');video.dataset.state=reduced.matches?'reduced-motion':'poster';}
 function play(){
  if(disposed||signal.aborted||reduced.matches||document.hidden)return;
  if(!loadPromise){
   video.dataset.state='loading';
   // A local Blob also permits loop/restart on simple HTTP servers without Range support.
   loadPromise=fetch(new URL('./assets/welcome-actor.mp4',import.meta.url),{signal})
    .then(response=>{if(!response.ok)throw Error('Welcome animation unavailable');return response.blob();})
    .then(blob=>{if(disposed||signal.aborted)return;mediaURL=URL.createObjectURL(blob);video.src=mediaURL;return video.play();})
    .catch(()=>{if(!disposed&&!signal.aborted)showPoster();});
  }else if(mediaURL)video.play()?.catch(showPoster);
 }
 video.addEventListener('playing',()=>{
  if(disposed||reduced.matches){video.pause();return;}
  stage.classList.add('is-playing');video.dataset.state='playing';
 },events);
 video.addEventListener('error',showPoster,events);
 const onPreference=()=>{if(reduced.matches){video.pause();showPoster();}else play();};
 reduced.addEventListener('change',onPreference,events);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause();else if(!reduced.matches)play();},events);
 video.closest('.welcome-screen').addEventListener('pointerdown',()=>{if(video.paused&&!reduced.matches)play();},events);
 signal.addEventListener('abort',()=>{
  disposed=true;video.pause();video.removeAttribute('src');video.load();if(mediaURL)URL.revokeObjectURL(mediaURL);
 },{once:true});
 poster.addEventListener('error',()=>{poster.hidden=true;},events);
 onPreference();
}
