// Explicitly aliased into the comparison demo build only. Not a package export or runtime option.
import type {JSX} from 'solid-js';
const arm=typeof location==="undefined"?"spacer":new URLSearchParams(location.search).get("placement")??"spacer";
const rowArm=arm==="transform"||arm==="row-top";
const blockArm=arm==="block"||arm==="block-y"||arm==="block-top"||arm==="block-translate";
if (typeof window!=="undefined") Object.assign(window,{__placementBenchArm:arm});
export const placementPolicy = {
  flow: !(blockArm||rowArm),
  window(native:boolean,origin:()=>number):JSX.CSSProperties {
    if(native||!blockArm)return {display:"contents"};
    const base={position:"absolute",top:"0",left:"0",width:"100%"} as const,y=origin()+"px";
    if(arm==="block-top")return {...base,top:y};
    if(arm==="block-translate")return {...base,translate:"0 "+y};
    return {...base,transform:arm==="block"?"translate3d(0,"+y+",0)":"translateY("+y+")"};
  },
  row(native:boolean,offset:()=>number):JSX.CSSProperties|undefined{
    if(native||!rowArm)return;
    const px=offset()+"px";
    return arm==="row-top"?{position:"absolute",top:px,left:"0"}:{position:"absolute",top:"0",left:"0",transform:"translateY("+px+")"};
  }
};
