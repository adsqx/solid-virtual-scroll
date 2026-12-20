import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCoarseEstimator} from '../src/coarse.ts';

test('single-scan estimator exactly preserves old line and character semantics',()=>{
 const alphabet=['a','z','漢','👩🏽‍💻',' ','\r','\n','\t'];
 const fonts=['14px Arial','18.5px Inter','sans-serif'];
 let seed=81237;
 const rand=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
 for(const font of fonts)for(const width of [1,117,302,880]){
  const settings={kind:'coarse',font,lineHeight:20,padding:24};
  const estimate=createCoarseEstimator(width,settings);
  const average=Math.max(1,+(font.match(/(\d+(?:\.\d+)?)px/)?.[1]??16)*.53);
  for(let i=0;i<1000;i++){
   const text=Array.from({length:rand(73)},()=>alphabet[rand(alphabet.length)]).join('');
   const paragraphs=text.replace(/\r\n?/g,'\n').split('\n');
   if(paragraphs.length>1&&paragraphs.at(-1)==='')paragraphs.pop();
   const lines=paragraphs.reduce((sum,p)=>sum+Math.max(1,Math.ceil(p.length*average/width)),0);
   assert.equal(estimate(text),Math.max(1,lines)*20+24);
  }
 }
});
