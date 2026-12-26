import{o,i,n,e,t}from"./shared.js?v=c11c3ec8b2e6";var Xt="relative h-full w-full overflow-hidden",Vt="absolute inset-0 block h-full w-full",Wt={none:0,aperture:1,shadow:2,slot:3},Ht=0.56,lt=1.6,wt=0.8,Ct=Math.PI*2,Yt=`#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`,$t=`#version 300 es
precision highp float;
uniform vec2 uGrid;
uniform float uTime;
uniform float uAmplitude;
uniform float uFrequency;
uniform float uLevels;
uniform float uDecay;
uniform float uReveal;
uniform float uRise;
uniform vec4 uSeed;
uniform sampler2D uPrevious;
out vec4 outColor;

float field(vec2 uv, float t) {
  uv = (uv - 0.5) * uFrequency + 0.5;
  float f = 0.0;
  f += 0.7 * sin(0.5 * uv.x + t / 5.0 + uSeed.x);
  f += 3.0 * sin(1.6 * uv.y + t / 5.0 + uSeed.y);
  f += sin(10.0 * (uv.y * sin(t / 2.0 + uSeed.z) + uv.x * cos(t / 5.0)) + t / 2.0);
  float cx = uv.x + 0.5 * sin(t / 2.0 + uSeed.w);
  float cy = uv.y + 0.5 * cos(t / 4.0 + uSeed.x * 0.7);
  f += 0.4 * sin(sqrt(100.0 * cx * cx + 100.0 * cy * cy + 1.0) + t);
  f += 0.9 * sin(sqrt(75.0 * cx * cx + 25.0 * cy * cy + 1.0) + t);
  f -= 1.4 * sin(sqrt(256.0 * cx * cx + 25.0 * cy * cy + 1.0) + t);
  f += 0.3 * sin(0.5 * uv.y + uv.x + sin(t));
  return f;
}

void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  vec2 uv = (cell + 0.5) / uGrid;
  float s = (0.5 + 0.499 * sin(field(uv, uTime) * uAmplitude)) * mix(1.0 / uLevels, 1.0, uReveal);
  float level = floor(s * uLevels) / max(uLevels - 1.0, 1.0);
  float previous = texelFetch(uPrevious, ivec2(cell), 0).r;
  float lifted = min(level, previous + uRise);
  outColor = vec4(max(lifted, previous * uDecay - 0.004), level, 0.0, 1.0);
}`,Kt=`#version 300 es
precision highp float;
uniform sampler2D uContent;
uniform vec2 uSize;
out vec4 outColor;

void main() {
  float v = texture(uContent, gl_FragCoord.xy / uSize).r;
  outColor = vec4(v * v, 0.0, 0.0, 1.0);
}`,jt=`#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uSize;
uniform vec2 uDirection;
uniform float uSigma;
out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float stride = max(uSigma * 0.55, 0.5);
  float total = 0.0;
  float sum = 0.0;
  for (int i = -7; i <= 7; i++) {
    float x = float(i) * stride;
    float w = exp(-0.5 * x * x / (uSigma * uSigma));
    sum += texture(uSource, uv + uDirection * x / uSize).r * w;
    total += w;
  }
  outColor = vec4(sum / total, 0.0, 0.0, 1.0);
}`,Jt=`#version 300 es
precision highp float;
uniform sampler2D uContent;
uniform sampler2D uGlow;
uniform vec2 uGrid;
uniform vec2 uResolution;
uniform float uPixel;
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uBackground;
uniform float uOpaque;
uniform float uLight;
uniform float uLines;
uniform float uScanline;
uniform float uCurve;
uniform float uCorners;
uniform int uMaskType;
uniform float uMask;
uniform float uBloom;
uniform float uBrightness;
uniform float uNoise;
uniform float uFlicker;
uniform float uInterference;
uniform float uVignette;
uniform float uShift;
uniform float uWarm;
uniform float uFocus;
uniform float uStatic;
uniform float uRoll;
uniform float uTear;
uniform float uGain;
uniform vec4 uMagnet;
uniform float uPurity;
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 curve(vec2 uv) {
  if (uCurve <= 0.0) return uv;
  vec2 p = (uv - 0.5) * 2.0;
  float corner = uCurve / sqrt(max(uCurve * uCurve - 2.0, 0.001));
  p = uCurve * p / sqrt(max(uCurve * uCurve - dot(p, p), 0.001));
  p /= corner;
  return p * 0.5 + 0.5;
}

float lineValue(float x, float y) {
  if (x < 0.0 || x > 1.0 || y < 0.0 || y > 1.0) return 0.0;
  float cx = x * uGrid.x - 0.5;
  float c0 = floor(cx);
  int row = int(clamp(floor(y * uGrid.y), 0.0, uGrid.y - 1.0));
  float a = texelFetch(uContent, ivec2(int(clamp(c0, 0.0, uGrid.x - 1.0)), row), 0).r;
  float b = texelFetch(uContent, ivec2(int(clamp(c0 + 1.0, 0.0, uGrid.x - 1.0)), row), 0).r;
  float soft = mix(0.5, 0.14, uFocus);
  return pow(mix(a, b, smoothstep(0.5 - soft, 0.5 + soft, cx - c0)), 1.25);
}

float beam(vec2 uv) {
  float ly = uv.y * uLines - 0.5;
  float r0 = floor(ly);
  float f = ly - r0;
  float a = lineValue(uv.x, (r0 + 0.5) / uLines);
  float b = lineValue(uv.x, (r0 + 1.5) / uLines);
  float nearest = f < 0.5 ? a : b;
  float sa = mix(0.16, 0.34, sqrt(a));
  float sb = mix(0.16, 0.34, sqrt(b));
  float lit = a * exp(-0.5 * f * f / (sa * sa)) + b * exp(-0.5 * (1.0 - f) * (1.0 - f) / (sb * sb));
  return mix(nearest, lit * 1.18, uScanline * mix(0.3, 1.0, uFocus));
}

vec3 maskAt(vec2 px) {
  if (uMaskType == 0 || uMask <= 0.0) return vec3(1.0);
  float size = max(1.0, floor(uPixel + 0.5));
  vec2 q = floor(px / size);
  float low = 1.0 - uMask;
  vec3 m = vec3(low);
  float column = q.x;
  if (uMaskType == 2) column += mod(floor(q.y / 2.0), 2.0) * 1.5;
  int stripe = int(mod(floor(column), 3.0));
  if (stripe == 0) m.r = 1.0;
  else if (stripe == 1) m.g = 1.0;
  else m.b = 1.0;
  if (uMaskType == 2 && mod(q.y, 2.0) > 0.5) m *= mix(1.0, 0.72, uMask);
  if (uMaskType == 3) {
    float slot = mod(q.y + mod(floor(q.x / 3.0), 2.0) * 2.0, 4.0);
    if (slot < 1.0) m *= mix(1.0, 0.45, uMask);
  }
  return m / sqrt((1.0 + 2.0 * low) / 3.0);
}

vec3 phosphor(vec3 cov) {
  float peak = max(max(uColor.r, uColor.g), max(uColor.b, 0.001));
  vec3 weight = 1.0 - uColor / peak;
  return uColor * cov * pow(max(cov, vec3(0.0001)), 0.7 * weight);
}

void main() {
  vec2 frag = gl_FragCoord.xy / uResolution;
  float aspect = uResolution.x / uResolution.y;
  vec2 uv = curve(frag);
  float shape = 1.0;
  if (uCorners > 0.0) {
    float margin = uCorners * 0.035;
    float radius = uCorners * 0.1;
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
    vec2 box = (0.5 - margin) * vec2(aspect, 1.0);
    vec2 q = abs(p) - box + radius;
    float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
    float aa = max(fwidth(sd), 0.0005);
    shape = (1.0 - smoothstep(-aa, aa, sd)) * mix(1.0, smoothstep(0.0, 0.06, -sd), 0.35);
    uv = (uv - 0.5) / (1.0 - 2.0 * margin) + 0.5;
  }
  float rolling = step(0.0001, abs(uRoll));
  uv.y += uRoll;
  float wrapped = fract(uv.y);
  uv.y = mix(uv.y, wrapped, rolling);
  float offset = fract(uRoll);
  float reach = smoothstep(0.0, 0.08, min(offset, 1.0 - offset));
  float blank = mix(1.0, smoothstep(0.0, 0.05, wrapped) * smoothstep(1.0, 0.95, wrapped), rolling * reach);

  float line = floor(uv.y * uLines);
  float tick = floor(uTime * 30.0);
  uv.x += uTear * (sin(uv.y * 21.0 + uTime * 37.0) * 0.6 + hash(vec2(line, tick)) - 0.5) * 0.05;
  uv.x += uInterference * 0.003 * (hash(vec2(line * 0.37, floor(uTime * 24.0))) - 0.5);

  vec2 dp = (frag - uMagnet.xy) * vec2(aspect, 1.0);
  float fall = exp(-dot(dp, dp) / max(uMagnet.w * uMagnet.w, 0.0001));
  vec2 swirl = vec2(-dp.y, dp.x) / vec2(aspect, 1.0) * fall * uMagnet.z * 0.5;
  vec3 spread = mix(vec3(0.85), vec3(1.0, 0.6, 0.2), uPurity);

  vec3 level = vec3(
    beam(uv + swirl * spread.r + vec2(uShift, 0.0)),
    beam(uv + swirl * spread.g),
    beam(uv + swirl * spread.b - vec2(uShift, 0.0))
  );

  float turn = uTime * 0.35;
  vec2 axis = vec2(cos(turn), sin(turn));
  float lobe = dot(dp, axis) / max(uMagnet.w, 0.0001);
  float side = dot(dp, vec2(-axis.y, axis.x)) / max(uMagnet.w, 0.0001);
  vec3 purity = vec3(lobe, -0.35 * lobe + 0.6 * side, -lobe);
  level *= 1.0 + uPurity * fall * uMagnet.z * 0.9 * purity;

  float glow = texture(uGlow, uv).r * uBloom;
  float hum = 1.0 - uInterference * 0.24 * smoothstep(0.2, 1.0, 0.5 + 0.5 * sin((frag.y - uTime * 0.09) * 6.2831853));
  float flick = 1.0 + uFlicker * 0.1 * (hash(vec2(floor(uTime * 60.0), 7.3)) - 0.5);
  float grain = hash(gl_FragCoord.xy + fract(uTime) * 173.0) - 0.5;
  vec2 v = frag - 0.5;
  float vignette = mix(1.0, smoothstep(0.0, 1.0, clamp(1.0 - dot(v, v) * 2.0, 0.0, 1.0)), uVignette);
  float gain = uBrightness * hum * flick * vignette * blank * uGain * uWarm;

  float noise = hash(floor(gl_FragCoord.xy / (uPixel * 1.5)) + fract(uTime * 13.7) * 91.0);
  level = mix(level, vec3(noise * noise * 1.15), uStatic);
  level *= gain * (1.0 + grain * uNoise * 2.0);
  level *= maskAt(gl_FragCoord.xy);
  glow *= gain * shape * (1.0 + 0.6 * (1.0 - uFocus));
  level *= shape;

  vec3 color;
  float alpha;
  if (uLight < 0.5) {
    vec3 cov = clamp(level, 0.0, 1.0);
    vec3 light = phosphor(cov) + uColor * glow * 0.5 * (1.0 - cov);
    vec3 excess = max(level - 1.1, 0.0);
    light += (1.0 - light) * (1.0 - exp(-excess * 0.6));
    light = clamp(light, 0.0, 1.0);
    color = uBackground + light * (1.0 - uBackground);
    alpha = max(max(light.r, light.g), light.b);
    if (uOpaque < 0.5) color = light;
  } else {
    vec3 cov = clamp(level * 0.86, 0.0, 0.88);
    cov += clamp(glow * 0.12, 0.0, 0.2) * (1.0 - cov);
    color = mix(uBackground, uColor, cov);
    alpha = max(max(cov.r, cov.g), cov.b);
    if (uOpaque < 0.5) color = uColor * cov;
  }
  outColor = uOpaque > 0.5 ? vec4(color, 1.0) : vec4(color, alpha);
}`,se=(a,c,f)=>Math.min(f,Math.max(c,a)),vt=(a)=>a*a*(3-2*a),Qt=(a)=>a<0.5?4*a*a*a:1-(-2*a+2)**3/2,$e=null,Mt=(a,c)=>{if(a==="transparent")return null;if(typeof document>"u")return c;if(!$e)$e=document.createElement("canvas").getContext("2d");if(!$e)return c;$e.fillStyle="#000000",$e.fillStyle=a;let f=$e.fillStyle;if(f.startsWith("#")){let p=parseInt(f.slice(1),16);return[(p>>16&255)/255,(p>>8&255)/255,(p&255)/255]}let s=/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(f);if(!s)return c;if(s[4]!==void 0&&Number(s[4])===0)return null;return[Number(s[1])/255,Number(s[2])/255,Number(s[3])/255]},Zt=(a)=>{let c=Math.sin(a*12.9898+1.7)*43758.5453,f=Math.sin(a*78.233+4.1)*24634.6345,s=Math.sin(a*37.719+2.9)*17431.7731,p=Math.sin(a*91.113+0.3)*31337.1337,E=(S)=>(S-Math.floor(S))*Ct;return a===0?[0,0,0,0]:[E(c),E(f),E(s),E(p)]},eo=(a)=>{if(a>=lt)return[1,1,1];let c=vt(se(a/lt,0,1)),f=vt(se(a/0.6,0,1)),s=vt(se((a-0.15)/(lt-0.15),0,1));return[c,f,s]},St=(a,c,f)=>{let s=a.createShader(c);if(!s)return null;if(a.shaderSource(s,f),a.compileShader(s),!a.getShaderParameter(s,a.COMPILE_STATUS))return a.deleteShader(s),null;return s},nt=(a,c,f)=>{let s=St(a,a.VERTEX_SHADER,Yt),p=St(a,a.FRAGMENT_SHADER,c);if(!s||!p)return null;let E=a.createProgram();if(!E)return null;if(a.attachShader(E,s),a.attachShader(E,p),a.bindAttribLocation(E,0,"aPosition"),a.linkProgram(E),a.deleteShader(s),a.deleteShader(p),!a.getProgramParameter(E,a.LINK_STATUS))return a.deleteProgram(E),null;let S={};return f.forEach((h)=>{S[h]=a.getUniformLocation(E,h)}),{program:E,uniforms:S}},it=(a,c,f)=>{let s=a.createTexture();a.bindTexture(a.TEXTURE_2D,s),a.texImage2D(a.TEXTURE_2D,0,a.RGBA8,c,f,0,a.RGBA,a.UNSIGNED_BYTE,null),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_MIN_FILTER,a.LINEAR),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_MAG_FILTER,a.LINEAR),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_WRAP_S,a.CLAMP_TO_EDGE),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_WRAP_T,a.CLAMP_TO_EDGE);let p=a.createFramebuffer();return a.bindFramebuffer(a.FRAMEBUFFER,p),a.framebufferTexture2D(a.FRAMEBUFFER,a.COLOR_ATTACHMENT0,a.TEXTURE_2D,s,0),a.clearColor(0,0,0,1),a.clear(a.COLOR_BUFFER_BIT),{texture:s,framebuffer:p,width:c,height:f}},at=(a,c)=>{if(!c)return;a.deleteTexture(c.texture),a.deleteFramebuffer(c.framebuffer)},At=()=>typeof window<"u"&&(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches??!1);function gt({color:a="#c755f7",backgroundColor:c="#120f17",lightMode:f=!1,speed:s=0.5,variation:p=0,waveAmplitude:E=0.3,waveFrequency:S=2.5,levels:h=3,columns:_=80,persistence:O=0.4,curvature:oe=0.25,corners:Re=0,scanlineStrength:we=0.6,scanlineFrequency:K=200,mask:ze="aperture",maskStrength:Xe=0.3,bloom:ke=1.5,bloomRadius:_e=1,rgbShift:Ge=0.003,noise:Me=0.1,flicker:Fe=0.15,interference:De=0.2,vignette:Ie=0.3,brightness:ce=1,intro:Ne=!0,mouseReact:Be=!0,mouseStrength:re=0.5,changeOnClick:Je=!0,dpr:Qe=2,fps:Ze=60,paused:He=!1,className:Ye="",style:Ve}){let Ue=n(null),fe=i(()=>Mt(a,[0.78,0.33,0.97])??[0.78,0.33,0.97],[a]),he=i(()=>Mt(c,[0.07,0.06,0.09]),[c]),j={ink:fe,paper:he,lightMode:f,speed:s,variation:p,amplitude:Math.max(0,E)/0.28,frequency:Math.max(0.01,S)/2.2,levels:se(Math.round(h),2,12),columns:se(Math.round(_),8,400),persistence:se(O,0,0.98),curve:oe>0.001?1.1+0.42/oe:0,corners:se(Re,0,1),scanline:se(we,0,1),lines:se(K,20,1200),mask:Wt[ze]??0,maskStrength:se(Xe,0,1),bloom:Math.max(0,ke),bloomRadius:Math.max(0.05,_e),rgbShift:Ge,noise:Math.max(0,Me),flicker:Math.max(0,Fe),interference:Math.max(0,De),vignette:se(Ie,0,1),brightness:Math.max(0,ce),intro:Ne,mouseReact:Be,mouseStrength:Math.max(0,re),changeOnClick:Je,dpr:Math.max(0.5,Qe),fps:Math.max(1,Ze),paused:He},l=n(j);return l.current=j,o(()=>{let z=Ue.current;if(!z)return;let w=document.createElement("canvas");w.className=Vt,z.appendChild(w);let r=w.getContext("webgl2",{alpha:!0,antialias:!1,depth:!1,stencil:!1,premultipliedAlpha:!0,powerPreference:"high-performance"});if(!r){w.remove();return}let T=nt(r,$t,["uGrid","uTime","uAmplitude","uFrequency","uLevels","uDecay","uReveal","uRise","uSeed","uPrevious"]),ie=nt(r,Kt,["uContent","uSize"]),C=nt(r,jt,["uSource","uSize","uDirection","uSigma"]),k=nt(r,Jt,["uContent","uGlow","uGrid","uResolution","uPixel","uTime","uColor","uBackground","uOpaque","uLight","uLines","uScanline","uCurve","uCorners","uMaskType","uMask","uBloom","uBrightness","uNoise","uFlicker","uInterference","uVignette","uShift","uWarm","uFocus","uStatic","uRoll","uTear","uGain","uMagnet","uPurity"]);if(!T||!ie||!C||!k){w.remove();return}let me=r.createVertexArray();r.bindVertexArray(me);let Y=r.createBuffer();r.bindBuffer(r.ARRAY_BUFFER,Y),r.bufferData(r.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),r.STATIC_DRAW),r.enableVertexAttribArray(0),r.vertexAttribPointer(0,2,r.FLOAT,!1,0,0);let u={width:1,height:1,pixel:1,grid:[0,0],cells:[null,null],glows:[null,null],flip:0,time:0,clock:0,last:0,frame:0,raf:0,visible:!1,introAt:-1,flipAt:-1,flipped:!0,channel:0,pointer:[0.5,0.5],magnet:[0.5,0.5,0,0,0],magnetGoal:0,lost:!1,quiet:0,seen:null},B=()=>{let v=l.current.columns,x=se(Math.round(v*Ht*u.height/Math.max(u.width,1)),4,300);if(v!==u.grid[0]||x!==u.grid[1])u.cells.forEach((Q)=>at(r,Q)),u.cells=[it(r,v,x),it(r,v,x)],u.grid=[v,x];let D=Math.max(1,Math.round(u.width/4)),V=Math.max(1,Math.round(u.height/4)),F=u.glows[0];if(!F||F.width!==D||F.height!==V)u.glows.forEach((Q)=>at(r,Q)),u.glows=[it(r,D,V),it(r,D,V)]},R=()=>{let y=l.current,v=Math.min(window.devicePixelRatio||1,y.dpr),x=Math.max(1,Math.round(z.clientWidth*v)),D=Math.max(1,Math.round(z.clientHeight*v));if(u.pixel=v,x===u.width&&D===u.height)return;u.quiet=0,u.width=x,u.height=D,w.width=x,w.height=D},P=(y,v,x)=>{r.bindFramebuffer(r.FRAMEBUFFER,y?y.framebuffer:null),r.viewport(0,0,v,x),r.drawArrays(r.TRIANGLES,0,3)},q=(y,v,x)=>{r.activeTexture(r.TEXTURE0+y),r.bindTexture(r.TEXTURE_2D,v),r.uniform1i(x,y)},X=(y,v)=>{let x=l.current;B();let[D,V]=u.grid,F=Zt(x.variation+u.channel),Q=u.introAt<0?0:u.clock-u.introAt,[le,Z,ye]=x.intro&&!v?eo(Q):[1,1,1],ve=u.cells[u.flip],W=u.cells[1-u.flip],[U,ue]=u.glows;if(!ve||!W||!U||!ue)return;r.useProgram(T.program),r.uniform2f(T.uniforms.uGrid,D,V),r.uniform1f(T.uniforms.uTime,u.time),r.uniform1f(T.uniforms.uAmplitude,x.amplitude),r.uniform1f(T.uniforms.uFrequency,x.frequency),r.uniform1f(T.uniforms.uLevels,x.levels),r.uniform1f(T.uniforms.uDecay,v?0:x.persistence**(y*60)),r.uniform1f(T.uniforms.uReveal,le),r.uniform1f(T.uniforms.uRise,le<1?y/0.22:1),r.uniform4f(T.uniforms.uSeed,F[0],F[1],F[2],F[3]),q(0,ve.texture,T.uniforms.uPrevious),P(W,D,V),u.flip=1-u.flip,r.useProgram(ie.program),r.uniform2f(ie.uniforms.uSize,U.width,U.height),q(0,W.texture,ie.uniforms.uContent),P(U,U.width,U.height);let We=Math.max(0.6,U.height/48*x.bloomRadius);r.useProgram(C.program),r.uniform2f(C.uniforms.uSize,U.width,U.height),r.uniform1f(C.uniforms.uSigma,We),r.uniform2f(C.uniforms.uDirection,1,0),q(0,U.texture,C.uniforms.uSource),P(ue,ue.width,ue.height),r.uniform2f(C.uniforms.uDirection,0,1),q(0,ue.texture,C.uniforms.uSource),P(U,U.width,U.height);let Oe=0,m=0,A=0,L=1;if(u.flipAt>=0){let H=u.clock-u.flipAt;if(!u.flipped&&H>=0.22)u.flipped=!0,u.channel+=1;if(H>=wt)u.flipAt=-1;else{let Te=H/wt;Oe=Qt(Te),m=Math.sin(Math.PI*se(H/0.5,0,1))*0.6,A=Math.sin(Math.PI*se(H/0.55,0,1))*0.75,L=1-0.3*Math.sin(Math.PI*Te)}}r.useProgram(k.program);let b=k.uniforms;q(0,W.texture,b.uContent),q(1,U.texture,b.uGlow),r.uniform2f(b.uGrid,D,V),r.uniform2f(b.uResolution,u.width,u.height),r.uniform1f(b.uPixel,u.pixel),r.uniform1f(b.uTime,v?0:u.clock),r.uniform3f(b.uColor,x.ink[0],x.ink[1],x.ink[2]);let N=x.paper??[0,0,0];r.uniform3f(b.uBackground,N[0],N[1],N[2]),r.uniform1f(b.uOpaque,x.paper?1:0),r.uniform1f(b.uLight,x.lightMode?1:0),r.uniform1f(b.uLines,x.lines),r.uniform1f(b.uScanline,x.scanline),r.uniform1f(b.uCurve,x.curve),r.uniform1f(b.uCorners,x.corners),r.uniform1i(b.uMaskType,x.mask),r.uniform1f(b.uMask,x.maskStrength),r.uniform1f(b.uBloom,x.bloom),r.uniform1f(b.uBrightness,x.brightness),r.uniform1f(b.uNoise,x.noise),r.uniform1f(b.uFlicker,v?0:x.flicker),r.uniform1f(b.uInterference,x.interference),r.uniform1f(b.uVignette,x.vignette),r.uniform1f(b.uShift,x.rgbShift),r.uniform1f(b.uWarm,Z),r.uniform1f(b.uFocus,ye),r.uniform1f(b.uStatic,A),r.uniform1f(b.uRoll,Oe),r.uniform1f(b.uTear,m),r.uniform1f(b.uGain,L),r.uniform4f(b.uMagnet,u.magnet[0],1-u.magnet[1],u.magnet[4]*x.mouseStrength*2,0.24),r.uniform1f(b.uPurity,x.mask>0?1:0),P(null,u.width,u.height)},ae=(y)=>{if(u.raf=requestAnimationFrame(ae),!u.visible||document.hidden||u.lost){u.last=y;return}let v=l.current,x=1000/v.fps;if(u.last&&y-u.last<x-1)return;let D=u.last?Math.min((y-u.last)/1000,0.1):0.016666666666666666;u.last=y;let V=At();if(u.clock+=D,u.introAt<0)u.introAt=u.clock;if(!v.paused&&!V)u.time+=D*v.speed;let F=u.magnet,Q=Ct/0.3;for(let W=0;W<2;W++){let U=-Q*Q*(F[W]-u.pointer[W])-2*Q*F[2+W];F[2+W]+=U*D,F[W]+=F[2+W]*D}let le=v.mouseReact&&!V?u.magnetGoal:0;F[4]+=(le-F[4])*(1-Math.exp(-D/0.18));let Z=v.paused||V,ye=Math.abs(F[4]-le)>0.002||F[4]>0.002&&(Math.abs(F[2])+Math.abs(F[3])>0.0005||Math.abs(F[0]-u.pointer[0])>0.0005),ve=u.flipAt>=0||v.intro&&!V&&u.clock-u.introAt<lt||ye;if(u.seen!==v||ve||!Z)u.quiet=0;else u.quiet+=1;if(u.seen=v,u.quiet>90)return;R(),X(D,V)},ge=(y)=>{let v=z.getBoundingClientRect();return{x:(y.clientX-v.left)/Math.max(v.width,1),y:(y.clientY-v.top)/Math.max(v.height,1),inside:y.clientX>=v.left&&y.clientX<=v.right&&y.clientY>=v.top&&y.clientY<=v.bottom}},Se=(y)=>{let v=ge(y);if(v.inside){if(u.magnetGoal===0&&u.magnet[4]<0.02)u.magnet[0]=v.x,u.magnet[1]=v.y,u.magnet[2]=0,u.magnet[3]=0;u.pointer=[v.x,v.y]}u.magnetGoal=v.inside?1:0},xe=()=>{u.magnetGoal=0},Pe=(y)=>{if(!l.current.changeOnClick||y.button!==0)return;if(y.target instanceof Element&&y.target.closest('a, button, input, textarea, select, label, [role="button"]'))return;if(!ge(y).inside)return;if(At()){u.channel+=1;return}if(u.flipAt>=0)return;u.flipAt=u.clock,u.flipped=!1},Ae=(y)=>{y.preventDefault(),u.lost=!0},be=new IntersectionObserver((y)=>{u.visible=y.some((v)=>v.isIntersecting)});be.observe(z);let Ce=new ResizeObserver(()=>{u.quiet=0});return Ce.observe(z),R(),window.addEventListener("pointermove",Se,{passive:!0}),window.addEventListener("pointerdown",Pe),document.documentElement.addEventListener("pointerleave",xe),w.addEventListener("webglcontextlost",Ae),u.raf=requestAnimationFrame(ae),()=>{cancelAnimationFrame(u.raf),be.disconnect(),Ce.disconnect(),window.removeEventListener("pointermove",Se),window.removeEventListener("pointerdown",Pe),document.documentElement.removeEventListener("pointerleave",xe),w.removeEventListener("webglcontextlost",Ae),u.cells.forEach((y)=>at(r,y)),u.glows.forEach((y)=>at(r,y)),[T,ie,C,k].forEach((y)=>r.deleteProgram(y.program)),r.deleteBuffer(Y),r.deleteVertexArray(me),r.getExtension("WEBGL_lose_context")?.loseContext(),w.remove()}},[]),e("div",{ref:Ue,className:[Xt,Ye].filter(Boolean).join(" "),style:Ve})}var to=2,je=4,oo={glitch:0.7,degauss:1.6},ro={blocks:0,dots:1,characters:2},no={none:0,glitch:1,degauss:2},io=[[".###.","#..##","#.#.#","##..#",".###."],["..#..",".##..","..#..","..#..",".###."],["####.","....#",".###.","#....","#####"],["####.","....#",".###.","....#","####."],["#..#.","#..#.","#####","...#.","...#."],["#####","#....","####.","....#","####."],[".###.","#....","####.","#...#",".###."],["#####","....#","...#.","..#..","..#.."],[".###.","#...#",".###.","#...#",".###."],[".###.","#...#",".####","....#",".###."],[".###.","#...#","#####","#...#","#...#"],["####.","#...#","####.","#...#","####."],[".####","#....","#....","#....",".####"],["####.","#...#","#...#","#...#","####."],["#####","#....","####.","#....","#####"],["#####","#....","####.","#....","#...."],[".....","..#..",".###.","..#..","....."],[".....",".....",".###.",".....","....."],[".#...","..#..","...#.","..#..",".#..."],["....#","...#.","..#..",".#...","#...."],[".....","#.#.#",".###.","#.#.#","....."],[".....","#####",".....","#####","....."],[".....",".....",".....",".....","#####"]],xt=io.map((a)=>a.reduce((c,f,s)=>{let p=c;for(let E=0;E<5;E++)if(f[E]==="#")p+=2**(s*5+E);return p},0)),ao=`#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,lo=`
float time;

