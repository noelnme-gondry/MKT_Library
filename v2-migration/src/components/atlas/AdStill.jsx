// Original illustrations for the two sample videos. The poster is part of
// the drill-down button, not a player or a representation of uploaded media.
function Food(){
 return <>
  <path fill="#fffbec" d="M-57-29 Q-57-40-43-40H-2V40H-44Q-57 40-57 26Z"/>
  <path stroke="#e7dab9" strokeWidth="3" d="M-47-19l3-2m8-9 4 2m3 12 1-3m11-8 3-1m-30 49 3 2m5 7 4-2m9-5-2-3m12 10 2-2m-1-15-3 1"/>
  <path fill="#4e8861" strokeWidth="1.6" d="M55 23q6 14-8 16H5V8q-6-11 4-13-9-10 3-16-4-17 9-14 4-11 15-2 13-7 17 5 13 5 0 16 10 4 0 12 12 12 2 27Z"/>
  {[-1,0,1].map(i=><g key={i} transform={"translate(27,"+(i*10-18)+") rotate(13)"}><rect x="-18" y="-5" width="36" height="13" rx="6" fill="#ffa46c"/><path stroke="#ffe3ad" d="M-9-3l6 9m2-9 6 9m2-9 6 9"/></g>)}
  <g fill="#ef563e" strokeWidth="1.6"><circle cx="39" cy="21" r="12"/><circle cx="16" cy="23" r="10"/></g>
  <path stroke="#ffbc8f" d="M34 20q0-4 4-5m-25 7q0-3 3-4"/>
  <path fill="#fffcf3" strokeWidth="1.7" d="M-9-6c3 12-10 14-16 20-11 8-18 0-23-5-11-12 2-21 9-24 10-8 29-4 30 9Z"/>
  <circle cx="-29" cy="-2" r="11" fill="#ffb328" stroke="#ee8c29" strokeWidth="1.5"/>
  <path d="M-35-3q0-4 5-5" stroke="#fff4bd" strokeWidth="3"/>
 </>
}
function Shine({x,y,size=1}){
 return <path transform={"translate("+x+" "+y+") scale("+size+")"} d="M0-14Q2-2 12 0Q2 2 0 14Q-2 2-12 0Q-2-2 0-14Z" fill="white" stroke="none"/>;
}
export default function AdStill({wash=false}){
 const outline="#173749";
 return <svg aria-hidden="true" className="flStill" viewBox="0 0 280 172" fill="none" strokeLinecap="round" strokeLinejoin="round">
  <path fill={wash?"#8ddcdb":"#ffca75"} d="M0 0h280v172H0z"/>
  {wash?<g>
    <path d="M0 142q55-45 129-2t151-41v73H0Z" fill="#51c1c4"/>
    <path d="M0 122q56-37 133-4t147-39" stroke="#d4f8f4" strokeWidth="3"/>
   </g>:<g transform="rotate(-16 40 50)">
    <path fill="#ffac55" d="M0-16h80v240H0z"/>
    {Array.from({length:9},(_,i)=><path key={i} stroke="#ffe2a3" opacity=".76" strokeWidth="2" d={"M-46 "+(i*25-8)+"h126M"+(i*23-43)+" -10v214"}/>)}
   </g>}
  <g stroke={outline} strokeWidth="2.6" transform={wash?"translate(151 98) rotate(15) skewX(-8)":"translate(131 83) rotate(-14) skewX(6)"}>
   <rect x="-78" y="-57" width="152" height="112" rx="23" transform="translate(12 22)" fill={wash?"#298d97":"#db7f45"} stroke="none"/>
   {!wash&&<g transform="translate(53 -16) rotate(21)">
    <rect x="-73" y="-52" width="141" height="112" rx="19" fill="#d66944"/>
    <rect x="-73" y="-58" width="141" height="112" rx="19" fill="#ff8152"/>
    <rect x="-64" y="-50" width="123" height="96" rx="14" stroke="#ffb87a" strokeWidth="4"/>
   </g>}
   <rect x="-74" y="-45" width="148" height="111" rx="21" fill="#1b7375"/>
   <rect x="-75" y="-55" width="150" height="111" rx="19" fill="#599e91"/>
   <rect x="-69" y="-49" width="138" height="98" rx="15" fill="#fffbdf"/>
   <rect x="-59" y="-40" width="118" height="80" rx="11" fill="#e4e4ca" strokeWidth="1.8"/>
   {wash?<g>
    <path d="M-54 34v-58q0-10 10-10h98" stroke="#b5c6b7" strokeWidth="5"/>
    <path d="M-5-38h9v77h-9z" fill="#fffde3" strokeWidth="1.8"/>
   </g>:<Food/>}
   <rect x="-18" y="53" width="36" height="9" rx="3" fill="#ffb559"/>
  </g>
  {wash?<g>
   <path fill="#deffff" d="M105-6h36l21 94q27-39 40-23t-23 36q24 11 13 21t-34-9q-31 20-38 3t22-17q-32-17-18-27 10-7 13 5Z"/>
   <path d="m114-4 26 80m-15-82 24 90m-13-84 17 69" stroke="#80dadd" strokeWidth="3"/>
   <g stroke="#ecffff" strokeWidth="3"><circle cx="54" cy="95" r="7"/><circle cx="70" cy="74" r="3"/><circle cx="223" cy="35" r="9"/><circle cx="245" cy="51" r="3"/></g>
   <Shine x={92} y={45}/><Shine x={207} y={136}/><Shine x={174} y={41} size={.6}/>
  </g>:<g>
   <path d="M38 87l-15-5m19-6L30 63m19 4-4-12" stroke={outline} strokeWidth="3"/>
   <Shine x={85} y={23} size={.8}/><Shine x={228} y={109}/><Shine x={245} y={95} size={.6}/>
  </g>}
 </svg>
}
