import type { EstimateSettings } from "./estimate-core.js";

export function createCoarseEstimator(width:number,settings:EstimateSettings) {
  const size=+(settings.font.match(/(\d+(?:\.\d+)?)px/)?.[1]??16);
  const average=Math.max(1,size*.53);
  // One linear scan; no normalization buffer, split array or per-row font parse.
  return (text:string)=>{
    if(!text.includes("\n")&&!text.includes("\r"))return Math.max(1,Math.ceil(text.length*average/width))*settings.lineHeight+settings.padding;
    let lines=0,start=0,lastBreak=-1;
    for(let i=0;i<text.length;i++){
      const c=text.charCodeAt(i);
      if(c!==10&&c!==13)continue;
      lines+=Math.max(1,Math.ceil(((i-start)*average)/width));
      if(c===13&&text.charCodeAt(i+1)===10)i++;
      start=i+1;lastBreak=i;
    }
    if(lastBreak!==text.length-1||text.length===0)lines+=Math.max(1,Math.ceil(((text.length-start)*average)/width));
    return Math.max(1,lines)*settings.lineHeight+settings.padding;
  };
}
export function estimateCoarse(text:string,width:number,settings:EstimateSettings):number {
  return createCoarseEstimator(width,settings)(text);
}