float noise(vec2 p) {
  return sin(p.x * 10.0) * sin(p.y * (3.0 + sin(time * 0.090909))) + 0.2;
}

mat2 rotate(float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return mat2(c, -s, s, c);
}

float fbm(vec2 p) {
  p *= 1.1;
  float f = 0.0;
  float amp = 0.5 * uNoiseAmp;
  mat2 modify0 = rotate(time * 0.02);
  f += amp * noise(p);
  p = modify0 * p * 2.0;
  amp *= 0.454545;
  mat2 modify1 = rotate(time * 0.02);
  f += amp * noise(p);
  p = modify1 * p * 2.0;
  amp *= 0.454545;
  f += amp * noise(p);
  return f;
}

float pattern(vec2 p) {
  vec2 offset1 = vec2(1.0);
  vec2 offset0 = vec2(0.0);
  mat2 rot01 = rotate(0.1 * time);
  mat2 rot1 = rotate(0.1);
  vec2 q = vec2(fbm(p + offset1), fbm(rot01 * p + offset1));
  vec2 r = vec2(fbm(rot1 * q + offset0), fbm(q + offset0));
  return fbm(p + r);
}
`,uo=`#version 300 es
precision highp float;
precision highp int;

uniform float iTime;
uniform vec2 uGridMul;
uniform float uNoiseAmp;
uniform float uScale;
uniform vec2 uMouse;
uniform float uMouseStrength;
uniform float uUseMouse;
uniform float uPageLoadProgress;
uniform float uUsePageLoadAnimation;
uniform ivec2 uOrigin;
uniform sampler2D uPrev0;
uniform sampler2D uPrev1;
uniform float uDecay;
uniform float uFresh;
uniform float uHover;

