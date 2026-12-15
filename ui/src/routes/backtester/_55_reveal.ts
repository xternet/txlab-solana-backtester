export function reveal(panel:HTMLElement,before:DOMRect) {
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const after=panel.getBoundingClientRect();
  const options={duration:540,easing:'cubic-bezier(.4,0,.25,1)'};
  const motions:Animation[]=[];
  if(after.width)motions.push(panel.animate([
    {transform:`translate(${before.x-after.x}px,${before.y-after.y}px)`,width:before.width+'px',height:before.height+'px'},
    {transform:'translate(0,0)',width:after.width+'px',height:after.height+'px'}
  ],options));
  const result=panel.parentElement?.querySelector('.work-main');
  if(result)motions.push(result.animate([{opacity:.18,filter:'blur(3px) grayscale(1)'},{opacity:1,filter:'none'}],options));
  // Start after the chart's first layout, even on a long run.
  for(const motion of motions)motion.pause();
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    for(const motion of motions){motion.currentTime=0;motion.play()}
  }));
}
