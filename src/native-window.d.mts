/** DOM-free geometry for an external/document scroll surface. Heights are estimates until measured. */
export declare class NativeWindow {
 constructor(count: number, estimate?: number);
 readonly length: number; readonly total: number; readonly uniform: boolean;
 height(index:number):number; offset(index:number):number; at(y:number):number;
 set(index:number,height:number):boolean;
 range(y:number,viewport:number,budget?:number):[number,number];
}