layout(location = 0) out vec4 outRings;
layout(location = 1) out vec4 outExtra;
${lo}
void main() {
  time = iTime * 0.333333;
  ivec2 texel = ivec2(gl_FragCoord.xy);
  vec2 grid = uGridMul * 15.0;
  vec2 s = vec2(texel + uOrigin) / grid;
  float intensity = pattern(s * 0.1) * 1.3 - 0.03;
  float lift = 0.0;
  float strike = 0.0;

  if (uUseMouse > 0.5) {
    vec2 mouseWorld = uMouse * uScale;
    float distToMouse = distance(s, mouseWorld);
    float mouseInfluence = exp(-distToMouse * 8.0) * uMouseStrength * 10.0;
    intensity += mouseInfluence;
    float ripple = sin(distToMouse * 20.0 - iTime * 5.0) * 0.1 * mouseInfluence;
    intensity += ripple;
    lift = mouseInfluence;
  }

  if (uUsePageLoadAnimation > 0.5) {
    float cellRandom = fract(sin(dot(s, vec2(12.9898, 78.233))) * 43758.5453);
    float cellDelay = cellRandom * 0.8;
    float cellProgress = clamp((uPageLoadProgress - cellDelay) / 0.2, 0.0, 1.0);
    float fadeAlpha = smoothstep(0.0, 1.0, cellProgress);
    intensity *= fadeAlpha;
    strike = sin(3.14159265 * cellProgress) * step(0.1, intensity);
  }

  vec4 on0 = step(vec4(0.1), intensity - vec4(0.0, 1.0, 2.0, 4.0) * 0.0625);
  vec2 on1 = step(vec2(0.1), intensity - vec2(5.0, 8.0) * 0.0625);
  float level = clamp((intensity - 0.1) / 0.6, 0.0, 1.0);
  float heat = max(clamp(lift / 3.0, 0.0, 1.0) * uHover, strike);

  vec4 prev0 = texelFetch(uPrev0, texel, 0) * (1.0 - uFresh);
  vec4 prev1 = texelFetch(uPrev1, texel, 0) * (1.0 - uFresh);
  vec4 fade0 = max(prev0 * uDecay - 1.0 / 255.0, 0.0);
  vec4 fade1 = max(prev1 * uDecay - 1.0 / 255.0, 0.0);

  outRings = max(on0, fade0);
  outExtra = vec4(max(on1, fade1.xy), max(level, fade1.z), max(heat, fade1.w));
}`,so=`const uint FONT[${xt.length}] = uint[${xt.length}](${xt.map((a)=>`${a}u`).join(", ")});`,co=`#version 300 es
precision highp float;
precision highp int;

uniform float iTime;
uniform vec3 iResolution;
uniform float uScale;
uniform vec2 uGridMul;
uniform float uDigitSize;
uniform float uScanlineIntensity;
uniform float uGlitchAmount;
uniform float uFlickerAmount;
uniform float uChromaticAberration;
uniform float uDither;
uniform float uCurvature;
uniform vec3 uTint;
uniform float uBrightness;
uniform float uLightMode;
uniform sampler2D uRings0;
uniform sampler2D uRings1;
uniform ivec2 uOrigin;
uniform ivec2 uCellCount;
uniform int uGlyphs;
uniform float uGlow;
uniform float uScramble;
uniform float uMouseGlow;
uniform float uVignette;
uniform vec4 uClicks[${je}];
uniform int uClickMode;
uniform float uClickSeconds;
uniform float uClock;

out vec4 outColor;

${so}

float time;
float clickTear;
float clickSplit;
float pixelHeat;

float hash21(vec2 p) {
  p = fract(p * 234.56);
  p += dot(p, p + 34.56);
  return fract(p.x * p.y);
}

