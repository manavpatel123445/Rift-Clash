// Independent offline takes, isolated from the normal combat controller.
const sequences={
 kurama:{module:'./ultimate-take.js',export:'UltimateTake',label:'Kurama · Tailed Beast Bomb'},
 barrage:{module:'./ultimate-barrage.js',export:'BarrageTake',label:'Naruto · 5K Uzumaki Barrage'},
 mega:{module:'./ultimate-mega.js',export:'MegaTake',label:'Sage Art · Massive Rasengan Mega Barrage'},
 wind:{module:'./ultimate-wind.js',export:'WindTake',label:'True Wind Style · Rasenshuriken'}
};
export async function createCinematic(d,opts={}){
 const sequence=sequences[opts.sequence]?opts.sequence:'kurama',entry=sequences[sequence];
 const Type=(await import(entry.module))[entry.export];
 const branch=opts.branch==='miss'?((sequence==='barrage'||sequence==='mega')?{outcome:'miss'}:{targetEnabled:false,aimHeight:4.35}):
 opts.branch==='block'?((sequence==='barrage'||sequence==='mega')?{outcome:'block'}:{defense:'guard'}):{};
 const take=new Type(d,{...branch,...opts});
 take.sequence=sequence;take.sequenceLabel=entry.label;take.direct=opts.cinematic!==false;
 return take;
}
