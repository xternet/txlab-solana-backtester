export function runNote(message:string) {
  const expired=/^(\d+) entry signal\(s\) expired at a missing next candle\.$/.exec(message);
  if(expired)return expired[1]+(expired[1]==='1'?' entry skipped':' entries skipped')+' because the next candle was missing.';
  return message.includes('open position(s) have stale final marks')
    ? 'Open positions use the last available price, which may be out of date.'
    : message;
}
