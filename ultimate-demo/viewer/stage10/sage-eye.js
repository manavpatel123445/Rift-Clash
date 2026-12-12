// Changes only the blue pixels of each existing iris texture; pupil, sclera,
// UVs, gaze, morphs, mesh and source texture stay untouched.
export function installSageEye(m){
 const old=m.onBeforeCompile;
 const sage={value:0};m.userData.sageIris=sage;
 m.onBeforeCompile=function(s,r){
  old?.call(this,s,r);s.uniforms.riftSage=sage;
  s.fragmentShader='uniform float riftSage;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   vec3 iris=diffuseColor.rgb;
   float blueMask=smoothstep(.035,.18,iris.b-iris.r)*smoothstep(.018,.09,iris.g-iris.r);
   vec3 amber=vec3(.15,.061,.008)+max(iris.r,max(iris.g,iris.b))*vec3(.96,.53,.078);
   diffuseColor.rgb=mix(iris,amber,blueMask*riftSage);
  `);
 };
 m.customProgramCacheKey=()=> 'rift-sage-iris-v1';
}
