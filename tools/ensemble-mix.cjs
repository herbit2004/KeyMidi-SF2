'use strict';
// These are performance instructions for the score generators only. No
// title lookup, private events or automatic loudness changes during playback.
// Bar numbers follow the editor (including the opening pickup in Beach).
const parts={
  'mahler-viii':{
    // The first bar is the organ pedal. Let the vocal entry overtake it,
    // then thin it to the foundation under both groups. Open up a gap
    // between each group, so the two calls need not both sound louder.
    0:[-3.4,65,35,372,18, [[1,0],[45,0],[46,-1],[49,0],[55,-.5],[59,-1.5],[62,0],[66,-1],[71,-2],[74,0]]],
    1:[2.4,38,38,377,18, [[1,0],[4,.5],[8,0],[10,-1],[13,0],[16,0],[21,-1],[27,0],[35,0],[37,.5],[42,-1],[45,-1],[66,-1.5],[70,0],[76,1],[80,-.5]]],
    2:[1.6,56,40,353,20, [[1,0],[8,1],[10,-1],[13,0],[18,0],[21,1],[24,0],[29,-1],[37,0],[42,1],[46,0],[66,.5],[73,0],[76,1]]],
    3:[1.3,91,43,387,22, [[1,0],[7,-1],[10,2],[12,2],[13,-1],[17,0],[20,1],[23,-1],[26,2],[29,0],[36,1],[38,-.5],[42,1],[46,0],[67,1],[71,0],[76,1]]],
    4:[3,28,3,227,11, [[1,0],[9,0],[11,1],[16,-.5],[21,1],[24,0],[28,1],[37,0],[42,1],[49,1],[54,0],[58,2],[64,1],[66,1],[72,1],[76,0]]],
    5:[3.4,74,4,203,14, [[1,0],[7,1],[12,1],[13,0],[21,2],[23,0],[42,1],[46,2],[73,1],[76,0]]],
    6:[2.5,97,4,259,11, [[1,0],[5,1],[13,0],[20,-2],[21,-3],[23,-1],[31,0],[41,0],[50,1],[55,2],[62,.5],[73,1],[76,0]]],
    7:[1.8,46,5,196,17, [[1,0],[24,0],[27,1],[35,0],[43,2],[48,2.5],[55,2],[62,1],[66,0],[74,1],[76,0]]],
    8:[0,72,6,181,16, [[1,-1],[13,-1],[21,0],[27,-1],[43,0],[46,2],[54,1],[61,2],[66,0],[71,2],[76,0]]],
    10:[1,44,13,286,20, [[1,-2],[5,-.5],[8,-1],[17,0],[21,1],[27,0],[36,-1],[40,-1],[46,3],[64,3],[67,0],[71,1],[76,0]]],
    11:[1,79,14,251,24, [[1,-1],[5,0],[8,-2],[21,0],[29,1],[35,.5],[38,-1],[42,-2],[46,0]]],
    12:[-3.7,89,16,243,26, [[1,-.5],[5,.5],[8,0],[21,-1],[31,-1],[37,0],[41,-1],[76,.5]]],
    13:[-4.3,65,21,263,27, [[1,0],[2,-3],[4,-2.5],[5,-1],[8,0],[13,-2],[20,-1],[24,0],[36,-2],[38,-2],[42,-1],[46,1],[54,2],[64,2],[70,.5],[75,1],[76,-1],[79,-1]]],
    14:[-1.5,68,8,196,17, [[1,0],[8,-1],[13,-1],[21,-1],[27,-1],[35,0],[45,1],[50,2],[58,.5],[64,1],[68,1],[76,0]]],
    15:[4.3,57,0,372,17]
  },
  'mahler-finale':{
    // Bar 1 = printed 1449. The Choruses emerge from the string sound in
    // stages. No pedal brass carpet underneath the last distant fanfare.
    0:[.7,64,46,453,23, [[1,0],[15,0],[19,1],[23,0],[30,1],[36,1],[38,0],[46,1],[50,0],[56,-.6],[60,1],[64,1],[72,.5],[78,0]]],
    1:[2.2,38,50,431,21, [[1,0],[8,1],[13,0],[17,0],[23,-.5],[27,0],[32,1],[38,0],[46,1],[52,.5],[58,0],[66,0],[73,1],[78,.5],[80,0]]],
    2:[1,55,52,400,22, [[1,.5],[8,0],[16,0],[25,-.5],[30,0],[36,1],[41,0],[51,.5],[60,0],[64,1],[66,1],[70,0],[80,.5]]],
    3:[1.3,89,53,434,25, [[1,0],[13,.5],[19,1],[24,.5],[29,-.5],[35,1],[38,-.5],[45,1],[48,0],[58,.5],[63,1],[66,1],[70,-.5],[72,0],[76,1],[80,0]]],
    4:[1.7,30,5,366,14, [[1,0],[15,0],[23,1],[30,1],[38,1.5],[46,0],[53,1],[58,0],[70,0],[78,1],[82,2],[97,1],[109,2],[116,1]]],
    5:[-2.7,74,8,319,18, [[1,0],[8,-1],[16,-.5],[24,-1],[30,-1],[38,.5],[46,0],[52,-1],[58,-.5],[64,-1],[68,-1],[76,0],[82,.5],[93,0],[100,1],[112,0]]],
    6:[2.3,99,6,288,13, [[1,1],[8,0],[15,0],[24,.5],[31,0],[38,1],[46,-1],[52,0],[58,0],[66,1],[73,0],[80,1],[88,0],[112,.5]]],
    7:[1.5,45,5,218,17, [[1,0],[24,1],[34,1],[41,0],[48,1],[60,0],[76,1],[84,0],[99,.5],[112,0]]],
    8:[-1,70,6,204,17, [[1,0],[16,1],[22,1],[27,0],[34,1],[38,0],[44,-1],[50,-1],[54,0],[74,0],[81,-2],[91,-1],[102,0],[112,-1]]],
    9:[2.5,80,0,1250,23],
    10:[1.8,42,17,335,22, [[1,0],[11,2],[16,1],[30,1],[38,2],[45,0],[52,1],[60,0],[69,.5],[76,1],[81,2],[91,.5],[97,1],[108,1],[117,.5]]],
    11:[3,77,14,346,27, [[1,0],[38,-1],[46,-1],[54,0],[57,-1],[69,-1],[72,0],[76,.5],[80,1.5],[88,1],[94,.5],[102,1],[106,1.5],[112,0],[118,-1]]],
    12:[-3.6,88,17,351,26, [[1,0],[30,0],[38,0],[46,0],[52,-.5],[56,-1],[58,0],[70,0],[76,-1.5],[80,-3],[85,-2],[88,-1],[96,-1],[104,-.5],[112,-1],[118,0]]],
    13:[-4,64,22,398,28, [[1,0],[13,1],[28,1],[38,0],[45,-1],[50,-.7],[56,-1],[58,-2],[63,-1],[68,0],[72,-1],[79,-1.5],[88,-1],[99,-1.5],[105,-2],[112,-2],[118,0],[124,1]]],
    14:[4.6,35,0,616,13],
    15:[4,57,0,349,16]
  },
  // Rows specify CC7 trim in dB, CC10 seating, extra attack in ms, release
  // in ms, room depth, and optional [bar, dB] expression points.
  // Keep the notated swells inside each phrase, even under a long decrescendo.
  'rite-opening':{
    // Solo bassoon, then cor anglais and bass clarinet. The latter two
    // should be audible even when the high clarinet is in full flight.
    0:[.5,62,6,180,16, [[1,0],[4,.5],[9,0],[10,-2.6],[14,-1.5],[19,-2],[24,-1],[29,-1],[39,0],[45,.5],[50,0],[55,-.7],[60,-1],[63,-1.5],[66,0],[69,-1]]],
    1:[-.7,85,6,154,17, [[1,0],[10,-.7],[15,-1],[19,.5],[25,0],[37,.5],[43,-.5],[52,-1],[60,0],[62,-2],[66,-1]]],
    2:[-.2,75,5,149,16, [[1,0],[52,0],[58,-1.3],[62,-.6],[65,0]]],
    3:[3,79,5,175,13, [[1,0],[10,2],[13,1.5],[17,1],[21,.5],[25,0],[28,0],[31,-2],[38,0],[46,-1],[55,0],[58,1],[63,1],[65,0]]],
    4:[2.5,67,4,158,14, [[1,0],[18,1],[21,1.5],[24,1],[26,-.5],[30,-1],[42,1],[48,0],[52,2],[55,2],[57,.5],[60,-.5],[62,1],[65,0]]],
    5:[.3,55,6,141,13, [[1,1],[4,2.5],[9,.5],[15,.5],[19,1],[24,0],[27,-1],[33,-2],[39,.5],[48,0],[52,-2],[56,-1],[62,-1.8],[65,-1],[68,0]]],
    6:[-3.5,41,5,140,18, [[1,1],[5,1.5],[10,0],[17,0],[23,-.5],[27,1],[39,1],[46,0],[52,-1.5],[55,-1],[58,0],[61,0],[63,-1],[65,1]]],
    7:[1.7,49,5,162,13, [[1,0],[4,1],[13,0],[21,1],[26,1.5],[28,3],[29,4],[34,3],[37,1],[39,1],[46,1],[55,0],[62,.5],[65,0]]],
    8:[2,52,4,131,14, [[1,0],[22,0],[25,1],[28,1],[30,-1.5],[36,-1],[43,0],[46,1],[50,0],[52,-.8],[57,.7],[62,1],[66,0]]],
    10:[1,33,4,108,15],
    11:[-2,38,11,188,22, [[1,1],[4,0],[18,-1],[24,-1],[27,-2],[31,0],[40,-1],[47,0],[59,0],[62,-1],[66,1],[69,0]]],
    12:[.5,82,7,135,18],
    13:[3.4,30,3,142,11, [[1,0],[50,0],[57,1],[62,2.5],[64,2],[66,0]]],
    14:[.3,95,5,186,15, [[1,0],[49,0],[57,-1],[62,-.5],[65,1]]],
    15:[-1.5,75,0,185,16, [[1,0],[21,-1],[27,0],[39,-1],[52,0],[59,-2],[62,-2.5],[65,-1],[69,1.5],[71,2]]]
  },
  'rite-augurs':{
    // The reiterations are bowed chords, with discrete horn accents.
    // Thin the brass in the last tutti but retain the solo around 25.
    0:[3.5,28,1,85,10, [[1,0],[12,0],[17,-2.5],[22,-1],[29,-.5],[35,1],[42,0],[48,-1],[57,0],[72,1],[83,1],[89,-1],[101,0],[107,.5],[115,-.5],[125,0],[133,.5],[141,.5],[142.8,.5],[143,-1.5],[144.8,-1.5],[145,.5],[146.8,.5],[147,-1.5],[148.6,-1.5],[149,1.5],[156,2],[161,4],[165,4],[169,3],[172,3]]],
    1:[3.6,44,1,85,11, [[1,1],[8,1],[11,0],[21,0],[33,1],[37,1],[43,-1],[52,-1],[60,.5],[71,1],[89,-1],[105,0],[114,0],[125,-.5],[133,0],[141,0],[151,1],[161,1.5],[165,1.5],[172,1]]],
    2:[2,78,2,87,12, [[1,.5],[8,.5],[11,-.5],[17,0],[24,1],[35,.5],[42,0],[45,-1],[54,-.5],[60,1],[69,0],[74,1],[85,1],[90,-1],[98,0],[120,0],[146,.5],[161,1]]],
    3:[1.3,96,2,96,11, [[1,1],[8,.5],[12,-.5],[19,-.5],[23,-1.5],[32,-1],[35,1],[42,.5],[45,0],[55,.5],[60,0],[72,1],[78,-.5],[83,1],[90,0],[96,1],[102,0],[111,1],[115,2.5],[123,3],[129,2.5],[133,1],[141,.5],[142.8,.5],[143,-1.2],[144.8,-1.2],[145,.5],[146.8,.5],[147,-1.2],[148.8,-1.2],[149,0],[157,1],[162,0]]],
    4:[.4,85,3,108,12, [[1,.5],[9,0],[22,-1],[29,-1],[35,1],[42,0],[52,.5],[72,1],[83,1],[96,0],[115,-1],[125,-1],[135,0],[161,1]]],
    5:[2.6,34,3,78,17, [[1,0],[70,0],[72,1],[83,0],[137,1],[141,5.2],[142,5.2],[143,1],[145,4.3],[146,4.3],[147,1],[149,0],[161,0]]],
    6:[1.3,51,3,80,15, [[1,0],[42,-.5],[49,1],[52,1],[56,0],[62,1],[70,.5],[72,1],[78,0],[90,-1],[100,1],[107,.5],[113,-1],[126,-1.5],[132,1],[144,1],[148,0],[161,0]]],
    7:[1.7,71,3,84,15, [[1,0],[18,1],[23,1],[28,0],[33,-.5],[47,0],[55,1],[60,3],[65,3],[69,2],[72,0],[80,0],[90,-1],[99,1.5],[105,1],[111,0],[124,0],[141,0],[149,1],[156,1.5],[161,0]]],
    8:[3.7,81,4,105,13, [[1,0],[9,2.5],[13,2.5],[17,1],[21,.5],[30,0],[35,-1],[43,0],[72,0],[78,.5],[83,1],[86,1.5],[90,0],[100,1],[110,0],[129,0],[149,0],[161,-1]]],
    10:[.5,58,4,83,16, [[1,0],[13,0],[18,1],[25,2],[28,1],[35,0],[62,.5],[72,1.5],[78,1],[86,1],[95,0],[106,0],[114,-2],[126,-2],[132,0],[141,1],[150,0],[161,-1]]],
    11:[-1.2,74,4,96,14, [[1,0],[12,0],[20,-1],[36,0],[41,1],[43,1.8],[51,2],[57,1],[60,-1.5],[69,-1],[72,.5],[82,1.5],[88,0],[95,0],[99,1],[113,-.5],[122,-1],[132,0],[141,-1],[149,-1],[161,-1.5]]],
    12:[-4.2,43,5,107,20, [[1,-.5],[9,-.5],[15,0],[25,1],[34,-.5],[39,-.5],[43,0],[57,1],[60,-.5],[69,-1],[75,1],[85,3],[89,6],[96,6],[98,5],[100,2],[107,2],[111,1.5],[115,0],[126,-.5],[134,0],[140,.5],[141,-.9],[142.8,-.9],[143,.4],[144.8,.4],[145,-.9],[146.8,-.9],[147,.4],[148,.5],[152,-.5],[160,-1.5],[165,-1.5],[168,-1],[169,1.5],[171,0],[172,.5]]],
    13:[2.8,74,4,81,19, [[1,0],[22,-1.5],[29,-.5],[34,-1],[48,0],[60,-1],[75,0],[82,1],[99,.5],[107,1],[115,3.5],[125,3.5],[131,2],[137,0],[142,1],[148,-.5],[154,-1],[160,0],[164,.5],[169,-1]]],
    14:[-2,90,7,97,21, [[1,0],[50,-.5],[59,-1],[64,-1],[72,0],[111,-.5],[120,-.5],[141,0],[153,-.5],[161,-1],[169,-1]]],
    15:[4,55,0,158,17],
    9:[3.3,82,0,144,18]
  },
  'don-juan':{
    // The opening rush is a string gesture. Leave air above the woodwind
    // reply at 5 before the violin octaves rise through the whole orchestra.
    0:[3.1,40,3,218,11, [[1,0],[4,-1],[5,-3],[8,-2],[9,0],[10,.3],[11,-.6],[12,-1.5],[13,-1.6],[14,-.9],[15,-1],[16,0],[17,-5],[20,-4],[21,0],[23,-2],[27,0],[31,-1],[37,0],[40,-3],[43,0]]],
    1:[2.8,47,5,182,12, [[1,0],[6,-1],[9,0],[17,-2],[21,1],[24,-1],[32,0]]],
    2:[1.5,81,5,174,12],
    3:[2.5,97,4,204,10, [[1,0],[8,-1.5],[20,0],[38,0],[40,2],[43,0]]],
    4:[1,79,3,212,9],
    5:[1.8,55,4,188,14, [[1,-3],[4,-2],[5,1],[8,1],[9,-3],[21,-2],[23,1],[26,1],[27,-2],[42,-2],[45,0]]],
    6:[1,74,6,170,15, [[1,-2],[4,-3],[5,2],[8,1],[9,-3],[17,-2],[23,2],[27,-1],[40,0]]],
    7:[0,57,4,162,15, [[1,-1],[5,2],[9,-3],[20,-1],[23,1],[27,-1],[41,0]]],
    8:[-3,85,6,171,14, [[1,0],[9,-1],[17,-2],[23,0],[32,-2],[39,0],[41,2],[43,0]]],
    // The horn call gets its own window, then hands the line to the winds.
    10:[-3.2,43,10,197,22, [[1,-4],[4,-3],[5,-5],[9,-3],[16,-2],[17,2],[19,2],[21,-4],[23,-3],[24,-2],[25,-5],[28,-3],[31,-4],[36,-4],[40,1],[43,0],[45,-3]]],
    11:[-1.5,74,9,161,23, [[1,-1],[5,-4],[10,-1],[17,1],[21,-2],[26,-2],[31,0],[37,-2],[43,0]]],
    12:[-6.5,89,11,185,24, [[1,0],[4,-1],[5,-5],[9,-2],[17,1],[21,-1],[23,-4],[29,-2],[31,0],[38,-1],[40,2],[43,0]]],
    13:[4,30,0,590,13],
    14:[4.5,58,0,376,13],
    15:[5.5,88,0,680,16, [[1,0],[26,0],[38,-2],[39,-2.8],[40,-2.8],[41,0]]],
    9:[2,81,0,980,17]
  },
  'don-juan-horns':{
    // Two distinct horn pairs. The answering pair is further away. At O
    // bassoon shares the call. The next crescendo comes from below.
    0:[4.6,31,2,189,10, [[1,0],[4,0],[5,-2.7],[6,-3.5],[9,-3],[11,-2.5],[16,0],[18,-3],[22,-2],[28,0],[32,1],[35,-1],[36,-2.2],[39,-1.6],[41,0]]],
    1:[3,46,3,278,12, [[1,0],[7,0],[12,-3],[17,0],[21,-2],[29,1],[34,0],[41,-1],[43,0]]],
    2:[3,79,4,178,13],
    3:[3.8,97,3,195,10, [[1,0],[10,-1],[12,1],[18,0],[29,2],[35,0],[43,1]]],
    4:[2.7,82,4,209,10],
    5:[2.5,48,5,184,14],
    6:[-.5,71,7,191,13, [[1,-1],[6,-3],[14,-2],[18,3],[21,2],[22,-2],[36,-1],[42,0]]],
    15:[3.5,84,6,190,15],
    7:[1,57,5,164,14],
    8:[.5,78,4,188,13, [[1,-1],[18,-2],[22,3],[26,3],[29,-2],[34,1],[39,0]]],
    10:[-1.4,39,13,236,19, [[1,-2],[6,0],[10,0],[12,-2],[15,-3],[18,-3],[22,0],[25,-1],[29,-5],[34,-6],[37,-3],[41,0],[43,-1]]],
    13:[-2.6,78,15,241,23, [[1,-2],[6,0],[10,0],[14,-1],[17,-3],[22,-1],[26,-2],[29,-6],[34,-5],[37,-4],[41,0],[43,0]]],
    11:[-.5,71,10,167,22],
    12:[-5.3,90,10,180,23, [[1,-1],[12,-1],[17,-4],[24,0],[32,-2],[35,1],[39,0],[41,-1]]],
    14:[5.2,61,0,395,14],
    9:[4,82,0,812,18]
  },
  'gaelic':{
    // Siciliana. The pickup belongs to the first horn, then the oboe has
    // the floor above very soft pairs of reeds. Do not replay that balance
    // over the English horn or the muted recapitulation.
    0:[1,48,11,259,16, [[1,0],[2,0],[3,1],[4,0],[5,-4],[13,-5],[20,-3],[54,-1],[75,-3],[111,-3],[114,1],[125,0],[126,-5],[137,-4],[145,-1],[156,-3],[174,-4],[186,-2],[196,0],[205,-2],[213,-1]]],
    7:[-1.5,58,14,217,20],
    1:[1.7,69,7,227,11, [[1,-2],[5,0],[12,0],[14,-1],[18,-1],[20,-4],[39,-3],[44,-5],[57,-3],[76,-3],[84,-2],[92,-4],[110,-4],[114,0],[126,-5],[138,-2],[146,-4],[163,-2],[186,-2],[196,-1],[204,-3],[206,-4],[208,0],[212,-2]]],
    2:[-2.1,57,6,217,16, [[1,-2],[5,-4.7],[13,-4],[14,-3],[19,-3],[20,0],[37,0],[44,-3],[54,-2],[57,0],[64,-4],[76,-1],[85,-1],[100,-2],[114,-1],[125,-2],[126,-5],[138,-3],[147,-2],[155,-5],[161,-2],[174,-2],[186,-5],[196,-3],[204,-2],[206,-.8],[207,-1.4],[208,-3]]],
    3:[-3.1,80,7,202,16, [[1,0],[5,-4.5],[13,-4],[14,-3],[19,-2],[20,1],[36,0],[43,-1],[58,0],[76,0],[84,-2],[92,0],[110,-2],[126,-5],[137,-4],[145,0],[154,2],[160,0],[174,-3],[185,-5],[196,-3],[204,-1],[206,-3],[213,0]]],
    4:[.5,46,5,211,15, [[1,-1],[14,2],[19,1],[20,-1],[43,-3],[54,-1],[63,-4],[74,0],[81,-2],[113,0],[126,-5],[136,-4],[141,0],[155,-1],[176,-2],[201,-2],[213,1]]],
    5:[3.5,78,6,263,10, [[1,-1],[114,0],[124,1],[126,3],[133,3],[138,0],[153,0],[186,2],[197,1],[201,2],[205,-1],[208,1]]],
    6:[4.2,38,3,172,17, [[1,-2],[44,0],[54,-2],[64,0],[74,-1],[120,-1],[152,0]]],
    10:[2.2,30,3,202,12, [[1,-3],[3,-2],[4,-1],[5,-2],[19,0],[28,1],[37,-2],[44,-1],[55,0],[57,-3],[65,-2],[74,0],[87,1],[111,0],[125,-3],[138,0],[155,1],[174,1],[185,0],[186,-7.4],[188,-8.7],[189,-10.2],[191,-10],[193,-8.4],[195.92,-8.4],[196.02,0],[196.8,1],[203,1],[206,-3],[213,0]]],
    11:[1.1,45,4,194,13, [[1,-3],[3,-2],[4,-1],[20,0],[36,1],[43,-2],[54,0],[64,-2],[74,0],[126,-3],[139,0],[185,0],[186,-6.7],[188,-7.5],[189,-9.5],[191,-9.2],[193,-7.5],[195.92,-7.5],[196.02,0],[208,-1]]],
    12:[.9,78,4,201,12],
    13:[1.3,96,5,234,11, [[1,-1],[5,-2],[20,0],[38,-1],[44,-2],[54,0],[65,-2],[74,0],[114,1],[124,-1],[144,0],[156,1],[186,1],[204,0]]],
    14:[0,85,4,279,10],
    8:[3.5,72,0,428,14],
    9:[-1.7,88,0,510,21]
  }
};
const bound=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
function shade(points,bar){
  if(!points)return 0;
  for(let i=1;i<points.length;i++){
    const [b,y]=points[i];
    if(bar>b)continue;
    const [a,x]=points[i-1];
    const t=bound((bar-a)/(b-a),0,1);
    return x+(y-x)*t*t*(3-2*t);
  }
  return points.at(-1)[1];
}
const trim=(value,dB)=>value===0?0:bound(Math.round(value*10**(dB/40)),1,127);
// Public scores use the editable desk. The monitor volume and metronome are
// deliberately absent. The low organ pedal and the bassoon solo need very
// different spaces; a long tail would obscure the Augurs' uneven accents.
function hall(id){
  const seats={
    // decay, pre-delay, wet, high-pass, low shelf, mid frequency, mid,
    // high shelf, width, limiter threshold and makeup
    'mahler-viii':  [2.5,.028,.58,25, .5,2300,-1.5,-1.5,1.12,-11,-.5],
    'mahler-finale':[3.0,.035,.55,24, .5,2450,-2,  -2,  1.14,-12,-.5],
    'don-juan':     [2.1,.024,.46,28,  0,2700,-1.5,-2,  1.06,-12,-1],
    'don-juan-horns':[2.35,.028,.50,26,0,1850,-1, -1.5,1.1,-11,-.5],
    'gaelic':       [2.3,.025,.47,28,-.5,1850,-1, -1.5,1.12,-12,-.5],
    'rite-opening': [2.15,.024,.49,26, 0,2100,-1, -1,  1.08,-11,0],
    'rite-augurs':  [1.8,.021,.38,26,  0,2150,-1, -1.5,1.1,-12,-1]
  };
  const [decay,pre,room,cut,eqLow,midHz,eqMid,eqHigh,width,threshold,trim]=seats[id];
  return {decay,pre,room,cut,eqLow,midHz,eqMid,eqHigh,width,threshold,trim,
    ratio:4,knee:8,attack:.007,release:.22};
}

