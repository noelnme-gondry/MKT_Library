function Wheel({x}){
 return <g transform={"translate("+x+" 115)"}><circle r="33" fill="#f7f5eb" stroke="#16364b" strokeWidth="7"/>
 {[0,30,60,90,120,150].map(a=><path key={a} transform={"rotate("+a+")"} d="M-29 0H29" stroke="#91acac" strokeWidth="1.6"/>)}
 <circle r="6" fill="#16364b"/></g>
}
export default function RideStill({packed}){
 return <svg className="flStill" viewBox="0 0 280 172" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round" fill="none">
 <path d="M0 0h280v172H0z" fill={packed?"#8ddcdb":"#ffca75"}/>
 {packed?<g fill="#315365" stroke="#133247" strokeWidth="4">
  <path d="M17 140 38 44Q41 26 59 26h162q18 0 21 18l21 96z" fill="#fff8e7"/>
  <path d="M35 132 55 50q2-8 10-8h150q8 0 10 8l20 82z"/>
  <path d="M8 132h264v22H8z" fill="#edf2df"/>
  <path d="M22 134h28m180 0h28" stroke="#ff5a33" strokeWidth="12"/>
 </g>:<>
 <circle cx="213" cy="44" r="29" fill="#fff6d0"/>
 <path d="M0 48h40v35h18V65h21v45h119v-18h41V72h41v100H0Z" fill="#f5a452"/>
 <path d="M16 92h50M30 72h66M7 110h23M15 148h249" stroke="#fff4d9" strokeWidth="4"/>
 </>}
 <g transform={packed?"translate(55 15) scale(.72)":"translate(-6 0)"}>
  <Wheel x={packed?116:76}/><Wheel x={packed?146:211}/>
  <g stroke="#14364d" strokeWidth="6">
   <path d={packed?"M116 115 96 59h-7m57 56L175 60l-19-6":"M211 115 183 34h20m-70 81L112 44h-12"}/>
   <path d={packed?"M94 58H70M146 115 100 76l16 39 48-34":"M101 43h26M76 115h57l-10-34Z"}/>
  </g>
  <path d={packed?"M96 72l45 44 25-38":"M76 115l47-34 10 34 63-46"} stroke={packed?"#ffb968":"#2461c5"} strokeWidth="10"/>
  <path d={packed?"M101 73l40 39 21-36":"M76 112l47-34 10 34 63-46"} stroke="#fff4df" strokeWidth="2.6"/>
  <circle cx={packed?141:133} cy="115" r="10" fill="#16364b"/>
  <path d={packed?"M141 115l12 14h10":"M133 115l12 14h10"} stroke="#16364b" strokeWidth="4"/>
 </g>
 </svg>
}
