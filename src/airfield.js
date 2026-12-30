// Arena dimensions in scene units. Angles follow Three's LatheGeometry.
export const SKY={ radius:8.68, y:4, approach:5.24,
  deckInner:7.55, deckBottom:3.58, deckLip:4.27, screen:9.74, crown:5.12 };
export const gravity=92;
export const VOLCANO={ toe:3.35, inner:4, outer:7.15, height:1.05, spread:.41,
  angles:Array.from({length:4},(_,j)=>Math.PI*(.25+j*.5)) };
export const STORM={ eye:2.75, inner:6.25, outer:7.65 };
export const bowlY=(x,z)=>.0125*(x*x+z*z);
// Taper the side lips so a top cutting across the ramp has no vertical step.
export function rampY(r,d) {
  if(d>=VOLCANO.spread||r>VOLCANO.outer||r<VOLCANO.toe)return 0;
  return VOLCANO.height*Math.min((VOLCANO.outer-r)/(VOLCANO.outer-VOLCANO.inner),
    (r-VOLCANO.toe)/(VOLCANO.inner-VOLCANO.toe))*
    Math.min(1,(VOLCANO.spread-d)/.14);
}