// Only the syllables actually doubled by the other choir lose weight.
// Do not flatten a whole part or remove notes that belong to separate desks.
function unisons(p,clock){
  const rows=[];
  for(const t of p.tracks)if(t.patch==='0:52'){
    for(const n of t.notes)rows.push({n,ch:t.channel,at:clock.seconds(n.startTime)});
  }
  rows.sort((a,b)=>a.at-b.at);
  const active=new Map();
  for(const row of rows){
    const k=row.n.midiNote;
    const group=active.get(k);
    if(!group||row.at-group[0].at>.026){
      active.set(k,[row]);
    }else group.push(row);
    row.group=active.get(k);
  }
  for(const {n,ch,group} of rows)if(group.length>1){
    // Preserve the upper/lower voice split of choir I. Choir II recedes
    // on shared syllables, but takes its full level back for its answers.
    const trim=ch===3?-.20:group.length===3?-.125:-.05;
    n.velocity=Math.round(n.velocity*(1+trim));
  }
}

// Solo phrases, in editor measures. Bring the wheel in after the tongue,
// only on a long unbroken line, and release it before changing position.
// Simultaneous notes share a single controller. Avoid any vibrato pedals
// under ornaments, and do not interfere with a written wheel part.
const cantabile={
  'gaelic':{
    1:[[5,13,14],[14,18,9],[114,123,11],[137,142,8],[208,211,11]],
    2:[[206,207,9]],
    4:[[14,19,15],[74,81,11],[138,142,10]],
    5:[[125,136,16],[186,200,12],[201,207,9],[208,214,12]]
  },
  'mahler-viii':{
    0:[[46,51,15],[52,55,10],[56,61,16],[62,66,11],[67,72,14],[73,75,10]],
    7:[[46,51,9],[55,61,11]]
  },
  'mahler-finale':{
    0:[[16,21,11],[22,29,14],[46,53,12],[58,63,15],[64,70,12],[71,80,9]],
    7:[[24,29,7],[36,39,9]]
  }
};
function breath(id,t,p,clock){
  const phrases=cantabile[id]?.[t.channel];
  if(!phrases || t.events.some(e=>e.type==='cc' && e.number===1))return;
  const points=new Map(),voices=new Map();
  for(const n of t.notes){
    const tick=Math.round(n.startTime*p.ppq);
    if(!voices.has(tick))voices.set(tick,n);
    else if(n.endTime>voices.get(tick).endTime)voices.set(tick,n);
  }
  const lines=[...voices.values()].sort((a,b)=>a.startTime-b.startTime);
  for(const [i,n] of lines.entries()){
    const start=clock.seconds(n.startTime);
    const end=clock.seconds(Math.min(n.endTime,lines[i+1]?.startTime??Infinity));
    if(end-start<.55)continue;
    const bar=clock.locate(n.startTime).bar;
    const phrase=phrases.find(([a,b])=>bar>=a && bar<=b);
    if(!phrase)continue;
    const peak=Math.min(phrase[2],Math.round(phrase[2]*(end-start)/.98));
    const lead=Math.min(.26,(end-start)*.3),tail=Math.min(.28,(end-start)*.24);
    const span=end-start-lead;
    function set(seconds,value){
      points.set(Math.round(clock.beat(seconds)*p.ppq),Math.round(value));
    }
    set(start+lead,peak*.22);
    set(start+lead+span*.23,peak*.72);
    set(start+lead+span*.46,peak);
    set(end-tail,peak*.84);
    set(end-tail*.48,peak*.54);
    set(end-.011,0);
  }
  for(const [tick,value] of points)t.events.push({beat:tick/p.ppq,type:'cc',number:1,value});
  t.events.sort(require('../js/project').events.compare);
}
// The accompaniment under the muted strings is marked pp. Save the weight
// for the next entrance. In the later clarinet thirds (p.108) G3 is struck
// by three desks on the same sample. Share that attack, keep the written
// timpani sf and the low strings p, then let the two answers recede.
function pizzicati(t,clock){
  const seat=t.channel-10;
  if(seat<0||seat>4)return;
  for(const n of t.notes){
    const {bar,start}=clock.locate(n.startTime),offset=n.startTime-start;
    let weight=1;
    if(bar>=186&&bar<=193 && seat>=2){
      const pp=[.71,.62,.69][seat-2];
      weight=pp+(1-pp)*bound((bar-189+offset/6)/5,0,1);
    }else if(bar===206 && offset>=3){
      weight=[.84,.66,n.midiNote===55?.61:.9,.6,.6][seat];
    }else if(bar===207){
      weight=(offset<3?[.76,.66,.64,.67,.67]:[.68,.57,.63,.57,.57])[seat];
    }else if(bar===208){
      weight=seat>=3?.73:.8;
    }
    if(weight!==1)n.velocity=Math.max(1,Math.round(n.velocity*weight));
  }
}
// Schmidt pp. 103–105: con sordini, pp then sempre div. e ppp. These are
// two divided, very high chords, each inside the horn/clarinet line. Shape
// one envelope per bow, not one per note of the chord. At letter G return
// to the normal attack. On p.108, leave the clarinet thirds at the front.
function siciliana(t,p,clock){
  pizzicati(t,clock);
  const violins=t.channel===10||t.channel===11;
  if(!violins && t.channel!==2)return;
  const expressions=new Map(t.events.filter(e=>e.number===11).map(e=>[Math.round(e.beat*p.ppq),e.value]));
  const rows=[...expressions],key=b=>Math.round(b*p.ppq);
  const put=(at,value)=>expressions.set(key(clock.beat(at)),value);
  let last=-1;
  for(const n of t.notes){
    if(n.startTime===last)continue;
    last=n.startTime;
    const b=clock.locate(last).bar,start=clock.seconds(last),end=clock.seconds(n.endTime),len=end-start;
    if(violins?(b<186||b>189||len<.75):(b<206||b>207||len<.6))continue;
    const l=key(last),r=key(n.endTime);
    // Keep the underlying dynamics and superimpose only the bow or breath.
    const get=tick=>rows.findLast(([k])=>k<=tick)[1];
    const swell=violins?
      [[0,-12],[.09,-4.5],[.23,-1.2],[b===187?.52:.42,0],[.67,-.8],[.83,-2.5],[.96,-8],[1,-12]]:
      [[0,-2.8],[.1,-1],[.35,0],[.61,b===206?.6:-.4],[.88,-.5],[1,-2.2]];
    for(const [tick] of rows)if(tick>=l&&tick<r)expressions.delete(tick);
    const steps=Math.ceil(len/.048);
    for(let i=0;i<steps;i++){
      const at=start+len*i/steps;
      put(at,trim(get(key(clock.beat(at))),shade(swell,i/steps)));
    }
    expressions.set(r,get(r));
  }
  t.events=t.events.filter(e=>e.number!==11);
  for(const [tick,value] of expressions)t.events.push({type:'cc',beat:tick/p.ppq,number:11,value});
  if(!violins){
    // Let the high clarinet pair bloom after the tongue. Return CC74 to
    // the preceding muted passage's 58 before the oboe takes over.
    for(const [beat,value] of [[562,45],[562.25,47],[562.5,49],[563,51],[563.5,53],[564,51],
      [564.5,49],[565,50],[566,52],[567,54],[568,50],[568.75,53],[569.5,55],[571.75,58]])
      t.events.push({type:'cc',beat,number:74,value});
  }
  t.events.sort(require('../js/project').events.compare);
}

