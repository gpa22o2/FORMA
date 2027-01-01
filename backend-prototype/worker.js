// FORMA isolated article retrieval prototype. No account credentials or private data.
const ORIGIN = "https://gpa22o2.github.io";
const hosts = new Set(["www.theschooloflife.com","theschooloflife.com","www.wired.com","wired.com","www.oneusefulthing.org","oneusefulthing.org","news.mit.edu","www.media.mit.edu","media.mit.edu","erictopol.substack.com","www.themarginalian.org","themarginalian.org"]);
function allowed(value) {
  const u = new URL(value);
  if (u.protocol !== "https:" || u.username || u.password || u.port || !hosts.has(u.hostname)) throw new Error("Publisher not supported");
  u.hash = ""; return u;
}
function reply(data,status=200) {
  return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"GET, OPTIONS","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
export default {async fetch(request) {
  if(request.method==="OPTIONS") return reply({});
  const route=new URL(request.url);
  if(request.method!=="GET") return reply({error:"Method not allowed"},405);
  if(route.pathname==="/health") return reply({ok:true,version:"prototype-1"});
  if(route.pathname!=="/article") return reply({error:"Not found"},404);
  try {
    let source=allowed(route.searchParams.get("url")||"");
    let response;
    for(let i=0;i<5;i++){
      response=await fetch(source.href,{redirect:"manual",headers:{Accept:"text/html"}});
      if(response.status>=300&&response.status<400){const next=response.headers.get("Location");await response.body?.cancel();if(!next)throw new Error("Redirect missing");source=allowed(new URL(next,source).href);continue;}
      break;
    }
    if(!response?.ok || !response.headers.get("Content-Type")?.includes("text/html")) return reply({error:"Publisher did not provide accessible HTML"},422);
    if(Number(response.headers.get("Content-Length"))>2000000){await response.body?.cancel();return reply({error:"Page too large"},422);}
    const reader=response.body.getReader();let bytes=0;const decoder=new TextDecoder();let html="";
    for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>2000000){await reader.cancel();return reply({error:"Page too large"},422);}html+=decoder.decode(value,{stream:true});}html+=decoder.decode();
    let restricted=false,title="",author="",date="",blocks=[],active=null;
    const rewriter=new HTMLRewriter()
      .on('meta[property="og:title"]',{element(e){title=e.getAttribute("content")||title;}})
      .on('meta[name="author"]',{element(e){author=e.getAttribute("content")||author;}})
      .on('meta[property="article:published_time"]',{element(e){date=e.getAttribute("content")||date;}})
      .on('[class*="paywall"],[id*="paywall"],[data-paywall]',{element(){restricted=true;}})
      .on('article p,article h2,article h3,article li,article blockquote',{
        element(e){const item={type:e.tagName,text:""};active=item;blocks.push(item);e.onEndTag(()=>{if(active===item)active=null;});},
        text(t){if(active)active.text+=t.text;}
      });
    await rewriter.transform(new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8"}})).text();
    if(restricted)return reply({error:"Publisher access restriction detected; open original"},422);
    blocks=blocks.map(b=>({...b,text:b.text.replace(/\s+/g," ").trim()})).filter(b=>b.text);
    const count=blocks.reduce((n,b)=>n+b.text.length,0);
    if(count<1000)return reply({error:"Insufficient article content; open original"},422);
    return reply({source:source.href,title,author,date,blocks,characterCount:count,completeness:"unverified",imagesIncluded:false});
  }catch(e){return reply({error:"Article unavailable or publisher not supported"},422);}
}};