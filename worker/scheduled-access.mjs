import {ACCESS_ADMIN} from './access.mjs';
import {advanceDailyScan,listDailyScanRuns} from './daily-scan.mjs';

const DAILY_SCAN_TOOL={
  name:'radar_daily_scan',
  description:'Continue today’s Radar price scan in Đà Nẵng. Call repeatedly until terminal is true. Progress and data are saved to the admin dashboard. The status action checks progress without writing.',
  inputSchema:{
    type:'object',
    properties:{action:{type:'string',enum:['advance','status']}},
    required:['action'],
    additionalProperties:false
  }
};

function scanRpc(id,response,status=200){
  return Response.json({jsonrpc:'2.0',id:id??null,...response},{status,headers:{'Cache-Control':'no-store'}});
}

export async function scheduledAccess(request,env,ctx){
  if(request.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
  let rpc;
  try{rpc=await request.json()}catch{return scanRpc(null,{error:{code:-32700,message:'Invalid JSON'}},400)}
  if(rpc?.jsonrpc!=='2.0')return scanRpc(null,{error:{code:-32600,message:'Invalid request'}},400);
  const {id,method,params}=rpc;
  if(method==='server/discover'){
    return scanRpc(id,{result:{supportedVersions:['2026-07-28'],capabilities:{tools:{}}}});
  }
  if(method==='initialize'){
    return scanRpc(id,{result:{protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'Radar ưu đãi',version:'1.0.0'}}});
  }
  if(method==='notifications/initialized')return new Response(null,{status:202});
  if(method==='tools/list')return scanRpc(id,{result:{tools:[DAILY_SCAN_TOOL]}});
  if(method==='ping')return scanRpc(id,{result:{}});
  if(method!=='tools/call'||params?.name!==DAILY_SCAN_TOOL.name){
    return scanRpc(id,{error:{code:-32601,message:'Tool not found'}});
  }

  // Sites authenticates the MCP transport and replaces its visitor identity headers.
  const email=request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  const platformId=request.headers.get('oai-authenticated-user-id');
  if(!platformId||email!==ACCESS_ADMIN){
    return scanRpc(id,{error:{code:-32001,message:'Chỉ tài khoản quản trị Radar được chạy lịch quét.'}},403);
  }
  const action=params.arguments?.action;
  if(!['advance','status'].includes(action)){
    return scanRpc(id,{error:{code:-32602,message:'Chọn action advance hoặc status.'}});
  }
  try{
    const run=action==='advance'
      ? await advanceDailyScan(env.DB,{ctx})
      : (await listDailyScanRuns(env.DB)).runs[0]??null;
    const value=run?{...run,terminal:run.status!=='running'}:{status:'not_started',terminal:false};
    return scanRpc(id,{result:{content:[{type:'text',text:JSON.stringify(value)}]}});
  }catch(error){
    console.error('Daily scan MCP call failed',error);
    return scanRpc(id,{result:{isError:true,content:[{type:'text',text:'Chưa truy cập được kho giá. Thử lại lượt quét.'}]}});
  }
}
