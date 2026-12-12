// Art styles are independent from damage. The direction is sampled from the
// live skinned socket and never determines whether a diagnostic hit is valid.
export function attackStyle(action,label='',isHeavy=false,kick=false){
 const n=(action+' '+label).toLowerCase();
 if(n.includes('aerial'))return 'aerial';
 if(n.includes('spin'))return 'spin';
 if(n.includes('roundhouse'))return 'roundhouse';
 if(n.includes('uppercut')||n.includes('rising left')||n.includes('launcher'))return 'uppercut';
 if(kick)return 'kick';
 if(n.includes('cross')||n.includes('straight'))return 'cross';
 if(isHeavy||n.includes('heavy'))return 'heavy';
 return 'jab';
}
export const IMPACT_STYLE=Object.freeze({
 jab:{preset:'jab',color:0xffcf8a,scale:.79,radius:.20,sound:'punch'},
 cross:{preset:'impact',color:0xffb164,scale:.86,radius:.25,sound:'cross'},
 uppercut:{preset:'uppercut',color:0xffde9b,scale:.94,radius:.43,sound:'uppercut',accent:'spark'},
 heavy:{preset:'heavy',color:0xffa346,scale:.97,radius:.57,sound:'heavy'},
 kick:{preset:'kick',color:0xffb476,scale:.86,radius:.36,sound:'kick'},
 roundhouse:{preset:'roundhouse',color:0xffb052,scale:1.0,radius:.47,sound:'roundhouse',accent:'dust'},
 spin:{preset:'spin-impact',color:0xeba5ff,scale:1.04,radius:.48,sound:'roundhouse',accent:'spark'},
 aerial:{preset:'aerial-impact',color:0xaff6ff,scale:.87,radius:.44,sound:'aerialKick'},
 block:{preset:'block',color:0x74edff,scale:.89,radius:.34,sound:'block'},
 parry:{preset:'parry',color:0xf8bcff,scale:.82,radius:.32,sound:'parry',accent:'spark'},
 ground:{preset:'ground-slam',color:0xd4ba9b,scale:1.11,radius:.83,sound:'ground',accent:'dust'},
});
