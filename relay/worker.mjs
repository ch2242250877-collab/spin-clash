// Optional Cloudflare Worker. Set ORIGIN, TURN_KEY_ID and TURN_KEY_API_TOKEN
// on the Worker. Bind LIMITER before enabling public traffic.
export default {
  async fetch(request,env){
    const origin=request.headers.get('Origin');
    if(!origin||origin!==env.ORIGIN||request.method!=='GET'||new URL(request.url).pathname!=='/ice')
      return new Response(null,{status:403});
    const headers={'Access-Control-Allow-Origin':origin,'Cache-Control':'no-store','Vary':'Origin'};
    const error=status=>new Response(null,{status,headers});
    if(!env.TURN_KEY_ID||!env.TURN_KEY_API_TOKEN||!env.LIMITER)return error(503);
    try{
      const {success}=await env.LIMITER.limit({key:request.headers.get('CF-Connecting-IP')||'unknown'});
      if(!success)return error(429);
      const url='https://rtc.live.cloudflare.com/v1/turn/keys/'+encodeURIComponent(env.TURN_KEY_ID)+'/credentials/generate-ice-servers';
      const res=await fetch(url,{method:'POST',redirect:'error',
        headers:{Authorization:'Bearer '+env.TURN_KEY_API_TOKEN,'Content-Type':'application/json'},
        body:JSON.stringify({ttl:1800})});
      if(!res.ok)return error(502);
      const {iceServers}=await res.json();
      if(!Array.isArray(iceServers))return error(502);
      return Response.json({iceServers:iceServers.map(({urls,username,credential})=>({urls,username,credential}))},{headers});
    }catch{return error(502)}
  }
};