float hashCell(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

ivec2 cellTexel(vec2 cell) {
  return clamp(ivec2(cell) - uOrigin, ivec2(0), uCellCount - 1);
}

float ringValue(float n, vec4 r0, vec4 r1) {
  if (n < 0.5) return r0.x;
  if (n < 1.5) return r0.y;
  if (n < 2.5) return r0.z;
  if (n < 4.5) return r0.w;
  if (n < 5.5) return r1.x;
  return r1.y;
}

float digit(vec2 p) {
  vec2 grid = uGridMul * 15.0;
  vec2 cell = floor(p * grid);
  ivec2 texel = cellTexel(cell);
  vec4 r0 = texelFetch(uRings0, texel, 0);
  vec4 r1 = texelFetch(uRings1, texel, 0);
  float boost = 1.0 + r1.w * uMouseGlow * 1.3;
  pixelHeat = max(pixelHeat, r1.w);
  p = fract(p * grid);
  p *= uDigitSize;

  float px5 = p.x * 5.0;
  float py5 = (1.0 - p.y) * 5.0;
  float x = fract(px5);
  float y = fract(py5);
  float i = floor(py5) - 2.0;
  float j = floor(px5) - 2.0;
  float inside = step(0.0, p.x) * step(p.x, 1.0) * step(0.0, p.y) * step(p.y, 1.0);

  if (uGlyphs == 2) {
    float rate = 1.2 + r1.w * uScramble * 18.0;
    float phase = hashCell(cell * 1.37 + 4.1);
    float epoch = floor(iTime * rate + phase * 7.0);
    float pick = hashCell(cell + vec2(epoch * 0.731, epoch * 1.913));
    uint glyph = FONT[int(min(pick * float(FONT.length()), float(FONT.length()) - 1.0))];
    int bit = int(i + 2.0) * 5 + int(j + 2.0);
    float lit = float((glyph >> uint(clamp(bit, 0, 24))) & 1u);
    float glow = max(r0.x, r1.z);
    float shade = 0.35 + 0.65 * r1.z;
    return inside * lit * glow * shade * boost * (0.2 + y * 0.8) * (0.75 + x * 0.25);
  }

  float n = i * i + j * j;
  float on = ringValue(n, r0, r1);
  if (uGlyphs == 1) {
    vec2 d = vec2(x, y) - 0.5;
    float radius = 0.36 + 0.06 * on;
    float edge = fwidth(px5) * 0.75;
    float dot = 1.0 - smoothstep(radius - edge, radius + edge, length(d));
    return inside * on * dot * boost * (0.55 + 0.45 * (1.0 - length(d) / 0.5));
  }
  float brightness = on * (0.2 + y * 0.8) * (0.75 + x * 0.25);
  return inside * brightness * boost;
}

float onOff(float a, float b, float c) {
  return step(c, sin(iTime + a * cos(iTime * b))) * uFlickerAmount;
}

float displace(vec2 look) {
  float y = look.y - mod(iTime * 0.25, 1.0);
  float window = 1.0 / (1.0 + 50.0 * y * y);
  return sin(look.y * 20.0 + iTime) * 0.0125 * onOff(4.0, 2.0, 0.8) * (1.0 + cos(iTime * 60.0)) * window;
}

vec2 getLight(vec2 p) {
  float bar = step(mod(p.y + time * 20.0, 1.0), 0.2) * 0.4 + 1.0;
  bar *= uScanlineIntensity;

  float displacement = displace(p);
  p.x += displacement;

  if (uGlitchAmount != 1.0) {
    float extra = displacement * (uGlitchAmount - 1.0);
    p.x += extra;
  }

  p.x += clickTear;

  float middle = digit(p);

  const float off = 0.002;
  float sum = digit(p + vec2(-off, -off)) + digit(p + vec2(0.0, -off)) + digit(p + vec2(off, -off)) +
              digit(p + vec2(-off, 0.0)) + digit(p + vec2(0.0, 0.0)) + digit(p + vec2(off, 0.0)) +
              digit(p + vec2(-off, off)) + digit(p + vec2(0.0, off)) + digit(p + vec2(off, off));

  return vec2(0.9 * middle, sum * 0.1 * bar);
}

float glowAt(vec2 p) {
  vec2 grid = uGridMul * 15.0;
  vec2 cell = floor(p * grid);
  vec2 cellPx = iResolution.xy / (uScale * grid);
  float sigma = 0.5 * min(cellPx.x, cellPx.y);
  float center = 0.5 * min(1.0, 1.0 / max(uDigitSize, 0.001));
  float total = 0.0;
  for (int oy = -1; oy <= 1; oy++) {
    for (int ox = -1; ox <= 1; ox++) {
      vec2 c = cell + vec2(float(ox), float(oy));
      ivec2 texel = cellTexel(c);
      vec4 r0 = texelFetch(uRings0, texel, 0);
      vec4 r1 = texelFetch(uRings1, texel, 0);
      float emission = uGlyphs == 2
        ? max(r0.x, r1.z) * (0.35 + 0.65 * r1.z) * 0.45
        : (r0.x + 4.0 * (r0.y + r0.z + r0.w + r1.y) + 8.0 * r1.x) / 25.0;
      emission *= 1.0 + r1.w * uMouseGlow * 1.6;
      vec2 d = (p - (c + center) / grid) * iResolution.xy / uScale;
      total += emission * exp(-dot(d, d) / (2.0 * sigma * sigma));
    }
  }
  return total;
}

vec2 barrel(vec2 uv) {
  vec2 c = uv * 2.0 - 1.0;
  float r2 = dot(c, c);
  c *= 1.0 + uCurvature * r2;
  return c * 0.5 + 0.5;
}

void main() {
  time = iTime * 0.333333;
  vec2 uv = gl_FragCoord.xy / iResolution.xy;

  if (uCurvature != 0.0) {
    uv = barrel(uv);
  }

  clickTear = 0.0;
  clickSplit = 0.0;
  if (uClickMode > 0) {
    for (int k = 0; k < ${je}; k++) {
      vec4 click = uClicks[k];
      if (click.w <= 0.0) continue;
      float age = uClock - click.z;
      if (age < 0.0 || age > uClickSeconds) continue;
      float life = age / uClickSeconds;
      float envelope = (1.0 - life) * (1.0 - life);
      if (uClickMode == 1) {
        float tick = floor(age * 30.0);
        float bands = 14.0 + 26.0 * hashCell(vec2(click.z, tick * 0.37));
        float row = floor(uv.y * bands);
        float pickRow = hashCell(vec2(row + tick * 7.0, click.z * 17.0));
        float torn = step(0.42, pickRow);
        float reach = exp(-abs(uv.y - click.y) * 2.5);
        float shift = (hashCell(vec2(row * 1.7 + tick, click.z)) - 0.5) * 0.22;
        clickTear += shift * torn * envelope * reach;
        clickSplit = max(clickSplit, envelope * reach * (0.4 + 0.6 * torn));
      } else {
        vec2 aspect = vec2(iResolution.x / iResolution.y, 1.0);
        vec2 delta = (uv - click.xy) * aspect;
        float dist = length(delta);
        float front = age * 1.6;
        float band = exp(-pow((dist - front) / 0.18, 2.0));
        float wave = sin((dist - front) * 40.0) * band;
        uv += delta / aspect * wave * 0.05 * envelope;
        clickSplit = max(clickSplit, envelope * band);
      }
    }
  }

  vec2 p = uv * uScale;
  pixelHeat = 0.0;
  vec2 lightG = getLight(p);
  float heat = pixelHeat;
  vec2 lightR = lightG;
  vec2 lightB = lightG;

  float split = uChromaticAberration + clickSplit * 6.0;
  if (split != 0.0) {
    vec2 ca = vec2(split) / iResolution.xy;
    lightR = getLight(p + ca);
    lightB = getLight(p - ca);
  }

  if (uGlow > 0.0) {
    float bloom = uGlow * 0.2 * glowAt(p);
    lightR.y += bloom;
    lightG.y += bloom;
    lightB.y += bloom;
  }

  vec3 core = vec3(lightR.x, lightG.x, lightB.x);
  vec3 halo = vec3(lightR.y, lightG.y, lightB.y);
  vec3 raw = core + halo;

  vec3 luma = vec3(0.2126, 0.7152, 0.0722);
  float peak = max(uTint.r, max(uTint.g, uTint.b));
  float phosphor = clamp(uGlow, 0.0, 1.0);
  vec3 vividTint = clamp(mix(vec3(dot(uTint, luma)), uTint, 1.0 + 0.8 * phosphor), 0.0, 1.0);
  vec3 coreTint = mix(uTint, vec3(peak), phosphor * 0.45 * smoothstep(0.45, 0.9, core));
  vec3 col = core * coreTint + halo * vividTint;
  col += (vec3(1.0) - uTint) * min(raw, vec3(1.0)) * heat * uMouseGlow * 0.6;
  col *= uBrightness;

  if (uVignette > 0.0) {
    float edge = 0.04 + 0.22 * uVignette;
    vec2 fade = smoothstep(vec2(0.0), vec2(edge), uv) * smoothstep(vec2(0.0), vec2(edge), 1.0 - uv);
    float mask = fade.x * fade.y;
    mask = mask * mask * (3.0 - 2.0 * mask);
    float keep = mix(1.0, mask, clamp(uVignette * 1.5, 0.0, 1.0));
    col *= keep;
    core *= keep;
    halo *= keep;
  }

  if (uLightMode > 0.5) {
    vec3 luma = vec3(0.2126, 0.7152, 0.0722);
    float lum = dot(uTint, luma);
    float peak = max(uTint.r, max(uTint.g, uTint.b));
    vec3 hue = uTint / max(peak, 0.0001);
    vec3 vivid = clamp(mix(vec3(dot(hue, luma)), hue, 1.6), 0.0, 1.0);
    vivid = clamp(vivid * (0.3 / max(dot(vivid, luma), 0.0001)), 0.0, 1.0);
    vec3 ink = mix(uTint, vivid, smoothstep(0.3, 0.6, lum));
    vec3 cover = (core * 1.15 + halo * 0.4) * uBrightness * (1.0 + heat * uMouseGlow * 0.4);
    if (uDither > 0.0) cover += (hash21(gl_FragCoord.xy) - 0.5) * (uDither * 0.003922);
    cover = clamp(cover, 0.0, 0.94);
    float alpha = max(cover.r, max(cover.g, cover.b));
    outColor = vec4(alpha - cover * (1.0 - ink), alpha);
    return;
  }

  if (uDither > 0.0) {
    float rnd = hash21(gl_FragCoord.xy);
    col += (rnd - 0.5) * (uDither * 0.003922);
  }

  col = clamp(col, 0.0, 1.0);
  outColor = vec4(col, max(col.r, max(col.g, col.b)));
}`,Ke=(a,c,f)=>Math.min(f,Math.max(c,a)),kt=(a,c,f)=>{let s=a.createShader(c);if(!s)return null;if(a.shaderSource(s,f),a.compileShader(s),a.getShaderParameter(s,a.COMPILE_STATUS))return s;return a.deleteShader(s),null},Ft=(a,c)=>{let f=kt(a,a.VERTEX_SHADER,ao),s=kt(a,a.FRAGMENT_SHADER,c),p=a.createProgram();if(!f||!s||!p)return null;if(a.attachShader(p,f),a.attachShader(p,s),a.linkProgram(p),a.deleteShader(f),a.deleteShader(s),!a.getProgramParameter(p,a.LINK_STATUS))return a.deleteProgram(p),null;let E={},S=a.getProgramParameter(p,a.ACTIVE_UNIFORMS);for(let h=0;h<S;h++){let _=a.getActiveUniform(p,h);if(!_)continue;let O=_.name.replace(/\[0\]$/,"");E[O]=a.getUniformLocation(p,O)}return{program:p,uniforms:E}},fo=(a)=>{let c=String(a||"#ffffff").replace("#","").trim();if(c.length===3||c.length===4)c=c.slice(0,3).split("").map((s)=>s+s).join("");let f=parseInt(c.slice(0,6),16);if(Number.isNaN(f))return[1,1,1];return[(f>>16&255)/255,(f>>8&255)/255,(f&255)/255]};function bt({scale:a=1,gridMul:c=[2,1],digitSize:f=1.5,timeScale:s=0.3,pause:p=!1,scanlineIntensity:E=0.3,glitchAmount:S=1,flickerAmount:h=1,noiseAmp:_=1,chromaticAberration:O=0,dither:oe=0,curvature:Re=0.2,tint:we="#ffffff",mouseReact:K=!0,mouseStrength:ze=0.2,pageLoadAnimation:Xe=!0,brightness:ke=1,glyphs:_e="blocks",glow:Ge=0.5,persistence:Me=0.5,scramble:Fe=0.5,mouseGlow:De=0.6,vignette:Ie=0.25,clickEffect:ce="glitch",variation:Ne,lightMode:Be=!1,dpr:re,className:Je="",style:Qe,...Ze}){let He=n(null),Ye=n(null),Ve=n(null),Ue={scale:Math.max(0.05,a),gridX:Math.max(0.1,(c?.[0]??2)*15),gridY:Math.max(0.1,(c?.[1]??1)*15),digitSize:f,timeScale:s,pause:p,scanlineIntensity:E,glitchAmount:S,flickerAmount:h,noiseAmp:_,chromaticAberration:O,dither:typeof oe==="boolean"?oe?1:0:oe,curvature:Re,tint:we,mouseReact:K,mouseStrength:ze,pageLoadAnimation:Xe,brightness:ke,glyphs:ro[_e]??0,glow:Ke(Ge,0,3),persistence:Ke(Me,0,1),scramble:Ke(Fe,0,1),mouseGlow:Ke(De,0,1),vignette:Ke(Ie,0,1),clickEffect:no[ce]??0,clickSeconds:oo[ce]??1,variation:Ne,lightMode:Be,dpr:re},fe=n(Ue);return fe.current=Ue,o(()=>{let he=He.current,j=Ye.current,l=j?.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1});if(!he||!j||!l)return;let z=Ft(l,uo),w=Ft(l,co);if(!z||!w)return;let r=z.uniforms,T=w.uniforms,ie=l.createVertexArray(),C=()=>{let m=l.createTexture();return l.bindTexture(l.TEXTURE_2D,m),l.texParameteri(l.TEXTURE_2D,l.TEXTURE_MIN_FILTER,l.NEAREST),l.texParameteri(l.TEXTURE_2D,l.TEXTURE_MAG_FILTER,l.NEAREST),l.texParameteri(l.TEXTURE_2D,l.TEXTURE_WRAP_S,l.CLAMP_TO_EDGE),l.texParameteri(l.TEXTURE_2D,l.TEXTURE_WRAP_T,l.CLAMP_TO_EDGE),l.texImage2D(l.TEXTURE_2D,0,l.RGBA8,1,1,0,l.RGBA,l.UNSIGNED_BYTE,null),m},k=[0,1].map(()=>{let m=C(),A=C(),L=l.createFramebuffer();return l.bindFramebuffer(l.FRAMEBUFFER,L),l.framebufferTexture2D(l.FRAMEBUFFER,l.COLOR_ATTACHMENT0,l.TEXTURE_2D,m,0),l.framebufferTexture2D(l.FRAMEBUFFER,l.COLOR_ATTACHMENT1,l.TEXTURE_2D,A,0),{rings:m,extra:A,framebuffer:L}});l.bindFramebuffer(l.FRAMEBUFFER,null);let me=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches??!1,Y={width:1,height:1,ratio:1,columns:1},u={x:0,y:0,w:1,h:1,key:""},B={x:0.5,y:0.5,inside:!1},R={x:0.5,y:0.5},P=new Float32Array(je*4),q=0,X=0,ae=0,ge=0,Se=!0,xe=fe.current.variation,Ae=(typeof xe==="number"?xe*10:Math.random()*100)*fe.current.timeScale,be=fe.current.pageLoadAnimation&&!me?0:1,Ce=0,y=0,v=!0,x=0,D=(m)=>{let A=1+Math.max(0,m.curvature)*2,L=0.5-0.5*A,b=0.5+0.5*A,N=0.06*Math.max(1,Math.abs(m.glitchAmount))*Math.max(1,Math.abs(m.flickerAmount))+0.2,H=m.gridX*Y.columns,Te=Math.floor((L*m.scale-N)*H)-2,de=Math.floor((b*m.scale+N)*H)+2,ee=Math.floor((L*m.scale-N)*m.gridY)-2,et=Math.floor((b*m.scale+N)*m.gridY)+2,tt=`${Te}:${de}:${ee}:${et}`;if(tt===u.key)return;u.key=tt,u.x=Te,u.y=ee,u.w=Math.max(1,Math.min(4096,de-Te+1)),u.h=Math.max(1,Math.min(4096,et-ee+1));for(let ot of k)for(let rt of[ot.rings,ot.extra])l.bindTexture(l.TEXTURE_2D,rt),l.texImage2D(l.TEXTURE_2D,0,l.RGBA8,u.w,u.h,0,l.RGBA,l.UNSIGNED_BYTE,null);Se=!0},V=(m,A)=>{let L=k[ge],b=k[1-ge];l.bindFramebuffer(l.FRAMEBUFFER,b.framebuffer),l.drawBuffers([l.COLOR_ATTACHMENT0,l.COLOR_ATTACHMENT1]),l.viewport(0,0,u.w,u.h),l.disable(l.BLEND),l.useProgram(z.program),l.activeTexture(l.TEXTURE0),l.bindTexture(l.TEXTURE_2D,L.rings),l.activeTexture(l.TEXTURE1),l.bindTexture(l.TEXTURE_2D,L.extra),l.uniform1i(r.uPrev0,0),l.uniform1i(r.uPrev1,1),l.uniform1f(r.iTime,Ae),l.uniform2f(r.uGridMul,m.gridX*Y.columns/15,m.gridY/15),l.uniform1f(r.uNoiseAmp,m.noiseAmp),l.uniform1f(r.uScale,m.scale),l.uniform2f(r.uMouse,R.x,R.y),l.uniform1f(r.uMouseStrength,m.mouseStrength),l.uniform1f(r.uUseMouse,m.mouseReact?1:0),l.uniform1f(r.uPageLoadProgress,be),l.uniform1f(r.uUsePageLoadAnimation,m.pageLoadAnimation?1:0),l.uniform2i(r.uOrigin,u.x,u.y),l.uniform1f(r.uDecay,A),l.uniform1f(r.uFresh,Se?1:0),l.uniform1f(r.uHover,ae),l.bindVertexArray(ie),l.drawArrays(l.TRIANGLES,0,3),l.bindFramebuffer(l.FRAMEBUFFER,null),ge=1-ge,Se=!1},F=()=>{let m=fe.current,A=k[ge];l.viewport(0,0,j.width,j.height),l.clearColor(0,0,0,0),l.clear(l.COLOR_BUFFER_BIT),l.useProgram(w.program),l.activeTexture(l.TEXTURE0),l.bindTexture(l.TEXTURE_2D,A.rings),l.activeTexture(l.TEXTURE1),l.bindTexture(l.TEXTURE_2D,A.extra),l.uniform1i(T.uRings0,0),l.uniform1i(T.uRings1,1),l.uniform1f(T.iTime,Ae),l.uniform3f(T.iResolution,j.width,j.height,j.width/j.height),l.uniform1f(T.uScale,m.scale),l.uniform2f(T.uGridMul,m.gridX*Y.columns/15,m.gridY/15),l.uniform1f(T.uDigitSize,m.digitSize),l.uniform1f(T.uScanlineIntensity,m.scanlineIntensity),l.uniform1f(T.uGlitchAmount,me?0:m.glitchAmount),l.uniform1f(T.uFlickerAmount,me?0:m.flickerAmount),l.uniform1f(T.uChromaticAberration,m.chromaticAberration),l.uniform1f(T.uDither,m.dither),l.uniform1f(T.uCurvature,m.curvature),l.uniform3fv(T.uTint,fo(m.tint)),l.uniform1f(T.uBrightness,m.brightness),l.uniform1f(T.uLightMode,m.lightMode?1:0),l.uniform2i(T.uOrigin,u.x,u.y),l.uniform2i(T.uCellCount,u.w,u.h),l.uniform1i(T.uGlyphs,m.glyphs),l.uniform1f(T.uGlow,m.glow),l.uniform1f(T.uScramble,m.scramble),l.uniform1f(T.uMouseGlow,m.mouseGlow),l.uniform1f(T.uVignette,m.vignette),l.uniform4fv(T.uClicks,P),l.uniform1i(T.uClickMode,m.clickEffect),l.uniform1f(T.uClickSeconds,m.clickSeconds),l.uniform1f(T.uClock,X),l.bindVertexArray(ie),l.drawArrays(l.TRIANGLES,0,3),l.bindVertexArray(null)},Q=()=>{let m=fe.current;Y.width=Math.max(1,he.clientWidth),Y.height=Math.max(1,he.clientHeight),Y.ratio=Math.min(m.dpr||window.devicePixelRatio||1,2),Y.columns=Math.min(1,Y.width/Y.height/1.5),j.width=Math.max(1,Math.round(Y.width*Y.ratio)),j.height=Math.max(1,Math.round(Y.height*Y.ratio)),D(m),V(m,0),F(),Z()},le=(m)=>{if(Ce=0,!v||document.hidden)return;let A=fe.current,L=y?Ke((m-y)/1000,0.001,0.05):0.016666666666666666;if(y=m,X+=L,!A.pause&&!me)Ae+=L*A.timeScale;let b=B.inside?B.x:0.5,N=B.inside?B.y:0.5,H=1-Math.exp(-L/(B.inside?0.19988:0.6));R.x+=(b-R.x)*H,R.y+=(N-R.y)*H,ae+=((B.inside?1:0)-ae)*(1-Math.exp(-L/0.35));for(let ee=0;ee<je;ee++)if(P[ee*4+3]>0&&X-P[ee*4+2]>A.clickSeconds)P[ee*4+3]=0;D(A);let Te=A.persistence>0?Math.exp(-L/(0.08+A.persistence*1.4)):0;if(V(A,Te),F(),be<1)be=Math.min(1,be+L/to);let de=!(A.pause||me)||be<1;de=de||Math.abs(b-R.x)+Math.abs(N-R.y)>0.0001,de=de||Math.abs((B.inside?1:0)-ae)>0.001;for(let ee=0;ee<je;ee++)de=de||P[ee*4+3]>0;if(x=de?0:x+L,x<2.5)Ce=requestAnimationFrame(le)};function Z(){if(x=0,!Ce&&v&&!document.hidden)y=0,Ce=requestAnimationFrame(le)}let ye=(m)=>{let A=he.getBoundingClientRect(),L=(m.clientX-A.left)/Math.max(A.width,1),b=1-(m.clientY-A.top)/Math.max(A.height,1);return{x:L,y:b,inside:L>=0&&L<=1&&b>=0&&b<=1}},ve=(m)=>{let{x:A,y:L,inside:b}=ye(m),N=B.inside;if(B.inside=b,b)B.x=A,B.y=L;if(b||N)Z()},W=(m)=>{let A=fe.current,{x:L,y:b,inside:N}=ye(m);if(!N||me||!A.clickEffect)return;let H=q*4;P[H]=L,P[H+1]=b,P[H+2]=X,P[H+3]=1,q=(q+1)%je,Z()},U=()=>{B.inside=!1,Z()},ue=()=>Z(),We=new ResizeObserver(Q);We.observe(he);let Oe=new IntersectionObserver((m)=>{if(v=m.some((A)=>A.isIntersecting),v)Z()});return Oe.observe(he),window.addEventListener("pointermove",ve,{passive:!0}),window.addEventListener("pointerdown",W,{passive:!0}),document.documentElement.addEventListener("pointerleave",U),document.addEventListener("visibilitychange",ue),Q(),Ve.current=Z,()=>{cancelAnimationFrame(Ce),Ve.current=null,We.disconnect(),Oe.disconnect(),window.removeEventListener("pointermove",ve),window.removeEventListener("pointerdown",W),document.documentElement.removeEventListener("pointerleave",U),document.removeEventListener("visibilitychange",ue);for(let m of k)l.deleteTexture(m.rings),l.deleteTexture(m.extra),l.deleteFramebuffer(m.framebuffer);if(l.deleteVertexArray(ie),l.deleteProgram(z.program),l.deleteProgram(w.program),!j.isConnected)l.getExtension("WEBGL_lose_context")?.loseContext()}},[]),o(()=>{Ve.current?.()}),e("div",{ref:He,className:["relative h-full w-full overflow-hidden",Je].filter(Boolean).join(" "),style:Qe,...Ze,children:e("canvas",{ref:Ye,className:"absolute inset-0 block h-full w-full","aria-hidden":"true"})})}var Ee=10,mo=1.8,po={square:0,circle:1,triangle:2,diamond:3,cross:4,ring:5},ho={none:0,grow:1,reveal:2},yt=(a,c)=>(Math.floor(a)/2+Math.floor(c)*Math.floor(c)*0.75)%1,vo=(a,c)=>(yt(a/4,c/4)*0.25+yt(a/2,c/2))*0.25+yt(a,c),go=Array.from({length:64},(a,c)=>vo(c%8,Math.floor(c/8)).toFixed(6)).join(", "),xo=-6,bo=10,yo=`#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,Dt=`
const float RANGE_MIN = ${xo.toFixed(1)};
const float RANGE_MAX = ${bo.toFixed(1)};

vec2 pack16(float value) {
  float x = floor(clamp((value - RANGE_MIN) / (RANGE_MAX - RANGE_MIN), 0.0, 1.0) * 65535.0 + 0.5);
  float hi = floor(x / 256.0);
  return vec2(hi, x - hi * 256.0) / 255.0;
}

float unpack16(vec2 c) {
  float x = floor(c.x * 255.0 + 0.5) * 256.0 + floor(c.y * 255.0 + 0.5);
  return RANGE_MIN + x / 65535.0 * (RANGE_MAX - RANGE_MIN);
}
`,To=`#version 300 es
precision highp float;
precision highp int;

uniform vec2 uResolution;
uniform float uTime;
uniform float uPixelSize;
uniform float uScale;
uniform float uDensity;
uniform int uEnableRipples;
uniform float uRippleSpeed;
uniform float uRippleThickness;
uniform float uRippleIntensity;
uniform vec2 uClickPos[${Ee}];
uniform float uClickAge[${Ee}];
uniform ivec2 uOrigin;
uniform vec2 uDrift;
uniform int uHover;
uniform vec2 uMouse;
uniform float uMouseRadius;
uniform float uMousePresence;
uniform float uIntro;
uniform sampler2D uPrev;
uniform float uDecay;
uniform float uFresh;

out vec4 outCell;
${Dt}
float hash11(float n) { return fract(sin(n) * 43758.5453); }

float vnoise(vec3 p) {
  vec3 ip = floor(p);
  vec3 fp = fract(p);
  float n000 = hash11(dot(ip + vec3(0.0, 0.0, 0.0), vec3(1.0, 57.0, 113.0)));
  float n100 = hash11(dot(ip + vec3(1.0, 0.0, 0.0), vec3(1.0, 57.0, 113.0)));
  float n010 = hash11(dot(ip + vec3(0.0, 1.0, 0.0), vec3(1.0, 57.0, 113.0)));
  float n110 = hash11(dot(ip + vec3(1.0, 1.0, 0.0), vec3(1.0, 57.0, 113.0)));
  float n001 = hash11(dot(ip + vec3(0.0, 0.0, 1.0), vec3(1.0, 57.0, 113.0)));
  float n101 = hash11(dot(ip + vec3(1.0, 0.0, 1.0), vec3(1.0, 57.0, 113.0)));
  float n011 = hash11(dot(ip + vec3(0.0, 1.0, 1.0), vec3(1.0, 57.0, 113.0)));
  float n111 = hash11(dot(ip + vec3(1.0, 1.0, 1.0), vec3(1.0, 57.0, 113.0)));
  vec3 w = fp * fp * fp * (fp * (fp * 6.0 - 15.0) + 10.0);
  float x00 = mix(n000, n100, w.x);
  float x10 = mix(n010, n110, w.x);
  float x01 = mix(n001, n101, w.x);
  float x11 = mix(n011, n111, w.x);
  float y0 = mix(x00, x10, w.y);
  float y1 = mix(x01, x11, w.y);
  return mix(y0, y1, w.z) * 2.0 - 1.0;
}

float fbm2(vec2 uv, float t) {
  vec3 p = vec3(uv * uScale, t);
  float amp = 1.0;
  float freq = 1.0;
  float sum = 1.0;
  for (int i = 0; i < 5; ++i) {
    sum += amp * vnoise(p * freq);
    freq *= 1.25;
    amp *= 1.0;
  }
  return sum * 0.5 + 0.5;
}

void main() {
  ivec2 texel = ivec2(gl_FragCoord.xy);
  float aspectRatio = uResolution.x / uResolution.y;
  float cellPixelSize = 8.0 * uPixelSize;
  vec2 cellId = vec2(texel + uOrigin);
  vec2 cellCoord = cellId * cellPixelSize;
  vec2 uv = cellCoord / uResolution * vec2(aspectRatio, 1.0);

  float base = fbm2(uv + uDrift, uTime * 0.05);
  base = base * 0.5 - 0.65;
  float feed = base + (uDensity - 0.5) * 0.3;
  if (uEnableRipples == 1) {
    for (int i = 0; i < ${Ee}; ++i) {
      vec2 pos = uClickPos[i];
      if (pos.x < 0.0) continue;
      vec2 cuv = (((pos - uResolution * 0.5 - cellPixelSize * 0.5) / uResolution)) * vec2(aspectRatio, 1.0);
      float t = max(uClickAge[i], 0.0);
      float r = distance(uv, cuv);
      float waveR = uRippleSpeed * t;
      float ring = exp(-pow((r - waveR) / uRippleThickness, 2.0));
      float atten = exp(-1.0 * t) * exp(-10.0 * r);
      feed = max(feed, ring * atten * uRippleIntensity);
    }
  }

  if (uIntro < 1.0) {
    vec2 center = (-cellPixelSize * 0.5 / uResolution) * vec2(aspectRatio, 1.0);
    float reach = length(vec2(aspectRatio, 1.0)) * 0.5 + 0.2;
    float eased = 1.0 - pow(1.0 - uIntro, 2.4);
    float front = eased * reach;
    float r = distance(uv, center);
    float shown = smoothstep(front + 0.04, front - 0.06, r);
    float ring = exp(-pow((r - front) / 0.07, 2.0)) * (1.0 - uIntro);
    feed = mix(-1.0, feed, shown);
    feed = max(feed, ring * 1.4);
  }

  float brush = 0.0;
  if (uHover > 0) {
    vec2 d = (cellCoord + cellPixelSize * 0.5 + uResolution * 0.5 - uMouse) / max(uMouseRadius, 1.0);
    brush = exp(-dot(d, d)) * uMousePresence;
  }
  vec4 prev = texelFetch(uPrev, texel, 0) * (1.0 - uFresh);
  float trail = max(brush, max(prev.a * uDecay - 1.0 / 255.0, 0.0));
  if (uHover == 2) feed += trail * 0.9;

  outCell = vec4(pack16(feed), clamp((feed + 0.5) * 0.5, 0.0, 1.0), trail);
}`,Eo=`#version 300 es
precision highp float;
precision highp int;

uniform vec3 uColor;
uniform vec3 uAccent;
uniform vec2 uResolution;
uniform float uTime;
uniform float uClock;
uniform float uPixelSize;
uniform float uPixelJitter;
uniform float uEdgeFade;
uniform int uShapeType;
uniform sampler2D uCells;
uniform ivec2 uOrigin;
uniform ivec2 uCellCount;
uniform float uSoftness;
uniform float uSmoothing;
uniform float uGlow;
uniform float uTwinkle;
uniform float uLightMode;
uniform float uTransparent;
uniform float uNoise;
uniform int uHover;
uniform mat3 uPlane;
uniform float uTilted;

out vec4 fragColor;
${Dt}
const float BAYER[64] = float[64](${go});

vec2 gDx;
vec2 gDy;

float aaFrom(vec2 grad) {
  return abs(dot(grad, gDx)) + abs(dot(grad, gDy));
}

float maskSquare(vec2 p, float cov, float soft) {
  if (soft <= 0.0) return cov;
  float side = 0.5 * sqrt(clamp(cov, 0.0, 1.0));
  vec2 c = p - 0.5;
  vec2 q = abs(c) - side;
  float d = max(q.x, q.y);
  vec2 grad = q.x > q.y ? vec2(sign(c.x), 0.0) : vec2(0.0, sign(c.y));
  float aa = max(aaFrom(grad), 1e-4);
  return 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d);
}

