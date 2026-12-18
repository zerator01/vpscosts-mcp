import { createInterface } from "node:readline";
import { callTool, createCatalog, TOOLS, validateArgs } from "./catalog.mjs";

export function createHandler({load=createCatalog()}={}) {
  return async message=>{
    const id=message?.id??null;
    const fail=(code,text)=>({jsonrpc:"2.0",id,error:{code,message:text}});
    const success=result=>({jsonrpc:"2.0",id,result});
    if(!message || message.jsonrpc!=="2.0" || typeof message.method!=="string" || (Object.hasOwn(message,"id") && id!==null && typeof id!=="string" && typeof id!=="number")) return fail(-32600,"Invalid Request");
    if(!Object.hasOwn(message,"id")) return undefined;
    const params=message.params??{};
    if(typeof params!=="object" || Array.isArray(params)) return fail(-32602,"Invalid params");
    switch(message.method) {
      case "initialize":
        return success({protocolVersion:["2024-11-05","2025-03-26","2025-06-18","2025-11-25"].includes(params.protocolVersion)?params.protocolVersion:"2025-11-25",capabilities:{tools:{}},serverInfo:{name:"vpscosts-mcp",version:"0.1.0"}});
      case "ping": return success({});
      case "tools/list": return success({tools:TOOLS});
      case "tools/call":
        if(!validateArgs(params.name,params.arguments??{})) return fail(-32602,"Invalid tool name or arguments");
        try {
          const result=await callTool(params.name,params.arguments??{},load);
          return success({content:[{type:"text",text:JSON.stringify(result)}]});
        } catch { return fail(-32603,"Catalog request failed"); }
      default:return fail(-32601,"Method not found");
    }
  };
}
export async function runStdio({input=process.stdin,output=process.stdout,load}={}) {
  const handle=createHandler({load});
  for await(const line of createInterface({input,crlfDelay:Infinity})) {
    let message;
    try {message=JSON.parse(line);} catch {
      output.write(JSON.stringify({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Parse error"}})+"\n");
      continue;
    }
    const response=await handle(message);
    if(response!==undefined) output.write(JSON.stringify(response)+"\n");
  }
}
