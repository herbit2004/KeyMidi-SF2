'use strict';
const icons = {
  folder:'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18',
  chain:'M9.5 14.5 14.5 9.5M7.6 11.4l-2 2a4 4 0 0 0 5.7 5.7l2.2-2.2M10.5 7.1l2.2-2.2a4 4 0 0 1 5.7 5.7l-2 2',
  unchain:'m7 11-2 2a4 4 0 0 0 6 6l2-2m-2-10 2-2a4 4 0 0 1 6 6l-2 2M3 3l18 18',
  history:'M3 11a9 9 0 1 1 3 8m-3-9V4m0 6h6m3-3v5l3 2',
  archive:'M4 8v12h16V8M3 4h18v4H3ZM9 12h6',
  flag:'M5 21V3m0 1h14l-3 5 3 5H5',
  bin:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  paste:'M8 5H5v16h14V5h-3M9 3h6v4H9Zm0 9h6m-6 4h4',
  wave:'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
  arrow:'M4 12h15m-6-6 6 6-6 6',
  list:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
  curve:'M3 17h3c7 0 5-11 12-11h3M3 6h1M20 17h1',
  cue:'M12 3v4m0 10v4M3 12h4m10 0h4M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0Z',
  right:'M9 5l7 7-7 7',
  collection:'M3 5v14M7 5v14M11 6h4v13h-4zM18 5l3 13',
  shuffle:'M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c2 0 4-2 5-4m4-5c1-2 3-3 5-3h2m-3-3 3 3-3 3',
  refresh:'M3 10a9 9 0 0 1 15.8-3.9L21 9m0-6v6h-6M21 14a9 9 0 0 1-15.8 3.9L3 15m0 6v-6h6',
  overlay:'M3 3v18M7 6h5m3 2h6M7 11h10M10 15h5m3 2h3M6 19h7',
  parts:'M3 3v18M21 12H3M7 6h5m3 2.5h5M7 17h3m3-1h6M9 20h4',
  clips:'M3 4h8v4H3zM14 4h7v4h-7zM6 10h13v4H6zM3 16h8v4H3z',
  join:'M8 5H3v14h5M16 5h5v14h-5M7 12h10m-7-3-3 3 3 3m4-6 3 3-3 3',
  copy:'M8 8h12v12H8zM4 15V4h11M11 14h6m-3-3v6',
  favorite:'m12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.8l6.5-.9Z',
  mixer:'M5 3v3m0 5v10M12 3v10m0 5v3M19 3v5m0 5v8M3 6h4v5H3zM10 13h4v5h-4zM17 8h4v5h-4z',
  split:'M8 8 21 20M8 16 21 4M9 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm0 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  edit:'M3 5h7v3H3zM12 10h9v3h-9zM5 16h11v3H5z',
  hold:'M5.5 9a6.5 6.5 0 0 1 13 0v6a6.5 6.5 0 0 1-13 0ZM12 3v7M6 10h12',
  undo:'M8 5 3 10l5 5M4 10h10a6 6 0 0 1 0 12h-3',
  redo:'m16 5 5 5-5 5m4-5H10a6 6 0 0 0 0 12h3',
  plus:'M5 12h14M12 5v14', minus:'M5 12h14',
  open:'M2 18V6q0-2 2-2h5l2 3h8q2 0 2 2M2 18l2-7h18l-2 8a1 1 0 0 1-1 1H4q-2 0-2-2Z',
  save:'M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
  down:'m7 10 5 5 5-5', up:'m7 14 5-5 5 5',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.8 2.4Q12 12.5 12 14m0 3v.1',
  home:'M5 5v14M19 5 9 12l10 7Z', stop:'M6 6h12v12H6Z',
  play:'M7 4.7v14.6L19 12Z',pause:'M6 5h3v14H6ZM15 5h3v14h-3Z',
  record:'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0Z',
  loop:'m16 2 4 4-4 4M3 11V9q0-3 3-3h13M8 22l-4-4 4-4m13-1v2q0 3-3 3H5',
  click:'M3 20 9 4h5l6 16ZM6 16h11m-6 0 9-11M14 8l3 2',
  select:'m4 3 6 18 2.5-8.5L21 10Z', pencil:'M4 16 16.5 3.5a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1Zm10-10 4 4',
  erase:'m3.5 13.5 10-10q1.5-1.5 3 0l4 4q1.5 1.5 0 3L11 20H7l-3.5-3.5q-1.5-1.5 0-3ZM8 9l7 7M11 20h10',
  magnet:'M4 4h5v9a3 3 0 0 0 6 0V4h5v9a8 8 0 0 1-16 0ZM4 9h5m6 0h5',
  fit:'M2 5v14M22 5v14M5 12h14m-11-3-3 3 3 3m8-6 3 3-3 3',
  expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',collapse:'M9 4v5H4m11-5v5h5m-5 11v-5h5M9 20v-5H4',
  bank:'m2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  velocity:'M5 20v-9m7 9V4m7 16v-6M3 11h4m3-7h4m3 10h4',
  more:'M5.5 12a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0M12.75 12a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0M20 12a.75.75 0 1 1-1.5 0 .75.75 0 1 1 1.5 0',
  piano:'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM7 4v9h2V4m6 0v9h2V4M8 13v7m8-7v7',
  guitar:'M14.5 7 19 2l3 3-5 4.5m-1 0q2 4-2 5-2 0-2 3-1 7-8 2-5-6 2-8 2 0 3-3 1-3 5-1l2 2Zm-6 4 6-6M6 15l3 3',
  strings:'M20 3 9 14m2-7c2-2 8 3 6 6-3-1-4 1-3 3-1 5-5 8-10 3s-2-9 3-10c2 1 4 0 4-2ZM7 13l4 4M15 20l6-6',
  drums:'M2 10c0-4 20-4 20 0s-20 4-20 0Zm0 0v7c0 4 20 4 20 0v-7M4 2l8 7M20 2l-5 7M4 12l4 7 4-6 4 6 4-7',
  sax:'M3 5l3-2q4-2 5 3l2 9a1.6 1.6 0 0 0 3-.5q0-3-2-5l8-2q-2 3-2 8a5.6 5.6 0 0 1-11 1L7 5M6 9h3m-2 4h3m-2 4h2',
  mallets:'M2 12v9m5-10v9m5-9v8m5-9v8m5-9v8M2 14l20-3M5 3l4 4m-6-5a1.5 1.5 0 1 0 3 1 1.5 1.5 0 1 0-3-1Zm12 5 4-4m0-1a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0Z',
  trumpet:'M2 9h13q4 0 7-4v12q-3-4-7-4H7a3 3 0 0 0 0 6h7q3 0 3-3M2 7v4m5-5v10m3-10v10m3-10v10',
  slide:'M2 6h7q3 0 6-3v8Q12 8 9 8H5a3 3 0 0 0 0 6h14a3 3 0 0 1 0 6H7a3 3 0 0 1-3-3m7-3v6m5-6v6',
  organ:'M3 21V11m4 10V6m5 15V3m5 18V6m4 15V11M2 21h20M2 16h20',
  note:'M8 17V6l12-3v11M8 17a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0Zm12-3a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0Z',
  reset:'M4 4v6h6M4 10a8 8 0 1 1 1 7',
  widen:'M2 5v14M22 5v14M5 12h14m-4-4 4 4-4 4M9 8l-4 4 4 4',
  pedal:'M3 17h18v3H3ZM4 13l12-9q3-2 4 1l1 2-12 6Z',
  keyboard:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M6 12h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M9 15h6',
  midi:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM6.5 12v.3M9 8v.3M12 6v.3M15 8v.3M17.5 12v.3M11 19h2',
  panic:'M5 10H2l3 5m-3-5h3m3-1v6m4-9v12m4-10v8m4-5v2M3 3l18 18',
  eye:'M2 12q10-15 20 0-10 15-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  hide:'m3 3 18 18M2 12q2-3 5-5m4-2q7-1 11 7l-3 4M2 12q6 10 14 6',
  close:'M6 6l12 12M6 18 18 6',check:'m4 12 5 5L20 6',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  speaker:'M3 9h4l5-4v14l-5-4H3Zm13 0q3 3 0 6m3-9q5 6 0 12',
};
function icon(name) {
  const fill = ['play','pause','home','record','stop','select','more'].includes(name) ? 'currentColor' : 'none';
  return '<svg viewBox="0 0 24 24" width="18" height="18" stroke-width="1.8" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path fill="'+fill+'" d="'+icons[name]+'"/></svg>';
}
function patchIcon(patch) {
  const [bank,n]=patch.split(':').map(Number);
  if(bank===128)return 'drums';
  if(n>=11 && n<=13)return 'mallets';
  if(n>=16 && n<=19)return 'organ';
  if(n===56 || n===59)return 'trumpet';
  if(n===57)return 'slide';
  if(n>=64 && n<=67)return 'sax';
  return n<8 ? 'piano' : n>=24 && n<40 ? 'guitar' : n>=40 && n<52 ? 'strings' : 'note';
}