float maskCircle(vec2 p, float cov) {
  float r = sqrt(cov) * 0.25;
  vec2 c = p - 0.5;
  float len = length(c);
  float d = len - r;
  float aa = 0.5 * aaFrom(c / max(len, 1e-5));
  return cov * (1.0 - smoothstep(-aa, aa, d * 2.0));
}

float maskTriangle(vec2 p, vec2 id, float cov) {
  bool flip = mod(id.x + id.y, 2.0) > 0.5;
  if (flip) p.x = 1.0 - p.x;
  float r = sqrt(cov);
  float d = p.y - r * (1.0 - p.x);
  float aa = max(aaFrom(vec2(flip ? -r : r, 1.0)), 1e-4);
  return cov * clamp(0.5 - d / aa, 0.0, 1.0);
}

float maskDiamond(vec2 p, float cov) {
  float r = sqrt(cov) * 0.564;
  return step(abs(p.x - 0.49) + abs(p.y - 0.49), r);
}

float maskCross(vec2 p, float cov) {
  float s = sqrt(clamp(cov, 0.0, 1.0));
  vec2 c = p - 0.5;
  vec2 q = abs(c);
  float arm = 0.42 * s;
  float bar = 0.13 * s + 0.02;
  float a1 = max(q.x - arm, q.y - bar);
  float a2 = max(q.x - bar, q.y - arm);
  float d = min(a1, a2);
  bool horizontal = a1 < a2 ? q.x - arm > q.y - bar : q.x - bar > q.y - arm;
  vec2 grad = horizontal ? vec2(sign(c.x), 0.0) : vec2(0.0, sign(c.y));
  float aa = max(aaFrom(grad), 1e-4);
  return 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d);
}

