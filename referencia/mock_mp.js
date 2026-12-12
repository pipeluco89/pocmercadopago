// Mercado Pago simulado SOLO para probar el flujo
const http=require('http');let cfg=false,archivos=[],tareas=0;
http.createServer((q,s)=>{let b='';q.on('data',d=>b+=d);q.on('end',()=>{
 const j=(c,o)=>{s.writeHead(c,{'content-type':'application/json'});s.end(JSON.stringify(o));};
 const u=q.url;
 if(u==='/oauth/token')return j(200,{access_token:'APP_USR-fake',user_id:123,refresh_token:'TG-x'});
 if(q.headers.authorization!=='Bearer APP_USR-fake'&&q.headers.authorization!=='Bearer tok')return j(401,{message:'unauthorized'});
 if(u==='/v1/account/release_report/config'&&q.method==='GET')return cfg?j(200,{columns:[]}):j(404,{message:'not found'});
 if(u==='/v1/account/release_report/config'&&q.method==='POST'){cfg=true;return j(201,JSON.parse(b));}
 if(u==='/v1/account/release_report'&&q.method==='POST'){const id=++tareas,n='liberaciones-poc-'+id+'.csv';setTimeout(()=>archivos.push({id,file_name:n}),3000);return j(202,{id,status:'processing',begin_date:JSON.parse(b).begin_date});}
 if(u.startsWith('/v1/account/release_report/task/')){const id=+u.split('/').pop();return archivos.some(a=>a.id===id)?j(200,{id,status:'processed',report_id:id}):j(200,{id,status:'taken'});}
 if(u==='/v1/account/release_report/list')return j(200,archivos);
 if(u.startsWith('/v1/account/release_report/liberaciones')){s.writeHead(200,{'content-type':'text/csv'});return s.end('﻿DATE,SOURCE_ID,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,BALANCE_AMOUNT\n2026-12-01T10:00:00-03:00,111,initial_available_balance,,,,"1.000"\n2026-12-02T10:00:00-03:00,222,release,"Pago, cuota curso",5000,,\n2026-12-03T10:00:00-03:00,333,release,"Retiro ""banco""",,2000,4000\n');}
 j(404,{message:'no'});});}).listen(4010);
