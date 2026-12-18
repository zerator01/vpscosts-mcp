export const API_URL = "https://vpscosts.com/api/plans.json";
const TTL = 15 * 60 * 1000;
const positive = n => typeof n === "number" && Number.isFinite(n) && n > 0;
const price = n => typeof n === "number" && Number.isFinite(n) && n >= 0;
const round = n => Math.round((n+Number.EPSILON)*100)/100;
const round1 = n => Math.round((n + Number.EPSILON) * 10) / 10;
const text = s => typeof s === "string" && s.trim().length > 0;
function httpUrl(s) {
  if (!text(s) || !/^https?:\/\//i.test(s)) return false;
  try { return ["http:", "https:"].includes(new URL(s).protocol); }
  catch { return false; }
}
function validAttribution(a) {
  return a && typeof a === "object" && !Array.isArray(a) && text(a.author) && httpUrl(a.source_url) && httpUrl(a.data_url) &&
    a.license === "CC BY 4.0" && a.license_url === "https://creativecommons.org/licenses/by/4.0/" &&
    text(a.snapshot_date) && text(a.update_policy) && text(a.modifications) && httpUrl(a.citation_url);
}
function validContract(c) {
  if (!(c && [1,12,24].includes(c.months) && [1,c.months].includes(c.covered_months) &&
    c.renewal_month === c.months+1 && price(c.intro_monthly_usd) && price(c.due_today_usd) &&
    (c.renewal_monthly_usd === null || price(c.renewal_monthly_usd)) &&
    price(c.setup_fee_usd))) return false;
  const expectedHike = c.renewal_monthly_usd !== null && c.intro_monthly_usd > 0 ? round1(((c.renewal_monthly_usd - c.intro_monthly_usd) / c.intro_monthly_usd) * 100) : null;
  return c.renewal_hike_pct === expectedHike &&
    (c.renewal_monthly_usd === null
      ? c.is_flat_renewal === false
      : c.is_flat_renewal === (c.renewal_monthly_usd <= c.intro_monthly_usd));
}
function validPlan(p) {
  if (!(p && text(p.id) && text(p.provider) && text(p.name) && positive(p.ram_gb) && positive(p.vcpu) &&
    (p.storage_gb === null || price(p.storage_gb)) && typeof p.ipv6_only === "boolean" &&
    typeof p.renewal_known === "boolean" && typeof p.fresh_for_default_ranking === "boolean" &&
    price(p.ipv4_extra_usd) &&
    typeof p.ipv4_confirmed === "boolean" &&
    typeof p.verified_self_managed_linux === "boolean" &&
    (p.monthly_usd === null || price(p.monthly_usd)) &&
    (p.source_url === null || (text(p.source_url) && /^https?:\/\//i.test(p.source_url))) &&
    (p.lowest_verified_renewal_monthly_usd === null || price(p.lowest_verified_renewal_monthly_usd)) &&
    Array.isArray(p.contracts) && p.contracts.every(validContract))) return false;
  const verifiedRenewals = p.contracts.map(c => c.renewal_monthly_usd).filter(v => v !== null);
  return p.renewal_known
    ? verifiedRenewals.length > 0 && p.lowest_verified_renewal_monthly_usd === Math.min(...verifiedRenewals)
    : verifiedRenewals.length === 0 && p.lowest_verified_renewal_monthly_usd === null;
}
export function createCatalog({fetchImpl=globalThis.fetch,apiUrl=API_URL,now=Date.now}={}) {
  let cache, expires=0, pending;
  return async function load() {
    if (cache && now()<expires) return cache;
    if (!pending) pending = (async()=>{
      const res=await fetchImpl(apiUrl,{signal:AbortSignal.timeout(10000)});
      if(!res.ok) throw new Error("Catalog unavailable");
      const data=await res.json();
      if(data?.schema_version!=="1.0" || !text(data.generated_at) || !httpUrl(data.canonical_url) || data.license?.name !== "CC BY 4.0" || data.license?.url !== "https://creativecommons.org/licenses/by/4.0/" || !validAttribution(data.attribution) || !Array.isArray(data.plans) || data.plan_count!==data.plans.length || !data.plans.length || !data.plans.every(validPlan) || new Set(data.plans.map(p=>p.id)).size!==data.plans.length) throw new Error("Invalid catalog");
      cache=data; expires=now()+TTL; return cache;
    })().finally(()=>{pending=undefined;});
    return pending;
  };
}
const number=(minimum=0,maximum=100000)=>({type:"number",minimum,maximum});
const integer=(minimum=1,maximum=100)=>({type:"integer",minimum,maximum});
const bool={type:"boolean"};
const str={type:"string",minLength:1,maxLength:100};
const tool=(name,description,properties,required=[])=>({name,description,inputSchema:{type:"object",properties,required,additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}});
export const TOOLS=[
  tool("search_vps_plans","Find fresh VPS plans ordered by verified ongoing USD or advertised intro USD if renewal is unverified.",{minRamGb:number(),minVcpu:integer(1,128),minStorageGb:number(),maxMonthlyUsd:number(),provider:str,flatRenewalOnly:bool,ipv4Only:bool,limit:integer()}),
  tool("compare_vps_providers","Compare two provider slugs at a minimum RAM tier.",{providerA:str,providerB:str,minRamGb:number()},["providerA","providerB"]),
  tool("audit_vps_bill","Match cheaper verified IPv4 self-managed Linux replacements.",{vcpu:integer(1,128),ramGb:number(.5,512),storageGb:integer(5,10000),monthlyUsd:number(.000001),flatRenewalOnly:bool,limit:integer()},["vcpu","ramGb","storageGb","monthlyUsd"]),
  tool("list_renewal_traps","List verified renewal hikes and IPv4 surcharges.",{minHikePct:number(),limit:integer()}),
];
export function validateArgs(name,args) {
  const schema=TOOLS.find(t=>t.name===name)?.inputSchema;
  if(!schema || !args || typeof args!=="object" || Array.isArray(args)) return false;
  if(schema.required.some(key=>!Object.hasOwn(args,key))) return false;
  return Object.entries(args).every(([key,val])=>{
    const rule=schema.properties[key];
    if(!rule || !Object.hasOwn(schema.properties,key)) return false;
    if(rule.type==="boolean") return typeof val==="boolean";
    if(rule.type==="string") return typeof val==="string" && val.length>=rule.minLength && val.length<=rule.maxLength;
    return typeof val==="number" && Number.isFinite(val) && (rule.type!=="integer"||Number.isInteger(val)) && val>=rule.minimum && val<=rule.maximum;
  });
}
function bill(c,holding) {
  if(c.renewal_monthly_usd===null && holding>c.months) return null;
  const cycles=Math.ceil(Math.max(0,holding-c.months)/c.covered_months);
  const cycle=c.covered_months>1 && c.renewal_monthly_usd===c.intro_monthly_usd ? c.due_today_usd : c.renewal_monthly_usd*c.covered_months;
  return round(c.due_today_usd+(c.setup_fee_usd??0)+Math.max(0,Math.min(holding,c.months)-c.covered_months)*c.intro_monthly_usd+cycles*cycle);
}
const ipv4=p=>p.ipv4_confirmed===true;
function offer(p,flat=false) {
  if(!p.renewal_known) return null;
  return p.contracts.filter(c=>c.renewal_monthly_usd!==null && (!flat||c.renewal_monthly_usd<=c.intro_monthly_usd)).sort((a,b)=>a.renewal_monthly_usd-b.renewal_monthly_usd||a.months-b.months)[0]??null;
}
function view(p,c) {
  return {...p,contract:c,ongoingMonthlyUsd:c?.renewal_monthly_usd??null,threeYearUsd:c?bill(c,36):null,twelveMonthUsd:c?bill(c,12):null};
}
function search(plans,a,{verifiedOnly=false}={}) {
  return plans.filter(p=>p.fresh_for_default_ranking && (!a.provider||p.provider===a.provider) && p.ram_gb>=(a.minRamGb??0) && p.vcpu>=(a.minVcpu??0) &&
    (!a.minStorageGb||p.storage_gb>=a.minStorageGb) && (!a.ipv4Only||ipv4(p)))
    .flatMap(p=>{const c=offer(p,a.flatRenewalOnly);
      if(c) return c.renewal_monthly_usd<=(a.maxMonthlyUsd??Infinity)?[view(p,c)]:[];
      if(verifiedOnly||a.flatRenewalOnly) return [];
      const intro=[...p.contracts].sort((a,b)=>a.intro_monthly_usd-b.intro_monthly_usd||a.months-b.months)[0];
      const monthly=intro?.intro_monthly_usd??p.monthly_usd;
      return price(monthly)&&monthly<=(a.maxMonthlyUsd??Infinity)?[{...view(p,intro??null),ongoingMonthlyUsd:null,advertisedMonthlyUsd:monthly}]:[];})
    .sort((a,b)=>{const x=a.ongoingMonthlyUsd??a.advertisedMonthlyUsd,y=b.ongoingMonthlyUsd??b.advertisedMonthlyUsd;return x-y||x/a.ram_gb-y/b.ram_gb||a.id.localeCompare(b.id,"en");});
}
export async function callTool(name,args,load) {
  const data=await load();
  const plans=data.plans;
  const limit=args.limit??10;
  let result;
  switch(name) {
    case "search_vps_plans":
      result={plans:search(plans,args).slice(0,limit)};break;
    case "compare_vps_providers":
      result={providerA:search(plans,{provider:args.providerA,minRamGb:args.minRamGb}).slice(0,5),providerB:search(plans,{provider:args.providerB,minRamGb:args.minRamGb}).slice(0,5)};break;
    case "audit_vps_bill": {
      const a=args;
      const candidates=search(plans.filter(p=>p.verified_self_managed_linux===true),{minRamGb:a.ramGb,minVcpu:a.vcpu,minStorageGb:a.storageGb,ipv4Only:true,flatRenewalOnly:a.flatRenewalOnly},{verifiedOnly:true})
        .filter(p=>p.ongoingMonthlyUsd<a.monthlyUsd && p.threeYearUsd<a.monthlyUsd*36).slice(0,limit);
      const hash=Buffer.from(JSON.stringify({v:1,c:a.vcpu,r:a.ramGb,d:a.storageGb,p:a.monthlyUsd,g:"any",m:"",...(a.flatRenewalOnly?{f:true}:{})})).toString("base64url");
      result={currentThreeYearUsd:round(a.monthlyUsd*36),replacements:candidates.map(p=>({...p,threeYearSavingsUsd:round(a.monthlyUsd*36-p.threeYearUsd)})),auditUrl:"https://vpscosts.com/audit/#v1="+hash};break;
    }
    case "list_renewal_traps": {
      const fresh=plans.filter(p=>p.fresh_for_default_ranking);
      const renewalHikes=fresh.filter(p=>p.renewal_known).flatMap(p=>p.contracts.filter(c=>c.renewal_monthly_usd!==null && c.renewal_hike_pct>0 && c.renewal_hike_pct>=(args.minHikePct??0)).map(c=>view(p,c))).sort((a,b)=>b.contract.renewal_hike_pct-a.contract.renewal_hike_pct||a.id.localeCompare(b.id));
      const ipv4Surcharges=fresh.filter(p=>!p.ipv6_only && p.ipv4_extra_usd>0).sort((a,b)=>b.ipv4_extra_usd-a.ipv4_extra_usd||a.id.localeCompare(b.id));
      result={renewalHikes:renewalHikes.slice(0,limit),ipv4Surcharges:ipv4Surcharges.slice(0,limit)};break;
    }
    default: throw new Error("Unknown tool");
  }
  return {...result,source:API_URL,generatedAt:data.generated_at,attribution:data.attribution};
}
