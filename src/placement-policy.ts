import type {JSX} from 'solid-js';
/** Public runtime has exactly one row placement: normal flow with missing-space spacers. */
export const placementPolicy = {
  flow: true,
  window(_native:boolean,_origin:()=>number):JSX.CSSProperties { return {display:"contents"}; },
  row(_native:boolean,_offset:()=>number):JSX.CSSProperties | undefined { return undefined; },
};
