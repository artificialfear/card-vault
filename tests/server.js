// Runs the real Code.gs on in-memory Google mocks behind a small web server. Used by tests/ui.py.
// `node tests/server.js check` runs the backend checks alone.
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),http=require('http'),crypto=require('crypto'),assert=require('assert');
const root=path.join(__dirname,'..'),rows=[],props={},files={},folders={},calls=[];let n=0,gem=null;
const store=v=>{assert(!(typeof v==='string'&&v[0]==='='),'formula written');return typeof v==='string'&&v[0]==="'"?v.slice(1):v};
const sh={getMaxRows:()=>1000,getMaxColumns:()=>40,getLastRow:()=>rows.length,setFrozenRows(){},deleteRow:i=>rows.splice(i-1,1),getDataRange:()=>({getValues:()=>{const w=Math.max(...rows.map(r=>r.length));return rows.map(r=>Array.from({length:w},(_,i)=>r[i]??''))}}),
 getRange:(r,c,nr,nc)=>{const g={getValues:()=>Array.from({length:nr},(_,i)=>Array.from({length:nc},(_,j)=>rows[r-1+i]?.[c-1+j]??'')),setValues(v){v.forEach((w,i)=>{while(rows.length<r+i)rows.push([]);w.forEach((x,j)=>rows[r-1+i][c-1+j]=store(x))});return g},setNumberFormat:()=>g,setFontWeight:()=>g};return g}};
let made=false;const it=a=>{let i=0;return{hasNext:()=>i<a.length,next:()=>a[i++]}};
const ctx={console,Logger:{log(){}},SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:()=>made?sh:null,insertSheet:()=>(made=true,sh)})},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty:(k,v)=>{props[k]=v}})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
 DriveApp:{Access:{ANYONE_WITH_LINK:1},Permission:{VIEW:1},createFolder:()=>{const id='folder'+ ++n;return folders[id]={getId:()=>id,isTrashed:()=>false,createFile:b=>{const f='photo'+ ++n;return files[f]={b,getId:()=>f,setSharing(){},getBlob:()=>({getBytes:()=>b.bytes}),setTrashed(t){files[f].trashed=t},getParents:()=>it([folders[id]])}}}},getFolderById:i=>folders[i],getFileById:i=>{if(!files[i])throw Error('none');return files[i]}},
 Utilities:{getUuid:()=>crypto.randomUUID(),base64Decode:b=>Buffer.from(b,'base64'),base64Encode:b=>Buffer.from(b).toString('base64'),newBlob:(bytes,mime,name)=>({bytes,mime,name})},
 ContentService:{MimeType:{JSON:1},createTextOutput:s=>({s,setMimeType(){return this}})},UrlFetchApp:{fetch:(u,o)=>{calls.push({u,o});const r=gem(u,o);return{getResponseCode:()=>r.code,getContentText:()=>JSON.stringify(r.body||{})}}}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'apps-script/Code.gs'),'utf8'),ctx);