float maskRing(vec2 p, float cov) {
  float s = sqrt(clamp(cov, 0.0, 1.0));
  vec2 c = p - 0.5;
  float len = length(c);
  float d = abs(len - 0.3 * s) - 0.09 * s;
  vec2 grad = sign(len - 0.3 * s) * c / max(len, 1e-5);
  float aa = max(aaFrom(grad), 1e-4);
  return 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  float pixelSize = uPixelSize;
  vec2 screen = gl_FragCoord.xy;
  vec4 empty = uTransparent < 0.5 ? vec4(vec3(uLightMode > 0.5 ? 1.0 : 0.0), 1.0) : vec4(0.0);

  float lod = 0.0;
  float depthFade = 1.0;
  if (uTilted > 0.5) {
    vec3 plane = uPlane * vec3(screen.x, uResolution.y - screen.y, 1.0);
    screen = vec2(plane.x, uResolution.y * plane.z - plane.y) / max(plane.z, 1e-4);
    float footprint = length(fwidth(screen));
    lod = smoothstep(0.3, 0.85, footprint / pixelSize);
    depthFade = (1.0 - smoothstep(0.45, 1.0, footprint / (8.0 * pixelSize))) * step(0.0, plane.z);
  }

  vec2 fragCoord = screen - uResolution * 0.5;
  gDx = dFdx(fragCoord) / pixelSize;
  gDy = dFdy(fragCoord) / pixelSize;
  if (depthFade <= 0.0) {
    fragColor = empty;
    return;
  }

  float cellPixelSize = 8.0 * pixelSize;
  vec2 cellId = floor(fragCoord / cellPixelSize);
  ivec2 texel = clamp(ivec2(cellId) - uOrigin, ivec2(0), uCellCount - 1);
  vec2 smoothAt = (fragCoord / cellPixelSize - vec2(uOrigin)) / vec2(uCellCount);
  vec4 blended = texture(uCells, smoothAt);
  float smoothFeed = blended.b * 2.0 - 0.5;
  float feed = smoothFeed;
  float trail = uHover == 1 ? blended.a : 0.0;
  if (uSmoothing < 1.0) {
    vec4 cell = texelFetch(uCells, texel, 0);
    feed = mix(unpack16(cell.rg), smoothFeed, uSmoothing);
    if (uHover == 1) trail = mix(cell.a, blended.a, uSmoothing);
  }

  if (feed < -0.12 * uSoftness && smoothFeed < 0.2 && (lod <= 0.0 || smoothFeed <= 0.0)) {
    fragColor = empty;
    return;
  }

  vec2 pixelId = floor(fragCoord / pixelSize);
  vec2 pixelUV = fragCoord / pixelSize - pixelId;
  ivec2 cellBits = ivec2(mod(pixelId, 8.0));
  float bayer = BAYER[cellBits.y * 8 + cellBits.x] - 0.5;
  float margin = feed + bayer - 0.5;
  float bw = uSoftness > 0.0 ? smoothstep(-0.12 * uSoftness, 0.12 * uSoftness, margin) : step(0.0, margin);

  float h = uPixelJitter > 0.0 || uTwinkle > 0.0 ? fract(sin(dot(pixelId, vec2(127.1, 311.7))) * 43758.5453) : 0.5;
  float jitterScale = 1.0 + (h - 0.5) * uPixelJitter;
  float heat = max(trail, clamp((feed - 1.0) * 2.5, 0.0, 1.0) * min(uGlow * 2.0, 1.0));
  float coverage = bw * jitterScale * (1.0 + heat * 0.35);
  float M;
  float area;
  if (uShapeType == 1) {
    M = maskCircle(pixelUV, coverage);
    area = 0.196;
  } else if (uShapeType == 2) {
    M = maskTriangle(pixelUV, pixelId, coverage);
    area = 0.5;
  } else if (uShapeType == 3) {
    M = maskDiamond(pixelUV, coverage);
    area = 0.62;
  } else if (uShapeType == 4) {
    M = maskCross(pixelUV, coverage);
    area = 0.41;
  } else if (uShapeType == 5) {
    M = maskRing(pixelUV, coverage);
    area = 0.41;
  } else {
    M = maskSquare(pixelUV, coverage, uSoftness);
    area = 1.0;
  }
  if (lod > 0.0) {
    float average = clamp(smoothFeed, 0.0, 1.0) * area * (1.0 + heat * 0.35);
    M = mix(M, average, lod);
  }

  if (uTwinkle > 0.0) {
    float rate = 1.5 + 3.0 * fract(h * 7.31);
    float wave = 0.5 + 0.5 * sin(uClock * rate + h * 37.0);
    M *= 1.0 - uTwinkle * 0.55 * wave * wave;
  }

  float density = clamp(smoothFeed, 0.0, 1.0);
  float glow = 0.0;
  if (uGlow > 0.0) {
    float bloom = smoothstep(0.2, 1.0, density);
    glow = bloom * bloom * uGlow * (uLightMode > 0.5 ? 0.12 : 0.22) * depthFade;
  }

  float fade = depthFade;
  if (uEdgeFade > 0.0) {
    vec2 norm = gl_FragCoord.xy / uResolution;
    vec2 edgeA = clamp(norm / uEdgeFade, 0.0, 1.0);
    vec2 edgeB = clamp((1.0 - norm) / uEdgeFade, 0.0, 1.0);
    vec2 sa = edgeA * edgeA * edgeA * (edgeA * (edgeA * 6.0 - 15.0) + 10.0);
    vec2 sb = edgeB * edgeB * edgeB * (edgeB * (edgeB * 6.0 - 15.0) + 10.0);
    fade *= sa.x * sa.y * sb.x * sb.y;
  }
  M = clamp(M, 0.0, 1.0) * fade;
  glow *= fade;

  float hot = clamp(heat, 0.0, 1.0);
  float tone = smoothstep(0.3, 1.0, density) * 0.85;
  vec3 color = mix(uColor, uAccent, max(tone, hot));
  vec3 lit = uLightMode > 0.5 ? color * (1.0 - 0.35 * hot) : mix(color, vec3(1.0), 0.45 * hot);
  if (uNoise > 0.0) {
    float n = hash(floor(gl_FragCoord.xy) + floor(uTime * 60.0));
    lit = clamp(lit + (n - 0.5) * uNoise, 0.0, 1.0);
  }

  vec3 haze = uLightMode > 0.5 ? mix(color, vec3(1.0), 0.35) : color;
  float alpha = M + glow * (1.0 - M);
  vec3 premul = lit * M + haze * glow * (1.0 - M);
  if (uTransparent < 0.5) {
    vec3 paper = vec3(uLightMode > 0.5 ? 1.0 : 0.0);
    fragColor = vec4(premul + paper * (1.0 - alpha), 1.0);
    return;
  }
  fragColor = vec4(premul, alpha);
}`,qe=(a,c,f)=>Math.min(f,Math.max(c,a)),Pt=(a,c,f)=>{let s=a.createShader(c);if(!s)return null;if(a.shaderSource(s,f),a.compileShader(s),a.getShaderParameter(s,a.COMPILE_STATUS))return s;return a.deleteShader(s),null},Lt=(a,c)=>{let f=Pt(a,a.VERTEX_SHADER,yo),s=Pt(a,a.FRAGMENT_SHADER,c),p=a.createProgram();if(!f||!s||!p)return null;if(a.attachShader(p,f),a.attachShader(p,s),a.linkProgram(p),a.deleteShader(f),a.deleteShader(s),!a.getProgramParameter(p,a.LINK_STATUS))return a.deleteProgram(p),null;let E={},S=a.getProgramParameter(p,a.ACTIVE_UNIFORMS);for(let h=0;h<S;h++){let _=a.getActiveUniform(p,h);if(!_)continue;let O=_.name.replace(/\[0\]$/,"");E[O]=a.getUniformLocation(p,O)}return{program:p,uniforms:E}},ut=new Map,_t=(a)=>{let c=String(a),f=ut.get(c);if(f)return f;let s=Ro(a);if(ut.size>64)ut.clear();return ut.set(c,s),s},Ro=(a)=>{let c=String(a||"#ffffff").replace("#","").trim();if(c.length===3||c.length===4)c=c.slice(0,3).split("").map((s)=>s+s).join("");let f=parseInt(c.slice(0,6),16);if(Number.isNaN(f))return[1,1,1];return[(f>>16&255)/255,(f>>8&255)/255,(f&255)/255]},wo=()=>{if(typeof window<"u"&&window.crypto?.getRandomValues){let a=new Uint32Array(1);return window.crypto.getRandomValues(a),a[0]/4294967295}return Math.random()},Mo=(a)=>{let[c,f,s,p,E,S,h,_,O]=a,oe=E*O-S*_,Re=-(p*O-S*h),we=p*_-E*h,K=c*oe+f*Re+s*we||1;return[oe/K,-(f*O-s*_)/K,(f*S-s*E)/K,Re/K,(c*O-s*h)/K,-(c*S-s*p)/K,we/K,-(c*_-f*h)/K,(c*E-f*p)/K]},Gt=(a,c)=>{let f=[,,,,,,,,,];for(let s=0;s<3;s++)for(let p=0;p<3;p++)f[s*3+p]=a[s*3]*c[p]+a[s*3+1]*c[3+p]+a[s*3+2]*c[6+p];return f},So=(a,c,f,s)=>{let p=a*Math.PI/180,E=c*Math.PI/180,S=Math.max(f,s)*1.25,h=f/2,_=s/2,O=[Math.cos(E),0,0,Math.sin(p)*Math.sin(E),Math.cos(p),0,Math.sin(E)*Math.cos(p)/S,-Math.sin(p)/S,1],oe=Gt(Gt([1,0,h,0,1,_,0,0,1],O),[1,0,-h,0,1,-_,0,0,1]);return Mo(oe)},Ao=({variant:a="square",pixelSize:c=3,color:f="#B497CF",accentColor:s,className:p,style:E,patternScale:S=2,patternDensity:h=1,pixelSizeJitter:_=0,enableRipples:O=!0,rippleIntensityScale:oe=1,rippleThickness:Re=0.1,rippleSpeed:we=0.3,autoPauseOffscreen:K=!0,speed:ze=0.5,transparent:Xe=!0,edgeFade:ke=0.5,noiseAmount:_e=0,softness:Ge=0.6,smoothing:Me=1,glow:Fe=0.4,twinkle:De=0.25,drift:Ie=0.2,driftAngle:ce=30,hoverEffect:Ne="reveal",hoverRadius:Be=140,autoRipple:re=0,tiltX:Je=0,tiltY:Qe=0,intro:Ze=!0,variation:He,lightMode:Ye=!1,dpr:Ve})=>{let Ue=n(null),fe=n(null),he=n(null),j={variant:po[a]??0,pixelSize:Math.max(0.5,c),color:f,accentColor:s||f,patternScale:S,patternDensity:h,pixelSizeJitter:_,enableRipples:O,rippleIntensityScale:oe,rippleThickness:Math.max(0.001,Re),rippleSpeed:we,autoPauseOffscreen:K,speed:ze,transparent:Xe,edgeFade:qe(ke,0,1),noiseAmount:_e,softness:qe(Ge,0,1),smoothing:qe(Me,0,1),glow:qe(Fe,0,2),twinkle:qe(De,0,1),drift:Ie,driftAngle:ce,hoverEffect:ho[Ne]??0,hoverRadius:Math.max(10,Be),autoRipple:Math.max(0,re),tiltX:qe(Je,-70,70),tiltY:qe(Qe,-70,70),intro:Ze,variation:He,lightMode:Ye,dpr:Ve},l=n(j);return l.current=j,o(()=>{let z=Ue.current,w=fe.current,r=w?.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1});if(!z||!w||!r)return;let T=Lt(r,To),ie=Lt(r,Eo);if(!T||!ie)return;let C=T.uniforms,k=ie.uniforms,me=r.createVertexArray(),Y=(d)=>{let g=r.createTexture();return r.bindTexture(r.TEXTURE_2D,g),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MIN_FILTER,d),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MAG_FILTER,d),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_S,r.CLAMP_TO_EDGE),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_T,r.CLAMP_TO_EDGE),r.texImage2D(r.TEXTURE_2D,0,r.RGBA8,1,1,0,r.RGBA,r.UNSIGNED_BYTE,null),g},u=[0,1].map(()=>{let d=Y(r.LINEAR),g=r.createFramebuffer();return r.bindFramebuffer(r.FRAMEBUFFER,g),r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT0,r.TEXTURE_2D,d,0),{texture:d,framebuffer:g}});r.bindFramebuffer(r.FRAMEBUFFER,null);let B=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches??!1,R={width:1,height:1,ratio:1,plane:null,tiltKey:""},P={x:0,y:0,w:1,h:1,key:""},q={x:0,y:0,inside:!1},X={x:0,y:0,ready:!1},ae=new Float32Array(Ee*2).fill(-1),ge=new Float32Array(Ee),Se=new Float32Array(Ee),xe=0,Pe=0,Ae=!0,be=l.current.variation,Ce=typeof be==="number"?be*37:wo()*1000,y=0,v=0,x=0,D=0,V=0,F=l.current.intro&&!B?0:1,Q=1.2,le=0,Z=0,ye=!0,ve=0,W=(d)=>Ce+y*d.speed,U=(d)=>{let M=8*(d.pixelSize*R.ratio),{width:G,height:I}=w,ne=-G/2,te=G/2,Le=-I/2,pe=I/2;if(R.plane){let pt=[[0,0],[G,0],[0,I],[G,I],[G/2,0],[G/2,I],[0,I/2],[G,I/2]];ne=1/0,te=-1/0,Le=1/0,pe=-1/0;for(let[qt,zt]of pt){let[ht,Rt]=m(qt,zt);if(ht<-1e5)continue;ne=Math.min(ne,ht-G/2),te=Math.max(te,ht-G/2),Le=Math.min(Le,Rt-I/2),pe=Math.max(pe,Rt-I/2)}if(!Number.isFinite(ne))ne=-G/2,te=G/2,Le=-I/2,pe=I/2}let J=M,ct=Math.floor((ne-J)/M),Ut=Math.floor((te+J)/M),ft=Math.floor((Le-J)/M),Ot=Math.floor((pe+J)/M),mt=Math.max(1,Math.min(2048,Ut-ct+1)),dt=Math.max(1,Math.min(2048,Ot-ft+1)),Et=`${ct}:${ft}:${mt}:${dt}`;if(Et===P.key)return;P.key=Et,P.x=ct,P.y=ft,P.w=mt,P.h=dt;for(let pt of u)r.bindTexture(r.TEXTURE_2D,pt.texture),r.texImage2D(r.TEXTURE_2D,0,r.RGBA8,mt,dt,0,r.RGBA,r.UNSIGNED_BYTE,null);Ae=!0},ue=new Float32Array(Ee*2),We=(d,g)=>{for(let te=0;te<Ee;te++){if(ae[te*2]<0){ue[te*2]=-1,ue[te*2+1]=-1;continue}let[Le,pe]=m(ae[te*2],ae[te*2+1]);ue[te*2]=Math.max(Le,0),ue[te*2+1]=pe}let[M,G]=m(X.x,X.y),I=u[Pe],ne=u[1-Pe];r.bindFramebuffer(r.FRAMEBUFFER,ne.framebuffer),r.viewport(0,0,P.w,P.h),r.disable(r.BLEND),r.useProgram(T.program),r.activeTexture(r.TEXTURE0),r.bindTexture(r.TEXTURE_2D,I.texture),r.uniform1i(C.uPrev,0),r.uniform2f(C.uResolution,w.width,w.height),r.uniform1f(C.uTime,W(d)),r.uniform1f(C.uPixelSize,d.pixelSize*R.ratio),r.uniform1f(C.uScale,d.patternScale),r.uniform1f(C.uDensity,d.patternDensity),r.uniform1i(C.uEnableRipples,d.enableRipples?1:0),r.uniform1f(C.uRippleSpeed,d.rippleSpeed),r.uniform1f(C.uRippleThickness,d.rippleThickness),r.uniform1f(C.uRippleIntensity,d.rippleIntensityScale),r.uniform2fv(C.uClickPos,ue),r.uniform1fv(C.uClickAge,Se),r.uniform2i(C.uOrigin,P.x,P.y),r.uniform2f(C.uDrift,D,V),r.uniform1i(C.uHover,d.hoverEffect),r.uniform2f(C.uMouse,M,G),r.uniform1f(C.uMouseRadius,d.hoverRadius*R.ratio),r.uniform1f(C.uMousePresence,x),r.uniform1f(C.uIntro,F),r.uniform1f(C.uDecay,g),r.uniform1f(C.uFresh,Ae?1:0),r.bindVertexArray(me),r.drawArrays(r.TRIANGLES,0,3),r.bindFramebuffer(r.FRAMEBUFFER,null),Pe=1-Pe,Ae=!1},Oe=()=>{let d=l.current;if(r.viewport(0,0,w.width,w.height),r.clearColor(0,0,0,0),r.clear(r.COLOR_BUFFER_BIT),r.useProgram(ie.program),r.activeTexture(r.TEXTURE0),r.bindTexture(r.TEXTURE_2D,u[Pe].texture),r.uniform1i(k.uCells,0),r.uniform3fv(k.uColor,_t(d.color)),r.uniform3fv(k.uAccent,_t(d.accentColor)),r.uniform2f(k.uResolution,w.width,w.height),r.uniform1f(k.uTime,W(d)),r.uniform1f(k.uClock,v),r.uniform1f(k.uPixelSize,d.pixelSize*R.ratio),r.uniform1f(k.uPixelJitter,d.pixelSizeJitter),r.uniform1f(k.uEdgeFade,d.edgeFade),r.uniform1i(k.uShapeType,d.variant),r.uniform2i(k.uOrigin,P.x,P.y),r.uniform2i(k.uCellCount,P.w,P.h),r.uniform1f(k.uSoftness,d.softness),r.uniform1f(k.uSmoothing,d.smoothing),r.uniform1f(k.uGlow,d.glow),r.uniform1f(k.uTwinkle,B?0:d.twinkle),r.uniform1f(k.uLightMode,d.lightMode?1:0),r.uniform1f(k.uTransparent,d.transparent?1:0),r.uniform1f(k.uNoise,d.noiseAmount),r.uniform1i(k.uHover,d.hoverEffect),r.uniform1f(k.uTilted,R.plane?1:0),R.plane){let g=R.plane;r.uniformMatrix3fv(k.uPlane,!1,[g[0],g[3],g[6],g[1],g[4],g[7],g[2],g[5],g[8]])}r.bindVertexArray(me),r.drawArrays(r.TRIANGLES,0,3),r.bindVertexArray(null)},m=(d,g)=>{let M=R.plane;if(!M)return[d,g];let G=w.height,I=G-g,ne=M[6]*d+M[7]*I+M[8];if(ne<=0.0001)return[-1e6,-1e6];return[(M[0]*d+M[1]*I+M[2])/ne,G-(M[3]*d+M[4]*I+M[5])/ne]},A=(d)=>{R.plane=d.tiltX||d.tiltY?So(d.tiltX,d.tiltY,w.width,w.height):null,R.tiltKey=`${d.tiltX}:${d.tiltY}:${w.width}:${w.height}`},L=()=>{let d=l.current;if(R.width=Math.max(1,z.clientWidth),R.height=Math.max(1,z.clientHeight),R.ratio=Math.min(d.dpr||window.devicePixelRatio||1,2),w.width=Math.max(1,Math.round(R.width*R.ratio)),w.height=Math.max(1,Math.round(R.height*R.ratio)),!X.ready)X.ready=!0,X.x=w.width/2,X.y=w.height/2;A(d),U(d),We(d,0),Oe(),N()},b=(d)=>{le=0;let g=l.current;if(!ye&&g.autoPauseOffscreen)return;if(document.hidden)return;let M=Z?qe((d-Z)/1000,0,0.05):0;if(Z=d,!B)y+=M;if(v+=M,!B&&g.drift){let J=g.driftAngle*Math.PI/180;D+=Math.cos(J)*g.drift*M*0.05,V+=Math.sin(J)*g.drift*M*0.05}if(!B&&g.enableRipples&&g.autoRipple>0&&F>=1){if(Q-=M,Q<=0)Q=g.autoRipple*(0.7+Math.random()*0.6),de((0.15+Math.random()*0.7)*R.width,(0.15+Math.random()*0.7)*R.height)}for(let J=0;J<Ee;J++)Se[J]=(v-ge[J])*0.5;let G=q.x*R.ratio,I=(R.height-q.y)*R.ratio,ne=1-Math.exp(-M/0.08);if(q.inside)X.x+=(G-X.x)*ne,X.y+=(I-X.y)*ne;if(x+=((q.inside?1:0)-x)*(1-Math.exp(-M/0.25)),`${g.tiltX}:${g.tiltY}:${w.width}:${w.height}`!==R.tiltKey)A(g);U(g);let Le=g.hoverEffect?Math.exp(-M/0.45):0;if(We(g,Le),Oe(),F<1)F=Math.min(1,F+M/mo);let pe=!B&&(g.speed!==0||g.drift!==0||g.twinkle>0||g.autoRipple>0&&g.enableRipples);pe=pe||F<1||x>0.001;for(let J=0;J<Ee;J++)pe=pe||ae[J*2]>=0&&Se[J]<8;if(ve=pe?0:ve+M,ve<1.5)le=requestAnimationFrame(b)};function N(){if(ve=0,!le&&(ye||!l.current.autoPauseOffscreen)&&!document.hidden)Z=0,le=requestAnimationFrame(b)}let H=(d)=>{let g=z.getBoundingClientRect(),M=d.clientX-g.left,G=d.clientY-g.top;return{x:M,y:G,inside:M>=0&&G>=0&&M<=g.width&&G<=g.height}},Te=(d)=>{let{x:g,y:M,inside:G}=H(d),I=q.inside;if(q.inside=G,G){if(q.x=g,q.y=M,!I)X.x=g*R.ratio,X.y=(R.height-M)*R.ratio}if(G||I)N()};function de(d,g){ae[xe*2]=d*R.ratio,ae[xe*2+1]=(R.height-g)*R.ratio,ge[xe]=v,xe=(xe+1)%Ee,N()}let ee=(d)=>{let g=l.current,{x:M,y:G,inside:I}=H(d);if(!I||B||!g.enableRipples)return;de(M,G)},et=()=>{q.inside=!1,N()},tt=()=>N(),ot=new ResizeObserver(L);ot.observe(z);let rt=new IntersectionObserver((d)=>{if(ye=d.some((g)=>g.isIntersecting),ye)N()});return rt.observe(z),window.addEventListener("pointermove",Te,{passive:!0}),window.addEventListener("pointerdown",ee,{passive:!0}),document.documentElement.addEventListener("pointerleave",et),document.addEventListener("visibilitychange",tt),L(),he.current=N,()=>{cancelAnimationFrame(le),he.current=null,ot.disconnect(),rt.disconnect(),window.removeEventListener("pointermove",Te),window.removeEventListener("pointerdown",ee),document.documentElement.removeEventListener("pointerleave",et),document.removeEventListener("visibilitychange",tt);for(let d of u)r.deleteTexture(d.texture),r.deleteFramebuffer(d.framebuffer);if(r.deleteVertexArray(me),r.deleteProgram(T.program),r.deleteProgram(ie.program),!w.isConnected)r.getExtension("WEBGL_lose_context")?.loseContext()}},[]),o(()=>{he.current?.()}),e("div",{ref:Ue,className:["relative h-full w-full overflow-hidden",p].filter(Boolean).join(" "),style:E,"aria-label":"PixelBlast interactive background",children:e("canvas",{ref:fe,className:"absolute inset-0 block h-full w-full","aria-hidden":"true"})})},It=Ao;var Co=`#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`,ko=`#version 300 es
precision highp float;
uniform vec2 size;
uniform float time;
uniform float cell;
uniform vec3 colorA;
uniform vec3 colorB;
out vec4 color;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

