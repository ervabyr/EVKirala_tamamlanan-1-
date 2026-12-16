export const wrap = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
export const daysBetween=(a,b)=>Math.ceil((new Date(b)-new Date(a))/86400000);
export const chargeFee=(delivery,returned)=>Math.ceil(Math.max(0,delivery-returned)/10)*150;
export function lateFee(daily,due,returned){
  const h=Math.max(0,Math.ceil((new Date(returned)-new Date(due))/3600000));
  if(!h) return 0;
  if(h>4 && h<=24) return Number(daily);
  if(h>24) return Math.ceil(h/24)*Number(daily);
  return h*Number(daily)*.1;
}
