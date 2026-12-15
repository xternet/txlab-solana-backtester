export async function copyReport(text: string) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const box=document.createElement('textarea');
  box.value=text;
  box.style.cssText='position:fixed;left:8px;top:8px;opacity:0';
  const previouslyFocused=document.activeElement;
  (previouslyFocused?.closest('dialog[open]') ?? document.body).append(box);
  try {
    box.focus();
    box.select();
    if (!document.execCommand('copy')) throw new Error('Clipboard access unavailable');
  } finally {
    box.remove();
    if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus({preventScroll:true});
  }
}

export function downloadReport(data: unknown, filename: string) {
  downloadBlob(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),filename);
}

export function downloadBlob(data: Blob, filename: string) {
  const href=URL.createObjectURL(data);
  const anchor=document.createElement('a');
  anchor.href=href;
  anchor.download=filename;
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(href),1000);
}
