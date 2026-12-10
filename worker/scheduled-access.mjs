import {ACCESS_ADMIN} from './access.mjs';
import {advanceDailyScan,dailyScanRunStatus,listDailyScanRuns} from './daily-scan.mjs';

const DAILY_SCAN_TOOL={
  name:'radar_daily_scan',
  description:'Continue the Radar price scan for the 06:00 or 21:10 Vietnam-time slot. Pass the same slot on each call until terminal is true. Status reads progress without changing data.',
  inputSchema:{
    type:'object',
    properties:{
      action:{type:'string',enum:['advance','status']},
      slot:{type:'string',enum:['06:00','21:10'],description:'Scheduled slot in Vietnam time.'},
      date:{type:'string',description:'Optional Vietnamese calendar date in YYYY-MM-DD for a specific run. Use status to inspect an earlier snapshot.'}
    },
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
  const {action,slot,date}=params.arguments??{};
  if(!['advance','status'].includes(action)){
    return scanRpc(id,{error:{code:-32602,message:'Chọn action advance hoặc status.'}});
  }
  if((slot!==undefined&&!['06:00','21:10'].includes(slot))||
     (date!==undefined&&(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)))){
    return scanRpc(id,{error:{code:-32602,message:'Mốc quét hoặc ngày không hợp lệ.'}});
  }
  try{
    let run;
    if(action==='advance')run=await advanceDailyScan(env.DB,{ctx,slot,date});
    else if(slot!==undefined||date!==undefined)run=await dailyScanRunStatus(env.DB,{slot,date});
    else run=(await listDailyScanRuns(env.DB)).runs[0]??null;
    const value=run?{...run,terminal:run.status!=='running'}:{status:'not_started',terminal:false};
    return scanRpc(id,{result:{content:[{type:'text',text:JSON.stringify(value)}]}});
  }catch(error){
    if(error.status===400)return scanRpc(id,{error:{code:-32602,message:error.message}});
    console.error('Daily scan MCP call failed',error);
    return scanRpc(id,{result:{isError:true,content:[{type:'text',text:'Chưa truy cập được kho giá. Thử lại lượt quét.'}]}});
  }
}
