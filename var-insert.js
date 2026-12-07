// Show the pass and reception first. The second shot replays the delivery,
// freezes the first contact and moves the camera while every player stays still.
export function sampleVarInsert(elapsed,event) {
  const ease=v=>{const t=Math.max(0,Math.min(1,v)); return t*t*(3-2*t);};
  const release=event.contactTime, receipt=event.receiveTime;
  const cut=2.8, stop=4.25, duration=10.35;
  const t=Math.max(0,Math.min(duration,elapsed));
  if(t<cut) {
    const kick=.68, caught=2.38;
    const sample=t<kick ? release-(kick-t)*.55 : Math.min(receipt,release+(t-kick)*(receipt-release)/(caught-kick));
    return {sample,duration,elapsed:t,stage:t<kick ? 'Passer' : t<caught ? 'Forward pass' : 'Reception',
      reviewAngle:'pass',approach:ease((t-kick)/(caught-kick)),push:0,wallGrowth:0,markOpacity:0};
  }
  const motion=Math.min(1,(t-cut)/(stop-cut));
  const sample=release-.32*(1-motion)**2;
  const face = ease((t-7.15)/1.35);
  return {
    sample:t>=stop ? release : sample,duration,elapsed:t,
    stage:t<stop ? 'Replay · first contact' : t<stop+2 ? 'At the pass' : t<7.15 ? 'Side view · at the pass' : 'Offside plane · at the pass',
    reviewAngle:'comparison',side:ease((t-stop-.12)/2.1),face,
    wallGrowth:Math.max(0,Math.min(1,(t-stop-.28)/1.65)),markOpacity:ease((t-stop-.28)/.45),
  };
}
