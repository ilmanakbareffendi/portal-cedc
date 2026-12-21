(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;else root.CEDCPilot=api;
})(globalThis,function(){
  "use strict";
  function newKey(crypto){
    return Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("");
  }
  function prepare(model,db,form,key,invite){
    if(!/^[0-9a-f]{32}$/.test(key))throw new Error("ID uji tidak valid.");
    const a=model.publish(db,"CARU","live-"+key,{...form,guests:[]});
    Object.assign(a,{eventKey:"cedcuji"+key,liveKey:key,calendarState:"new",liveRequest:{
      key,title:form.title.trim(),date:form.day,start:form.start,end:form.end,
      location:(form.location||"").trim(),meet:!!form.wantMeet,invite:!!invite
    },published:false,invitesSent:false});
    return a;
  }
  function url(value, hosts){
    try{const u=new URL(value);return u.protocol==="https:"&&hosts.includes(u.hostname)&&!u.username&&!u.password?u.href:"";}catch{return "";}
  }
  function apply(a,result){
    if(!a.liveKey||!result||!["missing","pending","meet_failed","invite_wait","check_manually","ready"].includes(result.state))
      throw new Error("Respons kalender tidak cocok. Cek status sebelum mencoba lagi.");
    if(result.state!=="missing"&&result.id!==a.eventKey)throw new Error("ID agenda tidak sama.");
    a.calendarState=result.state;
    if(result.state==="missing")return a;
    a.calendarUrl=url(result.calendarLink,["www.google.com","calendar.google.com"]);
    a.meetUrl=url(result.meet,["meet.google.com"]);
    a.meet=a.meetUrl?"ready":result.state==="meet_failed"?"failed":a.liveRequest.meet?"pending":"none";
    a.invitesSent=a.liveRequest.invite&&result.invite==="recorded";
    a.published=!!result.id;
    return a;
  }
  function bridge(google,method,arg){
    return new Promise((resolve,reject)=>{
      const run=google?.script?.run;
      if(!run)throw new Error("Buka deployment Apps Script pilot untuk agenda sungguhan.");
      if(!["pilotRun","pilotStatus","pilotRetryMeet","pilotReports","pilotSaveReport","pilotRecords","pilotSaveRecord","portalSession","portalImporSekarang","portalFotoAkun","botTanya","botSuara","simpanUsulanIsian","tinjauUsulanIsian","simpanPustakaIsian","unggahBukti","unggahBuktiBatch","hapusBukti","eksporLaporan","ringkasEksporAi","uraiPesertaAi"].includes(method))throw new Error("Aksi pilot tidak valid.");
      const runner=run.withSuccessHandler(resolve).withFailureHandler(e=>{if(String(e&&e.message||e).indexOf("KUNCI:")===0&&globalThis.portalMintaMasuk)globalThis.portalMintaMasuk();reject(e);}); runner[method](arg===undefined?null:arg,globalThis.PORTAL_KUNCI||"");
    });
  }
  return {newKey,prepare,apply,bridge};
});
