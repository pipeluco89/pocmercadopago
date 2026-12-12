const {spawn}=require('child_process');
const mock=spawn('node',['mock_mp.js'],{cwd:__dirname,stdio:'inherit'});
const srv=spawn('node',['server.js'],{cwd:__dirname+'/poc-mercadopago',env:{...process.env,PORT:'3010',MP_API_BASE:'http://127.0.0.1:4010',MP_AUTH_BASE:'http://127.0.0.1:4010',MP_CLIENT_ID:'cid',MP_CLIENT_SECRET:'sec',MP_ACCESS_TOKEN:''},stdio:'inherit'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await sleep(1000);let ok=true;const t=(n,c)=>{console.log(c?'PASS':'FAIL',n);if(!c)ok=false;};
 try{
 let r=await fetch('http://localhost:3010/api/estado');let e=await r.json();t('sin conectar',!e.conectado&&e.oauth);
 r=await fetch('http://localhost:3010/api/generar',{method:'POST'});t('generar sin conexión = 401',r.status===401);
 r=await fetch('http://localhost:3010/conectar',{redirect:'manual'});const loc=new URL(r.headers.get('location'));const st=loc.searchParams.get('state');
 t('redirige a autorizar con state',r.status===302&&st&&loc.searchParams.get('client_id')==='cid'&&loc.searchParams.get('redirect_uri').endsWith('/callback'));
 r=await fetch('http://localhost:3010/callback?code=abc&state=malo',{redirect:'manual'});t('state malo rechazado',r.status===400);
 r=await fetch('http://localhost:3010/callback?code=abc&state='+st,{redirect:'manual'});t('callback conecta',r.status===302);
 e=await (await fetch('http://localhost:3010/api/estado')).json();t('conectado por oauth',e.conectado&&e.via==='oauth'&&e.userId===123);
 r=await fetch('http://evil.test:3010/api/estado',{headers:{host:'evil.test'}}).catch(()=>null);
 const g=await (await fetch('http://localhost:3010/api/generar?dias=7',{method:'POST'})).json();
 console.log(JSON.stringify(g.pasos));
 t('crea config si falta',g.pasos.some(p=>/Crear configuración/.test(p.paso)&&p.status===201));
 t('descarga archivo',g.archivo==='liberaciones-poc-1.csv');
 t('parsea comillas y comas',g.filas.length===3&&g.filas[1][3]==='Pago, cuota curso'&&g.filas[2][3]==='Retiro "banco"');
 t('detecta saldo',g.columnaSaldo==='BALANCE_AMOUNT'&&g.saldo==='4000');
 const g2=await (await fetch('http://localhost:3010/api/generar',{method:'POST'})).json();
 t('segunda vez no recrea config',!g2.pasos.some(p=>/Crear configuración/.test(p.paso))&&g2.archivo==='liberaciones-poc-2.csv');
 }catch(x){console.log('ERROR',x);ok=false}
 mock.kill();srv.kill();console.log(ok?'TODO OK':'HAY FALLOS');process.exit(ok?0:1);})();