const post=b=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(b)}}).s);
const says=x=>({code:200,body:{candidates:[{content:{parts:[{text:'thinking',thought:true},{text:JSON.stringify(x)}]}}]}});
const card=(p,b,more)=>({box_2d:b,player:p,year:2020,set:'Panini Prizm',num:'307',parallel:'Silver',serial:'',team:'',rookie:true,auto:false,relic:false,graded:false,company:'',grade:'',cert:'',unsure:['parallel'],sport:'Football',...more});
const SIX=[0,1,2,3,4,5].map(i=>card('Player '+(i+1),[(i/3|0)*500+30,i%3*333+30,(i/3|0)*500+470,i%3*333+303],i?(i===5?{sport:'Baseball'}:{}):{graded:true,company:'PSA',grade:10,cert:'12345678'}));
if(process.argv[2]==='check'){
 assert.match(ctx.setup(),/\?code=gridiron-\w{12}$/);const code=props.FAMILY_CODE,go=(action,d)=>post({action,code,...d});
 assert.equal(post({action:'list',code:'x'}).code,'auth');assert.equal(go('list').reads,false);assert.equal(go('read',{prompt:'x',images:[{data:'AAAA'}]}).code,'not_granted');
 const c={id:'card1',player:'=HYPERLINK("x")',year:'2020',notes:'-5 note',graded:true,value:12.5,paid:0,hist:[{d:'2026-12-26',v:12.5}],unsure:[],addedAt:5};
 assert(go('save',{card:c}).ok&&go('save',{card:c}).ok);let l=go('list').cards;assert.equal(l.length,1);for(const k in c)assert.deepEqual(l[0][k],c[k],k);assert.equal(l[0].low,null);
 assert.equal(go('save',{card:{id:'../x'}}).ok,false);
 const p=go('upload',{data:'AAAA'}).id;files.stray={getParents:()=>it([{getId:()=>'other'}]),setTrashed(){assert.fail('trashed a stray file')}};go('trash',{id:'stray'});go('trash',{id:p});assert(files[p].trashed);
 props.GEMINI_KEY='k';gem=()=>says([{player:'A'}]);assert.equal(go('read',{prompt:'x',images:[{data:'AAAA'}]}).result[0].player,'A');assert(!calls[0].u.includes('key='));assert.equal(go('read',{prompt:'x',images:[{id:p}]}).ok,true);assert.equal(go('read',{prompt:'x',images:[{id:'stray'}]}).ok,false);
 gem=u=>u.includes('3.6')?{code:503}:says([]);assert.deepEqual(go('read',{prompt:'x',images:[{data:'AAAA'}]}).result,[]);
 gem=()=>({code:429});assert.equal(go('read',{prompt:'x',images:[{data:'AAAA'}]}).code,'rate_limited');gem=()=>({code:403});assert.equal(go('read',{prompt:'x',images:[{data:'AAAA'}]}).code,'not_granted');
 // new columns: an old sheet gains them, and an old page can't blank them
 rows.forEach(w=>w.length=31);assert.equal(go('list').cards[0].sport,'');assert.deepEqual(rows[0].slice(31),['sport','valueType','basis']);
 go('save',{card:{...c,sport:'Baseball'}});go('save',{card:c});assert.equal(go('list').cards[0].sport,'Baseball');
 // estimates: search tool used, falls back, drops numbers with no search behind them
 const est=(v,w=[{web:{title:'ebay.com'}}])=>({code:200,body:{candidates:[{content:{parts:[{text:'```json\n'+JSON.stringify(v)+'\n```'}]},groundingMetadata:{groundingChunks:w}}]}});
 gem=(u,o)=>o.payload.includes('google_search')?{code:429}:says('ok');assert.equal(go('estimate',{id:'card1'}).code,'not_granted');gem=()=>({code:429});assert.equal(go('estimate',{id:'card1'}).code,'rate_limited');
 gem=u=>u.includes('3.5')?{code:429}:est({low:10,value:20,high:30,confidence:'medium',basis:'Two sales.'});
 let e=go('estimate',{id:'card1'}).result;assert.equal(e.value,20);assert.match(e.basis,/^Medium confidence.*ebay\.com/);assert(calls.at(-1).o.payload.includes('google_search'));
 gem=()=>est({low:1,value:20,high:30},[]);assert.equal(go('estimate',{id:'card1'}).result.value,null);gem=()=>est({value:null});assert.equal(go('estimate',{id:'card1'}).result.value,null);
 gem=()=>({code:400});assert.equal(go('setKey',{key:'x'.repeat(39)}).ok,false);assert.equal(props.GEMINI_KEY,'k');gem=()=>({code:200});assert.equal(go('setKey',{key:'x'.repeat(39)}).ok,true);assert.equal(props.GEMINI_KEY,'x'.repeat(39));assert(!JSON.stringify(go('list')).includes('xxxx'));
 go('delete',{id:'card1'});assert.equal(go('list').cards.length,0);rows[0][2]='Name';assert.match(go('list').error,/headings/);console.log('backend checks passed');
}else{
 ctx.setup();props.FAMILY_CODE='test-code';gem=(u,o)=>u.includes('pageSize')?{code:200}:o.payload.includes('google_search')?{code:200,body:{candidates:[{content:{parts:[{text:'{"low":5,"value":12,"high":20,"confidence":"low","basis":"One sale."}'}]},groundingMetadata:{groundingChunks:[{web:{title:'ebay.com'}}]}}]}}:says(o.payload.includes('exactly one object')?SIX.slice(1,2):SIX);
 http.createServer((q,r)=>{if(q.method==='POST'){let b='';q.on('data',d=>b+=d).on('end',()=>r.end(ctx.doPost({postData:{contents:b}}).s));return}
  const u=q.url.split('?')[0];if(u==='/config.js'){r.setHeader('content-type','text/javascript');return r.end("window.FCV_CONFIG={API_URL:'/api',WAIT:1500}")}
  if(u.startsWith('/photo/')){r.setHeader('content-type','image/jpeg');return r.end(files[u.slice(7)]?.b.bytes)}
  const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.statusCode=404;return r.end()}
  r.setHeader('content-type',{'.html':'text/html','.js':'text/javascript'}[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))}).listen(8123);
}
