export interface NavigationPreferences { dwellMs:number|null; method:'dwell-only'|'blink'; size:'large'|'larger'; pointerVisible:boolean }
const defaults:NavigationPreferences={dwellMs:null,method:'blink',size:'large',pointerVisible:true}
class NavigationSettings {
 private value={...defaults};private listeners=new Set<()=>void>()
 snapshot=()=>this.value
 subscribe=(fn:()=>void)=>{this.listeners.add(fn);return()=>{this.listeners.delete(fn)}}
 update(patch:Partial<NavigationPreferences>){this.value={...this.value,...patch};if(this.value.dwellMs!==null)this.value.dwellMs=Number.isFinite(this.value.dwellMs)?Math.max(700,Math.min(2000,this.value.dwellMs)):null;this.value.method=this.value.method==='blink'?'blink':'dwell-only';this.value.size=this.value.size==='larger'?'larger':'large';this.listeners.forEach(fn=>fn())}
 reset(){this.value={...defaults};this.listeners.forEach(fn=>fn())}
}
const key=Symbol.for('omnisign.navigation.settings.v1'), stores=globalThis as unknown as Record<symbol,NavigationSettings|undefined>
export const navigationSettings=stores[key]??new NavigationSettings();stores[key]=navigationSettings
