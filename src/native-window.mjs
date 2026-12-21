/** A DOM-free window for existing document scrollers. No height hint is required.
 * Uniform estimates use arithmetic, without allocating per-item buffers.
 * Lazy Fenwick corrections are allocated only after observing a real difference.
 * .set() expects row pitch, including a CSS gap if present.
 */
export class NativeWindow {
  #n; #estimate; #changes; #tree; #delta=0;
  constructor(count, estimate=48) {
    if(!Number.isSafeInteger(count)||count<0||count>0x3fffffff) throw RangeError('Invalid row count');
    this.#n=count; this.#estimate=Number.isFinite(estimate)&&estimate>0?estimate:48;
  }
  get length(){return this.#n;}
  get total(){return this.#n*this.#estimate+this.#delta;}
  get uniform(){return !this.#changes?.size;}
  height(i){return i>=0&&i<this.#n ? this.#estimate+(this.#changes?.get(i)??0) : 0;}
  offset(i){
    i=Math.max(0,Math.min(this.#n,Math.trunc(i)||0));
    if(i===this.#n)return this.total;
    let sum=i*this.#estimate;
    if(!this.uniform)for(;i;i-=i&-i)sum+=this.#tree[i];
    return sum;
  }
  set(i,h){
    if(!Number.isInteger(i)||i<0||i>=this.#n||!Number.isFinite(h)||h<=0)return false;
    const d=h-this.#estimate, prev=this.#changes?.get(i)??0;
    if(Math.abs(d-prev)<.01)return false;
    this.#changes??=new Map;this.#tree??=new Float64Array(this.#n+1);
    if(d===0)this.#changes.delete(i);else this.#changes.set(i,d);
    this.#delta+=d-prev;
    for(let k=i+1;k<=this.#n;k+=k&-k)this.#tree[k]+=d-prev;
    if(!this.#changes.size){this.#delta=0;this.#tree=undefined;}
    return true;
  }
  at(y){return this.#bound(y,true);}
  #bound(y,inclusive){
    if(!this.#n||!(y>0))return 0;
    if(y>=this.total)return this.#n-1;
    if(this.uniform)return Math.max(0,Math.min(this.#n-1,(inclusive?Math.floor(y/this.#estimate):Math.ceil(y/this.#estimate)-1)));
    let acc=0,count=0;
    for(let bit=2**Math.floor(Math.log2(this.#n));bit;bit=Math.floor(bit/2)){
      const next=count+bit;if(next>this.#n)continue;
      const sum=acc+bit*this.#estimate+this.#tree[next];
      if(sum<y||(inclusive&&sum===y)){count=next;acc=sum;}
    }
    return Math.min(this.#n-1,count);
  }
  range(y,viewport,budget=0){
    if(!this.#n)return [0,0];
    const top=Math.max(0,Math.min(this.total,y||0)),first=this.at(top);
    const end=Math.max(first+1,this.#bound(Math.min(this.total,top+Math.max(0,viewport||0)),false)+1);
    const width=Math.min(this.#n,Math.max(end-first,Math.floor(budget)||0));
    const a=Math.max(0,Math.min(this.#n-width,first-Math.floor((width-end+first)/2)));
    return [a,a+width];
  }
}