// Distance to a shape of radius r, centred at the origin: 0 a circle, 1 a square, 2 a triangle.
float shape(vec2 p, float r, float kind) {
  if (kind < 1.0) return length(p) - r;
  if (kind < 2.0) { vec2 d = abs(p) - vec2(r * 0.85); return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
  vec2 q = vec2(abs(p.x), p.y + r * 0.3);
  return max(q.x * 0.866 + q.y * 0.5, -q.y) - r * 0.5;
}

void main() {
  vec2 at = gl_FragCoord.xy / cell;
  vec2 id = floor(at);
  vec2 local = fract(at) - 0.5;
  float n = hash(id);
  // Two waves rolling across the grid at different angles and speeds; where they meet, shapes swell most.
  float wave = 0.5 + 0.5 * sin(id.x * 0.32 + id.y * 0.18 - time * 0.9);
  wave *= 0.6 + 0.4 * sin(id.x * 0.11 - id.y * 0.27 + time * 0.55 + n * 1.5);
  float r = mix(0.06, 0.36, wave);
  float d = shape(local, r, floor(n * 3.0));
  float edge = 1.5 / cell;
  float alpha = (1.0 - smoothstep(0.0, edge, d)) * mix(0.12, 0.85, wave);
  vec3 tone = mix(colorA, colorB, smoothstep(0.55, 0.95, fract(n * 7.0)) * wave);
  color = vec4(tone * alpha, alpha);
}`,Nt=(a)=>[Number.parseInt(a.slice(1,3),16)/255,Number.parseInt(a.slice(3,5),16)/255,Number.parseInt(a.slice(5,7),16)/255];function Bt(a,c,f){let s=a.createShader(c);if(s===null)throw Error("a WebGL shader couldn't be made");if(a.shaderSource(s,f),a.compileShader(s),!a.getShaderParameter(s,a.COMPILE_STATUS))throw Error(a.getShaderInfoLog(s)??"shader");return s}function Tt({color:a,accent:c,cell:f=28}){let s=n(null),p=n({color:a,accent:c});p.current={color:a,accent:c};let E=n(()=>{});return o(()=>{let S=s.current,h=S?.getContext("webgl2",{premultipliedAlpha:!0,antialias:!1});if(S===null||S===void 0||h===null||h===void 0)return;let _=h.createProgram();if(h.attachShader(_,Bt(h,h.VERTEX_SHADER,Co)),h.attachShader(_,Bt(h,h.FRAGMENT_SHADER,ko)),h.linkProgram(_),!h.getProgramParameter(_,h.LINK_STATUS))throw Error(h.getProgramInfoLog(_)??"program");h.useProgram(_),h.bindBuffer(h.ARRAY_BUFFER,h.createBuffer()),h.bufferData(h.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),h.STATIC_DRAW);let O=h.getAttribLocation(_,"corner");h.enableVertexAttribArray(O),h.vertexAttribPointer(O,2,h.FLOAT,!1,0,0);let oe=(re)=>h.getUniformLocation(_,re),[Re,we,K,ze,Xe]=["size","time","cell","colorA","colorB"].map(oe),ke=matchMedia("(prefers-reduced-motion: reduce)").matches,_e=()=>{S.width=S.clientWidth,S.height=S.clientHeight,h.viewport(0,0,S.width,S.height)},Ge=(re)=>{h.uniform2f(Re??null,S.width,S.height),h.uniform1f(we??null,ke?12:re/1000),h.uniform1f(K??null,f),h.uniform3f(ze??null,...Nt(p.current.color)),h.uniform3f(Xe??null,...Nt(p.current.accent)),h.clearColor(0,0,0,0),h.clear(h.COLOR_BUFFER_BIT),h.drawArrays(h.TRIANGLES,0,3)},Me=0,Fe=!0,De=Number.NEGATIVE_INFINITY,Ie=(re)=>{if(re-De>=32.333333333333336)De=re,Ge(re);Me=ke||!Fe||document.hidden?0:requestAnimationFrame(Ie)},ce=()=>{if(Me===0)Me=requestAnimationFrame(Ie)},Ne=new ResizeObserver(()=>{_e(),ce()}),Be=new IntersectionObserver(([re])=>{if(Fe=re?.isIntersecting??!0,Fe)ce()});return E.current=()=>ke?Ge(0):ce(),Ne.observe(S),Be.observe(S),document.addEventListener("visibilitychange",ce),_e(),ce(),()=>{cancelAnimationFrame(Me),Ne.disconnect(),Be.disconnect(),document.removeEventListener("visibilitychange",ce),h.getExtension("WEBGL_lose_context")?.loseContext()}},[f]),o(()=>E.current(),[a,c]),e("canvas",{ref:s,className:"block h-full w-full"})}var Ko="tallied:backdrop",st;function Fo(){if(st===void 0)try{let a=document.createElement("canvas").getContext("webgl2");a?.getExtension("WEBGL_lose_context")?.loseContext(),st=a!==null}catch{st=!1}return st}function Po({backdrop:a,tint:c,light:f}){let s=Fo();if(o(()=>{if(!s)return;return document.documentElement.dataset.backdrop=a,()=>{delete document.documentElement.dataset.backdrop}},[a,s]),!s)return null;return t("div",{"aria-hidden":"true",className:"pointer-events-none fixed inset-0 -z-10",children:[a==="shape-waves"?e(Tt,{color:c.accent,accent:c.play}):a==="crt-warp"?e(gt,{color:c.accent,backgroundColor:c.page,lightMode:f,changeOnClick:!1,mouseReact:!1,intro:!1,fps:30,dpr:1}):a==="pixel-blast"?e(It,{color:c.accent,accentColor:c.play,lightMode:f,enableRipples:!1,hoverEffect:"none",intro:!1,dpr:1}):e(bt,{tint:c.accent,lightMode:f,clickEffect:"none",mouseReact:!1,mouseGlow:0,pageLoadAnimation:!1,dpr:0.5}),e("div",{className:"backdrop-scrim absolute inset-0"})]})}export{Ko as CHUNK,Po as default};
