export const ULTIMATES=Object.freeze({
 kurama:Object.freeze({id:'tailed-beast-bomb',label:'Kurama’s Tailed Beast Bomb',warmup:1.43,total:4.54,pressure:.19,recharge:8,launch:1.14,flight:1.25,push:2.28,reaction:'knockback'}),
 barrage:Object.freeze({id:'uzumaki-barrage',label:'Naruto 5K Uzumaki Barrage',warmup:.99,total:4.52,pressure:.16,recharge:8,launch:1.31,flight:2.59,push:.94,reaction:'knockback'}),
 wind:Object.freeze({id:'rasenshuriken',label:'True Wind Style: Rasenshuriken',warmup:1.24,total:3.83,pressure:.18,recharge:8,launch:.86,flight:1.42,push:1.66,reaction:'knockback'}),
 mega:Object.freeze({id:'massive-rasengan-mega-barrage',label:'Sage Art: Massive Rasengan Mega Barrage',warmup:1.07,total:4.60,pressure:.22,recharge:8,launch:1.16,flight:1.72,push:1.38,reaction:'knockback'})
});
const map=new Map(Object.values(ULTIMATES).map(v=>[v.id,v]));
export const ultimateByElement=id=>map.get(id);