const shadeBySeat={
  'mahler-viii':{0:-3,1:-3,2:-2,3:-6,4:-3,5:-1,10:-1,11:-2,13:-2},
  'mahler-finale':{0:-2,1:-3,2:-1,3:-5,4:-3,5:-2,10:-1,11:-2,13:-2},
  'don-juan':{0:-5,1:-3,5:-2,6:-1,10:-1,15:-4},
  'don-juan-horns':{0:-4,1:-3,2:-2,10:-2,13:-3},
  'gaelic':{1:-2,2:-2,4:-1,6:-2,10:-4,11:-3},
  'rite-opening':{6:-3,10:-2,11:-1},
  'rite-augurs':{5:-2,10:-1,12:-1}
};
function mix(id,p){
  const clock=require('../js/project').clock(p),plan=parts[id];
  if(!plan)throw Error('Missing performance '+id);
  if(id.startsWith('mahler-'))unisons(p,clock);
  for(const track of p.tracks){
    breath(id,track,p,clock);
    const [gain,pan,attack,release,space,points]=plan[track.channel];
    const stock=track.patch.startsWith('128:');
    track.fontId=stock?'builtin':'ensemble';
    track.fontName=stock?'TimGM6mb.sf2':'KeyMidi-Ensemble.sf2';
    const brightness=(track.tone?.brightness||0)+(shadeBySeat[id]?.[track.channel]||0);
    track.tone={...track.tone,brightness,attack,release};
    // CC7 and CC11 are squared in the SF2 default modulators. Preserve each
    // program's own trim, including the arco / pizzicato changes. Fold any
    // remaining headroom into expression, rather than clipping CC7 at 127.
    let spill=0;
    for(const event of track.events){
      if(event.type!=='cc')continue;
      if(event.number===7){
        const target=event.value*10**(gain/40);
        event.value=trim(event.value,gain);
        spill=target>127?40*Math.log10(target/127):0;
      }else if(event.number===10)event.value=pan;
      else if(event.number===91)event.value=Math.min(127,event.value+Math.round(space*2.6));
      else if(event.number===11&&event.beat<p.midiEnd){
        const {bar,start}=clock.locate(event.beat);
        const relative=bar+(event.beat-start)/clock.meter(event.beat).bar;
        event.value=trim(event.value,spill+shade(points,relative));
      }
    }
    if(id==='gaelic')siciliana(track,p,clock);
  }
  return p;
}
module.exports=Object.assign(mix,{hall});
