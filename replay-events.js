// Editorial cues for FRA_MOR_220001 at 50 Hz (source frames 356565–357064).
// The demo maps FRA to Argentina and MOR to Spain. The opening chapter and
// VAR decision are illustrative. Neither a restart nor a ruling is recorded.
export const replayEvents = [
  // The excerpt starts with the ball in flight toward Spain #7.
  { id: 'kickoff', time: 0, label: 'Kick Off', actor: 'mor-7', illustrative: true },
  // Argentina #11 and Spain #17 both come within 0.24 m of the ball.
  { id: 'challenge', time: 2.74, label: 'Midfield duel', actor: 'fra-11' },
  { id: 'recovery', time: 4.56, label: 'Ball recovery', actor: 'mor-3' },
  { id: 'counterattack', time: 6.08, label: 'Counterattack', actor: 'mor-17' },
  // Simulated pass and forward runs, anchored at the original hip positions
  // of source frame 357025. Live playback uses the original tracking.
  { id: 'offside', time: 9.2, label: 'Offside review', actor: 'fra-10', illustrative: true,
    contactTime: 9.20, receiveTime: 9.84, direction: 1,
    forwardRuns: ['fra-10','mor-20'],
    releaseActor: 'fra-9', releaseJoint: 'rSmallToe', receiveJoint: 'lBigToe' },
];
