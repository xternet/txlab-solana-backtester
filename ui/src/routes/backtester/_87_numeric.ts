// Capture before Svelte reads the field for bindings, formulas and saved settings.
export function numericLimits(form:HTMLFormElement){
  function limit(event:Event){
    const field=event.target;
    if(!(field instanceof HTMLInputElement)||field.type!=='number')return;
    if(field.validity.rangeOverflow)field.value=field.max;
    else if(field.valueAsNumber<0&&field.validity.rangeUnderflow)field.value=field.min;
  }
  form.addEventListener('input',limit,true);
  // Reconcile values saved before the controls had limits.
  queueMicrotask(()=>{
    for(const field of form.querySelectorAll<HTMLInputElement>('input[type=number][max]')){
      if(field.validity.rangeOverflow)field.dispatchEvent(new Event('input',{bubbles:true}));
    }
  });
  return {destroy:()=>form.removeEventListener('input',limit,true)};
}
