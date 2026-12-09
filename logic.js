(function(root){'use strict';
function decimal(s){s=String(s).trim().replace(',','.');if(!/^\d+(?:\.\d+)?$/.test(s))return NaN;return Number(s);}
function calc(g,t,d){if(![g,t,d].every(Number.isFinite)||g<t||t<0||d<=0)throw Error('Verifica peso, tara y densidad.');return {net:g-t,volume:(g-t)/d};}
function extract(s){const lines=String(s).split(/\r?\n/);const matches=[];for(const line of lines){const m=line.trim().match(/^(\d{1,6})\s*[.,]\s*(\d{4})\s*g\s*$/i);if(m)matches.push(m[1]+'.'+m[2]);}return matches.length===1?matches[0]:null;}
const api={decimal,calc,extract};if(typeof module!=='undefined')module.exports=api;else root.VialMath=api;
})(typeof globalThis!=='undefined'?globalThis:this);


