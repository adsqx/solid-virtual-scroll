// Isolated CPU stages, not frames. The browser harness measures the user-visible result.
import { HeightIndex } from '../src/engine.ts';
import { buildKeyIndex, sparseGaps } from '../src/window-stages.ts';
import { createCoarseEstimator } from '../src/coarse.ts';
import { writeFile } from 'node:fs/promises';
const rows=Array.from({length:5000},(_,i)=>({id:'m'+i,text:'Market '+i+' has a variable row. '.repeat(1+i%19)}));
const key = r => r.id;
const oldKeys=()=>{const keys=rows.map(key),lookup=new Map(keys.map((k,i)=>[k,i]));if(keys.length!==lookup.size)throw Error('duplicate');return {keys,lookup}};
const {keys,lookup}=buildKeyIndex(rows,key), heights=rows.map((_,i)=>20+10*(i%9)), tree=new HeightIndex(heights);
const predict=createCoarseEstimator(320,{font:'14px Arial',lineHeight:20,padding:24});
let seq=0, sink=0;
const fns={
 'key-index:pair-array':()=>oldKeys().lookup.size,
 'key-index:single-pass':()=>buildKeyIndex(rows,key).lookup.size,
 'text-estimate:5000':()=>{let sum=0;for(const row of rows)sum+=predict(row.text);return sum;},
 'height-index:build5000':()=>new HeightIndex(heights).total,
 'height-index:point-updates1000':()=>{for(let i=0;i<1000;i++)tree.set((seq++*37)%rows.length,30+(seq%31));return tree.total;},
 'prefix:1000':()=>{let sum=0;for(let i=0;i<1000;i++)sum+=tree.offset((i*37)%rows.length);return sum;},
 'range:1000':()=>{let sum=0;for(let i=0;i<1000;i++){const [a,b]=tree.range((i*3791)%tree.total,700,40);sum+=a+b;}return sum;},
 'gaps:40':()=>sparseGaps(keys.slice(500,540),lookup)?.size??0,
};
const r={runtime:process.version,unit:'ms per complete named invocation',rounds:21,rows:rows.length,data:{},sink:0};
for(let rep=-5;rep<r.rounds;rep++){const names=Object.keys(fns);if(rep%2)names.reverse();for(const n of names){const t=performance.now();for(let i=0;i<24;i++)sink+=fns[n]();const ms=(performance.now()-t)/24;if(rep>=0)(r.data[n]??=[]).push(ms);}}
r.sink=sink;await writeFile(process.argv[2]??'bench/results/stages-cpu.json',JSON.stringify(r,null,2)+'\n');
